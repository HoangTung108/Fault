export class Machine<S extends string> {
  constructor(
    public state: S,
    private edges?: Partial<Record<S, readonly S[]>>,
  ) {}
  go(next: S) {
    if (this.state === next) return false
    if (this.edges && !this.edges[this.state]?.includes(next))
      throw Error(this.state + ' → ' + next)
    this.state = next
    return true
  }
}
export class Bus<E> {
  private listeners = new Set<(event: E) => void>()
  on(f: (e: E) => void) {
    this.listeners.add(f)
    return () => this.listeners.delete(f)
  }
  emit(e: E) {
    this.listeners.forEach((f) => f(e))
  }
  get size() {
    return this.listeners.size
  }
}
export class Pool<T extends { active: boolean }> {
  readonly all: T[]
  constructor(n: number, make: () => T) {
    this.all = Array.from({ length: n }, make)
  }
  take() {
    const v = this.all.find((o) => !o.active)
    if (v) v.active = true
    return v
  }
}
export class Scope {
  private cleanups: (() => unknown)[] = []
  own(...jobs: (() => unknown)[]) {
    this.cleanups.push(...jobs)
  }
  close() {
    const errors: unknown[] = []
    for (const cleanup of this.cleanups.splice(0).reverse()) {
      try {
        cleanup()
      } catch (e) {
        errors.push(e)
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Cleanup failed')
  }
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
