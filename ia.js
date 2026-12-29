// Trabajo pesado en segundo plano, dentro del móvil: detectar a la persona, pasar la luz y borrar objetos.
import * as ort from './lib/ort.wasm.min.mjs';
import { escena, iluminar } from './local.js';
import { caras, retocar } from './cara.js';
import { quitar } from './borrar.js';
import { fundir, nuevos, parecido, cuerpoIgual, quemado, inventado } from './fundir.js';
import { guiar, empaqueta } from './guiar.js';
import { pedirIA } from './nube.js';

ort.env.wasm.wasmPaths = new URL('./lib/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const CACHE = 'modelos-v1';
const TAM = { persona: 12984781, borrar: 29546882, caras: 229738, puntos: 4920979, profundidad: 27258801, objeto: 9907157, elegir: 10683819 };
const DOBLES = ['objeto', 'elegir']; // el modelo y sus pesos, juntos en un .bin

const enCurso = new Map(); // si dos partes piden el mismo archivo a la vez, se descarga una sola
function bajar(nombre, avisar) { if (!enCurso.has(nombre)) enCurso.set(nombre, traer(nombre, avisar).finally(() => enCurso.delete(nombre))); return enCurso.get(nombre); }
async function traer(nombre, avisar) {
  const url = new URL(`./modelos/${nombre}.${DOBLES.includes(nombre) ? 'bin' : 'onnx'}`, import.meta.url).href;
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
  const { t } = tensor(bitmap, W, H, [.5, .5, .5], [.5, .5, .5]), datos = (await sesion.run({ [sesion.inputNames[0]]: t }))[sesion.outputNames[0]].data, masc = new Uint8Array(W * H);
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
  if (hay) { // a contraluz el pelo se quema en blanco y se confunde con el cielo: se rellenan las muescas de arriba de la cabeza
    const n = W * H, f = t.data, blanco = i => Math.min(f[i], f[i + n], f[i + 2 * n]) > .6, r = Math.round(Math.max(W, H) * .014), R = Math.round(Math.max(W, H) * .03), lleno = [], encima = (a, b, y) => { if (y >= 0) for (let x = Math.max(0, a); x <= Math.min(W - 1, b); x++) if (masc[y * W + x] > 127) return true; return false; }; // entre dos personas, o entre el brazo y el cuerpo, no se rellena
    for (let y = 1; y < H - r - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (masc[i] > 200 || !blanco(i)) continue;
      let ab = 1, iz = 1, de = 1; while (ab <= r && masc[i + ab * W] <= 200) ab++; if (ab > r) continue;
      let cl = 0; for (let v = ab + 2; v < ab + 8; v++) { const j = Math.min(n - 1, i + v * W); cl += (f[j] + f[j + n] + f[j + 2 * n]) / 18; } if (cl < 0) continue; // pelo oscuro y nítido: ese claro es cielo de verdad entre los rizos
      while (iz <= R && x - iz >= 0 && masc[i - iz] <= 200) iz++; while (de <= R && x + de < W && masc[i + de] <= 200) de++;
      if (iz <= R && de <= R && iz + de <= R * 1.4 && x - iz >= 0 && x + de < W && ![2, 4, 7].some(v => encima(x - R, x + R, y - v * r))) lleno.push(i);
    }
    for (const i of lleno) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const j = i + b * W + a; if (!a && !b || masc[j] > 90) masc[j] = 255; }
    for (const i of lleno) if (masc[i - W] < 128) masc[i - W] = 128; // borde suave
  }
  return { masc, W, H, hay };
}

/* ---------- distancia: qué está cerca (1) y qué lejos (0) ---------- */
async function profundidad(bitmap, avisar, lado = 392) {
  const e = lado / Math.max(bitmap.width, bitmap.height), W = mult(bitmap.width * e, 14), H = mult(bitmap.height * e, 14), t = tensor(bitmap, W, H, [.485, .456, .406], [.229, .224, .225]).t;
  await bajar('profundidad', avisar); const { datos, dims } = await usar('profundidad', t), [h, w] = dims.slice(-2), o = Float32Array.from(datos).sort(), a = o[o.length * .01 | 0], b = o[o.length * .99 | 0];
  return { z: Float32Array.from(datos, v => Math.max(0, Math.min(1.1, (v - a) / (b - a || 1)))), W: w, H: h };
}

