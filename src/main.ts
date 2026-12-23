import './starter/style.css'
const fail = () => {
  document.querySelector<HTMLElement>('#unsupported-browser')!.hidden = false
}
if (!document.createElement('canvas').getContext('2d') || !window.PointerEvent) fail()
else
  import('./app')
    .then((m) => m.start(fail))
    .catch((e) => {
      console.error(e)
      fail()
    })
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext)
  navigator.serviceWorker.register('./service-worker.js').catch(console.warn)
