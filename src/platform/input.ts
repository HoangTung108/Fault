import type { Action, Settings } from './settings'
import { actions } from './settings'
export type InputContext = 'play' | 'menu' | 'pause' | 'dialogue'
export type Command = 'next' | 'prev' | 'accept' | 'back'
export function mapKey(code: string, keys: Settings['keys']) {
  return (
    actions.find((k) => keys[k] === code) ??
    ({ ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'jump' } as Record<string, Action>)[code]
  )
}
export class Input {
  context: InputContext = 'menu'
  held = new Map<string, Action>()
  pressed = new Set<Action>()
  released = new Set<Action>()
  capture?: (code: string) => void
  private pad = new Set<number>()
  constructor(
    public prefs: Settings,
    private navigate: (c: Command) => void,
    public player = 0,
  ) {}
  set(context: InputContext) {
    this.context = context
    this.clear()
  }
  clear() {
    this.held.clear()
    this.end()
  }
  end() {
    this.pressed.clear()
    this.released.clear()
  }
  down(a: Action) {
    for (const v of this.held.values()) if (v === a) return true
    return false
  }
  press(id: string, a: Action) {
    if (!this.down(a)) this.pressed.add(a)
    this.held.set(id, a)
  }
  up(id: string) {
    const a = this.held.get(id)
    this.held.delete(id)
    if (a && !this.down(a)) this.released.add(a)
  }
  key(e: KeyboardEvent) {
    if (e.type === 'keyup') {
      this.up(e.code)
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (this.capture) {
      e.preventDefault()
      if (!e.repeat) this.capture(e.code)
      return
    }
    if (this.context !== 'play') {
      const command = (
        {
          ArrowDown: 'next',
          ArrowUp: 'prev',
          ArrowLeft: 'prev',
          ArrowRight: 'next',
          Escape: 'back',
        } as Record<string, Command>
      )[e.code]
      if (command) {
        e.preventDefault()
        this.navigate(command)
      }
      return
    }
    const a = mapKey(e.code, this.prefs.keys)
    if (a) {
      e.preventDefault()
      if (!e.repeat) this.press(e.code, a)
    }
  }
  poll() {
    const pad = navigator.getGamepads?.()[this.player]
    if (!pad) {
      if (this.pad.size) {
        this.pad.forEach((i) => this.up('p' + i))
        this.pad.clear()
      }
      return
    }
    const bindings: Partial<Record<number, Action>> = {
      0: 'jump',
      1: 'dash',
      2: 'attack',
      3: 'talk',
      4: 'run',
      5: 'shoot',
      8: 'bag',
      9: 'pause',
      14: 'left',
      15: 'right',
    }
    const commands: Partial<Record<number, Command>> = {
      0: 'accept',
      1: 'back',
      9: 'back',
      12: 'prev',
      13: 'next',
      14: 'prev',
      15: 'next',
    }
    for (let i = 0; i < 16; i++) {
      const active =
        pad.buttons[i]?.pressed ||
        [pad.axes[1] < -0.5, pad.axes[1] > 0.5, pad.axes[0] < -0.5, pad.axes[0] > 0.5][i - 12]
      if (active && !this.pad.has(i)) {
        this.pad.add(i)
        if (this.context === 'play') {
          const a = bindings[i]
          if (a) this.press('p' + i, a)
        } else {
          const c = commands[i]
          if (c) this.navigate(c)
        }
      }
      if (!active && this.pad.delete(i)) this.up('p' + i)
    }
  }
}