let sRelleno = null;
async function rellenar(rgba, masc) { // 512×512; masc 1 = quitar. Imagina a grandes rasgos lo que hay detrás
  const n = 512 * 512, img = new Uint8Array(3 * n), mk = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    mk[i] = masc[i] ? 0 : 255; // este modelo usa 255 = conservar
    for (let k = 0; k < 3; k++) img[k * n + i] = rgba[i * 4 + k];
  }
  sRelleno ??= await ort.InferenceSession.create(await bajar('borrar'), { executionProviders: ['wasm'] });
  const r = await sRelleno.run({ image: new ort.Tensor('uint8', img, [1, 3, 512, 512]), mask: new ort.Tensor('uint8', mk, [1, 1, 512, 512]) }), datos = r[sRelleno.outputNames[0]].data;
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = datos[k * n + i]; out[i * 4 + 3] = 255; }
  return out;
}

/* ---------- qué objeto hay debajo del dedo (EdgeTAM, de Meta) ---------- */
async function doble(nombre, avisar) {
  const d = await bajar(nombre, avisar), n = new DataView(d.buffer).getUint32(0, true), real = { objeto: 'vision_encoder_fp16', elegir: 'prompt_encoder_mask_decoder_fp16' }[nombre];
  return ort.InferenceSession.create(d.slice(4, 4 + n), { executionProviders: ['wasm'], externalData: [{ path: real + '.onnx_data', data: d.subarray(4 + n) }] });
}
let vista = null, vistaDe = null; // la foto ya «mirada»: sirve para todo lo que se pinte en ella
async function mirar(bitmap, llave, avisar) {
  if (vista && vistaDe === llave) return; vista = null; vistaDe = llave; await sesion?.release(); await sPuntos?.release(); sesion = sPuntos = null; // libera memoria
  const s = await doble('objeto', avisar.objeto); try { const r = await s.run({ [s.inputNames[0]]: tensor(bitmap, 1024, 1024, [.485, .456, .406], [.229, .224, .225]).t }); vista = {}; for (const k in r) vista[k] = r[k]; } finally { await s.release(); }
}
async function borrar({ bitmap, trazos, masc, llave, verlo, clave }, avisar) {
  await mirar(bitmap, llave, avisar); await bajar('elegir', avisar.elegir); await bajar('borrar', avisar.borrar); postMessage({ progresoBorrar: 1 }); let s = null;
  const elegir = async puntos => {
    s ??= await doble('elegir'); const n = puntos.length;
    const r = await s.run({ ...vista, input_points: new ort.Tensor('float32', Float32Array.from(puntos.flat()), [1, 1, n, 2]), input_labels: new ort.Tensor('int64', new BigInt64Array(n).fill(1n), [1, 1, n]), input_boxes: new ort.Tensor('float32', new Float32Array(0), [1, 0, 4]) });
    return { m: Float32Array.from(r.pred_masks.data), iou: Array.from(r.iou_scores.data) };
  };
  let fallo = null; const hoja = rgba => { const c = new OffscreenCanvas(512, 512); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), 512, 512), 0, 0); return c; };
  const imaginar = clave && (async (rgba, hueco, intento, grande) => { // el recorte con un hueco de un color que no existe en las fotos: la IA lo rellena continuando lo de alrededor
    if (fallo) return null; const d = new Uint8ClampedArray(rgba); for (let i = 0; i < hueco.length; i++) if (hueco[i]) { d[i * 4] = 255; d[i * 4 + 1] = 0; d[i * 4 + 2] = 255; }
    try { const img = await pedirIA({ foto: await hoja(d).convertToBlob({ type: 'image/jpeg', quality: .95 }), receta: 'hueco', ancho: grande ? 1024 : 512, alto: grande ? 1024 : 512, semilla: 7 + intento, clave }), c = new OffscreenCanvas(img.width, img.height); c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0); img.close(); return c; } catch (e) { fallo = e.tipo ?? 'ia'; console.warn('borrar', fallo); return null; }
  });
  const objetos = async (rgba, puntos) => { // segunda mirada, a lo ya rellenado
    const v = {}, o = await doble('objeto'), r = await o.run({ [o.inputNames[0]]: tensor(hoja(rgba), 1024, 1024, [.485, .456, .406], [.229, .224, .225]).t }); for (const k in r) v[k] = r[k]; await o.release(); s ??= await doble('elegir'); const L = [];
    for (const [x, y] of puntos) { const q = await s.run({ ...v, input_points: new ort.Tensor('float32', Float32Array.of(x * 2, y * 2), [1, 1, 1, 2]), input_labels: new ort.Tensor('int64', new BigInt64Array(1).fill(1n), [1, 1, 1]), input_boxes: new ort.Tensor('float32', new Float32Array(0), [1, 0, 4]) }); L.push({ m: q.pred_masks.data, iou: Array.from(q.iou_scores.data), w: q.pred_masks.dims.at(-1) }); }
    return L;
  };
  try { const r = await quitar({ foto: bitmap, trazos, persona: masc, elegir, rellenar, imaginar, objetos, verlo }); r.fallo = fallo; return r; } finally { await s?.release(); await sRelleno?.release(); sRelleno = null; }
}

