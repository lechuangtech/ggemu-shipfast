// RetroPlay service worker: makes the site installable and keeps the
// shell + covers available offline. Pages are network-first (fresh
// catalog wins), hashed static assets cache-first, cover images
// stale-while-revalidate. Bump VERSION to invalidate old caches.
const VERSION = 'retroplay-v1'
const PAGE_CACHE = `${VERSION}-pages`
const ASSET_CACHE = `${VERSION}-assets`
const IMAGE_CACHE = `${VERSION}-images`
const PRECACHE = ['/zh-CN', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Cover images (our assets host) and same-origin images:
  // stale-while-revalidate.
  if (
    url.hostname === 'assets.1231533.dpdns.org' ||
    (url.origin === self.location.origin &&
      /\.(?:png|jpe?g|webp|svg|ico)$/.test(url.pathname))
  ) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE))
    return
  }

  if (url.origin !== self.location.origin) return

  // Hashed build assets and emulator runtime: cache-first.
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/emu-data/')
  ) {
    event.respondWith(cacheFirst(request, ASSET_CACHE))
    return
  }

  // Page navigations: network-first, fall back to the cached page,
  // then the cached homepage shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy))
          return response
        })
        .catch(async () => {
          const cache = await caches.open(PAGE_CACHE)
          return (
            (await cache.match(request)) ||
            (await cache.match('/zh-CN')) ||
            Response.error()
          )
        }),
    )
  }
})

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') {
        cache.put(request, response.clone())
      }
      return response
    })
    .catch(() => cached)
  return cached || network
}
