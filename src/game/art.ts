import Phaser from 'phaser'
import type { Settings } from '../core/save'
import { rules as r } from './data'
import type { Motion } from './actors'
import type { World, Notice } from './world'
import { Pool, clamp } from '../core/primitives'
type Asset = {
  key: string
  type: 'image' | 'atlas' | 'sheet' | 'svg' | 'audio' | 'json' | 'tilemap'
  path: string
}
export const common: Asset[] = [
  ...['sunset', 'island', 'cliff'].map((key) => ({
    key,
    type: 'image' as const,
    path: key + '.png',
  })),
  { key: 'runner', type: 'sheet', path: 'runner.png' },
  { key: 'fire', type: 'svg', path: '../icons/fire.svg' },
]
export const levelAssets: Asset[] = [
  { key: 'objects', type: 'atlas', path: 'objects.png' },
  { key: 'tiles', type: 'image', path: 'tiles.png' },
  { key: 'coast', type: 'tilemap', path: 'coast.json' },
]
export function queue(s: Phaser.Scene, assets: Asset[]) {
  const seen = new Set<string>()
  for (const { key, type, path } of assets) {
    if (seen.has(key)) continue
    seen.add(key)
    const url = './assets/' + path
    if (
      s.textures.exists(key) ||
      s.cache.tilemap.exists(key) ||
      s.cache.json.exists(key) ||
      s.cache.audio.exists(key)
    )
      continue
    switch (type) {
      case 'image':
        s.load.image(key, url)
        break
      case 'svg':
        s.load.svg(key, url)
        break
      case 'atlas':
        s.load.atlas(key, url, url.replace('.png', '.json'))
        break
      case 'sheet':
        s.load.spritesheet(key, url, { frameWidth: 16, frameHeight: 16 })
        break
      case 'audio':
        s.load.audio(key, url)
        break
      case 'json':
        s.load.json(key, url)
        break
      case 'tilemap':
        s.load.tilemapTiledJSON(key, url)
        break
    }
  }
}
const clips: Record<Motion, [number[], number]> = {
  idle: [[0, 1], 2],
  walk: [[1, 2, 3, 2], 10],
  rise: [[3], 1],
  fall: [[2], 1],
  dash: [[6, 7], 13],
  strike: [[4, 5], 12],
  hurt: [[7], 1],
  dead: [[7], 1],
}
export function animations(s: Phaser.Scene) {
  for (const [key, [frames, frameRate]] of Object.entries(clips))
    if (!s.anims.exists(key))
      s.anims.create({
        key,
        frames: s.anims.generateFrameNumbers('runner', { frames }),
        frameRate,
        repeat: key === 'strike' ? 0 : -1,
      })
}
export function sky(s: Phaser.Scene) {
  s.add.image(0, 0, 'sunset').setOrigin(0).setScrollFactor(0).setDepth(-4)
  s.add.tileSprite(0, 0, 960, 270, 'island').setOrigin(0).setScrollFactor(0.25).setDepth(-3)
}
export class View {
  private runner
  private objects
  private foes: Phaser.GameObjects.Image[] = []
  private shots
  private numbers
  private debris
  private collision?: Phaser.GameObjects.Graphics
  private camera
  private target
  private graphics
  private slash
  debug = false
  constructor(
    private scene: Phaser.Scene,
    private w: World,
    private prefs: Settings,
  ) {
    sky(scene)
    this.camera = scene.cameras.main
    this.camera.setBounds(0, 0, w.width, 270).setZoom(r.camera.zoom)
    this.target = scene.add.zone(w.hero.x, 135, 1, 1)
    this.follow()
    this.objects = w.objects.map((o) => {
      const art = scene.add.container(o.x, o.y)
      const box = (x: number, y: number, width: number, h: number, color: number) =>
        art.add(scene.add.rectangle(x, y, width, h, color))
      switch (o.type) {
        case 'spikes':
          for (let i = -2; i <= 2; i++)
            art.add(scene.add.triangle(i * 10, -6, 0, 12, 5, 0, 10, 12, 0xffe7be))
          break
        case 'door':
          box(0, -34, 24, 68, 0x19172c)
          for (let i = -1; i <= 1; i++) box(i * 8, -34, 3, 66, 0xb35a4e)
          art.add(scene.add.image(0, -33, 'objects', 'key').setScale(2))
          break
        case 'portal':
          for (let i = 0; i < 4; i++)
            art.add(
              scene.add.ellipse(
                0,
                -26,
                42 - i * 8,
                60 - i * 6,
                [0x28213c, 0x4ab7bf, 0xffeab2, 0xff9944][i],
              ),
            )
          break
        case 'lift':
          box(0, 4, 46, 8, 0x332543)
          box(0, 1, 46, 2, 0x74ead6)
          break
        case 'wave':
        case 'secret':
          break
        default:
          art.add(
            (scene.textures.get('objects').has(o.type)
              ? scene.add.image(0, 0, 'objects', o.type)
              : scene.add.image(0, 0, 'fire').setDisplaySize(16, 16)
            )
              .setOrigin(0.5, 1)
              .setScale(o.type === 'spark' ? 1.55 : 2),
          )
      }
      return art
    })
    this.runner = scene.add
      .sprite(w.hero.x, w.hero.y, 'runner')
      .setOrigin(0.5, 0.94)
      .setScale(2)
      .setDepth(4)
    this.slash = scene.add.arc(0, 0, 23, -65, 65, false).setStrokeStyle(3, 0xfff2b1).setDepth(5)
    this.runner.on('animationcomplete', () => this.slash.setVisible(false))
    this.graphics = scene.add.graphics().setDepth(7)
    this.shots = w.shots.all.map(() =>
      scene.add.circle(0, 0, 4, 0xfffcd4).setStrokeStyle(1, 0xe14b42),
    )
    this.numbers = new Pool(r.limits.numbers, () => ({
      active: false as boolean,
      life: 0,
      label: scene.add
        .text(0, 0, '', { font: 'bold 11px monospace', stroke: '#19142b', strokeThickness: 3 })
        .setDepth(8)
        .setVisible(false),
    }))
    this.debris = new Pool(r.limits.particles, () => ({
      active: false as boolean,
      life: 0,
      dx: 0,
      dy: 0,
      shape: scene.add.rectangle(0, 0, 2, 2, 0xffdb79).setVisible(false).setDepth(6),
    }))
    for (let x = 0; x < w.width; x += 12) {
      const h = Phaser.Math.Between(4, 26)
      scene.add.triangle(x, 266, 0, h, 4, 0, 10, h, 0x0d1124).setDepth(6)
    }
    if (!prefs.motion) this.camera.fadeIn(330)
    this.render(0)
  }
  showCollisions(tiles: import('./world').Surface[], enabled: boolean) {
    if (!this.collision) {
      this.collision = this.scene.add.graphics().setDepth(9)
      for (const tile of tiles)
        this.collision
          .lineStyle(1, tile.oneWay ? 0x66ddff : 0xff44bb, 0.6)
          .strokeRect(tile.x, tile.y, tile.width, tile.height)
    }
    this.collision.visible = enabled
  }
  follow() {
    this.camera.startFollow(this.target, r.camera.pixel, 0.14, 1).setDeadzone(r.camera.dead, 80)
  }
  pan(x: number) {
    if (!this.prefs.motion) {
      this.camera.stopFollow().pan(x, 135, 450, 'Sine.easeInOut', true)
      this.scene.time.delayedCall(950, () => this.follow())
    }
  }
  event(e: Notice) {
    if (e.kind === 'lever') this.pan(this.w.width - 100)
    if (e.value) {
      const n = this.numbers.take()
      if (n) {
        n.life = 0.56
        n.label
          .setText('-' + e.value)
          .setPosition(e.x - 6, e.y - 28)
          .setVisible(true)
      }
    }
    if (this.prefs.motion) return
    if (e.kind === 'hurt') {
      if (this.prefs.shake) this.camera.shake(125, 0.009)
      if (this.prefs.flash)
        this.camera.flash(
          150,
          255,
          70,
          30,
          false,
          (_c: Phaser.Cameras.Scene2D.Camera, t: number) => {
            this.camera.flashEffect.alpha = ((1 - t) * this.prefs.flash) / 100
          },
        )
    }
    if (e.value || e.kind === 'spark' || e.kind === 'flag')
      for (let i = 0; i < 9; i++) {
        const d = this.debris.take()
        if (d) {
          d.life = 0.4
          d.dx = Math.random() * 100 - 50
          d.dy = -Math.random() * 90
          d.shape.setPosition(e.x, e.y - 10).setVisible(true)
        }
      }
  }
  render(dt: number) {
    const w = this.w,
      p = w.hero,
      m = p.mode.state
    this.target.x = r.camera.room
      ? Math.floor(p.x / 480) * 480 + 240
      : p.x + (this.prefs.motion ? 0 : p.dir * r.camera.lead)
    this.runner
      .setPosition(p.x, p.y)
      .setAngle(m === 'dead' ? 90 : 0)
      .setFlipX(p.dir < 0)
      .setAlpha(p.health.immune > 0 ? 0.63 : 1)
    if (this.runner.anims.currentAnim?.key !== m)
      this.runner.play(this.scene.anims.exists(m) ? m : 'idle')
    this.slash
      .setVisible(m === 'strike' && p.attack > 0.12)
      .setPosition(p.x + p.dir * 9, p.y - 13)
      .setRotation(p.dir < 0 ? Math.PI : 0)
    w.objects.forEach((o, i) => {
      const a = this.objects[i]
      a.visible = !o.gone && Math.abs(o.x - p.x) < r.limits.sleep
      a.x = o.x
      if (o.type === 'spark' && !this.prefs.motion) a.y = o.y + Math.sin(w.clock * 4 + i) * 3
      if (o.type === 'flag' && w.save.checkpoint === i) a.setScale(1.25)
    })
    this.graphics.clear()
    w.foes.forEach((f, i) => {
      const a = (this.foes[i] ??= (
        this.scene.textures.get('objects').has(f.type)
          ? this.scene.add.image(0, 0, 'objects', f.type)
          : this.scene.add.image(0, 0, 'fire')
      )
        .setOrigin(0.5, 1)
        .setScale(2))
      a.visible = f.health.hp > 0 && Math.abs(f.x - p.x) < r.limits.sleep
      if (!a.visible) return
      a.setPosition(
        f.x,
        f.y +
          (this.prefs.motion
            ? 0
            : Math.sin(w.clock * (f.type === 'bat' ? 7 : 9)) * (f.type === 'bat' ? 3 : 1)),
      )
        .setFlipX(f.dir < 0)
        .setTint(f.health.immune > 0 ? 0xff7777 : 0xffffff)
      if (f.mode.state === 'alert')
        this.graphics.fillStyle(0xffee80).fillRect(f.x - 1, f.y - 32, 3, 7)
      if (this.debug) this.graphics.lineStyle(1, 0xff3344).strokeRect(f.x - 12, f.y - 20, 24, 20)
    })
    if (this.debug)
      this.graphics
        .lineStyle(1, 0x55ff77)
        .strokeRect(p.x - p.w, p.y - p.h, 2 * p.w, p.h)
        .strokeRect(p.x, p.y - 26, p.dir * r.weapons.blade.range, 26)
    w.shots.all.forEach((b, i) =>
      this.shots[i]
        .setVisible(b.active)
        .setPosition(b.x, b.y)
        .setFillStyle(b.hostile ? 0xff493a : 0x69fff9),
    )
    for (const n of this.numbers.all)
      if (n.active) {
        n.life -= dt
        n.label.y -= dt * 23
        n.label.visible = n.active = n.life > 0
      }
    for (const d of this.debris.all)
      if (d.active) {
        d.life -= dt
        d.shape.x += d.dx * dt
        d.shape.y += (d.dy += dt * 220) * dt
        d.shape.visible = d.active = d.life > 0
      }
  }
}
export const boundedDelta = (ms: number) => clamp(ms / 1000, 0, 0.1)
