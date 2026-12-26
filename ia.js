// Trabajo pesado en segundo plano: detectar persona, calcular distancias y borrar objetos.
// Todo ocurre en el dispositivo; ninguna foto sale de él.
import * as ort from './lib/ort.wasm.min.mjs';

ort.env.wasm.wasmPaths = new URL('./lib/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const CACHE = 'modelos-v1';
const TAM = { persona: 12984781, profundidad: 27258801, borrar: 29546882 };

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
function escalar(src, w, h, W, H) { // bilineal; reduce con media previa si hace falta
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + .5) * h / H - .5)), y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + .5) * w / W - .5)), x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      out[y * W + x] = (src[y0 * w + x0] * (1 - tx) + src[y0 * w + x1] * tx) * (1 - ty) + (src[y1 * w + x0] * (1 - tx) + src[y1 * w + x1] * tx) * ty;
    }
  }
  return out;
}
function caja(src, w, h, r) { // media en ventana (2r+1)²
  r = Math.max(1, Math.round(r));
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0; const f = y * w;
    for (let x = 0; x < Math.min(r, w); x++) { s += src[f + x]; n++; }
    for (let x = 0; x < w; x++) {
      if (x + r < w) { s += src[f + x + r]; n++; }
      if (x - r - 1 >= 0) { s -= src[f + x - r - 1]; n--; }
      tmp[f + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let y = 0; y < Math.min(r, h); y++) { s += tmp[y * w + x]; n++; }
    for (let y = 0; y < h; y++) {
      if (y + r < h) { s += tmp[(y + r) * w + x]; n++; }
      if (y - r - 1 >= 0) { s -= tmp[(y - r - 1) * w + x]; n--; }
      out[y * w + x] = s / n;
    }
  }
  return out;
}
const mapa = (n, f) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i); return a; };

function guiado(I, p, w, h, r, eps) { // pega los bordes de la distancia a los de la foto
  const n = w * h, mI = caja(I, w, h, r), mp = caja(p, w, h, r);
  const cIp = caja(mapa(n, i => I[i] * p[i]), w, h, r), cII = caja(mapa(n, i => I[i] * I[i]), w, h, r);
  const a = mapa(n, i => (cIp[i] - mI[i] * mp[i]) / (cII[i] - mI[i] * mI[i] + eps));
  const b = mapa(n, i => mp[i] - a[i] * mI[i]);
  const ma = caja(a, w, h, r), mb = caja(b, w, h, r);
  return mapa(n, i => Math.max(0, ma[i] * I[i] + mb[i]));
}
function rellenar(v, conf, w, h) { // extiende los valores fiables a las zonas sin datos
  const n = w * h, out = new Float32Array(n), falta = new Float32Array(n).fill(1);
  const vc = mapa(n, i => v[i] * conf[i]);
  for (const f of [0, .012, .04, .12, .4]) {
    const r = f * Math.max(w, h);
    const a = f ? caja(vc, w, h, r) : vc, c = f ? caja(conf, w, h, r) : conf;
    for (let i = 0; i < n; i++) if (falta[i] > 0 && c[i] > 1e-4) {
      const t = Math.min(falta[i], f ? Math.min(1, c[i] * 6) : c[i]);
      out[i] += t * a[i] / c[i]; falta[i] -= t;
    }
  }
  return mapa(n, i => falta[i] < .999 ? out[i] / (1 - falta[i]) : 0);
}
function percentil(arr, p) {
  if (!arr.length) return 0;
  const a = Float32Array.from(arr).sort();
  return a[Math.min(a.length - 1, Math.floor(p * a.length))];
}
function tensor(bitmap, w, h, media, desv) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(bitmap, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = w * h, t = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) t[k * n + i] = (d[i * 4 + k] / 255 - media[k]) / desv[k];
  return { t: new ort.Tensor('float32', t, [1, 3, h, w]), d };
}
const mult = (v, m) => Math.max(m, Math.round(v / m) * m);

