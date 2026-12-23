import { Bus } from '../engine/primitives'
export interface Stack<I extends string> {
  readonly id: I
  readonly count: number
}
export class Inventory<I extends string> {
  readonly changed = new Bus<void>()
  private cells: (Stack<I> | null)[]
  constructor(
    private limits: Readonly<Record<I, number>>,
    size: number,
  ) {
    if (
      !Number.isSafeInteger(size) ||
      size < 1 ||
      Object.values<number>(limits).some((n) => !Number.isSafeInteger(n) || n < 1)
    )
      throw RangeError('Invalid inventory')
    this.cells = Array(size).fill(null)
  }
  snapshot() {
    return structuredClone(this.cells)
  }
  restore(data: unknown) {
    if (!Array.isArray(data) || data.length !== this.cells.length)
      throw Error('Invalid inventory size')
    this.cells = data.map((value: unknown) => {
      if (value === null) return null
      if (
        typeof value !== 'object' ||
        !('id' in value) ||
        typeof value.id !== 'string' ||
        !Object.hasOwn(this.limits, value.id) ||
        !('count' in value) ||
        typeof value.count !== 'number' ||
        !Number.isSafeInteger(value.count) ||
        value.count < 1 ||
        value.count > this.limits[value.id as I]
      )
        throw Error('Invalid stack')
      return { id: value.id as I, count: value.count }
    })
    this.changed.emit()
  }
  count(id: I) {
    return this.cells.reduce((n, item) => n + (item?.id === id ? item.count : 0), 0)
  }
  add(id: I) {
    if (!Object.hasOwn(this.limits, id)) return false
    let i = this.cells.findIndex((c) => c?.id === id && c.count < this.limits[id])
    if (i < 0) i = this.cells.indexOf(null)
    if (i < 0) return false
    this.cells[i] = { id, count: (this.cells[i]?.count ?? 0) + 1 }
    this.changed.emit()
    return true
  }
  use(i: number, apply: (id: I) => boolean) {
    const item = this.cells[i]
    if (!item || !apply(item.id)) return false
    this.cells[i] = item.count === 1 ? null : { id: item.id, count: item.count - 1 }
    this.changed.emit()
    return true
  }
  remove(i: number) {
    return this.use(i, () => true)
  }
  move(i: number, j: number, split = false) {
    const s = this.cells[i]
    if (!s || !Number.isInteger(j) || j < 0 || j >= this.cells.length || i === j) return false
    if (split) {
      if (this.cells[j] || s.count < 2) return false
      const count = Math.floor(s.count / 2)
      this.cells[j] = { id: s.id, count }
      this.cells[i] = { id: s.id, count: s.count - count }
    } else [this.cells[i], this.cells[j]] = [this.cells[j], s]
    this.changed.emit()
    return true
  }
}
