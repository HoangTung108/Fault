import { expect, it } from 'vitest'
import { Runtime } from '../src/api'
import {
  createState,
  controls,
  movement,
  bounds,
  type Command,
  type State,
  type Event,
} from '../src/starter/simulation'

function setup() {
  const game = new Runtime<State, Command, Event>({
    create: () => createState(),
    modules: [controls, movement, bounds],
  })
  game.start()
  return game
}
it('moves to the clicked coordinate and stops without overshooting', () => {
  const game = setup()
  game.dispatch({ type: 'click', x: 211, y: 42 })
  for (let i = 0; i < 20; i++) game.frame(0.1)
  expect(game.state.body.x).toBe(211)
  expect(game.state.destination).toBeNull()
  game.dispatch({ type: 'click', x: 800, y: 140 })
  game.dispatch({ action: 'left', down: true })
  game.frame(0.1)
  expect(game.state.body.x).toBeLessThan(211)
})
it('ignores empty drags, preserves grab offset and drops on cancel', () => {
  const game = setup()
  game.dispatch({ type: 'dragStart', x: 10, y: 12 })
  game.dispatch({ type: 'dragEnd', x: 500, y: 300 })
  game.frame(0.1)
  expect(game.state.body.x).toBe(144)
  game.dispatch({ type: 'dragStart', x: 148, y: 350 })
  game.dispatch({ type: 'drag', x: 504, y: 150 })
  game.frame(0.1)
  expect(game.state.body).toMatchObject({ x: 500, y: 160 })
  game.dispatch({ type: 'dragCancel' })
  game.frame(0.1)
  expect(game.state.grab).toBeNull()
  expect(game.state.body.y).toBeGreaterThan(160)
})
