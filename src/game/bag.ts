import { z } from 'zod'
import { Bus } from '../core/primitives'
import { items, type Item } from './data'
export const slots = z
  .array(
    z
      .object({ id: z.enum(['tea', 'blade', 'key', 'spark']), n: z.int().positive() })
      .refine((s) => s.n <= items[s.id].max)
      .nullable(),
  )
  .length(8)
export class Bag {
  changed = new Bus<Item>()
  equipped: Item = 'blade'
  constructor(
    public cells: z.infer<typeof slots> = [
      { id: 'blade', n: 1 },
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
  ) {}
  count(id: Item) {
    return this.cells.reduce((n, s) => (s?.id === id ? n + s.n : n), 0)
  }
  add(id: Item) {
    const s = this.cells.find((c) => c?.id === id && c.n < items[id].max)
    if (s) s.n++
    else {
      const i = this.cells.indexOf(null)
      if (i < 0) return false
      this.cells[i] = { id, n: 1 }
    }
    this.changed.emit(id)
    return true
  }
  remove(i: number) {
    const s = this.cells[i]
    if (!s) return false
    if (!--s.n) this.cells[i] = null
    this.changed.emit(s.id)
    return true
  }
  move(i: number, j: number, split = false) {
    const s = this.cells[i]
    if (!s || !(j in this.cells)) return false
    if (split) {
      if (this.cells[j] || s.n < 2) return false
      const n = Math.floor(s.n / 2)
      s.n -= n
      this.cells[j] = { id: s.id, n }
    } else [this.cells[i], this.cells[j]] = [this.cells[j], s]
    this.changed.emit(s.id)
    return true
  }
  use(i: number, heal: () => boolean) {
    const s = this.cells[i]
    if (s?.id === 'blade') {
      this.equipped = s.id
      return true
    }
    return s?.id === 'tea' && heal() && this.remove(i)
  }
}
