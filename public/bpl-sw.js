/* Live scoring: opens the scoring pages without a connection. Everything else goes straight to the network. */
const CACHE = 'bpl-scoring-v1'
const scoring = (path) => path.startsWith('/admin/bpl/scoring') || path.startsWith('/admin/scoring')
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

async function store(path, response) {
  // Signed out or no longer a scorer: nothing may stay behind on the phone.
  if (response.redirected || response.status === 401 || response.status === 403) { await caches.delete(CACHE); return }
  if (response.ok) await (await caches.open(CACHE)).put(path, response)
}
self.addEventListener('message', (event) => {
  const path = event.data && event.data.store
  if (typeof path === 'string' && scoring(path)) event.waitUntil(fetch(path, { headers: { Accept: 'text/html' }, credentials: 'same-origin' }).then((r) => store(path, r)).catch(() => undefined))
})
self.addEventListener('fetch', (event) => {
  const { request } = event; const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    if (!scoring(url.pathname)) return
    event.respondWith(fetch(request).then((response) => { const copy = response.clone(); event.waitUntil(store(url.pathname, copy)); return response })
      .catch(async () => (await caches.match(url.pathname)) || new Response('<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>স্কোরিং</title><body style="font-family:sans-serif;padding:2rem"><h1>ইন্টারনেট সংযোগ নেই</h1><p>এই ম্যাচ এই ফোনে আগে খোলা হয়নি। সংযোগ ফিরলে পাতাটি আবার খুলুন।</p></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
    return
  }
  // File names in this folder change with every release, so a stored copy is always right.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/images/')) event.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(request); if (hit) return hit
    const response = await fetch(request); if (response.ok) event.waitUntil(cache.put(request, response.clone())); return response
  }))
})
