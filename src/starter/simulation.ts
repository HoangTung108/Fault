import { z } from 'zod'
import { BoxCollider2D, Component, Rigidbody2D, Scene2D, Vector2, Mathf, type Time } from '../api'
import { clamp, move, player, rules, type GameModule, type Action, type MouseCommand } from '../api'
export const stage = { width: 960, height: 480, floor: 360, start: 144 }
export const snapshot = z.object({
  version: z.literal(1),
  x: z
    .number()
    .min(12)
    .max(stage.width - 12),
})
export type Snapshot = z.infer<typeof snapshot>
export const fresh = (): Snapshot => ({ version: 1, x: stage.start })
class Impact extends Component {
  glow = 0
  update(time: Time) {
    this.glow = Mathf.moveTowards(this.glow, 0, time.deltaTime * 3)
  }
}
function createPhysics() {
  const scene = new Scene2D()
  const floor = scene.create('floor')
  floor.transform.position = new Vector2(stage.width / 2, stage.floor + 20)
  floor.addComponent(BoxCollider2D, new Vector2(stage.width, 40))
  const box = scene.create('box')
  box.transform.position = new Vector2(756, 120)
  const collider = box.addComponent(BoxCollider2D, new Vector2(40, 40))
  const rigid = box.addComponent(Rigidbody2D)
  rigid.restitution = 0.32
  const impact = box.addComponent(Impact)
  const off = scene.physics.contacts.on((e) => {
    if (e.phase === 'enter' && (e.a === collider || e.b === collider)) impact.glow = 1
  })
  impact.onDestroy = () => {
    off()
  }
  return { scene, collider, rigid, impact, boxGrab: null as Vector2 | null }
}
export function createState(data: Snapshot = fresh()) {
  return {
    ...createPhysics(),
    body: player(data.x, stage.floor, rules.hp),
    destination: null as number | null,
    grab: null as { x: number; y: number } | null,
    held: new Set<Action>(),
    pressed: new Set<Action>(),
  }
}
export type State = ReturnType<typeof createState>
export type Command = { action: Action; down: boolean } | MouseCommand
export type Event = { type: 'land'; x: number }
export type Module = GameModule<State, Command, Event>
function mouse(state: State, c: MouseCommand) {
  const p = state.body
  if (c.type === 'dragCancel') {
    releaseBox(state)
    state.grab = null
    return
  }
  if (c.type === 'click') {
    if (state.scene.physics.overlapPoint(new Vector2(c.x, c.y)) === state.collider) {
      state.rigid.linearVelocity = new Vector2()
      state.rigid.addForce(new Vector2(0, -420), 'impulse')
      return
    }
    state.destination = clamp(c.x, 14, stage.width - 14)
    return
  }
  if (c.type === 'dragStart') {
    const point = new Vector2(c.x, c.y)
    if (state.collider.contains(point)) {
      state.boxGrab = state.collider.center.sub(point)
      state.rigid.isKinematic = true
      state.rigid.linearVelocity = new Vector2()
      return
    }
    if (Math.abs(c.x - p.x) > 14 || c.y < p.y - 32 || c.y > p.y) return
    state.grab = { x: p.x - c.x, y: p.y - c.y }
    state.destination = null
    p.vx = p.vy = p.dash = p.buffer = 0
    return
  }
  if (state.boxGrab) {
    state.rigid.transform.position = new Vector2(
      clamp(c.x + state.boxGrab.x, 20, stage.width - 20),
      clamp(c.y + state.boxGrab.y, 20, stage.floor - 20),
    )
    if (c.type === 'dragEnd') releaseBox(state)
    return
  }
  if (!state.grab) return
  p.x = clamp(c.x + state.grab.x, 14, stage.width - 14)
  p.y = clamp(c.y + state.grab.y, 32, stage.floor)
  p.ground = p.y === stage.floor
  if (c.type === 'dragEnd') state.grab = null
}
function releaseBox(state: State) {
  state.boxGrab = null
  state.rigid.isKinematic = false
}
export const controls: Module = {
  id: 'controls',
  pause({ state }) {
    releaseBox(state)
    state.grab = null
    state.destination = null
    state.held.clear()
    state.pressed.clear()
  },
  input({ state, commands }) {
    state.pressed.clear()
    for (const c of commands) {
      if ('type' in c) {
        mouse(state, c)
        continue
      }
      if (c.down) {
        if (!state.held.has(c.action)) state.pressed.add(c.action)
        state.held.add(c.action)
      } else state.held.delete(c.action)
    }
  },
}
export const movement: Module = {
  id: 'movement',
  requires: ['controls'],
  simulate({ state, dt }) {
    const p = state.body
    if (state.grab) return
    if (state.held.has('left') || state.held.has('right') || state.pressed.has('dash'))
      state.destination = null
    const goal = state.destination
    const direction = goal === null ? null : goal > p.x ? 'right' : 'left'
    move(p, { pressed: state.pressed, down: (a) => state.held.has(a) || a === direction }, dt)
    if (goal !== null && (goal - p.x) * (goal - p.x - p.vx * dt) <= 0) {
      p.x = goal
      p.vx = 0
      state.destination = null
    }
    p.x += p.vx * dt
    p.y += p.vy * dt
  },
}
export const bounds: Module = {
  id: 'bounds',
  requires: ['movement'],
  resolve({ state: { body: p }, events }) {
    p.x = clamp(p.x, 14, stage.width - 14)
    if (p.y >= stage.floor) {
      if (!p.ground) events.emit({ type: 'land', x: p.x })
      p.y = stage.floor
      p.vy = 0
      p.ground = true
    } else p.ground = false
  },
}
