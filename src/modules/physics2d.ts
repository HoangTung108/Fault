import { Bus, clamp } from '../engine/primitives'
import { Vector2 } from './math2d'
import { Component, type GameObject } from './objects'

export class Rigidbody2D extends Component {
  linearVelocity = new Vector2()
  gravityScale = 1
  isKinematic = false
  restitution = 0
  private force = new Vector2()
  constructor(readonly mass = 1) {
    super()
    if (!Number.isFinite(mass) || mass <= 0) throw RangeError('Invalid mass')
  }
  addForce(force: Vector2, mode: 'force' | 'impulse' = 'force') {
    if (this.isKinematic) return
    if (mode === 'impulse')
      this.linearVelocity = this.linearVelocity.add(force.scale(1 / this.mass))
    else this.force = this.force.add(force)
  }
  integrate(gravity: Vector2, dt: number) {
    const acceleration = gravity.scale(this.gravityScale).add(this.force.scale(1 / this.mass))
    this.force = new Vector2()
    if (this.isKinematic) return
    this.linearVelocity = this.linearVelocity.add(acceleration.scale(dt))
    this.transform.translate(this.linearVelocity.scale(dt))
  }
}
export class BoxCollider2D extends Component {
  offset = new Vector2()
  isTrigger = false
  constructor(readonly size: Vector2) {
    super()
    if (!Number.isFinite(size.x + size.y) || size.x <= 0 || size.y <= 0)
      throw RangeError('Invalid collider size')
  }
  get center() {
    return this.transform.transformPoint(this.offset)
  }
  get halfSize() {
    return this.size.scale(this.transform.worldScale / 2)
  }
  contains(point: Vector2) {
    const d = point.sub(this.center),
      h = this.halfSize
    return Math.abs(d.x) <= h.x && Math.abs(d.y) <= h.y
  }
}
export interface RaycastHit2D {
  collider: BoxCollider2D
  point: Vector2
  distance: number
}
export interface Contact2D {
  a: BoxCollider2D
  b: BoxCollider2D
  phase: 'enter' | 'stay' | 'exit'
  trigger: boolean
}
function dynamic(c: BoxCollider2D) {
  const b = c.gameObject.getComponent(Rigidbody2D)
  return b?.isActiveAndEnabled && !b.isKinematic ? b : undefined
}
function resolve(a: BoxCollider2D, b: BoxCollider2D) {
  const delta = b.center.sub(a.center),
    extent = a.halfSize.add(b.halfSize)
  const dx = extent.x - Math.abs(delta.x),
    dy = extent.y - Math.abs(delta.y)
  if (dx < 0 || dy < 0) return false
  if (a.isTrigger || b.isTrigger) return true
  const first = dynamic(a),
    second = dynamic(b)
  const wa = first ? 1 / first.mass : 0,
    wb = second ? 1 / second.mass : 0
  if (!wa && !wb) return true
  // Distribute the separation and normal impulse by inverse mass.
  const normal =
    dx < dy ? new Vector2(Math.sign(delta.x) || 1, 0) : new Vector2(0, Math.sign(delta.y) || 1)
  const correction = normal.scale(Math.min(dx, dy) / (wa + wb))
  first?.transform.translate(correction.scale(-wa))
  second?.transform.translate(correction.scale(wb))
  const relative = (second?.linearVelocity ?? new Vector2()).sub(
    first?.linearVelocity ?? new Vector2(),
  )
  const speed = Vector2.dot(relative, normal)
  if (speed < 0) {
    const bounce = clamp(Math.max(first?.restitution ?? 0, second?.restitution ?? 0), 0, 1)
    const impulse = normal.scale((-(1 + bounce) * speed) / (wa + wb))
    if (first) first.linearVelocity = first.linearVelocity.sub(impulse.scale(wa))
    if (second) second.linearVelocity = second.linearVelocity.add(impulse.scale(wb))
  }
  return true
}
export class Physics2D {
  gravity = new Vector2(0, 720)
  readonly contacts = new Bus<Contact2D>()
  private pairs = new Map<BoxCollider2D, Set<BoxCollider2D>>()
  constructor(private readonly objects: readonly GameObject[]) {}
  private *boxes() {
    for (const obj of this.objects) {
      const box = obj.getComponent(BoxCollider2D)
      if (box?.isActiveAndEnabled) yield box
    }
  }
  overlapPoint(point: Vector2) {
    for (const box of this.boxes()) if (box.contains(point)) return box
    return undefined
  }
  raycast(origin: Vector2, direction: Vector2, distance = Infinity): RaycastHit2D | undefined {
    if (!direction.magnitude || distance < 0 || Number.isNaN(distance)) return
    const dir = direction.normalized
    let hit: RaycastHit2D | undefined
    for (const collider of this.boxes()) {
      const p = origin.sub(collider.center),
        h = collider.halfSize
      let near = 0,
        far = hit?.distance ?? distance
      for (const axis of ['x', 'y'] as const) {
        if (!dir[axis]) {
          if (Math.abs(p[axis]) > h[axis]) far = -1
          continue
        }
        const start = (-h[axis] - p[axis]) / dir[axis],
          end = (h[axis] - p[axis]) / dir[axis]
        near = Math.max(near, Math.min(start, end))
        far = Math.min(far, Math.max(start, end))
      }
      if (near <= far && (!hit || near < hit.distance))
        hit = { collider, distance: near, point: origin.add(dir.scale(near)) }
    }
    return hit
  }
  simulate(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) throw RangeError('Invalid physics step')
    for (const obj of this.objects) {
      const body = obj.getComponent(Rigidbody2D)
      if (body?.isActiveAndEnabled) body.integrate(this.gravity, dt)
    }
    const boxes = Array.from(this.boxes()),
      next = new Map<BoxCollider2D, Set<BoxCollider2D>>()
    const events: Contact2D[] = []
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i],
          b = boxes[j]
        if (!resolve(a, b)) continue
        if (!next.has(a)) next.set(a, new Set())
        next.get(a)!.add(b)
        events.push({
          a,
          b,
          phase: this.pairs.get(a)?.has(b) ? 'stay' : 'enter',
          trigger: a.isTrigger || b.isTrigger,
        })
      }
    for (const [a, list] of this.pairs)
      for (const b of list)
        if (!next.get(a)?.has(b) && a.isActiveAndEnabled && b.isActiveAndEnabled)
          events.push({ a, b, phase: 'exit', trigger: a.isTrigger || b.isTrigger })
    this.pairs = next
    for (const event of events)
      if (event.a.isActiveAndEnabled && event.b.isActiveAndEnabled) this.contacts.emit(event)
  }
}
