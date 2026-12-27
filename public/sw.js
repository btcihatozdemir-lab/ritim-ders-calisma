const CACHE_NAME = 'ritim-cache-v10'
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './manifest-parent.webmanifest',
  './manifest-grade7.webmanifest',
  './manifest-grade3.webmanifest',
  './icon.svg',
  './icon-maskable.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // HTML navigasyonlarında daima önce ağ (HTTP cache'i atla), çevrimdışıysa önbellek
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone))
          }
          return response
        })
        .catch(() => caches.match('./index.html'))
    )
    return
  }

  // Tüm JS/CSS/statik dosyalarda network-first: internet varsa en güncel sürüm, yoksa önbellek
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
        }
        return response
      })
      .catch(() => caches.match(request))
  )
})
