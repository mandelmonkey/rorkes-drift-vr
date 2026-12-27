/* Rorke's Drift VR service worker. Relative paths keep it working under /rorkes-drift-vr/. */
const VERSION = 'rd-pwa-v1'
const SHELL_CACHE = VERSION + '-shell'
const MEDIA_CACHE = VERSION + '-media'
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

function isMedia(url) {
  return /\.(mp3|ogg|wav|png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(url.pathname)
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE)
  try {
    const fresh = await fetch(request)
    if (fresh && fresh.ok) cache.put(request, fresh.clone())
    return fresh
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' })
    if (cached) return cached
    if (request.mode === 'navigate') {
      const fallback = (await cache.match('./index.html')) || (await cache.match('./'))
      if (fallback) return fallback
    }
    throw err
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(MEDIA_CACHE)
  const cached = await cache.match(request)
  const update = fetch(request).then((fresh) => {
    if (fresh && fresh.ok) cache.put(request, fresh.clone())
    return fresh
  }).catch(() => null)
  if (cached) return cached
  const fresh = await update
  if (fresh) return fresh
  return Response.error()
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Audio elements use range requests; let the network handle those directly.
  if (request.headers.has('range')) return

  if (request.mode === 'navigate' || /\.(html|js|css|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(request))
    return
  }
  if (isMedia(url)) {
    event.respondWith(staleWhileRevalidate(request))
  }
})
