import { expect, it, vi } from 'vitest'
import {
  BoxCollider2D,
  Component,
  GameObject,
  Mathf,
  Physics2D,
  Rigidbody2D,
  Runtime,
  Scene2D,
  Transform,
  Vector2,
  sceneModule,
  type Time,
} from '../src/api'
it('normalizes zero and clamps interpolations', () => {
  expect(new Vector2().normalized).toEqual(new Vector2())
  expect(new Vector2(3, 4).magnitude).toBe(5)
  expect(Vector2.dot(new Vector2(2, 1), new Vector2(1, 3))).toBe(5)
  expect(Vector2.lerp(new Vector2(), new Vector2(5, 3), 2)).toEqual(new Vector2(5, 3))
  expect(Mathf.moveTowards(6, 2, 3)).toBe(3)
})
it('handles nested transforms, reparenting and cycles', () => {
  const root = new Transform(),
    child = new Transform(),
    tip = new Transform()
  root.position = new Vector2(20, 30)
  root.localRotation = 90
  root.localScale = 2
  child.setParent(root, false)
  child.localPosition = new Vector2(3, 0)
  tip.setParent(child, false)
  tip.localPosition = new Vector2(2, 0)
  expect(tip.position.y).toBeCloseTo(40)
  expect(root.inverseTransformPoint(tip.position).x).toBeCloseTo(5)
  expect(() => root.setParent(tip)).toThrow()
  tip.setParent(null)
  expect(tip.position.y).toBeCloseTo(40)
  expect(tip.rotation).toBe(90)
  expect(tip.worldScale).toBe(2)
})
it('runs awake and start once, toggles and cleans up exactly once', () => {
  const calls: string[] = []
  class Log extends Component {
    awake() {
      calls.push('awake')
    }
    onEnable() {
      calls.push('enable')
    }
    start() {
      calls.push('start')
    }
    fixedUpdate() {
      calls.push('fixed')
    }
    update() {
      calls.push('update')
    }
    lateUpdate() {
      calls.push('late')
    }
    onDisable() {
      calls.push('disable')
    }
    onDestroy() {
      calls.push('destroy')
    }
  }
  const scene = new Scene2D(),
    o = scene.create('test')
  const c = o.addComponent(Log)
  expect(o.getComponent(Log)).toBe(c)
  scene.fixedUpdate(0.01)
  scene.update(0.01)
  o.setActive(false)
  scene.update(0.01)
  expect(scene.find('test')).toBeUndefined()
  c.enabled = false
  o.setActive(true)
  c.enabled = true
  scene.update(0.01)
  scene.dispose()
  scene.dispose()
  expect(calls).toEqual([
    'awake',
    'enable',
    'start',
    'fixed',
    'update',
    'late',
    'disable',
    'enable',
    'update',
    'late',
    'disable',
    'destroy',
  ])
  expect(() => o.addComponent(Log)).toThrow()
})
it('separates render and fixed time and restarts cleanly', () => {
  const cleanup = vi.fn(),
    updates: number[] = []
  class Tick extends Component {
    update(t: Time) {
      updates.push(t.deltaTime)
    }
    onDestroy() {
      cleanup()
    }
  }
  const create = () => {
    const scene = new Scene2D()
    scene.create('clock').addComponent(Tick)
    return { scene }
  }
  const r = new Runtime<{ scene: Scene2D }, never, never>({
    create,
    hz: 10,
    modules: [sceneModule()],
  })
  r.start()
  r.frame(0.25)
  expect(r.state.scene.time.fixedTime).toBeCloseTo(0.2)
  expect(updates).toEqual([0.25])
  r.pause()
  r.frame(1)
  r.resume()
  r.frame(0.01)
  expect(updates).toEqual([0.25, 0.01])
  r.restart()
  expect(cleanup).toHaveBeenCalledOnce()
  expect(r.state.scene.time.frameCount).toBe(0)
  r.dispose()
  expect(cleanup).toHaveBeenCalledTimes(2)
})
it('applies force once and impulse immediately', () => {
  const o = new GameObject('ball'),
    body = o.addComponent(Rigidbody2D, 2)
  const physics = new Physics2D([o])
  physics.gravity = new Vector2()
  body.addForce(new Vector2(8, 0))
  physics.simulate(0.5)
  physics.simulate(0.5)
  expect(o.transform.position.x).toBe(2)
  body.addForce(new Vector2(6, 0), 'impulse')
  expect(body.linearVelocity.x).toBe(5)
  body.isKinematic = true
  physics.simulate(0.5)
  expect(o.transform.position.x).toBe(2)
})
it('queries nearest box with offset, direction and max distance', () => {
  const s = new Scene2D(),
    a = s.create('far'),
    b = s.create('near')
  a.transform.position = new Vector2(50, 10)
  b.transform.position = new Vector2(20, 10)
  a.addComponent(BoxCollider2D, new Vector2(10, 10))
  const box = b.addComponent(BoxCollider2D, new Vector2(8, 10))
  box.offset = new Vector2(2, 0)
  const from = new Vector2(0, 10),
    dir = new Vector2(5, 0)
  expect(s.physics.raycast(from, dir)?.distance).toBe(18)
  expect(s.physics.raycast(from, dir, 17)).toBeUndefined()
  expect(s.physics.raycast(new Vector2(0, 30), dir)).toBeUndefined()
  expect(s.physics.overlapPoint(new Vector2(25, 10))).toBe(box)
  b.setActive(false)
  expect(s.physics.raycast(from, dir)?.distance).toBe(45)
})
it('reports trigger enter, stay and exit', () => {
  const s = new Scene2D(),
    a = s.create('zone'),
    b = s.create('body')
  a.addComponent(BoxCollider2D, new Vector2(10, 10)).isTrigger = true
  b.addComponent(BoxCollider2D, new Vector2(4, 4))
  b.addComponent(Rigidbody2D).gravityScale = 0
  const phases: string[] = []
  s.physics.contacts.on((c) => phases.push(c.phase))
  s.fixedUpdate(0.01)
  s.fixedUpdate(0.01)
  expect(b.transform.position).toEqual(new Vector2())
  b.transform.position = new Vector2(0, 20)
  s.fixedUpdate(0.01)
  expect(phases).toEqual(['enter', 'stay', 'exit'])
})
it('lands on a static ground and bounces', () => {
  const s = new Scene2D(),
    floor = s.create('floor'),
    ball = s.create('box')
  floor.transform.position = new Vector2(0, 20)
  floor.addComponent(BoxCollider2D, new Vector2(100, 10))
  ball.addComponent(BoxCollider2D, new Vector2(10, 10))
  const body = ball.addComponent(Rigidbody2D)
  for (let i = 0; i < 60; i++) s.fixedUpdate(1 / 60)
  expect(ball.transform.position.y).toBeCloseTo(10)
  expect(body.linearVelocity.y).toBeCloseTo(0)
  body.restitution = 1
  body.addForce(new Vector2(0, 10), 'impulse')
  s.fixedUpdate(1 / 60)
  expect(body.linearVelocity.y).toBeCloseTo(-22)
})
