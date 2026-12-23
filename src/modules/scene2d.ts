import type { GameModule } from '../engine/runtime'
import { Scope } from '../engine/primitives'
import { GameObject, runComponents, type Time } from './objects'
import { Physics2D } from './physics2d'

export class Scene2D {
  private objects: GameObject[] = []
  private disposed = false
  readonly physics = new Physics2D(this.objects)
  private clock = { deltaTime: 0, fixedDeltaTime: 0, frameCount: 0, fixedTime: 0 }
  get time(): Time {
    return this.clock
  }
  create(name: string, tag = 'Untagged') {
    if (this.disposed) throw Error('Scene disposed')
    const obj = new GameObject(name, tag)
    this.objects.push(obj)
    return obj
  }
  find(name: string) {
    return this.objects.find((obj) => obj.activeSelf && obj.name === name)
  }
  fixedUpdate(dt: number) {
    if (this.disposed) return
    if (!Number.isFinite(dt) || dt <= 0) throw RangeError('Invalid step')
    this.clock.fixedDeltaTime = this.clock.deltaTime = dt
    this.clock.fixedTime += dt
    runComponents(this.objects, 'fixedUpdate', this.time)
    this.physics.simulate(dt)
    for (let i = this.objects.length - 1; i >= 0; i--)
      if (this.objects[i].destroyed) this.objects.splice(i, 1)
  }
  update(seconds: number) {
    if (this.disposed) return
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid frame')
    this.clock.deltaTime = seconds
    this.clock.frameCount++
    runComponents(this.objects, 'update', this.time)
    runComponents(this.objects, 'lateUpdate', this.time)
  }
  dispose() {
    if (this.disposed) return
    this.disposed = true
    const cleanup = new Scope()
    for (const obj of this.objects.splice(0)) cleanup.own(() => obj.destroy())
    cleanup.close()
  }
}
export function sceneModule<S extends { scene: Scene2D }, C, E>(): GameModule<S, C, E> {
  return {
    id: 'scene2d',
    setup({ state, scope }) {
      scope.own(() => state.scene.dispose())
    },
    simulate({ state, dt }) {
      state.scene.fixedUpdate(dt)
    },
    present(state, _alpha, seconds) {
      state.scene.update(seconds)
    },
  }
}
