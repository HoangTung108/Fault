import { clamp } from '../engine/primitives'
import type { Point } from './modes'

export class Mathf {
  static clamp01(value: number) {
    return clamp(value, 0, 1)
  }
  static lerp(a: number, b: number, t: number) {
    return a + (b - a) * this.clamp01(t)
  }
  static moveTowards(a: number, b: number, maxDelta: number) {
    if (maxDelta < 0) throw RangeError('Negative step')
    return a + clamp(b - a, -maxDelta, maxDelta)
  }
}
export class Vector2 {
  constructor(
    readonly x = 0,
    readonly y = 0,
  ) {}
  get magnitude() {
    return Math.hypot(this.x, this.y)
  }
  get normalized(): Vector2 {
    const length = this.magnitude
    return length ? this.scale(1 / length) : new Vector2()
  }
  add(v: Point) {
    return new Vector2(this.x + v.x, this.y + v.y)
  }
  sub(v: Point) {
    return new Vector2(this.x - v.x, this.y - v.y)
  }
  scale(value: number) {
    return new Vector2(this.x * value, this.y * value)
  }
  rotate(degrees: number) {
    const r = (degrees * Math.PI) / 180,
      c = Math.cos(r),
      s = Math.sin(r)
    return new Vector2(this.x * c - this.y * s, this.x * s + this.y * c)
  }
  static dot(a: Point, b: Point) {
    return a.x * b.x + a.y * b.y
  }
  static distance(a: Point, b: Point) {
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  static lerp(a: Point, b: Point, t: number) {
    return new Vector2(Mathf.lerp(a.x, b.x, t), Mathf.lerp(a.y, b.y, t))
  }
}
