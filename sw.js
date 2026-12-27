// Guarda la web en el móvil para que funcione sin internet. Los modelos .onnx los guarda ia.js.
// Al cambiar cualquier archivo, sube el número de versión.
const V = 'web-v4';
const LUCES = ['flash', 'guirnalda', 'atardecer', 'azul', 'sol', 'bonita', 'farola', 'neon'].map(l => `luces/${l}.jpg`);
const ARCHIVOS = ['./', 'estilo.css', 'app.js', 'motor.js', 'camaras.js', 'acabados.js', 'cara.js', 'luces.js', 'luz.js', 'ia.js', 'nitidez.js', 'modelos/nitidez.bin', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png', 'icono-180.png',
  'lib/ort.wasm.min.mjs', 'lib/ort-wasm-simd-threaded.mjs', 'lib/ort-wasm-simd-threaded.wasm', ...LUCES];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const viejas = (await caches.keys()).filter(k => k.startsWith('web-') && k !== V);
  await Promise.all(viejas.map(k => caches.delete(k))); await self.clients.claim();
  if (viejas.includes('web-v1')) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url); // la primera versión no sabía actualizarse sola
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.endsWith('.onnx') || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