/* ---------- caras ---------- */
let sPuntos = null;
async function puntosDe(bitmap, r) { // r: centro, lado y giro del recorte → 478 puntos en píxeles de la foto
  const c = new OffscreenCanvas(256, 256), x = c.getContext('2d', { willReadFrequently: true }), k = 256 / r.l; x.imageSmoothingQuality = 'high';
  x.translate(128, 128); x.rotate(-r.a); x.scale(k, k); x.translate(-r.x, -r.y); x.drawImage(bitmap, 0, 0);
  const d = x.getImageData(0, 0, 256, 256).data, t = new Float32Array(256 * 256 * 3); for (let i = 0, j = 0; i < d.length; i += 4) { t[j++] = d[i] / 255; t[j++] = d[i + 1] / 255; t[j++] = d[i + 2] / 255; }
  const o = await sPuntos.run({ [sPuntos.inputNames[0]]: new ort.Tensor('float32', t, [1, 256, 256, 3]) }), v = Object.values(o), q = v.find(z => z.data.length === 1434).data, cs = Math.cos(r.a) / k, sn = Math.sin(r.a) / k;
  return Array.from({ length: 478 }, (_, i) => { const a = q[i * 3] - 128, b = q[i * 3 + 1] - 128; return [r.x + a * cs - b * sn, r.y + a * sn + b * cs, q[i * 3 + 2] / k]; });
}
// Como hace la cámara de un móvil: si con la luz nueva las caras casi no se ven, sube un poco la exposición de toda la foto
function aclara(d, w, h, cs) {
  const L = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; let s = 0, n = 0;
  for (const { r } of cs) { const R = r.l * .24; let t = 0, k = 0; for (let y = Math.max(0, r.y - R | 0); y < Math.min(h, r.y + R); y++) for (let x = Math.max(0, r.x - R | 0); x < Math.min(w, r.x + R); x++) { const j = (y * w + x) * 4; t += .21 * L(d[j]) + .72 * L(d[j + 1]) + .07 * L(d[j + 2]); k++; } if (k) { s += t / k; n++; } }
  if (!n) return { claridad: 1, seVe: 1 }; const g = Math.min(2.1, Math.max(1, .058 / (s / n + 1e-4))), seVe = Math.min(1, s / n * g / .058); if (g < 1.06) return { claridad: 1, seVe }; // seVe: por debajo de 0,5 las caras siguen casi a oscuras
  const T = Uint8Array.from({ length: 256 }, (_, v) => { const q = 1 - (1 - L(v)) ** g; return Math.round(255 * (q <= .0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - .055)); }); for (let i = 0; i < d.length; i++) if ((i & 3) < 3) d[i] = T[d[i]]; return { claridad: +g.toFixed(2), seVe };
}
async function siluetaIA(A, w, h) { // dónde ha puesto la IA a las personas: con el fondo muy oscuro se aclara antes de mirar
  const B = new ImageData(new Uint8ClampedArray(A), w, h), d = B.data; let m = 0; for (let i = 0; i < d.length; i += 16) m += d[i + 1]; m /= d.length / 16; if (m < 70) { const T = Uint8Array.from({ length: 256 }, (_, v) => 255 * (v / 255) ** (m < 35 ? .5 : .7)); for (let i = 0; i < d.length; i++) if ((i & 3) < 3) d[i] = T[d[i]]; }
  const b = await createImageBitmap(B), g = await analizar(b, 384); b.close(); return g.hay ? { m: Float32Array.from(g.masc, v => v / 255), w: g.W, h: g.H } : null;
}
async function carasDe(bitmap, todas) { // dónde está cada cara y sus 478 puntos, con relieve (la tercera medida: negativa, hacia la cámara)
  const W0 = bitmap.width, H0 = bitmap.height, e = Math.min(1.6, 960 / Math.max(W0, H0)), W = mult(W0 * e, 32), H = mult(H0 * e, 32), c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(bitmap, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, n = W * H, t = new Float32Array(3 * n); for (let i = 0; i < n; i++) { t[i] = d[i * 4 + 2]; t[n + i] = d[i * 4 + 1]; t[2 * n + i] = d[i * 4]; }
  const sd = await ort.InferenceSession.create(await bajar('caras'), { executionProviders: ['wasm'] }), sal = await sd.run({ input: new ort.Tensor('float32', t, [1, 3, H, W]) }); await sd.release();
  const kx = W0 / W, ky = H0 / H, cabe = f => f.w * kx > 42 || f.w * kx > W0 * .05, lista = caras(sal, W, H).filter(f => todas ? f.w * kx > 14 : cabe(f)); if (!lista.length) return [];
  sPuntos ??= await ort.InferenceSession.create(await bajar('puntos'), { executionProviders: ['wasm'] });
  const L = [];
  for (const f of lista) {
    let r = { x: f.x * kx, y: f.y * ky, l: Math.max(f.w * kx, f.h * ky) * 1.45, a: Math.atan2((f.oi[1] - f.od[1]) * ky, (f.oi[0] - f.od[0]) * kx) }, P; if (!cabe(f)) { L.push({ fw: f.w * kx, r }); continue; } // muy pequeña: basta con saber dónde está
    for (let i = 0; i < 2; i++) { P = await puntosDe(bitmap, r); const a = Math.atan2(P[263][1] - P[33][1], P[263][0] - P[33][0]), xs = P.map(q => q[0]), ys = P.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); r = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, l: Math.max(x1 - x0, y1 - y0) * 1.5, a }; }
    const fw = Math.max(Math.hypot(P[454][0] - P[234][0], P[454][1] - P[234][1]), Math.hypot(P[152][0] - P[10][0], P[152][1] - P[10][1]) * .74); L.push({ P, fw, r });
  }
  return L;
}
async function cara(bitmap, masc) { // busca las caras y calcula lo que se puede retocar en cada una
  const W0 = bitmap.width, H0 = bitmap.height, L = await carasDe(bitmap); if (!L.length) return null;
  // Todas las caras comparten escala; la mayor se calcula con unos 480 puntos de ancho
  const g = Math.min(1, 480 / Math.max(...L.map(f => f.fw))); let X0 = W0, Y0 = H0, X1 = 0, Y1 = 0;
  for (const f of L) { const m = f.fw * .07, xs = f.P.map(q => q[0]), ys = f.P.map(q => q[1]), u = f.P[10], v = f.P[152], dx = (u[0] - v[0]) * .16, dy = (u[1] - v[1]) * .16; xs.push(u[0] + dx); ys.push(u[1] + dy); f.c = [Math.max(0, Math.floor((Math.min(...xs) - m) * g)), Math.max(0, Math.floor((Math.min(...ys) - m) * g)), Math.min(Math.floor(W0 * g), Math.ceil((Math.max(...xs) + m) * g)), Math.min(Math.floor(H0 * g), Math.ceil((Math.max(...ys) + m) * g))]; X0 = Math.min(X0, f.c[0]); Y0 = Math.min(Y0, f.c[1]); X1 = Math.max(X1, f.c[2]); Y1 = Math.max(Y1, f.c[3]); }
  const w = X1 - X0, h = Y1 - Y0, fino = new Uint8Array(w * h * 4).fill(127.5), vivo = new Uint8Array(w * h * 4).fill(127.5), z = 3, tw = Math.ceil(w / z), th = Math.ceil(h / z), tono = new Float32Array(tw * th * 4); for (let i = 3; i < vivo.length; i += 4) vivo[i] = 0; let hechas = 0; const vistas = [];
  for (const f of L) {
    const [a, b, a1, b1] = f.c, cw = a1 - a, ch = b1 - b; if (cw < 24 || ch < 24) continue;
    const k = new OffscreenCanvas(cw, ch), q = k.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(bitmap, a / g, b / g, cw / g, ch / g, 0, 0, cw, ch);
    let per = null; if (masc?.hay) { per = new Float32Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) per[y * cw + x] = masc.masc[Math.min(masc.H - 1, (y + b) / g / H0 * masc.H | 0) * masc.W + Math.min(masc.W - 1, (x + a) / g / W0 * masc.W | 0)] / 255; }
    const R = retocar(q.getImageData(0, 0, cw, ch).data, cw, ch, f.P.map(q => [q[0] * g - a, q[1] * g - b]), f.fw * g, per); if (!R) continue; hechas++; vistas.push(+R.vista.toFixed(2));
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = (y * cw + x) * 4, j = ((y + b - Y0) * w + x + a - X0) * 4; for (let c = 0; c < 4; c++) { if (Math.abs(R.fino[i + c] - 127.5) > Math.abs(fino[j + c] - 127.5)) fino[j + c] = R.fino[i + c]; if (c === 3 ? R.vivo[i + c] > vivo[j + c] : Math.abs(R.vivo[i + c] - 127.5) > Math.abs(vivo[j + c] - 127.5)) vivo[j + c] = R.vivo[i + c]; } }
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const u = x * z + (z >> 1) + X0 - a, v = y * z + (z >> 1) + Y0 - b; if (u < 0 || v < 0 || u >= cw || v >= ch) continue; const i = v * cw + u, j = (y * tw + x) * 4; for (let c = 0; c < 3; c++) if (Math.abs(R.tono[c][i]) > Math.abs(tono[j + c])) tono[j + c] = R.tono[c][i]; }
  }
  return hechas ? { fino, vivo, tono, w, h, tw, th, caja: [X0 / g / W0, Y0 / g / H0, w / g / W0, h / g / H0], n: hechas, vistas, puntos: L.map(f => f.P) } : null;
}

