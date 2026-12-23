import { it, expect, vi } from 'vitest'
import {
  Bus,
  Machine,
  Pool,
  Scope,
  defaults,
  initial,
  Input,
  mapKey,
  Health,
  move,
  player,
  spawn,
  think,
  rules,
} from '../src/api'
it('guards transitions', () => {
  const m = new Machine<'a' | 'b'>('a', { a: ['b'] })
  expect(m.go('b')).toBe(true)
  expect(() => m.go('a')).toThrow()
})
it('unsubscribes observers', () => {
  const b = new Bus<number>(),
    cb = vi.fn(),
    off = b.on(cb)
  b.emit(1)
  off()
  b.emit(2)
  expect(cb).toHaveBeenCalledExactlyOnceWith(1)
})
it('cleans scene resources on every restart', () => {
  const bus = new Bus<number>(),
    cb = vi.fn()
  for (let i = 0; i < 25; i++) {
    const life = new Scope()
    life.own(bus.on(cb))
    bus.emit(i)
    life.close()
    life.close()
    expect(bus.size).toBe(0)
  }
  expect(cb).toHaveBeenCalledTimes(25)
})
it('buffers overlapping action sources and resets contexts', () => {
  expect(mapKey('KeyZ', { ...defaults, jump: 'KeyZ' })).toBe('jump')
  const i = new Input(initial(), () => {})
  i.press('a', 'jump')
  i.press('b', 'jump')
  i.up('a')
  expect(i.down('jump')).toBe(true)
  i.up('b')
  expect(i.released.has('jump')).toBe(true)
  i.set('menu')
  expect(i.pressed.size).toBe(0)
})
it('caps and reuses active slots', () => {
  const pool = new Pool(1, () => ({ active: false as boolean })),
    first = pool.take()!
  expect(pool.take()).toBeUndefined()
  first.active = false
  expect(pool.take()).toBe(first)
})
it('walks, jumps after an edge, cuts and dashes', () => {
  const i = new Input(initial(), () => {}),
    p = player(1, 1, 6)
  i.press('r', 'right')
  move(p, i, rules.step)
  expect(p.mode.state).toBe('walk')
  p.ground = false
  i.press('j', 'jump')
  move(p, i, rules.step)
  expect(p.mode.state).toBe('rise')
  i.end()
  i.up('j')
  move(p, i, rules.step)
  expect(p.vy).toBeGreaterThan(-150)
  i.press('k', 'dash')
  move(p, i, rules.step)
  expect(p.mode.state).toBe('dash')
})
it('buffers jump before landing', () => {
  const i = new Input(initial(), () => {}),
    p = player(1, 1, 6)
  p.ground = p.extra = false
  p.coyote = 0
  i.press('j', 'jump')
  move(p, i, rules.step)
  i.end()
  p.ground = true
  move(p, i, rules.step)
  expect(p.vy).toBeLessThan(0)
})
it('rejects friendly damage and respects critical hits and immunity', () => {
  const h = new Health(6, 'player'),
    d = { kind: 'impact', team: 'hostile', power: 2, direction: 1 } as const
  expect(h.hit({ ...d, team: 'player' })).toBe(0)
  expect(h.hit(d, true)).toBe(4)
  expect(h.hit(d)).toBe(0)
})
it('alerts and attacks only in sight', () => {
  const f = spawn('melee', 25, 0, 1),
    p = player(15, 0, 6)
  think(f, p, 0.1, false)
  expect(f.mode.state).toBe('patrol')
  think(f, p, 0.1, true)
  expect(f.mode.state).toBe('alert')
  expect(think(f, p, 0.5, true)).toBe(true)
})
