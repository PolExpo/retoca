// Borrar lo que se pinta con el dedo. Tres pasos:
// 1) entender qué es lo pintado (un objeto entero, unas nubes o una mancha),
// 2) imaginar a grandes rasgos qué hay detrás (modelo «borrar»),
// 3) rellenar copiando trozos reales de la misma foto, a tamaño completo, para que no quede borroso.
import { caja, suave, zonaCielo } from './luz.js';

const lim = (v, a, b) => v < a ? a : v > b ? b : v, escalon = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hoja = (w, h) => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return [c, x]; };
const leer = (f, x, y, l, a, w, h) => { const [, q] = hoja(w, h); q.drawImage(f, x, y, l, a, 0, 0, w, h); return q.getImageData(0, 0, w, h).data; };
// Cambia de tamaño un mapa de números. La zona (x,y,l,a) va en unidades del mapa
function estira(m, W, H, x0, y0, l, a, w, h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = lim(y0 + (y + .5) * a / h - .5, 0, H - 1), j = Math.min(H - 2, v | 0), fy = v - j;
    for (let x = 0; x < w; x++) { const u = lim(x0 + (x + .5) * l / w - .5, 0, W - 1), i = Math.min(W - 2, u | 0), fx = u - i, k = j * W + i; o[y * w + x] = (m[k] * (1 - fx) + m[k + 1] * fx) * (1 - fy) + (m[k + W] * (1 - fx) + m[k + W + 1] * fx) * fy; }
  }
  return o;
}
const crece = (m, w, h, r) => { // agranda una mancha en r puntos, con esquinas redondas
  const d = lejania(m, w, h), o = new Float32Array(m.length); for (let i = 0; i < o.length; i++) o[i] = d[i] <= r ? 1 : 0; return o;
};
function lejania(m, w, h) { // distancia aproximada al punto marcado más cercano
  const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = m[i] ? 0 : 1e6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - w] + 1); if (x) v = Math.min(v, d[i - w - 1] + 1.414); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 1.414); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x) v = Math.min(v, d[i + w - 1] + 1.414); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 1.414); } d[i] = v; }
  return d;
}
function manchas(m, w, h) { // separa en trozos que no se tocan
  const v = new Uint8Array(m.length), L = [];
  for (let i = 0; i < m.length; i++) if (m[i] && !v[i]) { const z = [i]; v[i] = 1; for (let k = 0; k < z.length; k++) { const j = z[k], x = j % w; for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (q >= 0 && q < m.length && m[q] && !v[q]) { v[q] = 1; z.push(q); } } L.push(z); }
  return L;
}

/* ---------- 1. entender lo pintado ---------- */
function centro(S, w, h, parte = .5) { // el eje del trazo: por donde pasó el dedo de verdad, sin los bordes
  const d = lejania(S.map(v => v ? 0 : 1), w, h); let m = 0; for (const v of d) if (v < 1e5) m = Math.max(m, v);
  return { C: S.map((v, i) => v && d[i] >= m * parte ? 1 : 0), grosor: m };
}
function repartidos(C, w, n) { // n puntos lo más separados posible
  const L = []; for (let i = 0; i < C.length; i++) if (C[i]) L.push(i); if (!L.length) return [];
  let cx = 0, cy = 0; for (const i of L) { cx += i % w; cy += i / w | 0; } cx /= L.length; cy /= L.length;
  const d = L.map(i => Math.hypot(i % w - cx, (i / w | 0) - cy)), P = [L[d.indexOf(Math.min(...d.slice(0, 1e5)))]], e = new Float32Array(L.length).fill(1e9);
  while (P.length < Math.min(n, L.length)) { const u = P[P.length - 1]; let b = 0, bi = 0; for (let k = 0; k < L.length; k++) { e[k] = Math.min(e[k], Math.hypot(L[k] % w - u % w, (L[k] / w | 0) - (u / w | 0))); if (e[k] > b) { b = e[k]; bi = k; } } if (b < 3) break; P.push(L[bi]); }
  return P;
}
async function objeto(S, w, h, elegir, zona) { // qué objeto entero hay debajo del trazo
  const { C, grosor } = centro(S, w, h), D = estira(crece(S, w, h, grosor * 1.1 + 3), w, h, 0, 0, w, h, 256, 256), c = estira(Float32Array.from(C), w, h, 0, 0, w, h, 256, 256).map(v => v > .4 ? 1 : 0), s = estira(Float32Array.from(S), w, h, 0, 0, w, h, 256, 256);
  const ci = zona ? estira(zona.Rc, w, h, 0, 0, w, h, 256, 256) : null, fondo = (m, o, a) => { let ce = 0, l = [0, 0, 0, 0]; for (let i = 0; i < 65536; i++) if (m[o + i] > 0) { if (ci?.[i] > .5) ce++; const x = i % 256, y = i >> 8; if (!x) l[0]++; if (x === 255) l[1]++; if (!y) l[2]++; if (y === 255) l[3]++; } return ce > a * .5 || l.filter(v => v > 70).length > 1 || a > 26000; };
  let falta = c.slice(), nC = 0, nS = 0; for (let i = 0; i < c.length; i++) { nC += c[i]; nS += s[i]; } if (!nC) return null;
  const T = new Float32Array(65536).fill(-9); let algo = false, enCielo = 0; const notas = []; if (ci) { for (let i = 0; i < 65536; i++) if (s[i] > .5 && ci[i] > .5) enCielo++; enCielo /= nS; }
  for (let ronda = 0; ronda < 4; ronda++) {
    let nF = 0; for (const v of falta) nF += v; if (nF < nC * .14) break;
    const pts = repartidos(falta, 256, ronda ? 4 : 7); if (!pts.length) break; let mejor = null;
    // Todos los puntos a la vez y, por si son varias cosas, también de uno en uno
    for (const g of pts.length > 1 ? [pts, [pts[0]], [pts[1]], pts.slice(0, 3)] : [pts]) {
      if (mejor?.nota > 1.95) break;
      const { m, iou } = await elegir(g.map(i => [(i % 256 + .5) * 4, ((i / 256 | 0) + .5) * 4]));
      for (let k = 0; k < iou.length; k++) {
        let a = 0, dentro = 0, cu = 0; for (let i = 0, o = k * 65536; i < 65536; i++) if (m[o + i] > 0) { a++; dentro += D[i]; cu += falta[i]; }
        if (!a) continue; const justo = dentro / a, cubre = cu / nF;
        if (justo < (enCielo > .4 ? .72 : .24) || cubre < .2 || iou[k] < .45 || fondo(m, k * 65536, a)) continue;
        const nota = cubre + .55 * justo + .5 * iou[k] + .2 * Math.min(1, a / nS); if (!mejor || nota > mejor.nota) mejor = { nota, k, m, justo, cubre, a, iou: iou[k] };
      }
    }
    if (!mejor) break; notas.push([+mejor.cubre.toFixed(2), +mejor.justo.toFixed(2), +mejor.iou.toFixed(2), mejor.a]);
    algo = true; for (let i = 0, o = mejor.k * 65536; i < 65536; i++) { T[i] = Math.max(T[i], mejor.m[o + i]); }
    const cerca = crece(T.map(v => v > 0 ? 1 : 0), 256, 256, 3); falta = falta.map((v, i) => v && !cerca[i] ? 1 : 0);
  }
  if (!algo) return null;
  const O = estira(T.map(v => lim(v, -8, 8)), 256, 256, 0, 0, 256, 256, w, h).map(v => v > 0 ? 1 : 0); for (const z of manchas(O, w, h)) if (!z.some(i => S[i])) for (const i of z) O[i] = 0; // lo que el dedo no ha tocado se queda
  O.notas = notas; O.enCielo = enCielo > .4; return O;
}

