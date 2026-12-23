import { Machine, clamp } from '../engine/primitives'
export interface Controls {
  readonly pressed: ReadonlySet<string>
  down(action: 'left' | 'right' | 'run' | 'jump'): boolean
}
import { rules as r, enemies, type Enemy } from './tuning'
export type Team = 'player' | 'hostile' | 'world'
export interface Damage {
  team: Team
  power: number
  kind: 'impact' | 'fire' | 'spike'
  direction: number
}
export class Health {
  immune = 0
  constructor(
    public hp: number,
    readonly team: Team,
  ) {}
  hit(d: Damage, crit = false) {
    if (
      !Number.isFinite(d.power) ||
      d.power <= 0 ||
      this.team === d.team ||
      this.immune > 0 ||
      !this.hp
    )
      return 0
    const n = Math.min(this.hp, d.power * (crit ? 2 : 1))
    this.hp -= n
    this.immune = this.team === 'player' ? r.iframes : 0.15
    return n
  }
}
export type Motion = 'idle' | 'walk' | 'rise' | 'fall' | 'dash' | 'strike' | 'hurt' | 'dead'
export function player(x: number, y: number, hp: number) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    dir: 1,
    h: 21,
    w: 8,
    ground: true,
    energy: r.energy,
    health: new Health(hp, 'player'),
    mode: new Machine<Motion>('idle'),
    coyote: r.coyote,
    buffer: 0,
    double: r.double,
    extra: r.double,
    dash: 0,
    delay: 0,
    hurt: 0,
    attack: 0,
    combo: 0,
    chain: 0,
  }
}
export type Hero = ReturnType<typeof player>
export function move(p: Hero, input: Controls, dt: number) {
  p.coyote = p.ground ? r.coyote : p.coyote - dt
  p.buffer = input.pressed.has('jump') ? r.buffer : p.buffer - dt
  if (p.ground) p.extra = p.double
  p.dash -= dt
  p.delay -= dt
  p.hurt -= dt
  p.attack -= dt
  p.chain -= dt
  p.energy = Math.min(r.energy, p.energy + r.regen * dt)
  const axis = Number(input.down('right')) - Number(input.down('left'))
  if (p.hurt > 0) {
    p.mode.go('hurt')
    p.vy += r.gravity * dt
    return
  }
  if (axis && p.dash <= 0) p.dir = axis
  if (input.pressed.has('dash') && p.delay <= 0 && p.energy >= r.dash.cost) {
    p.energy -= r.dash.cost
    p.dash = r.dash.duration
    p.delay = r.dash.cooldown
  }
  if (p.dash > 0) {
    p.vx = p.dir * r.dash.speed
    p.vy = 0
    p.mode.go('dash')
    return
  }
  const step = (axis ? r.accel : r.friction) * dt
  p.vx += clamp(axis * (input.down('run') ? r.run : r.walk) - p.vx, -step, step)
  if (
    p.buffer > 0 &&
    (p.coyote > 0 || (p.extra && p.vy >= -r.jump * 0.8 && input.pressed.has('jump')))
  ) {
    if (p.coyote <= 0) p.extra = false
    p.vy = -r.jump
    p.buffer = p.coyote = 0
    p.ground = false
  }
  if (!input.down('jump') && p.vy < 0) p.vy *= r.cut
  p.vy += r.gravity * dt
  p.mode.go(
    p.attack > 0.12 ? 'strike' : !p.ground ? (p.vy < 0 ? 'rise' : 'fall') : axis ? 'walk' : 'idle',
  )
}
export type AI =
  'idle' | 'patrol' | 'alert' | 'chase' | 'attack' | 'retreat' | 'hurt' | 'stunned' | 'dead'
export function spawn(type: Enemy, x: number, y: number, scale: number) {
  const spec = enemies[type]
  return {
    type,
    x,
    y,
    home: x,
    alt: y,
    spec,
    dir: -1,
    timer: 0,
    cool: 0,
    mode: new Machine<AI>('idle'),
    health: new Health(Math.ceil(spec.hp * scale), 'hostile'),
  }
}
export type Foe = ReturnType<typeof spawn>
const strategy: Record<Enemy, (f: Foe, distance: number) => AI> = {
  melee: (f, d) => (d < f.spec.reach ? 'attack' : 'chase'),
  flying: (f, d) => (d < f.spec.reach ? 'attack' : 'chase'),
  ranged: (f, d) => (d < 62 ? 'retreat' : d < f.spec.reach ? 'attack' : 'chase'),
}
export function think(f: Foe, p: Hero, dt: number, visible: boolean) {
  f.cool -= dt
  f.health.immune -= dt
  f.timer -= dt
  if (f.timer > 0) return
  const dx = p.x - f.x,
    dy = p.y - f.y,
    d = Math.hypot(dx, dy),
    s = f.spec
  if (d > s.aggro || !visible) {
    f.mode.go('patrol')
    if (Math.abs(f.x - f.home) > 45) f.dir = Math.sign(f.home - f.x)
    f.x += f.dir * s.speed * dt * 0.45
    return
  }
  if (['idle', 'patrol'].includes(f.mode.state)) {
    f.mode.go('alert')
    f.timer = 0.28
    return
  }
  f.dir = Math.sign(dx) || 1
  f.mode.go(strategy[f.type](f, d))
  if (f.mode.state === 'attack') {
    if (f.cool <= 0) {
      f.cool = s.cooldown
      return true
    }
    return
  }
  f.x += f.dir * s.speed * dt * (f.mode.state === 'retreat' ? -1 : 1)
  if (f.type === 'flying') f.y += clamp(dy, -s.speed, s.speed) * dt
}
