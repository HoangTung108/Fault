import { it, expect } from 'vitest'
import { PushBoard, overhead, aim, tapTarget } from '../src/game/modes'
it('pushes, solves, rejects row wrapping and undoes', () => {
  const board = new PushBoard(3, 2, 0, new Set(), new Set([1]), new Set([2]))
  expect(board.step(1, 0)).toBe(true)
  expect(board.solved).toBe(true)
  expect(board.step(1, 0)).toBe(false)
  board.undo()
  expect(board.solved).toBe(false)
  expect(board.step(-1, 0)).toBe(false)
})
it('maps pointer cells, normalized aim and collision sliding', () => {
  const p = { x: 0, y: 0 }
  overhead(p, { x: 1, y: 1 }, 10, 1, (x) => x === 0)
  expect(p.x).toBe(0)
  expect(p.y).toBeCloseTo(7.071)
  expect(aim(p, { x: 0, y: 100 }, 10).vy).toBe(10)
  expect(tapTarget(33, 17, 4, 2, 16)).toBe(6)
})
