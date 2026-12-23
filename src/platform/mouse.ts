export type MouseCommand =
  | { type: 'click' | 'dragStart' | 'drag' | 'dragEnd'; x: number; y: number }
  | { type: 'dragCancel' }

/** Distances for gesture recognition are in CSS pixels. Commands use scene coordinates. */
export function bindMouse(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number },
  emit: (command: MouseCommand) => void,
  options: { signal: AbortSignal; enabled: () => boolean; threshold?: number },
) {
  const { signal, enabled, threshold = 4 } = options
  const point = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * size.width) / rect.width,
      y: ((e.clientY - rect.top) * size.height) / rect.height,
    }
  }
  let active:
    | { id: number; left: number; top: number; origin: ReturnType<typeof point>; drag: boolean }
    | undefined
  function cancel() {
    const gesture = active
    active = undefined
    if (!gesture) return
    if (canvas.hasPointerCapture(gesture.id)) canvas.releasePointerCapture(gesture.id)
    if (gesture.drag) emit({ type: 'dragCancel' })
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (active || e.pointerType !== 'mouse' || e.button !== 0 || !enabled()) return
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
      active = { id: e.pointerId, left: e.clientX, top: e.clientY, origin: point(e), drag: false }
    },
    { signal },
  )
  function handle(e: PointerEvent) {
    if (!active || active.id !== e.pointerId) return
    if (!enabled() || e.type === 'pointercancel' || e.type === 'lostpointercapture') {
      cancel()
      return
    }
    const end = e.type === 'pointerup' || !(e.buttons & 1)
    if (!active.drag && Math.hypot(e.clientX - active.left, e.clientY - active.top) >= threshold) {
      active.drag = true
      emit({ type: 'dragStart', ...active.origin })
    }
    if (!active) return
    const drag = active.drag
    if (end) active = undefined
    if (drag || end) emit({ type: drag ? (end ? 'dragEnd' : 'drag') : 'click', ...point(e) })
  }
  for (const name of ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, handle, { signal })
  signal.addEventListener('abort', cancel, { once: true })
  return cancel
}
