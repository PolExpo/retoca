// Trabajo pesado en segundo plano, dentro del móvil: detectar a la persona, pasar la luz y borrar objetos.
import * as ort from './lib/ort.wasm.min.mjs';
import { pasarLuz } from './luz.js';

ort.env.wasm.wasmPaths = new URL('./lib/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const CACHE = 'modelos-v1';
const TAM = { persona: 12984781, borrar: 29546882 };

async function bajar(nombre, avisar) {
  const url = new URL(`./modelos/${nombre}.onnx`, import.meta.url).href;
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* sin caché: se descarga cada vez */ }
  const previo = cache && await cache.match(url);
  if (previo) {
    const datos = new Uint8Array(await previo.arrayBuffer());
    if (datos.length === TAM[nombre]) return datos;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error('descarga');
  const datos = new Uint8Array(TAM[nombre]);
  const lector = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    if (n + value.length > datos.length) throw new Error('descarga');
    datos.set(value, n); n += value.length;
    avisar?.(n);
  }
  if (n !== TAM[nombre]) throw new Error('descarga');
  try { await cache?.put(url, new Response(datos.slice())); } catch { /* poco espacio */ }
  return datos;
}

async function usar(nombre, entrada) {
  const s = await ort.InferenceSession.create(await bajar(nombre), { executionProviders: ['wasm'] });
  try {
    const r = await s.run(entrada instanceof ort.Tensor ? { [s.inputNames[0]]: entrada } : entrada);
    const t = r[s.outputNames[0]];
    return { datos: Float32Array.from(t.data), dims: t.dims };
  } finally { await s.release(); }
}

/* ---------- utilidades de imagen ---------- */
function tensor(bitmap, w, h, media, desv) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(bitmap, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = w * h, t = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) t[k * n + i] = (d[i * 4 + k] / 255 - media[k]) / desv[k];
  return { t: new ort.Tensor('float32', t, [1, 3, h, w]), d };
}
const mult = (v, m) => Math.max(m, Math.round(v / m) * m);

/* ---------- silueta de la persona ---------- */
let sesion = null; // se queda cargada: la segunda vez va mucho más rápido
async function analizar(bitmap, corto = 576) {
  const { width: bw, height: bh } = bitmap, e = Math.min(corto / Math.min(bw, bh), corto * 1.8 / Math.max(bw, bh)), W = mult(bw * e, 32), H = mult(bh * e, 32);
  sesion ??= await ort.InferenceSession.create(await bajar('persona'), { executionProviders: ['wasm'] });
  const datos = (await sesion.run({ [sesion.inputNames[0]]: tensor(bitmap, W, H, [.5, .5, .5], [.5, .5, .5]).t }))[sesion.outputNames[0]].data, masc = new Uint8Array(W * H);
  for (let i = 0; i < masc.length; i++) masc[i] = Math.min(1, Math.max(0, datos[i])) * 255;
  // Una persona es una zona grande y segura; las manchitas dudosas (una piedra, una planta) se descartan
  const visto = new Uint8Array(W * H); let hay = false;
  for (let i = 0; i < masc.length; i++) if (masc[i] > 12 && !visto[i]) {
    const zona = [i]; visto[i] = 1; let area = 0, segura = 0;
    for (let k = 0; k < zona.length; k++) {
      const j = zona[k], x = j % W; if (masc[j] > 127) area++; if (masc[j] > 242) segura++;
      for (const q of [x ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (q >= 0 && q < masc.length && masc[q] > 12 && !visto[q]) { visto[q] = 1; zona.push(q); }
    }
    if (area > masc.length * .008 && segura > area * .86) hay = true; else for (const j of zona) masc[j] = 0;
  }
  return { masc, W, H, hay };
}

async function borrar(rgba, masc, avisar) { // 512×512; masc 1 = quitar
  await bajar('borrar', avisar); await sesion?.release(); sesion = null; // libera memoria
  const n = 512 * 512, img = new Uint8Array(3 * n), mk = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    mk[i] = masc[i] ? 0 : 255; // este modelo usa 255 = conservar
    for (let k = 0; k < 3; k++) img[k * n + i] = rgba[i * 4 + k];
  }
  const { datos } = await usar('borrar', { image: new ort.Tensor('uint8', img, [1, 3, 512, 512]), mask: new ort.Tensor('uint8', mk, [1, 1, 512, 512]) });
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = datos[k * n + i]; out[i * 4 + 3] = 255; }
  return out;
}

let cola = Promise.resolve();
self.onmessage = ({ data }) => {
  cola = cola.then(async () => {
    const { id, op } = data;
    try {
      if (op === 'preparar') {
        await bajar('persona', n => postMessage({ progreso: n / TAM.persona }));
        postMessage({ id, r: true });
      } else if (op === 'analizar') {
        const r = await analizar(data.bitmap);
        data.bitmap.close();
        postMessage({ id, r }, [r.masc.buffer]);
      } else if (op === 'luz') {
        const { w, h } = data, n = w * h, a = await analizar(data.bitmap, 384), PA = new Float32Array(n); data.bitmap.close();
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) PA[y * w + x] = a.masc[(y * a.H / h | 0) * a.W + (x * a.W / w | 0)] / 255;
        const r = pasarLuz(data.O, data.A, data.P, w, h, data.opciones, PA);
        postMessage({ id, r }, [r.per.buffer, r.fon.buffer, r.rel.buffer, r.F.buffer, r.B.buffer]);
      } else if (op === 'borrar') {
        const r = await borrar(data.rgba, data.masc, n => postMessage({ progresoBorrar: n / TAM.borrar }));
        postMessage({ id, r }, [r.buffer]);
      }
    } catch (err) { console.error(err); postMessage({ id, error: String(err?.message || err) }); }
  });
};