// La sombra que el objeto deja en el suelo también se va
function sombra(M, Lo, P, S, w, h) {
  let x0 = w, x1 = 0, y0 = h, y1 = 0, nM = 0; for (let i = 0; i < M.length; i++) if (M[i]) { nM++; const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const al = y1 - y0 + 1, R = Math.max(8, Math.max(x1 - x0, al) * .4), d = lejania(M, w, h), otros = P.map((v, i) => v > .4 && !(d[i] < 4) ? 1 : 0), dp = lejania(otros, w, h), desde = y1 - al * .3, L = [];
  const suelo = i => d[i] > 0 && d[i] < R && (i / w | 0) > desde && P[i] < .3; for (let i = 0; i < M.length; i++) if (suelo(i)) L.push(Lo[i]); if (L.length < 60) return M; L.sort((a, b) => a - b); const claro = L[L.length * .7 | 0], osc = L[L.length * .08 | 0]; if (claro - osc < .7) return M;
  const c = new Uint8Array(M.length), corte = claro - Math.max(.45, (claro - osc) * .4); for (let i = 0; i < c.length; i++) c[i] = suelo(i) && Lo[i] < corte && dp[i] > d[i] * .8 ? 1 : 0;
  const o = Float32Array.from(M); for (const z of manchas(c, w, h)) { let toca = 0, sale = 0, otra = 0; for (const i of z) { if (d[i] < 3.5) toca++; if (d[i] > R - 2) sale++; if (dp[i] < 5) otra++; } if (otra < 4 && toca > 2 && z.length > 12 && z.length < nM * .8 && sale < Math.sqrt(z.length) * .6) for (const i of z) o[i] = 1; }
  return o;
}

// Trocitos que no son fondo y han quedado pegados al borde (el canto de un enchufe, un reflejo)
function restos(M, g, P, w, h) {
  const m = Math.max(w, h), R = m * .03, d = lejania(M, w, h), fuera = Float32Array.from(M, (v, i) => d[i] > R && d[i] < R * 2.6 && P[i] < .3 ? 1 : 0), den = suave(fuera, w, h, Math.round(R)), c = new Uint8Array(M.length), D = new Float32Array(M.length);
  for (const k of g) { const a = suave(k.map((v, i) => v * fuera[i]), w, h, Math.round(R)); for (let i = 0; i < c.length; i++) if (d[i] > 0 && d[i] < R * 1.5 && den[i] > .01) D[i] = Math.max(D[i], Math.abs(k[i] - a[i] / den[i])); }
  const t = []; for (let i = 0; i < c.length; i++) if (fuera[i] && d[i] < R * 1.5) t.push(D[i]); t.sort((a, b) => a - b); const u = Math.max(.035, (t[t.length * .85 | 0] ?? 0) * 1.6); // en un fondo con mucho dibujo no se fía
  for (let i = 0; i < c.length; i++) c[i] = d[i] > 0 && D[i] > u && P[i] < .3 ? 1 : 0; const o = Float32Array.from(M);
  for (const z of manchas(c, w, h)) { let toca = 0, sale = 0; for (const i of z) { if (d[i] < 2) toca++; if (d[i] > R) sale++; } if (toca && sale < z.length * .1) for (const i of z) o[i] = 1; }
  return o;
}

// Ajusta un degradado (superficie de segundo grado) a unos puntos, cada uno con su peso
function ajuste(X, f, peso, freno) {
  const A = Array.from({ length: 6 }, () => new Float64Array(7)); for (let k = 0; k < X.length; k++) { const p = peso[k]; if (p < .01) continue; const x = X[k], v = f(k); for (let a = 0; a < 6; a++) { const t = p * x[a]; for (let b = 0; b < 6; b++) A[a][b] += t * x[b]; A[a][6] += t * v; } }
  for (let a = 3; a < 6; a++) A[a][a] += X.length * freno; // que no se dispare donde no hay datos
  for (let a = 0; a < 6; a++) { let p = a; for (let b = a + 1; b < 6; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b; [A[a], A[p]] = [A[p], A[a]]; for (let b = 0; b < 6; b++) if (b !== a) { const f = A[b][a] / (A[a][a] || 1e-9); for (let c = a; c < 7; c++) A[b][c] -= f * A[a][c]; } } return A.map((r, a) => r[6] / (r[a] || 1e-9));
}
const punto = (c, x) => c[0] * x[0] + c[1] * x[1] + c[2] * x[2] + c[3] * x[3] + c[4] * x[4] + c[5] * x[5];

/* ---------- nubes: el cielo limpio es un degradado, y eso se puede calcular ---------- */
function despejado(g, R, w, h) { // ajusta un degradado suave a los trozos de cielo sin nubes
  const base = (x, y) => [1, x, y, x * x, x * y, y * y], idx = []; for (let i = 0; i < R.length; i += 3) if (R[i] > .5) idx.push(i); if (idx.length < 300) return null;
  const X = idx.map(i => base((i % w) / w * 2 - 1, (i / w | 0) / h * 2 - 1)), peso = new Float32Array(idx.length).fill(1), azul = i => g[2][i] - g[0][i]; let co;
  const ajusta = f => ajuste(X, k => f(idx[k]), peso, .0015), val = punto; let limpio = 0;
  for (let it = 0; it < 14; it++) { // una nube es más clara y menos azul que el cielo de al lado: se va dejando fuera
    const cl = ajusta(i => g[0][i]), ca = ajusta(azul), t = it < 5 ? .06 : .028; limpio = 0;
    for (let k = 0; k < idx.length; k++) { const i = idx[k], a = g[0][i] - val(cl, X[k]), b = val(ca, X[k]) - azul(i), d = Math.max(a, b * 1.2, -a * .55); peso[k] = Math.exp(-((Math.max(0, d) / t) ** 2)); limpio += peso[k] > .5 ? 1 : 0; }
  }
  co = [0, 1, 2].map(c => ajusta(i => g[c][i])); const L = [0, 1, 2].map(() => new Float32Array(w * h));
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const b = base(x / w * 2 - 1, y / h * 2 - 1); for (let c = 0; c < 3; c++) L[c][i] = lim(val(co[c], b), 0, 1); }
  return { L, limpio: limpio / idx.length };
}
function nubes(g, zona, S, w, h) { // qué nubes toca el trazo y cómo sería el cielo sin ellas
  const n = w * h, R = zona.Rc, cie = despejado(g, R, w, h); if (!cie || cie.limpio < .05) return null;
  const N = new Float32Array(n), dentro = caja(R, w, h, 1); for (let i = 0; i < n; i++) if (R[i] > .5) N[i] = Math.max(g[0][i] - cie.L[0][i], (cie.L[2][i] - cie.L[0][i]) - (g[2][i] - g[0][i]), Math.abs(g[1][i] - cie.L[1][i]) * .8);
  let s = 0, nu = 0, ns = 0, os = 0; for (let i = 0; i < n; i++) if (S[i]) { s++; if (R[i] > .5) { ns++; if (N[i] > .035) nu++; } if (R[i] <= .5 || g[1][i] < cie.L[1][i] - .09) os++; } if (ns < s * .6 || (nu < ns * .2 && os > s * .02)) return null; // un pájaro, un cable o un avión no son nubes
  // Lo que ya es cielo limpio se respeta: el degradado calculado se corrige con el cielo real que tiene cerca
  const limpio = Float32Array.from(N, (v, i) => dentro[i] > .99 && v < .022 ? 1 : 0), den = suave(limpio, w, h, 24), den2 = suave(limpio, w, h, 7);
  const L = cie.L.map((l, c) => { const r = Float32Array.from(l, (v, i) => limpio[i] ? g[c][i] - v : 0), a = suave(r, w, h, 24), b = suave(r, w, h, 7); return l.map((v, i) => { const lj = a[i] / (den[i] + .06), ce = b[i] / (den2[i] + .02), t = Math.min(1, den2[i] * 4); return v + lj * (1 - t) + ce * t; }); });
  // La nube entera, no solo el trozo que rozó el dedo
  const { C, grosor } = centro(S, w, h), dS = lejania(S, w, h), cuerpo = Uint8Array.from(caja(N, w, h, 1), v => v > .03 ? 1 : 0), Z = new Float32Array(n); for (let i = 0; i < n; i++) if (S[i] && R[i] > .5) Z[i] = 1;
  for (const z of manchas(cuerpo, w, h)) { let t = 0; for (const j of z) t += C[j]; if (t > 8 && t > z.length * .075) for (const j of z) Z[j] = 1; else if (t > 4) for (const j of z) if (dS[j] < grosor * 1.6) Z[j] = 1; } // si solo se tocó una esquina de un banco enorme de nubes, se quita esa parte
  const q = suave(crece(Z, w, h, Math.max(3, w * .012)), w, h, Math.max(3, Math.round(w * .012)));
  return { L, Z: q.map(v => escalon(.12, .75, v)), limpio: cie.limpio };
}
function pintaCielo(f, W, H, nu, zona, w, h, azar) { // a tamaño completo, con el grano de la foto
  let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let i = 0; i < w * h; i++) if (nu.Z[i] > .004 && zona.Rc[i] > .01) { const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < x0) return null;
  const k = W / w, X = Math.floor(Math.max(0, x0 - 2) * k), Y = Math.floor(Math.max(0, y0 - 2) * k), l = Math.min(W, Math.ceil((x1 + 3) * k)) - X, a = Math.min(H, Math.ceil((y1 + 3) * k)) - Y, d = leer(f, X, Y, l, a, l, a), e = m => estira(m, w, h, X / k, Y / k, l / k, a / k, l, a);
  const Z = e(nu.Z), den = caja(zona.Rc, w, h, 2), R = e(zona.Rc), dentro = e(den.map(v => escalon(.9, 1, v))), L = nu.L.map(e), ve = [0, 1, 2].map(c => e(zona.So[c].map(v => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055))));
  // Grano: cuánto tiembla cada punto respecto a sus vecinos en el cielo liso de verdad
  const t = []; for (let y = 2; y < a - 2; y += 3) for (let x = 2; x < l - 2; x += 5) { const i = (y * l + x) * 4; if (dentro[y * l + x] > .99) t.push(Math.abs(d[i + 1] - (d[i - 3] + d[i + 5] + d[i + 1 - l * 4] + d[i + 1 + l * 4]) / 4)); } t.sort((p, q) => p - q); const gr = Math.min(5, (t[t.length * .4 | 0] ?? .5) * 1.7 + .35), ru = azar(l, a);
  for (let i = 0; i < l * a; i++) { const z = Z[i] * escalon(.02, .6, R[i]); if (z <= .002) continue; const j = i * 4, u = dentro[i]; for (let c = 0; c < 3; c++) { const o = d[j + c], li = L[c][i] * 255 + ru[i] * gr, bo = o * lim((L[c][i] + .02) / (ve[c][i] + .02), .3, 1.6); d[j + c] = o + ((bo * (1 - u) + li * u) - o) * z; } }
  return { x: X, y: Y, w: l, h: a, d };
}
const ruido = (w, h) => { const o = new Float32Array(w * h), a = new Float32Array(65536); for (let i = 0; i < a.length; i++) a[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random()); for (let y = 0, i = 0; y < h; y++) { const p = Math.random() * 65536 | 0; for (let x = 0; x < w; x++, i++) o[i] = a[p + x & 65535]; } return o; };

