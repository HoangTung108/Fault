import { it, expect, vi } from 'vitest'
import { Runtime, Repository, Inventory, Quest, type GameModule, type Store } from '../src/api'
import { snapshot, fresh, controls, movement, bounds, createState } from '../src/starter/simulation'
type Mod = GameModule<{ n: number }, number, string>
function build(...modules: Mod[]) {
  return new Runtime<{ n: number }, number, string>({
    create: () => ({ n: 0 }),
    modules,
    hz: 10,
    maxSteps: 3,
  })
}
it('sorts dependencies within each phase and presents once per frame', () => {
  const log: string[] = []
  function module(id: string, requires: string[]): Mod {
    return {
      id,
      requires,
      input() {
        log.push(id + 'i')
      },
      simulate() {
        log.push(id + 's')
      },
      resolve() {
        log.push(id + 'r')
      },
      present() {
        log.push(id + 'p')
      },
    }
  }
  const r = build(module('b', ['a']), module('a', []))
  r.start()
  r.frame(0.2)
  const tick = ['ai', 'bi', 'as', 'bs', 'ar', 'br']
  expect(log).toEqual([...tick, ...tick, 'ap', 'bp'])
})
it('rejects missing, cyclic and duplicate module IDs before setup', () => {
  expect(() => build({ id: 'a', requires: ['b'] })).toThrow(/Missing/)
  expect(() => build({ id: 'a', requires: ['b'] }, { id: 'b', requires: ['a'] })).toThrow(/Cyclic/)
  expect(() => build({ id: 'a' }, { id: 'a' })).toThrow(/Duplicate/)
})
it('buffers commands until a tick and consumes them once, even on slow frames', () => {
  const runs = vi.fn()
  const r = build({
    id: 'counter',
    simulate({ commands, state }) {
      runs()
      state.n += commands.reduce((a, b) => a + b, 0)
    },
  })
  r.start()
  r.dispatch(7)
  r.frame(0.01)
  expect(r.state.n).toBe(0)
  r.frame(8)
  expect(runs).toHaveBeenCalledTimes(3)
  expect(r.state.n).toBe(7)
  r.dispatch(1)
  r.pause()
  expect(r.dispatch(2)).toBe(false)
  r.resume()
  r.frame(0.1)
  expect(r.state.n).toBe(7)
})
it('rolls back failed setup and cleans session subscriptions in reverse order', () => {
  const log: string[] = []
  const a: Mod = {
    id: 'a',
    setup({ scope }) {
      scope.own(() => log.push('a'))
    },
  }
  const bad = build(a, {
    id: 'b',
    setup() {
      throw Error('failed')
    },
  })
  expect(() => bad.start()).toThrow()
  expect(log).toEqual(['a'])
  const r = build(a, {
    id: 'b',
    setup({ scope }) {
      scope.own(() => log.push('b'))
    },
  })
  r.start()
  r.restart()
  r.dispose()
  r.dispose()
  expect(log).toEqual(['a', 'b', 'a', 'b', 'a'])
  expect(() => r.start()).toThrow()
})
it('keeps the platform independent from rendering', () => {
  const r = new Runtime({ create: () => createState(), modules: [bounds, movement, controls] })
  r.start()
  r.dispatch({ action: 'right', down: true })
  r.frame(0.1)
  expect(r.state.body.x).toBeGreaterThan(144)
  r.pause()
  expect(r.state.held.size).toBe(0)
  r.resume()
  r.restart()
  expect(r.state.body.x).toBe(144)
})
it('serializes saves, validates data and isolates projects and slots', async () => {
  const db = new Map<string, string>()
  const store: Store = {
    async read(k) {
      return db.get(k) ?? null
    },
    async write(k, v) {
      db.set(k, v)
    },
  }
  const a = new Repository(store, 'a', snapshot, fresh),
    b = new Repository(store, 'b', snapshot, fresh)
  await Promise.all([a.save({ ...fresh(), x: 22 }), a.save({ ...fresh(), x: 85 })])
  db.set('a.1', '{')
  expect((await a.load()).x).toBe(85)
  expect(await b.load()).toEqual(fresh())
  expect(await a.load(2)).toEqual(fresh())
  expect(() => a.decode('{"version":1,"x":-9}')).toThrow()
  await expect(a.save(fresh(), 0)).rejects.toThrow()
})
it('uses a configurable inventory and awards each objective once', () => {
  const bag = new Inventory({ token: 3, pass: 1 }, 3)
  bag.add('token')
  bag.add('token')
  bag.move(0, 1, true)
  const restore = bag.snapshot()
  const q = new Quest({ complete: () => bag.count('token') === 2, reward: () => bag.add('pass') })
  q.accept()
  bag.remove(0)
  expect(q.claim()).toBe(false)
  bag.restore(restore)
  expect(q.claim()).toBe(true)
  expect(q.claim()).toBe(false)
  expect(bag.count('pass')).toBe(1)
  expect(() => bag.restore([{ id: 'pass', count: 2 }, null, null])).toThrow()
})
