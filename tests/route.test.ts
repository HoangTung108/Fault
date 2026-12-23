import { it, expect } from 'vitest'
import { World, surfaces } from '../src/game/world'
import { fresh, initial, decode } from '../src/core/save'
import { Input } from '../src/core/input'
import map from '../public/assets/coast.json'
const terrain = surfaces(map.layers[0].data, map.width)
it('plays the coast from spawn through the gate using mapped actions', () => {
  const w = new World(fresh(), terrain, map.width * 16),
    input = new Input(initial(), () => {})
  const p = w.hero,
    events: string[] = []
  w.events.on((e) => {
    events.push(e.kind)
    if (e.kind === 'dialogue') {
      if (w.quest.state === 'new') w.quest.accept()
      else w.quest.claim()
    }
  })
  input.press('r', 'right')
  input.press('j', 'attack')
  input.press('s', 'run')
  let second = false
  for (let i = 0; i < 1200 && !w.save.won; i++) {
    if (w.prompt && !input.down('talk')) input.press('e', 'talk')
    else input.up('e')
    if (p.x > 425 && p.x < 538) input.press('a', 'jump')
    else if (p.x > 595 && p.x < 720 && !second) {
      second = true
      input.press('a', 'jump')
    } else if (p.x < 590 || p.x > 720) input.up('a')
    w.tick(input)
  }
  expect(events, p.x + ' / ' + w.bag.count('spark')).toContain('flag')
  expect(w.quest.state, p.x + ' / ' + events.filter((e) => e !== 'strike').slice(0, 28)).toBe(
    'done',
  )
  expect(w.save.won).toBe(true)
  const restored = new World(decode(w.snapshot()), terrain, map.width * 16)
  expect(restored.hero.x).toBe(605)
  expect(restored.bag.count('key')).toBe(1)
})
it('emits death once at zero health', () => {
  const w = new World(fresh(), terrain, 1440)
  let deaths = 0
  w.events.on((e) => {
    if (e.kind === 'dead') deaths++
  })
  w.hurt({ team: 'world', power: 6, kind: 'spike', direction: 1 })
  w.tick(new Input(initial(), () => {}))
  expect(deaths).toBe(1)
})
