// Guarda la web en el móvil para que funcione sin internet. Los modelos los guarda ia.js.
// Al cambiar cualquier archivo, sube el número de versión.
const V = 'web-v1';
const ARCHIVOS = ['./', 'estilo.css', 'app.js', 'motor.js', 'ia.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png', 'icono-180.png',
  'lib/ort.wasm.min.mjs', 'lib/ort-wasm-simd-threaded.mjs', 'lib/ort-wasm-simd-threaded.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('web-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.endsWith('.onnx')) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
