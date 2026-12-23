import { Bus, Pool, clamp } from '../core/primitives'
import type { Input } from '../core/input'
import type { Save } from '../core/save'
import { Bag } from './bag'
import { player, spawn, think, move, type Damage, type Foe } from './actors'
import { rules as r, coast, type Level } from './data'
import { aim } from './modes'
import { Quest } from './quest'
type Signal =
  | 'strike'
  | 'jump'
  | 'spark'
  | 'tea'
  | 'hurt'
  | 'flag'
  | 'locked'
  | 'lever'
  | 'secret'
  | 'dialogue'
  | 'won'
  | 'dead'
  | 'save'
  | 'shot'
  | 'key'
export interface Notice {
  kind: Signal
  x: number
  y: number
  value?: number
}
export type Surface = { x: number; y: number; width: number; height: number; oneWay: boolean }
export function surfaces(data: number[], width: number) {
  const result: Surface[] = []
  data.forEach((id, i) => {
    if (id)
      result.push({
        x: (i % width) * 16,
        y: Math.floor(i / width) * 16,
        width: 16,
        height: 16,
        oneWay: id === 3,
      })
  })
  return result
}
export class World {
  events = new Bus<Notice>()
  shots = new Pool(r.limits.shots, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    hostile: false,
  }))
  objects
  foes
  hero
  bag
  quest
  clock = 0
  freeze = 0
  god = false
  prompt: 'talk' | 'lever' | 'door' | '' = ''
  private scale
  private floor
  constructor(
    public save: Save,
    tiles: Surface[],
    public width: number,
    difficulty = 1,
    public level: Level = coast,
  ) {
    this.scale = r.difficulty[difficulty]
    this.objects = level.objects.map((o, id) => ({
      ...o,
      id,
      base: o.x,
      gone: save.removed.includes(id),
    }))
    const start = this.objects[save.checkpoint] ?? level.spawn
    this.hero = player(start.x, start.y, save.hp)
    this.bag = new Bag(save.cells)
    this.quest = new Quest(save.quest, this.bag)
    this.foes = level.foes.map((o) => spawn(o.type, o.x, o.y, this.scale))
    this.floor = tiles
  }
  snapshot() {
    const s = this.save
    s.hp = Math.max(1, this.hero.health.hp)
    s.quest = this.quest.state
    s.removed = this.objects.filter((o) => o.gone).map((o) => o.id)
    return structuredClone(s)
  }
  signal(kind: Signal, x = this.hero.x, y = this.hero.y, value?: number) {
    this.events.emit({ kind, x, y, value })
  }
  hurt(d: Damage) {
    const p = this.hero
    if (this.god || p.dash > 0) return
    const n = p.health.hit(d)
    if (!n) return
    p.hurt = 0.19
    p.vx = d.direction * r.knock
    p.vy = -r.knock
    p.ground = false
    this.signal('hurt', p.x, p.y, n)
    if (!p.health.hp) {
      p.mode.go('dead')
      this.signal('dead')
    }
  }
  hit(f: Foe, power: number, dir: number, fire = false) {
    const crit = Math.random() < r.crit
    const n = f.health.hit(
      { power, team: 'player', direction: dir, kind: fire ? 'fire' : 'impact' },
      crit,
    )
    if (!n) return
    f.mode.go(!f.health.hp ? 'dead' : crit || this.hero.combo === 3 ? 'stunned' : 'hurt')
    f.x = clamp(f.x + dir * 9, 10, this.width - 10)
    f.timer = f.mode.state === 'stunned' ? r.stun * 2 : r.stun
    if (!f.health.hp) this.save.score += r.points.enemy
    this.freeze = r.hitStop
    this.signal('strike', f.x, f.y, n)
  }
  shoot(x: number, y: number, vx: number, vy: number, hostile: boolean) {
    const shot = this.shots.take()
    if (shot) {
      Object.assign(shot, { x, y, vx, vy, hostile, life: 2.5 })
      this.signal('shot', x, y)
    }
  }
  private blocked(x: number, y: number) {
    return (
      this.objects.some(
        (o) =>
          !o.gone &&
          (o.type === 'crate' || o.type === 'door') &&
          Math.abs(o.x - x) < 11 &&
          y < o.y &&
          y > o.y - (o.type === 'door' ? 60 : 25),
      ) ||
      this.floor.some(
        (t) => !t.oneWay && x >= t.x && x < t.x + t.width && y >= t.y && y < t.y + t.height,
      )
    )
  }
  private combat(input: Input, dt: number) {
    const p = this.hero,
      { blade, bolt } = r.weapons
    if (p.hurt <= 0 && p.attack <= 0) {
      if (input.down('attack') || input.pressed.has('attack')) {
        p.combo = p.chain <= 0 ? 1 : (p.combo % 3) + 1
        p.chain = r.comboWindow
        p.attack = blade.cooldown
        p.mode.go('strike')
        this.signal('strike')
        const reach = (x: number, y: number) =>
          Math.abs(p.y - y) < 29 && (x - p.x) * p.dir >= -7 && (x - p.x) * p.dir <= blade.range
        for (const f of this.foes)
          if (reach(f.x, f.y)) this.hit(f, blade.power + Number(p.combo === 3), p.dir)
        for (const o of this.objects) if (o.type === 'crate' && reach(o.x, o.y)) o.gone = true
      } else if ((input.down('shoot') || input.pressed.has('shoot')) && p.energy >= bolt.cost) {
        p.attack = bolt.cooldown
        p.energy -= bolt.cost
        this.shoot(p.x, p.y - 11, p.dir * bolt.speed, 0, false)
      }
    }
    for (const b of this.shots.all) {
      if (!b.active) continue
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.life -= dt
      if (b.life <= 0 || this.blocked(b.x, b.y)) {
        b.active = false
        continue
      }
      if (b.hostile) {
        if (Math.abs(b.x - p.x) < p.w + 3 && Math.abs(b.y - p.y + 11) < 13) {
          this.hurt({ team: 'hostile', power: 1, direction: Math.sign(b.vx), kind: 'fire' })
          b.active = false
        }
      } else
        for (const f of this.foes)
          if (f.health.hp && Math.abs(b.x - f.x) < 13 && Math.abs(b.y - f.y + 10) < 13) {
            this.hit(f, bolt.power, Math.sign(b.vx), true)
            b.active = false
            break
          }
    }
  }
  private physics(dt: number) {
    const p = this.hero,
      old = p.y
    p.x = clamp(p.x + p.vx * dt, p.w, this.width - p.w)
    p.y += p.vy * dt
    p.ground = false
    const land = (y: number) => {
      if (old <= y && p.y >= y && p.vy >= 0) {
        p.y = y
        p.vy = 0
        p.ground = true
      }
    }
    for (const t of this.floor) {
      if (p.x + p.w <= t.x || p.x - p.w >= t.x + t.width) continue
      land(t.y)
      if (t.oneWay || p.y <= t.y || p.y - p.h >= t.y + t.height) continue
      if (old - p.h >= t.y + t.height) {
        p.y = t.y + t.height + p.h
        p.vy = 0
      } else p.x = p.x < t.x + t.width / 2 ? t.x - p.w : t.x + t.width + p.w
    }
    for (const o of this.objects) {
      if (o.gone) continue
      if (o.type === 'lift') {
        const prev = o.x
        o.x = o.base + Math.sin(this.clock * 1.8) * 48
        if (Math.abs(p.x - prev) < 27) {
          land(o.y)
          if (p.y === o.y) p.x += o.x - prev
        }
      }
      if (o.type === 'crate' || o.type === 'door') {
        const y = o.y - (o.type === 'door' ? 68 : 22)
        if (Math.abs(p.x - o.x) < 18) {
          if (o.type === 'crate') land(y)
          if (p.y > y || o.type === 'door') p.x = o.x + (p.x < o.x ? -18 : 18)
        }
      }
    }
    if (p.y > 300) {
      p.health.hp = 0
      p.mode.go('dead')
      this.signal('dead')
    }
  }
  private interact(input: Input) {
    const p = this.hero
    this.prompt = ''
    for (const o of this.objects) {
      if (o.gone || Math.abs(o.x - p.x) > 26 || Math.abs(o.y - p.y) > 29) continue
      const use = input.pressed.has('talk')
      switch (o.type) {
        case 'spark':
        case 'tea':
          if (this.bag.add(o.type)) {
            o.gone = true
            if (o.type === 'spark') this.save.score += r.points.spark
            this.quest.check()
            this.signal(o.type)
            this.signal('save')
          }
          break
        case 'spikes':
          if (p.y > o.y - 8) this.hurt({ team: 'world', kind: 'spike', power: 1, direction: 1 })
          break
        case 'flag':
          if (this.save.checkpoint !== o.id) {
            this.save.checkpoint = o.id
            p.health.hp = r.hp
            this.signal('flag')
            this.signal('save')
          }
          break
        case 'wave':
          o.gone = true
          this.foes.push(spawn('crab', o.x + 82, o.y, this.scale))
          break
        case 'secret':
          o.gone = true
          this.save.score += r.points.spark
          this.signal('secret')
          break
        case 'sage':
          this.prompt = 'talk'
          if (use) this.signal('dialogue')
          break
        case 'lever':
          this.prompt = 'lever'
          if (use) {
            o.gone = true
            this.signal('lever')
            this.signal('save')
          }
          break
        case 'door':
          this.prompt = 'door'
          if (use) {
            if (this.bag.count('key') && !this.objects.some((v) => v.type === 'lever' && !v.gone)) {
              o.gone = true
              this.signal('key')
            } else this.signal('locked')
          }
          break
        case 'portal':
          if (!this.objects.some((v) => v.type === 'door' && !v.gone)) {
            o.gone = true
            this.save.score += r.points.exit
            this.save.best = Math.max(this.save.best, this.save.score)
            this.save.won = true
            this.signal('won')
          }
          break
      }
    }
  }
  tick(input: Input, dt = r.step) {
    if (this.save.won || !this.hero.health.hp) return
    if (this.freeze > 0) {
      this.freeze -= dt
      return
    }
    const p = this.hero
    this.clock += dt
    p.health.immune -= dt
    const before = p.vy
    move(p, input, dt)
    if (before > p.vy && p.vy < -200) this.signal('jump')
    this.physics(dt)
    this.combat(input, dt)
    for (const f of this.foes) {
      if (!f.health.hp || Math.abs(f.x - p.x) > r.limits.sleep) continue
      let clear = true
      const dx = p.x - f.x,
        dy = p.y - f.y
      for (let d = 0; d < Math.abs(dx); d += 8)
        if (this.blocked(f.x + d * Math.sign(dx), f.y - 10 + (dy * d) / Math.abs(dx))) {
          clear = false
          break
        }
      const prev = f.x
      if (think(f, p, dt, clear)) {
        if (f.type === 'mage') {
          const { vx, vy } = aim(f, p, r.enemyShot)
          this.shoot(f.x, f.y - 11, vx, vy, true)
        } else
          this.hurt({ kind: 'impact', power: f.spec.damage, direction: f.dir, team: 'hostile' })
      }
      if (f.type !== 'bat' && (this.blocked(f.x, f.y - 8) || !this.blocked(f.x, f.y + 2))) {
        f.x = prev
        f.dir *= -1
      }
    }
    if (p.health.hp) this.interact(input)
    input.end()
  }
}
