import { it, expect, vi } from 'vitest'
import { Bus, Machine, Pool, Scope } from '../src/core/primitives'
import { defaults, decode, initial, fresh, Repository, schema } from '../src/core/save'
import { Input, mapKey } from '../src/core/input'
import { Bag, slots } from '../src/game/bag'
import { Quest } from '../src/game/quest'
import { Health, move, player, spawn, think } from '../src/game/actors'
import { rules, levelSchema, coast, tileSchema } from '../src/game/data'
import map from '../public/assets/coast.json'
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
  const f = spawn('crab', 25, 0, 1),
    p = player(15, 0, 6)
  think(f, p, 0.1, false)
  expect(f.mode.state).toBe('patrol')
  think(f, p, 0.1, true)
  expect(f.mode.state).toBe('alert')
  expect(think(f, p, 0.5, true)).toBe(true)
})
it('splits swaps consumes and validates items', () => {
  const b = new Bag()
  b.add('tea')
  b.add('tea')
  expect(b.move(1, 2, true)).toBe(true)
  b.move(0, 2)
  expect(b.cells[2]?.id).toBe('blade')
  b.use(0, () => true)
  expect(b.count('tea')).toBe(1)
  expect(slots.safeParse([{ id: 'tea', n: 99 }, ...b.cells.slice(1)]).success).toBe(false)
})
it('awards one key for three sparks including previous pickups', () => {
  const b = new Bag(),
    q = new Quest('new', b)
  b.add('spark')
  q.accept()
  expect(q.claim()).toBe(0)
  b.add('spark')
  b.add('spark')
  q.check()
  expect(q.claim()).toBeGreaterThan(0)
  expect(q.claim()).toBe(0)
  expect(b.count('key')).toBe(1)
})
it('round trips and migrates v1 only', () => {
  const s = fresh()
  expect(decode(JSON.parse(JSON.stringify(s)))).toEqual(s)
  expect(decode({ ...s, version: 1, best: undefined, won: undefined })).toEqual(s)
  expect(() => decode({ ...s, version: 3 })).toThrow()
  expect(schema.safeParse({ ...s, hp: -1 }).success).toBe(false)
})
it('keeps slots separate and recovers backup', async () => {
  const data = new Map<string, string>(),
    warn = vi.fn(),
    r = new Repository(
      {
        async read(k) {
          return data.get(k) ?? null
        },
        async write(k, v) {
          data.set(k, v)
        },
      },
      warn,
    )
  await r.save({ ...fresh(), score: 55 })
  r.slot = 2
  expect((await r.load()).score).toBe(0)
  r.slot = 1
  data.set('slot1', '{')
  expect((await r.load()).score).toBe(55)
  expect(warn).toHaveBeenCalledOnce()
})
it('checks level and Tiled dimensions', () => {
  expect(levelSchema.parse(coast)).toEqual(coast)
  expect(tileSchema.parse(map).width).toBe(90)
  expect(() => tileSchema.parse({ ...map, width: 1 })).toThrow()
})
