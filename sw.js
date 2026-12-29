// Guarda la web en el móvil para que funcione sin internet. Los modelos grandes los guarda ia.js.
// Al cambiar cualquier archivo, sube el número de versión.
const V = 'web-v15';
const LUCES = ['amanecer', 'ocaso', 'crepusculo', 'rojo', 'atardecer', 'sol', 'bonita', 'playa', 'nublado', 'azul', 'flash', 'farola', 'neon', 'guirnalda', 'velas', 'luna', 'disco'].map(l => `luces/${l}.jpg`);
const CIELOS = ['amanecer', 'ocaso', 'crepusculo', 'rojo', 'azul'].map(c => `cielos/${c}.jpg`);
const ARCHIVOS = ['./', 'estilo.css', 'app.js', 'motor.js', 'camaras.js', 'acabados.js', 'cara.js', 'luces.js', 'luz.js', 'local.js', 'ia.js', 'borrar.js', 'fundir.js', 'guiar.js', 'nube.js', 'nitidez.js', 'modelos/nitidez.bin', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png', 'icono-180.png',
  'lib/ort.wasm.min.mjs', 'lib/ort-wasm-simd-threaded.mjs', 'lib/ort-wasm-simd-threaded.wasm', ...LUCES, ...CIELOS];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const viejas = (await caches.keys()).filter(k => k.startsWith('web-') && k !== V);
  await Promise.all(viejas.map(k => caches.delete(k))); await self.clients.claim();
  if (viejas.includes('web-v1')) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url); // la primera versión no sabía actualizarse sola
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || /(\.onnx|objeto\.bin|elegir\.bin)$/.test(e.request.url) || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
