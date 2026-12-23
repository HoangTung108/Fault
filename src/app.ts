import Phaser from 'phaser'
import {
  bindMouse,
  Input,
  initial,
  LocalStore,
  Repository,
  Runtime,
  sceneModule,
  type Action,
} from './api'
import {
  stage,
  createState,
  controls,
  movement,
  bounds,
  fresh,
  snapshot,
  type Snapshot,
  type Command,
  type Event,
  type State,
} from './starter/simulation'
import { view } from './starter/view'
export async function start(fail: () => void) {
  const repo = new Repository(new LocalStore(), 'fault-starter', snapshot, fresh)
  const $ = (id: string) => document.getElementById(id)!
  const notify = (text: string) => ($('notice').textContent = text)
  let data: Snapshot
  try {
    data = await repo.load()
  } catch {
    data = fresh()
    notify('Không đọc được bộ nhớ')
  }
  class Stage extends Phaser.Scene {
    private runtime!: Runtime<State, Command, Event>
    private inputMap!: Input
    private previous = new Set<Action>()
    private pause!: () => void
    create() {
      const controller = new AbortController(),
        opts = { signal: controller.signal }
      const input = (this.inputMap = new Input(initial(), (command) => {
        if (command === 'back' || command === 'accept') this.pause()
      }))
      const runtime = (this.runtime = new Runtime<State, Command, Event>({
        create: () => createState(data),
        modules: [controls, movement, bounds, sceneModule<State, Command, Event>(), view(this)],
      }))
      runtime.start()
      const cancelMouse = bindMouse(this.game.canvas, stage, (c) => runtime.dispatch(c), {
        signal: controller.signal,
        enabled: () => runtime.status === 'running',
      })
      const sync = () => {
        cancelMouse()
        this.game.canvas.style.cursor = runtime.status === 'running' ? 'crosshair' : 'default'
        const running = runtime.status === 'running'
        input.set(running ? 'play' : 'pause')
        this.previous.clear()
        $('pause').textContent = running ? 'Tạm dừng' : 'Tiếp tục'
        $('status').textContent = running ? 'Đang chạy' : 'Đã dừng'
        $('status').dataset.state = runtime.status
      }
      this.pause = () => {
        if (runtime.status === 'running') {
          runtime.pause()
        } else runtime.resume()
        sync()
      }
      sync()
      $('pause').addEventListener('click', this.pause, opts)
      $('reset').addEventListener(
        'click',
        () => {
          data = fresh()
          runtime.restart()
          sync()
          notify('Đã đặt lại phiên')
        },
        opts,
      )
      $('save').addEventListener(
        'click',
        async () => {
          try {
            await repo.save({ version: 1, x: runtime.state.body.x })
            notify('Đã lưu vị trí')
          } catch {
            notify('Không thể lưu vị trí')
          }
        },
        opts,
      )
      window.addEventListener(
        'keydown',
        (e) => {
          if (e.code === 'Space' && runtime.status === 'paused') return
          input.key(e)
        },
        opts,
      )
      window.addEventListener('keyup', (e) => input.key(e), opts)
      const blur = () => {
        if (runtime.status === 'running') this.pause()
      }
      window.addEventListener('blur', blur, opts)
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) blur()
        },
        opts,
      )
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-action]')) {
        b.addEventListener(
          'pointerdown',
          (e) => {
            if (runtime.status !== 'running') return
            b.setPointerCapture(e.pointerId)
            input.press('touch' + e.pointerId, b.dataset.action as Action)
          },
          opts,
        )
        b.addEventListener('lostpointercapture', (e) => input.up('touch' + e.pointerId), opts)
      }
      this.events.once('shutdown', () => {
        controller.abort()
        runtime.dispose()
      })
      $('loading').hidden = true
    }
    update(_time: number, ms: number) {
      const input = this.inputMap,
        r = this.runtime
      input.poll()
      if (r.status !== 'running') return
      if (input.pressed.has('pause')) {
        this.pause()
        return
      }
      for (const action of ['left', 'right', 'jump', 'dash', 'run'] as const) {
        const held = input.down(action),
          was = this.previous.has(action)
        if (input.pressed.has(action) && !held && !was) r.dispatch({ action, down: true })
        if (held !== was || (!held && input.pressed.has(action))) r.dispatch({ action, down: held })
        if (held) this.previous.add(action)
        else this.previous.delete(action)
      }
      input.end()
      r.frame(ms / 1000)
    }
  }
  try {
    return new Phaser.Game({
      parent: 'stage',
      type: Phaser.AUTO,
      width: stage.width,
      height: stage.height,
      backgroundColor: '#0d151e',
      banner: false,
      audio: { noAudio: true },
      input: { keyboard: false, mouse: false, touch: false },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [Stage],
    })
  } catch (e) {
    fail()
    throw e
  }
}
