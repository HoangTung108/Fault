import { Vector2 } from './math2d'

export interface Time {
  readonly deltaTime: number
  readonly fixedDeltaTime: number
  readonly frameCount: number
  readonly fixedTime: number
}

export class Transform {
  localPosition = new Vector2()
  localRotation = 0
  private scale = 1
  private ancestor: Transform | null = null
  get parent() {
    return this.ancestor
  }
  get localScale() {
    return this.scale
  }
  set localScale(value: number) {
    if (!Number.isFinite(value) || value <= 0) throw RangeError('Expected positive uniform scale')
    this.scale = value
  }
  get worldScale(): number {
    return (this.parent?.worldScale ?? 1) * this.scale
  }
  get rotation(): number {
    return (this.parent?.rotation ?? 0) + this.localRotation
  }
  set rotation(value: number) {
    this.localRotation = value - (this.parent?.rotation ?? 0)
  }
  get position(): Vector2 {
    return this.parent ? this.parent.transformPoint(this.localPosition) : this.localPosition
  }
  set position(value: Vector2) {
    this.localPosition = this.parent ? this.parent.inverseTransformPoint(value) : value
  }
  transformPoint(local: Vector2): Vector2 {
    return local.scale(this.worldScale).rotate(this.rotation).add(this.position)
  }
  inverseTransformPoint(world: Vector2) {
    return world
      .sub(this.position)
      .rotate(-this.rotation)
      .scale(1 / this.worldScale)
  }
  setParent(parent: Transform | null, worldPositionStays = true) {
    for (let node = parent; node; node = node.parent)
      if (node === this) throw Error('Cyclic transform')
    const position = this.position,
      rotation = this.rotation,
      scale = this.worldScale
    this.ancestor = parent
    if (worldPositionStays) {
      this.position = position
      this.rotation = rotation
      this.localScale = scale / (parent?.worldScale ?? 1)
    }
  }
  translate(delta: Vector2) {
    this.position = this.position.add(delta)
  }
}

const attach = Symbol(),
  sync = Symbol(),
  release = Symbol(),
  run = Symbol()
type Phase = 'fixedUpdate' | 'update' | 'lateUpdate'
export abstract class Component {
  private owner?: GameObject
  private on = true
  private live = false
  private started = false
  get gameObject() {
    if (!this.owner) throw Error('Component is detached')
    return this.owner
  }
  get transform() {
    return this.gameObject.transform
  }
  get enabled() {
    return this.on
  }
  set enabled(value: boolean) {
    this.on = value
    this[sync]()
  }
  get isActiveAndEnabled() {
    return this.live
  }
  awake?(): void
  onEnable?(): void
  start?(): void
  fixedUpdate?(time: Time): void
  update?(time: Time): void
  lateUpdate?(time: Time): void
  onDisable?(): void
  onDestroy?(): void
  [attach](owner: GameObject) {
    this.owner = owner
    this.awake?.()
    this[sync]()
  }
  [sync]() {
    const active = this.on && !!this.owner?.activeSelf
    if (active === this.live) return
    this.live = active
    if (active) this.onEnable?.()
    else this.onDisable?.()
  }
  [run](phase: Phase, time: Time) {
    if (!this.live) return
    if (!this.started) {
      this.started = true
      this.start?.()
    }
    if (this.live) this[phase]?.(time)
  }
  [release]() {
    try {
      this[sync]()
    } finally {
      try {
        this.onDestroy?.()
      } finally {
        this.owner = undefined
      }
    }
  }
}

export class GameObject {
  readonly transform = new Transform()
  private parts: Component[] = []
  private active = true
  private dead = false
  constructor(
    public name: string,
    public tag = 'Untagged',
  ) {}
  get activeSelf() {
    return this.active && !this.dead
  }
  get destroyed() {
    return this.dead
  }
  setActive(value: boolean) {
    if (this.dead || value === this.active) return
    this.active = value
    for (const item of this.parts) item[sync]()
  }
  addComponent<T extends Component, A extends unknown[]>(
    ctor: new (...args: A) => T,
    ...args: A
  ): T {
    if (this.dead) throw Error('Object destroyed')
    const item = new ctor(...args)
    this.parts.push(item)
    try {
      item[attach](this)
    } catch (error) {
      this.destroy()
      throw error
    }
    return item
  }
  getComponent<T extends Component>(ctor: abstract new (...args: never[]) => T): T | undefined {
    return this.parts.find((item): item is T => item instanceof ctor)
  }
  [run](phase: Phase, time: Time) {
    if (!this.activeSelf) return
    this.parts.forEach((item) => item[run](phase, time))
  }
  destroy() {
    if (this.dead) return
    this.dead = true
    const errors: unknown[] = []
    for (const item of this.parts.splice(0).reverse()) {
      try {
        item[release]()
      } catch (error) {
        errors.push(error)
      }
    }
    this.transform.setParent(null)
    if (errors.length) throw new AggregateError(errors, 'Component cleanup failed')
  }
}
export function runComponents(objects: readonly GameObject[], phase: Phase, time: Time) {
  objects.forEach((obj) => obj[run](phase, time))
}
