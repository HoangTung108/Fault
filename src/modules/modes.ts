import { clamp } from '../engine/primitives'
/** Point movement for top-down maps. Resolve each axis independently to slide along walls. */
export type Point = { x: number; y: number }
export function overhead(
  position: Point,
  axis: Point,
  speed: number,
  seconds: number,
  open: (x: number, y: number) => boolean,
) {
  const distance = (speed * seconds) / Math.max(1, Math.hypot(axis.x, axis.y))
  const x = position.x + axis.x * distance,
    y = position.y + axis.y * distance
  if (open(x, position.y)) position.x = x
  if (open(position.x, y)) position.y = y
}
/** A successful push records only the cells changed, so undo costs constant space per turn. */
export class PushBoard {
  private history: { start: number; box: number; target: number }[] = []
  constructor(
    readonly width: number,
    readonly height: number,
    public actor: number,
    readonly walls: Set<number>,
    readonly boxes: Set<number>,
    readonly goals: Set<number>,
  ) {}
  private next(cell: number, dx: number, dy: number) {
    const x = (cell % this.width) + dx,
      y = Math.floor(cell / this.width) + dy
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return -1
    const target = y * this.width + x
    return this.walls.has(target) ? -1 : target
  }
  step(dx: number, dy: number) {
    if (!Number.isInteger(dx) || Math.abs(dx) + Math.abs(dy) !== 1) return false
    const cell = this.next(this.actor, dx, dy)
    if (cell < 0) return false
    const box = this.boxes.has(cell) ? cell : -1,
      target = box < 0 ? -1 : this.next(box, dx, dy)
    if (box >= 0) {
      if (target < 0 || this.boxes.has(target)) return false
      this.boxes.delete(box)
      this.boxes.add(target)
    }
    this.history.push({ start: this.actor, box, target })
    this.actor = cell
    return true
  }
  undo() {
    const last = this.history.pop()
    if (!last) return false
    this.actor = last.start
    if (last.box >= 0) {
      this.boxes.delete(last.target)
      this.boxes.add(last.box)
    }
    return true
  }
  get solved() {
    for (const goal of this.goals) if (!this.boxes.has(goal)) return false
    return this.goals.size > 0
  }
}
export function aim(from: Point, to: Point, speed: number) {
  const theta = Math.atan2(to.y - from.y, to.x - from.x)
  return { vx: Math.cos(theta) * speed, vy: Math.sin(theta) * speed }
}
export function tapTarget(x: number, y: number, columns: number, rows: number, cellSize: number) {
  return (
    clamp(Math.floor(y / cellSize), 0, rows - 1) * columns +
    clamp(Math.floor(x / cellSize), 0, columns - 1)
  )
}