/* ---------- 3. rellenar con trozos de la propia foto ---------- */
// Para cada punto del hueco busca el trozo de foto que mejor encaja con lo que lo rodea y con la idea general de lo que hay detrás.
function nivel(rgb, guia, H, veto, w, h, r, paso) {
  const n = w * h, E = Float32Array.from(guia), Gb = new Float32Array(n * 3); // E: lo que se va formando
  for (let c = 0; c < 3; c++) { const p = new Float32Array(n); for (let i = 0; i < n; i++) p[i] = guia[i * 3 + c]; const q = caja(p, w, h, 2); for (let i = 0; i < n; i++) Gb[i * 3 + c] = q[i]; }
  const mal = new Float32Array(n); for (let i = 0; i < n; i++) mal[i] = H[i] || veto[i] ? 1 : 0; const mm = caja(mal, w, h, r), hh = caja(Float32Array.from(H), w, h, r), val = new Uint8Array(n), T = [], F = [];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (x >= r && y >= r && x < w - r && y < h - r && mm[i] < 1e-4) { val[i] = 1; F.push(i); } if (hh[i] > 1e-4) T.push(i); }
  const dx = [], dy = []; for (let b = -r; b <= r; b += paso) for (let a = -r; a <= r; a += paso) { dx.push(a); dy.push(b); }
  return { E, Gb, H, w, h, r, val, T, F, dx, dy, nn: new Int32Array(n).fill(-1), di: new Float32Array(n) };
}
function distancia(N, t, s, tope, lam) {
  const { E, Gb, H, w, h, dx, dy } = N, tx = t % w, ty = t / w | 0, alza = Math.abs((s / w | 0) - ty) / h - .1; let d = alza > 0 ? alza * alza * 45000 * dx.length : 0; if (d > tope) return d; // suelo con suelo y cielo con cielo: unas hojas de arriba no pintan nada abajo
  for (let k = 0; k < dx.length; k++) {
    const x = tx + dx[k], y = ty + dy[k]; if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const a = y * w + x, i = a * 3, j = (s + dy[k] * w + dx[k]) * 3, p = E[i] - E[j], q = E[i + 1] - E[j + 1], u = E[i + 2] - E[j + 2], p2 = Gb[i] - Gb[j], q2 = Gb[i + 1] - Gb[j + 1], u2 = Gb[i + 2] - Gb[j + 2];
    d += (p * p + q * q + u * u) * (H[a] ? 1 : 2.2) + lam * (p2 * p2 + q2 * q2 + u2 * u2); if (d > tope) return d;
  }
  return d;
}
function busca(N, vueltas, lam, radio) {
  const { T, F, val, nn, di, w, h } = N; if (!F.length) return;
  for (const t of T) { if (nn[t] < 0 || !val[nn[t]]) nn[t] = F[Math.random() * F.length | 0]; di[t] = distancia(N, t, nn[t], 1e18, lam); }
  for (let v = 0; v < vueltas; v++) {
    const ida = v % 2 === 0, q = ida ? 1 : -1;
    for (let k = 0; k < T.length; k++) {
      const t = T[ida ? k : T.length - 1 - k], x = t % w; let b = nn[t], d = di[t];
      const prueba = (s, f = 1) => { if (s >= 0 && s < val.length && val[s] && s !== b) { const e = distancia(N, t, s, d, lam); if (e < d * f) { d = e; b = s; } } }; // seguir copiando del mismo sitio deja la textura entera
      if (ida ? x > 0 : x < w - 1) { const s = nn[t - q]; if (s >= 0) prueba(s + q); } { const o = t - q * w, s = o >= 0 && o < nn.length ? nn[o] : -1; if (s >= 0) prueba(s + q * w); }
      for (let R = radio; R >= 1; R = R / 2.4) { const X = (b % w) + (Math.random() * 2 - 1) * R | 0, Y = (b / w | 0) + (Math.random() * 2 - 1) * R | 0; if (X >= 0 && Y >= 0 && X < w && Y < h) prueba(Y * w + X, .85); }
      nn[t] = b; di[t] = d;
    }
  }
}
function vota(N, rv) { // cada punto se decide entre los trozos que lo cubren
  const { E, H, w, h, nn, di, T } = N, S = new Float32Array(T.length * 3);
  for (let k = 0; k < T.length; k++) { const t = T[k]; if (!H[t]) continue; const x = t % w, y = t / w | 0; let a = 0, b = 0, c = 0, p = 0;
    for (let v = -rv; v <= rv; v++) for (let u = -rv; u <= rv; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X, s = nn[q]; if (s < 0) continue; const j = (s - v * w - u) * 3; if (j < 0 || j >= E.length) continue; const m = 1 / (di[q] + 120); a += E[j] * m; b += E[j + 1] * m; c += E[j + 2] * m; p += m; }
    if (p) { S[k * 3] = a / p; S[k * 3 + 1] = b / p; S[k * 3 + 2] = c / p; } }
  for (let k = 0; k < T.length; k++) if (H[T[k]]) { const i = T[k] * 3; E[i] = S[k * 3]; E[i + 1] = S[k * 3 + 1]; E[i + 2] = S[k * 3 + 2]; }
}
function cose(N, P) { // diferencia de tono a un lado y otro del borde, repartida suavemente hacia dentro
  const { w, h, H, E, gu } = N, n = w * h, hu = Float32Array.from(H), dF = lejania(hu, w, h), dD = lejania(hu.map(v => 1 - v), w, h), fu = dF.map((v, i) => v > 0 && v < 5 && P[i] < .2 ? 1 : 0), de = dD.map(v => v > 0 && v < 5 ? 1 : 0), bo = dD.map(v => v > 0 && v < 2 ? 1 : 0), sf = suave(fu, w, h, 4), sd = suave(de, w, h, 4), K = [];
  const V = [0, 1, 2].map(c => { const p = new Float32Array(n), q = new Float32Array(n), t = new Float32Array(n); for (let i = 0; i < n; i++) { const e = E[i * 3 + c]; p[i] = e * fu[i]; q[i] = e * de[i]; t[i] = gu[i * 3 + c] - e; } const a = suave(p, w, h, 4), b = suave(q, w, h, 4); return { d: a.map((v, i) => bo[i] && sf[i] > .02 && sd[i] > .02 ? v / sf[i] - b[i] / sd[i] : 0), t: suave(t, w, h, 26) }; });
  const ok = bo.map((v, i) => v && sf[i] > .02 && sd[i] > .02 ? 1 / (1 + ((Math.abs(V[0].d[i]) + Math.abs(V[1].d[i]) + Math.abs(V[2].d[i])) / 45) ** 4) : 0), rs = [2, 6, 18, 50], W = rs.map(r => suave(ok, w, h, r)); // donde el salto es grande es que hay otra cosa: no se toca
  for (const v of V) { const x = v.d.map((q, i) => q * ok[i]), B = rs.map(r => suave(x, w, h, r)), o = new Float32Array(n); for (let i = 0; i < n; i++) if (H[i]) { let t = 0, p = 0, m = 1; for (let k = 0; k < 4 && m > .02; k++) { const f = Math.min(1, W[k][i] * [9, 14, 20, 40][k]) * m; if (W[k][i] > 1e-5) { t += B[k][i] / W[k][i] * f; p += f; m -= f; } } const lejos = Math.min(1, dD[i] / 40); o[i] = (p ? t / p : 0) * (1 - lejos) + v.t[i] * lejos; } K.push(o); }
  const z = suave(hu, w, h, 1); N.K = K.map(o => { const q = suave(o, w, h, 1); return q.map((v, i) => v / Math.max(.3, z[i])); });
}
const sinA = d => { const o = new Float32Array(d.length / 4 * 3); for (let i = 0, j = 0; i < d.length; i += 4) { o[j++] = d[i]; o[j++] = d[i + 1]; o[j++] = d[i + 2]; } return o; };

