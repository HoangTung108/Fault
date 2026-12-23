import Phaser from 'phaser'
import { UI } from './ui/ui'
import { Local, Repository, type Save } from './core/save'
import { Scope, Machine } from './core/primitives'
import { rules, coast, tileSchema } from './game/data'
import { World, surfaces } from './game/world'
import { View, queue, animations, sky, boundedDelta, common, levelAssets } from './game/art'
import { spawn } from './game/actors'
export async function start(fail: () => void) {
  const loading = document.querySelector<HTMLElement>('#game-loading')!
  const bar = loading.querySelector('progress')!
  const phase = new Machine<'boot' | 'preload' | 'menu' | 'enter' | 'running' | 'error'>('boot')
  let warning = false
  const repo = new Repository(new Local(), () => {
    if (uiReady) ui.notify('error')
    else warning = true
  })
  let uiReady = false
  const prefs = await repo.settings()
  if (!localPrefs() && matchMedia('(prefers-reduced-motion: reduce)').matches) prefs.motion = true
  function localPrefs() {
    try {
      return !!localStorage.getItem('ew.prefs')
    } catch {
      return false
    }
  }
  let current: Phaser.Scenes.ScenePlugin
  const ui = new UI(prefs, repo, {
    launch: (s) => {
      phase.go('enter')
      current.start('Game', s)
    },
    home: () => current.start('Menu'),
  })
  ui.save = await repo.select()
  uiReady = true
  const scope = new Scope(),
    events = new AbortController(),
    opts = { signal: events.signal }
  scope.own(
    () => events.abort(),
    () => ui.dispose(),
  )
  function blur() {
    ui.input.clear()
    if (ui.flow.state === 'play') ui.pause()
    ui.sound.mix(undefined, true)
  }
  window.addEventListener('blur', blur, opts)
  window.addEventListener('focus', () => ui.sound.mix(undefined, ui.flow.state === 'pause'), opts)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) blur()
    },
    opts,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      ui.sound.unlock()
      ui.input.key(e)
    },
    opts,
  )
  window.addEventListener('keyup', (e) => ui.input.key(e), opts)
  document.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
  document.addEventListener(
    'pointerdown',
    (e) => {
      ui.sound.unlock()
      if (e.target instanceof HTMLCanvasElement && ui.flow.state === 'play')
        ui.input.press('mouse' + e.button, e.button === 2 ? 'shoot' : 'attack')
      else if (e.target instanceof HTMLButtonElement) ui.sound.fx()
    },
    opts,
  )
  document.addEventListener('pointerup', (e) => ui.input.up('mouse' + e.button), opts)
  document.addEventListener('pointercancel', () => ui.input.clear(), opts)
  class Boot extends Phaser.Scene {
    constructor() {
      super('Boot')
    }
    create() {
      this.scene.start('Preload')
    }
  }
  class Preload extends Phaser.Scene {
    constructor() {
      super('Preload')
    }
    preload() {
      phase.go('preload')
      this.load.on('progress', (v: number) => {
        bar.value = Math.round(v * 100)
        loading.querySelector('p')!.textContent = bar.value + '%'
      })
      this.load.once('loaderror', () => {
        phase.go('error')
        fail()
      })
      queue(this, common)
    }
    create() {
      if (phase.state === 'error') return
      animations(this)
      this.scene.start('Menu')
    }
  }
  class Menu extends Phaser.Scene {
    constructor() {
      super('Menu')
    }
    create() {
      this.anims.resumeAll()
      current = this.scene
      phase.go('menu')
      sky(this)
      this.add.image(0, 0, 'cliff').setOrigin(0)
      this.add.sprite(347, 204, 'runner').setOrigin(0.5, 0.94).setScale(3).play('idle')
      if (!prefs.motion) {
        this.cameras.main.fadeIn(320)
        for (let i = 0; i < 24; i++) {
          const x = Phaser.Math.Between(280, 424),
            y = Phaser.Math.Between(185, 245)
          const ember = this.add.rectangle(x, y, 1, 2, 0xffde75)
          this.tweens.add({
            targets: ember,
            y: y - 68,
            x: x + 18,
            alpha: 0,
            duration: Phaser.Math.Between(1300, 3400),
            delay: i * 135,
            repeat: -1,
          })
        }
      }
      ui.home()
      loading.remove()
      if (warning) {
        ui.notify('error')
        warning = false
      }
    }
    update() {
      ui.sound.tick()
      ui.input.poll()
    }
  }
  class Game extends Phaser.Scene {
    constructor() {
      super('Game')
    }
    private world!: World
    private view!: View
    private accumulator = 0
    private speed = 1
    private information?: HTMLElement
    private failed = false
    init() {
      current = this.scene
      this.accumulator = 0
      this.failed = false
      this.speed = 1
    }
    preload() {
      const error = () => (this.failed = true)
      this.load.on('loaderror', error)
      this.load.once('complete', () => this.load.off('loaderror', error))
      queue(this, levelAssets)
    }
    create(save: Save) {
      const life = new Scope()
      this.events.once('shutdown', () => life.close())
      life.own(() => {
        this.anims.resumeAll()
        for (const a of levelAssets) {
          if (a.type === 'tilemap') this.cache.tilemap.remove(a.key)
          else if (this.textures.exists(a.key)) this.textures.remove(a.key)
        }
      })
      try {
        if (this.failed) throw Error('Asset unavailable')
        const data = tileSchema.parse(this.cache.tilemap.get(coast.id).data)
        const map = this.make.tilemap({ key: coast.id })
        const tiles = map.addTilesetImage(data.tilesets[0].name, 'tiles')!
        const layer = map.createLayer('Ground', tiles)!
        layer.setCollision([1, 2])
        const terrain = surfaces(data.layers.find((l) => l.name === 'Ground')!.data, data.width)
        const w = (this.world = new World(save, terrain, map.widthInPixels, prefs.difficulty))
        const view = (this.view = new View(this, w, prefs))
        life.own(
          w.events.on((e) => {
            view.event(e)
            ui.event(e)
          }),
        )
        if (import.meta.env.DEV) {
          const info = (this.information = document.createElement('pre'))
          info.hidden = true
          info.style.cssText =
            'position:fixed;bottom:0;left:0;background:black;color:white;pointer-events:none'
          document.body.append(info)
          const debug = (e: KeyboardEvent) => {
            switch (e.code) {
              case 'Backquote':
                info.hidden = !info.hidden
                view.debug = !info.hidden
                view.showCollisions(terrain, !info.hidden)
                break
              case 'Digit1':
                w.god = !w.god
                break
              case 'Digit2':
                w.hero.x += 140
                break
              case 'Digit3':
                w.foes.push(spawn('bat', w.hero.x + 60, 133, 1))
                break
              case 'Digit4':
                this.speed = this.speed === 1 ? 0.4 : 1
                break
              case 'Digit5':
                this.scene.restart(structuredClone(ui.save))
                break
              case 'Digit6':
                w.hero.double = !w.hero.double
                break
            }
          }
          window.addEventListener('keydown', debug)
          life.own(
            () => window.removeEventListener('keydown', debug),
            () => info.remove(),
            w.events.on((e) => {
              if (!info.hidden) console.debug(e)
            }),
          )
        }
        phase.go('running')
        ui.begin(w)
      } catch (e) {
        console.error(e)
        phase.go('error')
        ui.failed()
      }
    }
    update(_time: number, ms: number) {
      const input = ui.input
      input.poll()
      ui.sound.tick()
      if (phase.state !== 'running' || ui.flow.state !== 'play') {
        this.anims.pauseAll()
        return
      }
      this.anims.resumeAll()
      if (input.pressed.has('pause')) {
        ui.pause()
        return
      }
      if (input.pressed.has('bag')) {
        ui.inventory()
        return
      }
      const dt = boundedDelta(ms) * this.speed
      this.accumulator += dt
      while (this.accumulator >= rules.step && ui.flow.state === 'play') {
        this.world.tick(input)
        this.accumulator -= rules.step
      }
      this.view.render(dt)
      ui.update()
      if (import.meta.env.DEV && this.information && !this.information.hidden) {
        const w = this.world,
          perf = performance as Performance & { memory?: { usedJSHeapSize: number } }
        this.information.textContent = [
          this.game.loop.actualFps.toFixed(1) + ' fps',
          ms.toFixed(1) + ' ms',
          w.foes.length + w.objects.length + 1 + ' entities',
          perf.memory?.usedJSHeapSize,
          phase.state,
          w.hero.mode.state,
          w.hero.x.toFixed(),
          w.foes.map((f) => f.mode.state),
          w.god ? 'god' : '',
        ].join(' | ')
      }
    }
  }
  const c = rules.camera
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-container',
    width: c.width,
    height: c.height,
    backgroundColor: '#19172c',
    pixelArt: c.pixel,
    roundPixels: c.pixel,
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false },
    scale: {
      mode: c.fit ? Phaser.Scale.FIT : Phaser.Scale.ENVELOP,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [Boot, Preload, Menu, Game],
  })
  game.events.once('destroy', () => scope.close())
}
