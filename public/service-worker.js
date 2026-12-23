const prefix = 'emberwake-' + self.registration.scope
const cacheName = prefix + '-1'
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(prefix) && k !== cacheName).map((k) => caches.delete(k)),
        ),
      ),
  ),
)
self.addEventListener('fetch', (event) => {
  const r = event.request
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      try {
        const response = await fetch(r)
        if (response.ok) await cache.put(r, response.clone()).catch(() => {})
        return response
      } catch (error) {
        return (await cache.match(r)) || Promise.reject(error)
      }
    })(),
  )
})
