import { Bus, Scope } from './primitives'

export type Status = 'idle' | 'running' | 'paused' | 'disposed'
export interface Context<S, E> {
  readonly state: S
  readonly events: Bus<E>
  readonly scope: Scope
}
export interface Step<S, C, E> extends Context<S, E> {
  readonly commands: readonly C[]
  readonly dt: number
  readonly tick: number
}
export interface GameModule<S, C, E> {
  readonly id: string
  readonly requires?: readonly string[]
  setup?(ctx: Context<S, E>): void
  pause?(ctx: Context<S, E>): void
  resume?(ctx: Context<S, E>): void
  input?(step: Step<S, C, E>): void
  simulate?(step: Step<S, C, E>): void
  resolve?(step: Step<S, C, E>): void
  present?(state: Readonly<S>, alpha: number, seconds: number): void
}
export interface GameConfig<S, C, E> {
  create: () => S
  modules: readonly GameModule<S, C, E>[]
  hz?: number
  maxSteps?: number
}
function order<T extends { id: string; requires?: readonly string[] }>(modules: readonly T[]) {
  const pending = new Map(modules.map((m) => [m.id, m]))
  if (pending.size !== modules.length) throw Error('Duplicate module id')
  const sorted: T[] = []
  const visiting = new Set<string>()
  function visit(id: string) {
    if (visiting.has(id)) throw Error('Cyclic dependency: ' + id)
    const module = pending.get(id)
    if (!module) {
      if (sorted.some((m) => m.id === id)) return
      throw Error('Missing module: ' + id)
    }
    visiting.add(id)
    module.requires?.forEach(visit)
    visiting.delete(id)
    pending.delete(id)
    sorted.push(module)
  }
  modules.forEach((m) => visit(m.id))
  return sorted
}
/** Fixed simulation steps share one command batch. Commands emitted during a step run on the next one. */
export class Runtime<S, C, E> {
  private statusValue: Status = 'idle'
  private session?: Context<S, E>
  private queued: C[] = []
  private elapsed = 0
  private tick = 0
  private readonly modules: GameModule<S, C, E>[]
  private readonly dt: number
  private readonly limit: number
  constructor(private readonly config: GameConfig<S, C, E>) {
    this.modules = order(config.modules)
    this.dt = 1 / (config.hz ?? 60)
    this.limit = config.maxSteps ?? 6
    if (
      !Number.isFinite(this.dt) ||
      this.dt <= 0 ||
      !Number.isSafeInteger(this.limit) ||
      this.limit < 1
    )
      throw RangeError('Invalid step configuration')
  }
  get status() {
    return this.statusValue
  }
  get state(): Readonly<S> {
    if (!this.session) throw Error('No active session')
    return this.session.state
  }
  start() {
    if (this.statusValue !== 'idle') throw Error('Cannot start from ' + this.statusValue)
    const ctx = { state: this.config.create(), events: new Bus<E>(), scope: new Scope() }
    try {
      for (const m of this.modules) m.setup?.(ctx)
    } catch (e) {
      ctx.scope.close()
      throw e
    }
    this.session = ctx
    this.statusValue = 'running'
    this.tick = 0
  }
  dispatch(command: C) {
    if (this.statusValue !== 'running') return false
    this.queued.push(command)
    return true
  }
  pause() {
    if (this.statusValue === 'running') {
      this.statusValue = 'paused'
      this.clear()
      for (const m of this.modules) m.pause?.(this.session!)
    }
  }
  resume() {
    if (this.statusValue === 'paused') {
      this.statusValue = 'running'
      for (const m of this.modules) m.resume?.(this.session!)
    }
  }
  private clear() {
    this.queued = []
    this.elapsed = 0
  }
  stop() {
    if (!this.session) return
    const scope = this.session.scope
    this.session = undefined
    this.statusValue = 'idle'
    this.clear()
    scope.close()
  }
  restart() {
    this.stop()
    this.start()
  }
  dispose() {
    try {
      this.stop()
    } finally {
      this.statusValue = 'disposed'
    }
  }
  frame(seconds: number) {
    const ctx = this.session
    if (!ctx || this.statusValue !== 'running') return
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid frame duration')
    this.elapsed = Math.min(this.elapsed + seconds, this.dt * this.limit)
    while (this.elapsed + Number.EPSILON >= this.dt) {
      const step = { ...ctx, dt: this.dt, tick: this.tick++, commands: this.queued }
      this.queued = []
      this.elapsed = Math.max(0, this.elapsed - this.dt)
      for (const phase of ['input', 'simulate', 'resolve'] as const) {
        for (const m of this.modules) {
          m[phase]?.(step)
          if (ctx !== this.session || this.statusValue !== 'running') return
        }
      }
    }
    for (const m of this.modules) m.present?.(ctx.state, this.elapsed / this.dt, seconds)
  }
}
