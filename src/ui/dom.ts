import type { Action } from '../core/save'
import type { Input, Command } from '../core/input'
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const el = document.createElement(tag)
  el.className = cls
  el.textContent = text
  return el
}
export function button(label: string, run: () => unknown, cls = '') {
  const b = element('button', label, cls)
  b.onclick = run
  return b
}
export function navigate(root: HTMLElement, c: Command, back: () => void) {
  if (c === 'back') {
    back()
    return
  }
  const all = Array.from(root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(
    (b) => b.offsetWidth,
  )
  const i = all.indexOf(document.activeElement as HTMLButtonElement)
  if (c === 'accept') all[Math.max(i, 0)]?.click()
  else all[(i + (c === 'next' ? 1 : all.length - 1)) % all.length]?.focus()
}
export function touch(input: Input, names: [Action, string, string][]) {
  const pad = element('div', '', 'touch'),
    stick = element('div', '', 'stick'),
    knob = element('b')
  stick.append(knob)
  pad.append(stick)
  const axis = (e: PointerEvent) => {
    const box = stick.getBoundingClientRect(),
      x = (e.clientX - box.left) / box.width - 0.5
    input.up('axis')
    input.up('sprint')
    if (Math.abs(x) > 0.08) input.press('axis', x > 0 ? 'right' : 'left')
    if (Math.abs(x) > 0.32) input.press('sprint', 'run')
    knob.style.transform = 'translateX(' + Math.max(-70, Math.min(70, x * 160)) + '%)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    axis(e)
  }
  stick.onpointermove = (e) => {
    if (stick.hasPointerCapture(e.pointerId)) axis(e)
  }
  stick.onlostpointercapture = () => {
    input.up('axis')
    input.up('sprint')
    knob.style.transform = ''
  }
  for (const [a, symbol, title] of names) {
    const b = button(symbol, () => {}, a)
    b.ariaLabel = title
    b.onpointerdown = (e) => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      input.press(a, a)
    }
    b.onlostpointercapture = () => input.up(a)
    pad.append(b)
  }
  return pad
}