// Guarda los números en media precisión: ocupa la mitad y la gráfica los usa así igualmente
function mitad(f) {
  const o = new Uint16Array(f.length), u = new Uint32Array(f.buffer, f.byteOffset, f.length);
  for (let i = 0; i < f.length; i++) { const x = u[i], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112; o[i] = e <= 0 ? (e < -10 ? s : s | ((x & 0x7fffff | 0x800000) >> 1 - e) + 0x1000 >> 13) : e >= 31 ? s | 0x7bff : s | Math.min(0x7bff, (e << 10 | x >>> 13 & 1023) + (x >>> 12 & 1)); }
  return o;
}

const avisos = {}; { const L = ['objeto', 'elegir', 'borrar'], todo = L.reduce((t, n) => t + TAM[n], 0); let antes = 0; for (const n of L) { const a = antes; avisos[n] = v => postMessage({ progresoBorrar: (a + v) / todo }); antes += TAM[n]; } }
let esc = null, cola = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.op === 'traer') { (async () => { for (const n of ['objeto', 'elegir', 'borrar']) await bajar(n, avisos[n]); })().then(() => postMessage({ id: data.id, r: true }), err => postMessage({ id: data.id, error: String(err?.message || err) })); return; } // fuera de la cola: mientras se descarga el borrador, las luces siguen funcionando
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
      } else if (op === 'escena') { // distancia y cielo: una vez por foto
        esc = null; const prof = await profundidad(data.bitmap, n => postMessage({ progresoLuz: n / TAM.profundidad })), k = data.w / data.bitmap.width;
        const cs = (await carasDe(data.bitmap).catch(e => { console.error(e); return []; })).map(f => ({ P: f.P.map(q => q.map(v => v * k)), fw: f.fw * k })); data.bitmap.close(); // sin caras, las luces salen igual
        const { fijas, ...e } = escena(data.O, data.P, prof, data.w, data.h, cs); esc = e; esc.gente = data.P; for (const k in fijas) if (fijas[k] instanceof Float32Array) fijas[k] = mitad(fijas[k]);
        postMessage({ id, r: fijas }, Object.values(fijas).filter(v => v?.buffer).map(v => v.buffer));
      } else if (op === 'luz') { // la luz elegida, sobre esa misma escena
        const r = iluminar(esc, data.q, data.espejo); r.per = mitad(r.per); r.fon = mitad(r.fon); if (r.loc) r.loc = mitad(r.loc);
        postMessage({ id, r }, [r.per, r.fon, r.loc].filter(Boolean).map(v => v.buffer));
      } else if (op === 'fundir' && data.guiada) { // de noche: toda la luz es la de la IA y todo el dibujo, el de la foto (guiar.js)
        const { O, A, w, h } = data, cs = await carasDe(data.bitmap, true).catch(e => { console.error(e); return []; }); data.bitmap.close(); const b = await createImageBitmap(new ImageData(new Uint8ClampedArray(A), w, h)), ca = await carasDe(b, true).catch(e => { console.error(e); return []; }), genteIA = esc?.gente ? await siluetaIA(A, w, h) : null; b.close();
        const g = guiar(O, A, w, h, { cs, ca, gente: esc?.gente && { m: esc.gente, w: esc.w, h: esc.h }, genteIA, flash: !!data.flash }), { fus, det } = empaqueta(g, w, h), [dr, dg, db] = det.map(mitad), f8 = new Uint8Array(fus.buffer);
        postMessage({ id, r: { fus: f8, dr, dg, db, nota: g.juez.nota, juez: g.juez, caras: cs.length, encaje: g.encaje } }, [f8.buffer, dr.buffer, dg.buffer, db.buffer]);
      } else if (op === 'fundir') { // une la foto con la luz de la IA y puntúa el resultado, de 0 a 1
        const { O, A, w, h } = data, cs = await carasDe(data.bitmap, true).catch(e => { console.error(e); return []; }), caras = cs.map(({ fw, r }) => ({ x: r.x, y: r.y, r: r.l * .8, peso: Math.max(0, Math.min(1, (190 - fw) / 80)) })).filter(c => c.peso > 0), cielo = esc?.cielo && { m: esc.cielo, w: esc.w, h: esc.h }; data.bitmap.close();
        const rostros = cs.map(({ P, fw, r }) => ({ x: P ? (P[10][0] + P[152][0]) / 2 : r.x, y: P ? (P[10][1] + P[152][1]) / 2 : r.y, a: r.a, fw })), gente = esc?.gente && { m: esc.gente, w: esc.w, h: esc.h };
        const mira = m => cs.filter(f => f.fw > 110).map(({ P, fw }) => { // en la franja de los ojos es donde más se nota: unas gafas que no estaban, otra mirada
          const x = (P[33][0] + P[263][0]) / 2, y = (P[33][1] + P[263][1]) / 2, a = Math.atan2(P[263][1] - P[33][1], P[263][0] - P[33][0]), kx = m.nw / w, co = Math.cos(a), se = Math.sin(a);
          const media = (v0, v1) => { let s = 0, n = 0; for (let v = v0; v <= v1; v += .03) for (let u = -.62; u <= .62; u += .03) { const X = Math.round((x + fw * (u * co - v * se)) * kx), Y = Math.round((y + fw * (u * se + v * co)) * kx); if (X >= 0 && Y >= 0 && X < m.nw && Y < m.nh && (!gente || gente.m[Math.min(gente.h - 1, Y / m.nh * gente.h | 0) * gente.w + (X / m.nw * gente.w | 0)] > .95)) { s += m.nuevo[Y * m.nw + X]; n++; } } return n ? s / n : 0; };
          return { x, y, a, fw, mal: media(-.24, .24), resto: media(.27, .8) }; // y de los ojos a la barbilla, si es la misma cara
        }), peor = (L, q) => Math.max(0, ...L.map(f => f[q])), puntos = (p, r) => Math.max(0, Math.min(1, 1 - (p - .1) * 6)) * Math.min(1, r.sigue * 4);
        const genteIA = gente ? await siluetaIA(A, w, h) : null;
        const r = fundir(O, A, w, h, { cielo, caras, gente, genteIA, rostros, calor: data.calor, noche: data.noche }), L = mira(nuevos(O, r.fus, w, h)), antes = peor(L, 'mal'), resto = peor(L, 'resto'), p = Math.max(antes, resto); // se mira el resultado, no lo que ha mandado la IA
        // Cada cara se compara con la de la foto: por debajo de 0,87 resta nota; con 0,7 la foto se rechaza. Lo inventado (pelo) resta desde 0,04; con 0,16 se rechaza. Y el cuerpo: si cambia más de un tercio, tampoco vale
        const igual = Math.min(1, ...parecido(O, r.fus, w, h, rostros, gente)), cuerpo = cuerpoIgual(O, r.fus, w, h, gente), pelo = inventado(O, A, r.fus, w, h, rostros, gente), persona = puntos(p, r) * Math.max(0, Math.min(1, 1 - (pelo - .04) * 8)) * Math.max(0, Math.min(1, (igual - .7) * 6)) * Math.max(0, Math.min(1, (cuerpo - .5) * 6));
        const orillas = r.orillas; if (orillas) for (const k of ['cie', 'gep', 'gef']) if (orillas[k]) orillas[k] = mitad(orillas[k]); // en coma flotante corta
        const fus = new Uint8Array(r.fus.buffer), { claridad, seVe } = aclara(fus, w, h, cs), blanco = quemado(O, fus, w, h, rostros), nota = Math.min(persona, .34 + .5 * seVe) * Math.max(.4, Math.min(1, 1.1 - 5 * blanco)); // caras a oscuras o media foto en blanco: se pide otra
        postMessage({ id, r: { fus, claridad, nota, ojos: p, antes, resto, igual, cuerpo, seVe, blanco, pelo, encaje: r.encaje, sigue: r.sigue, caras: cs.length, orillas, mancha: r.mancha, vira: r.vira } }, [fus.buffer, ...(orillas ? [orillas.cie, orillas.gep, orillas.gef].filter(Boolean).map(v => v.buffer) : [])]);
      } else if (op === 'cara') {
        const r = await cara(data.bitmap, data.masc); data.bitmap.close();
        postMessage({ id, r }, r ? [r.fino.buffer, r.vivo.buffer, r.tono.buffer] : []);
      } else if (op === 'mirar') { // mientras se pinta con el dedo: deja la foto mirada
        await mirar(data.bitmap, data.llave, avisos); data.bitmap.close(); postMessage({ id, r: true });
      } else if (op === 'borrar') {
        const r = await borrar(data, avisos); data.bitmap.close();
        postMessage({ id, r }, r.T.map(t => t.d.buffer));
      }
    } catch (err) { console.error(err); postMessage({ id, error: String(err?.message || err) }); }
  });
};