// Si alrededor hay algo liso (pared, camiseta, suelo), detrás también: se calcula el degradado en vez de imaginarlo
function liso(d, m, v, cielo) {
  const K = 4, w = 128, g = [0, 1, 2].map(() => new Float32Array(w * w)), hu = new Uint8Array(w * w), pe = new Float32Array(w * w); for (let i = 0; i < 262144; i++) { const j = (i / 512 / K | 0) * w + (i % 512 / K | 0); for (let c = 0; c < 3; c++) g[c][j] += d[i * 4 + c] / 4080; if (m[i]) hu[j] = 1; pe[j] = Math.max(pe[j], v[i]); }
  const l = lejania(hu, w, w), idx = [], X = [], base = i => { const x = (i % w) / 64 - 1, y = (i / w | 0) / 64 - 1; return [1, x, y, x * x, x * y, y * y]; }; for (let i = 0; i < l.length; i++) if (l[i] > 0 && l[i] < 16 && pe[i] < .15) { idx.push(i); X.push(base(i)); } if (idx.length < 80) return null;
  const peso = new Float32Array(idx.length).fill(1), med = c => { const q = idx.map(i => g[c][i]).sort((a, b) => a - b); return q[q.length >> 1]; }, M = [0, 1, 2].map(med); let co = M.map(q => [q, 0, 0, 0, 0, 0]);
  for (let it = 0; it < 9; it++) { const t = it < 3 ? .1 : .045; for (let k = 0; k < idx.length; k++) { let e = 0; for (let c = 0; c < 3; c++) e = Math.max(e, Math.abs(g[c][idx[k]] - punto(co[c], X[k]))); peso[k] = Math.exp(-((e / t) ** 2)); } co = [0, 1, 2].map(c => ajuste(X, k => g[c][idx[k]], peso, .004)); }
  let n = 0, si = 0, n2 = 0, s2 = 0; for (let k = 0; k < idx.length; k++) { const b = peso[k] > .3 ? 1 : 0; n2++; s2 += b; if (l[idx[k]] < 3.2) { n++; si += b; } }  const raro = new Uint8Array(w * w); for (let k = 0; k < idx.length; k++) if (l[idx[k]] < 3.2 && peso[k] <= .3) raro[idx[k]] = 1; const lados = manchas(raro, w, w).filter(z => z.length > 5).length; liso.ver = [+(si / n).toFixed(2), +(s2 / n2).toFixed(2), lados]; if (n < 20 || (cielo ? si < n * .35 || s2 < n2 * .4 : si < n * (lados > 1 ? .9 : .68) || s2 < n2 * .58)) return null;
  const den = new Float32Array(w * w), re = [0, 1, 2].map(() => new Float32Array(w * w)); for (let k = 0; k < idx.length; k++) if (peso[k] > .3) { den[idx[k]] = 1; for (let c = 0; c < 3; c++) re[c][idx[k]] = g[c][idx[k]] - punto(co[c], X[k]); } const D = suave(den, w, w, 5), Q = re.map(q => suave(q, w, w, 5)), o = new Uint8ClampedArray(d.length), L = [0, 1, 2].map(c => { const z = new Float32Array(w * w); for (let i = 0; i < z.length; i++) z[i] = punto(co[c], base(i)) + Q[c][i] / (D[i] + .08); return estira(z, w, w, 0, 0, w, w, 512, 512); });
  o.ajeno = new Float32Array(262144); for (let i = 0; i < 262144; i++) { let e = 0; for (let c = 0; c < 3; c++) { o[i * 4 + c] = L[c][i] * 255; e = Math.max(e, Math.abs(d[i * 4 + c] - o[i * 4 + c])); } o[i * 4 + 3] = 255; o.ajeno[i] = !m[i] && e > 11 ? 1 : 0; } o.crudo = o.ajeno; o.ajeno = suave(o.ajeno, 512, 512, 2); return o;
}
function viva(d, m, v) {
  const l = lejania(m, 512, 512), al = [0, 1, 2].map(c => { const p = new Float32Array(262144); for (let i = 0; i < p.length; i++) p[i] = d[i * 4 + c]; const b = suave(p, 512, 512, 9); return p.map((q, i) => q - b[i]); }); let a = 0, na = 0, b = 0, nb = 0;
  for (let i = 0; i < 262144; i++) { const e = Math.abs(al[1][i]); if (m[i]) { b += e; nb++; } else if (l[i] > 4 && l[i] < 60 && v[i] < .2) { a += e; na++; } } if (!na || !nb) return d; const k = lim(a / na / (b / nb + .3), 1, 1.5) - 1; viva.ver = +k.toFixed(2);
  const bo = suave(m, 512, 512, 4); for (let i = 0; i < 262144; i++) if (m[i]) for (let c = 0; c < 3; c++) d[i * 4 + c] += al[c][i] * k * escalon(.5, 1, bo[i]); return d;
}
const espejo = a => { const p = a.length / 262144, o = new a.constructor(a.length); for (let i = 0; i < 262144; i++) for (let c = 0; c < p; c++) o[i * p + c] = a[(i - i % 512 + 511 - i % 512) * p + c]; return o; };
function rareza(d, m, v) { // cuánto de lo imaginado tiene colores que no hay alrededor
  const cu = new Float32Array(4096), l = lejania(m, 512, 512), ca = i => (d[i * 4] >> 4) << 8 | (d[i * 4 + 1] >> 4) << 4 | d[i * 4 + 2] >> 4; let n = 0, mal = 0, q = 0; for (let i = 0; i < m.length; i++) if (!m[i] && l[i] < 70 && v[i] < .2) { cu[ca(i)]++; n++; }
  if (n < 500) return 0; const hay = k => { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) s += cu[k + a * 256 + b * 16 + c] || 0; return s; };
  for (let i = 0; i < m.length; i++) if (m[i]) { q++; if (hay(ca(i)) < n * .006) mal++; } return mal / (q || 1);
}
async function rellena(f, W, H, M, w, h, P, rellenar, { tapar, orilla, cielo }, notas) { // M: lo que se quita (w×h), P: persona, de la que no se copia
  let x0 = w, x1 = 0, y0 = h, y1 = 0, nM = 0; for (let i = 0; i < w * h; i++) if (M[i]) { nM++; const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (!nM) return null;
  const k = W / w, lado = Math.max(Math.max(x1 - x0, y1 - y0) * k * 2.1, Math.max(W, H) * .22, 256), L = Math.round(Math.min(lado, W)), A = Math.round(Math.min(lado, H)), X = Math.round(lim((x0 + x1 + 1) / 2 * k - L / 2, 0, W - L)), Y = Math.round(lim((y0 + y1 + 1) / 2 * k - A / 2, 0, H - A));
  const corte = (m, a, b) => estira(m, w, h, X / k, Y / k, L / k, A / k, a, b);
  // 2. la idea general
  let m5 = Uint8Array.from(corte(M, 512, 512), v => v > .25 ? 1 : 0); const v5 = corte(P, 512, 512), r5 = leer(f, X, Y, L, A, 512, 512); let plano = liso(r5, m5, v5, cielo);
  if (plano) { const G = crece(M, w, h, Math.max(w, h) * .016), l5 = lejania(m5, 512, 512), R5 = Math.max(w, h) * .016 * k / Math.max(L, A) * 512 + 3, linea = new Uint8Array(262144), otro = Uint8Array.from(plano.crudo, (v, i) => v && !m5[i] && l5[i] < R5 + 2 ? 1 : 0);
    for (const z of manchas(otro, 512, 512)) if (z.length > 10 && !z.some(i => l5[i] < 2.6)) for (const i of z) linea[i] = 1; const li = caja(Float32Array.from(linea), 512, 512, 2); // lo que no toca el hueco (el marco de una puerta) no es una sombra suya: se queda
    for (let i = 0; i < G.length; i++) if (G[i] && !M[i]) { const u = lim(((i % w + .5) * k - X) / L * 512 | 0, 0, 511), v = lim(((i / w | 0) + .5) * k - Y, 0, A - 1) / A * 512 | 0; if (P[i] > .9 || li[v * 512 + u] > .02) G[i] = 0; } const mg = Uint8Array.from(corte(G, 512, 512), v => v > .25 ? 1 : 0), pg = !cielo && liso(r5, mg, v5); if (pg) { M = G; m5 = mg; plano = pg; } }
  const tapa = tapar ? m5.map((v, i) => v || v5[i] > .12 ? 1 : 0) : m5; let idea = plano ?? await rellenar(r5, tapa), nota = plano ? 0 : rareza(idea, m5, v5); if (!plano) viva(idea, m5, v5); const [ci, xi] = hoja(512, 512); notas?.push(plano ? 'liso' : +nota.toFixed(3), String(liso.ver)); if (globalThis.VERBORRAR) { const c5 = r5.slice(); for (let i = 0; i < 262144; i++) if (tapa[i]) for (let c = 0; c < 3; c++) c5[i * 4 + c] = idea[i * 4 + c]; rellena.ver = c5; notas.push(viva.ver); }
  if (nota > .05) { const b = espejo(await rellenar(espejo(r5), espejo(tapa))), nb = rareza(b, m5, v5); notas?.push(+nb.toFixed(3)); if (nb < nota) idea = viva(b, m5, v5); }
  xi.putImageData(new ImageData(idea, 512, 512), 0, 0);
  // De menos a más detalle
  const cerca = crece(M, w, h, Math.max(w, h) * .014);
  const hueco = nM * k * k / (L * A), lados = [170, 340, Math.min(640, Math.sqrt(52000 / Math.max(.02, hueco * L * A / Math.max(L, A) ** 2)))].map(v => Math.min(v, Math.max(L, A))).filter((v, i, a) => !i || v > a[i - 1] * 1.25); let ant = null;
  for (let q = 0; q < lados.length; q++) {
    const e = lados[q] / Math.max(L, A), a = Math.max(24, Math.round(L * e)), b = Math.max(24, Math.round(A * e)), rgb = sinA(leer(f, X, Y, L, A, a, b)), gu = sinA(leer(ci, 0, 0, 512, 512, a, b)), Hq = Uint8Array.from(corte(M, a, b), v => v > .08 ? 1 : 0), orla = corte(cerca, a, b), veto = corte(P, a, b).map((v, i) => v > .12 || orla[i] > .3 ? 1 : 0); if (plano) { const aj = estira(plano.ajeno, 512, 512, 0, 0, 512, 512, a, b); for (let i = 0; i < veto.length; i++) if (aj[i] > .25) veto[i] = 1; }
    for (let i = 0; i < Hq.length; i++) if (!Hq[i]) for (let c = 0; c < 3; c++) gu[i * 3 + c] = rgb[i * 3 + c];
    let N = nivel(rgb, gu, Hq, veto, a, b, 3, q < 2 ? 1 : 2); if (N.F.length < a * b * .02) N = nivel(rgb, gu, Hq, new Uint8Array(a * b), a, b, 3, q < 2 ? 1 : 2); if (N.F.length < 60) break;
    if (ant) { const px = ant.w / a, py = ant.h / b; for (const t of N.T) { const x = t % a, y = t / a | 0, u = Math.min(ant.w - 1, x * px | 0), v = Math.min(ant.h - 1, y * py | 0), s = ant.nn[v * ant.w + u]; if (s < 0) continue; const sx = Math.round((s % ant.w - u) / px) + x, sy = Math.round(((s / ant.w | 0) - v) / py) + y; if (sx >= 0 && sy >= 0 && sx < a && sy < b) N.nn[t] = sy * a + sx; } for (const t of N.T) N.di[t] = 0; for (const t of N.T) if (N.nn[t] >= 0 && !N.val[N.nn[t]]) N.nn[t] = -1; vota(N, 1); }
    for (let i = 0, z = [6, 3, 2][q]; i < z; i++) { const lam = plano ? 1 : [1.2 - i * .1, .7, .6][q]; busca(N, q ? 2 : 3, lam, q ? [0, 24, 8][q] : Math.max(a, b)); vota(N, q === 2 ? 1 : 2); }
    ant = N; N.gu = gu;
  }
  const d = leer(f, X, Y, L, A, L, A), al = corte(suave(M, w, h, 1), L, A), id = leer(ci, 0, 0, 512, 512, L, A); if (!plano) { const v = new Float32Array(L * A), q = Math.max(1, Math.round(Math.max(L, A) / 512)); for (let c = 0; c < 3; c++) { for (let i = 0; i < v.length; i++) v[i] = id[i * 4 + c]; const b = caja(v, L, A, q); for (let i = 0; i < v.length; i++) id[i * 4 + c] = b[i]; } } // quita el punteado del modelo
  if (ant) { // copia a tamaño completo
    if (!plano) cose(ant, corte(P, ant.w, ant.h)); const { w: a, h: b, nn, E, gu } = ant, ex = L / a, ey = A / b, o = d.slice(), dif = [0, 1, 2].map(c => { if (ant.K) return estira(ant.K[c], a, b, 0, 0, a, b, L, A); const v = new Float32Array(a * b); for (let i = 0; i < v.length; i++) v[i] = gu[i * 3 + c] - E[i * 3 + c]; return estira(suave(v, a, b, plano ? 10 : 26), a, b, 0, 0, a, b, L, A); }); // el tono general lo pone la idea; el detalle, la foto
    let fia = null; if (!plano) { const e = new Float32Array(a * b); for (let c = 0; c < 3; c++) { const v = new Float32Array(a * b); for (let i = 0; i < v.length; i++) v[i] = gu[i * 3 + c] - E[i * 3 + c] - ant.K[c][i]; const f = suave(v, a, b, 2); for (let i = 0; i < e.length; i++) e[i] = Math.max(e[i], Math.abs(f[i])); } fia = estira(suave(e, a, b, 3).map(v => escalon(12, 26, v)), a, b, 0, 0, a, b, L, A); }
    const fo = new Float32Array(L * A * 3), hd = new Float32Array(L * A); // lo copiado, a tamaño completo
    for (let y = 0, i = 0; y < A; y++) for (let x = 0; x < L; x++, i++) {
      const m = Math.min(1, al[i] * 2.2); if (m <= .003) continue; const u = lim((x + .5) / ex - .5, 0, a - 1), v = lim((y + .5) / ey - .5, 0, b - 1), x2 = Math.min(a - 2, u | 0), y2 = Math.min(b - 2, v | 0), fx = u - x2, fy = v - y2; let r = 0, g = 0, z = 0, p = 0;
      for (let c = 0; c < 4; c++) { const qx = x2 + (c & 1), qy = y2 + (c >> 1), s = nn[qy * a + qx]; if (s < 0) continue; const pe = ((c & 1 ? fx : 1 - fx) * (c >> 1 ? fy : 1 - fy) + .01) ** 3, sx = lim(x + Math.round((s % a - qx) * ex), 0, L - 1), sy = lim(y + Math.round(((s / a | 0) - qy) * ey), 0, A - 1), j = (sy * L + sx) * 4; r += o[j] * pe; g += o[j + 1] * pe; z += o[j + 2] * pe; p += pe; }
      const j = i * 4; if (!p) { r = id[j]; g = id[j + 1]; z = id[j + 2]; p = 1; } fo[i * 3] = r / p + dif[0][i]; fo[i * 3 + 1] = g / p + dif[1][i]; fo[i * 3 + 2] = z / p + dif[2][i]; hd[i] = m;
    }
    let fino = null; if (fia) { const rr = Math.max(1, Math.round(Math.max(L, A) / 512 * .8)); fino = [0, 1, 2].map(c => { const v = new Float32Array(L * A); for (let i = 0; i < v.length; i++) v[i] = hd[i] > .003 ? fo[i * 3 + c] : o[i * 4 + c]; const q = suave(v, L, A, rr); return v.map((t, i) => t - q[i]); }); }
    for (let i = 0; i < hd.length; i++) { const m = hd[i]; if (m <= .003) continue; const f = fia ? fia[i] : 0; for (let c = 0; c < 3; c++) { const j = i * 4 + c, u = f > .001 ? fo[i * 3 + c] * (1 - f) + (id[j] + fino[c][i]) * f : fo[i * 3 + c]; d[j] += (u - d[j]) * m; } }
    if (fia) { let t = 0, k = 0; for (let i = 0; i < hd.length; i += 7) if (hd[i] > .5) { t += fia[i]; k++; } notas?.push('idea ' + (t / (k || 1)).toFixed(2)); }
  } else for (let i = 0; i < al.length; i++) { const m = Math.min(1, al[i] * 2.2); for (let c = 0; c < 3; c++) d[i * 4 + c] += (id[i * 4 + c] - d[i * 4 + c]) * m; }
  if (orilla) { // orilla de la persona: su color de dentro mezclado con el fondo nuevo, sin el filo del fondo viejo
    const o = leer(f, X, Y, L, A, L, A), g = leer(f, 0, 0, W, H, w, h), den = suave(P.map(v => v > .95 ? 1 : 0), w, h, 3), de = corte(den, L, A), pe = corte(P, L, A), F = [0, 1, 2].map(c => corte(suave(P.map((v, i) => v > .95 ? g[i * 4 + c] : 0), w, h, 3), L, A));
    for (let i = 0; i < pe.length; i++) { const p = pe[i], m = Math.min(1, al[i] * 2.2); if (p < .02 || m < .01) continue; const q = escalon(.25, .85, p), t = escalon(.8, .97, p); for (let c = 0; c < 3; c++) { const j = i * 4 + c, dentro = de[i] > .02 ? F[c][i] / de[i] * (1 - t) + o[j] * t : o[j]; d[j] += (dentro - d[j]) * q; } }
  }
  return { x: X, y: Y, w: L, h: A, d };
}

/* ---------- todo junto ---------- */
// foto: lienzo o imagen; trazos {d,w,h}: lo pintado; persona {masc,W,H,hay}; elegir(puntos) y rellenar(rgba,mascara): los dos modelos
export async function quitar({ foto, trazos, persona, elegir, rellenar, verlo }) {
  quitar.verlo = verlo;
  const W = foto.width, H = foto.height, e = Math.min(1, 640 / Math.max(W, H)), w = Math.round(W * e), h = Math.round(H * e), n = w * h, [c, x] = hoja(W, H), T = [], info = []; x.drawImage(foto, 0, 0);
  const P = persona?.hay ? estira(Float32Array.from(persona.masc, v => v / 255), persona.W, persona.H, 0, 0, persona.W, persona.H, w, h) : new Float32Array(n), S0 = estira(Float32Array.from(trazos.d), trazos.w, trazos.h, 0, 0, trazos.w, trazos.h, w, h).map(v => v > .4 ? 1 : 0);
  const d = leer(foto, 0, 0, W, H, w, h), g = [0, 1, 2].map(k => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = d[i * 4 + k] / 255; return o; }), o = g.map(p => p.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)), Lo = o[0].map((_, i) => Math.log2(.0035 + .2126 * o[0][i] + .7152 * o[1][i] + .0722 * o[2][i]));
  const zona = zonaCielo(o, Lo, P, w, h), pon = r => { if (!r) return; x.putImageData(new ImageData(r.d, r.w, r.h), r.x, r.y); T.push(r); };
  for (const z of manchas(crece(S0, w, h, Math.max(3, w * .012)), w, h)) { // cada zona pintada por separado
    const S = new Float32Array(n); let nS = 0, enP = 0, enC = 0; for (const i of z) if (S0[i]) { S[i] = 1; nS++; if (P[i] > .5) enP++; if (zona?.Rc[i] > .5) enC++; } if (nS < 12) continue;
    const nu = zona && nubes(g, zona, S, w, h); if (nu) { info.push({ nubes: +nu.limpio.toFixed(2) }); pon(pintaCielo(c, W, H, nu, zona, w, h, ruido)); continue; }
    let t0 = performance.now(); const esPersona = enP > nS * .45, O = await objeto(S, w, h, elegir, zona), t1 = performance.now() - t0; t0 = performance.now(); let M = O ?? S.slice(); info.push({ objeto: O?.notas ?? 'trazo', persona: esPersona });
    if (O) { const { C } = centro(S, w, h, .35); M = M.map((v, i) => v || C[i] ? 1 : 0); if (!O.enCielo) M = sombra(M, Lo, P, S, w, h); M = crece(M, w, h, Math.max(2, Math.max(w, h) * .008)); if (!O.enCielo) M = restos(M, g, esPersona ? new Float32Array(n) : P, w, h); } M = crece(M, w, h, O ? Math.max(1.5, Math.max(w, h) * .003) : 1.5);
    if (!esPersona) for (let i = 0; i < n; i++) if (P[i] > .9) M[i] = 0; // el dedo rozó a la persona, pero no la quería borrar
    const rar = []; globalThis.VERBORRAR = quitar.verlo; let en = 0, al = 0; { const l = lejania(M, w, h); for (let i = 0; i < n; i++) if (l[i] > 0 && l[i] < 6) { al++; if (P[i] > .6) en++; } } const detalle = en > al * .8; // unas letras de la camiseta o una mancha: se copia de la propia ropa, no del fondo
    pon(await rellena(c, W, H, M, w, h, detalle ? P.map(v => 1 - v) : P, rellenar, { tapar: !detalle, orilla: !esPersona && !detalle, cielo: O ? O.enCielo : enC > nS * .5 }, rar)); info.push([t1, performance.now() - t0, ...rar].map(v => v > 2 ? Math.round(v) : v));
  }
  return { T, info, idea: rellena.ver };
}