/* ---------- análisis ---------- */
async function analizar(bitmap, avisar) {
  const { width: bw, height: bh } = bitmap, largo = Math.max(bw, bh), corto = Math.min(bw, bh);

  avisar('persona');
  const e = Math.min(512 / corto, 960 / largo), pw = mult(bw * e, 32), ph = mult(bh * e, 32);
  const per = await usar('persona', tensor(bitmap, pw, ph, [.5, .5, .5], [.5, .5, .5]).t);

  avisar('fondo');
  const z = 518 / largo, dw = mult(bw * z, 14), dh = mult(bh * z, 14);
  const pro = await usar('profundidad', tensor(bitmap, dw, dh, [.485, .456, .406], [.229, .224, .225]).t);
  const [oh, ow] = pro.dims.slice(-2);

  const s = 768 / largo, W = Math.max(8, Math.round(bw * s)), H = Math.max(8, Math.round(bh * s)), n = W * H;
  const { d: px } = tensor(bitmap, W, H, [0, 0, 0], [1, 1, 1]);
  const luz = mapa(n, i => (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255);
  let m = escalar(per.datos, pw, ph, W, H).map(v => Math.min(1, Math.max(0, v)));
  let d = escalar(pro.datos, ow, oh, W, H);

  // La persona principal: distancia mediana dentro de la silueta.
  const dentro = []; for (let i = 0; i < n; i += 3) if (m[i] > .9) dentro.push(d[i]);
  const hay = dentro.length * 3 > n * .012;
  if (!hay) m = new Float32Array(n);
  const ref = Math.max(1e-3, hay ? percentil(dentro, .5) : percentil(d.filter((_, i) => i % 5 === 0), .85));
  d = d.map(v => v / ref);
  // Gente lejana que también se haya detectado: no es la persona principal.
  if (hay) { const sd = caja(d, W, H, 3); m = m.map((v, i) => v * Math.min(1, Math.max(0, (sd[i] - .4) / .15))); }

  const mb = caja(m, W, H, W * .012);
  const fondo = rellenar(d, mapa(n, i => mb[i] < .04 ? 1 : 0), W, H);
  const fig = hay ? rellenar(d, mapa(n, i => mb[i] > .96 ? 1 : 0), W, H) : fondo;
  const fondoFino = guiado(luz, fondo, W, H, 8, 2e-3);
  const suave = caja(caja(m, W, H, W * .02), W, H, W * .02);

  const datos = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { datos[i * 4] = fondoFino[i]; datos[i * 4 + 1] = fig[i]; datos[i * 4 + 2] = m[i]; datos[i * 4 + 3] = suave[i]; }

  // Cuánta luz de flash necesita la persona para verse bien expuesta.
  const lin = []; for (let i = 0; i < n; i += 5) if (hay ? m[i] > .9 : d[i] > .7) lin.push(luz[i] ** 2.2);
  const ganancia = Math.min(2.4, Math.max(.95, .72 / Math.max(.05, percentil(lin, .9))));

  // Dónde poner las luces cálidas: zonas lejanas del fondo que no sean cielo.
  const focos = [];
  for (let k = 0; k < 2; k++) {
    let mejor = null;
    for (let gy = 2; gy < 14; gy++) for (let gx = 1; gx < 16; gx++) {
      const x = gx / 16, y = gy / 20, i = Math.floor(y * H) * W + Math.floor(x * W);
      const cielo = fondoFino[i] < .1 && luz[i] > .62;
      if (cielo || suave[i] > .1) continue;
      if (focos.some(f => Math.abs(f[0] - x) < .35)) continue;
      const p = (1.2 - Math.min(1, fondoFino[i])) * (.5 + luz[i]) * (1 - suave[i]) * (1 - Math.abs(y - .3));
      if (!mejor || p > mejor[2]) mejor = [x, y, p];
    }
    focos.push(mejor ? [mejor[0], mejor[1], k ? .7 : 1] : [0, 0, 0]);
  }
  // La sombra cae hacia el lado con más pared libre.
  let izq = 0, der = 0, cx = 0, cm = 0;
  for (let i = 0; i < n; i++) { cx += m[i] * (i % W); cm += m[i]; }
  cx = cm ? cx / cm : W / 2;
  for (let i = 0; i < n; i += 7) if (m[i] < .1 && Math.abs(i % W - cx) < W * .4) { if (i % W < cx) izq += fondoFino[i]; else der += fondoFino[i]; }
  // ¿Hay pared cerca, detrás de la cabeza y los hombros? Sin pared no hay sombra creíble.
  let arriba = H, abajo = 0;
  for (let i = 0; i < n; i++) if (m[i] > .9) { const y = i / W | 0; if (y < arriba) arriba = y; if (y > abajo) abajo = y; }
  const cerca = [];
  for (let y = arriba; y < arriba + (abajo - arriba) * .45; y++) for (let x = 0; x < W; x += 2) { const i = y * W + x; if (m[i] < .05 && suave[i] > .02) cerca.push(fondoFino[i]); }
  const muro = Math.min(1, Math.max(0, (percentil(cerca, .5) - .18) / .15));
  return { datos, W, H, hay, ganancia, focos, muro, lado: der >= izq ? 1 : -1 };
}

async function borrar(rgba, masc, avisar) { // 512×512; masc 1 = quitar
  await bajar('borrar', avisar);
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
        const total = TAM.persona + TAM.profundidad;
        await bajar('persona', n => postMessage({ progreso: n / total }));
        await bajar('profundidad', n => postMessage({ progreso: (TAM.persona + n) / total }));
        postMessage({ id, r: true });
      } else if (op === 'analizar') {
        const r = await analizar(data.bitmap, fase => postMessage({ fase }));
        data.bitmap.close();
        postMessage({ id, r }, [r.datos.buffer]);
      } else if (op === 'borrar') {
        const r = await borrar(data.rgba, data.masc, n => postMessage({ progresoBorrar: n / TAM.borrar }));
        postMessage({ id, r }, [r.buffer]);
      }
    } catch (err) { console.error(err); postMessage({ id, error: String(err?.message || err) }); }
  });
};
