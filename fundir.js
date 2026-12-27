// Une la foto original con la misma foto iluminada por la IA. No hay siluetas ni recortes: la luz y el fondo son los de la IA en toda la foto,
// y encima vuelve el detalle de la original (ojos, poros, letras, tejido) solo donde las dos coinciden. Donde no (sombras de sol, cielo, pelo a contraluz), se queda la IA.
import { caja, suave } from './luz.js';

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
export const E = .004; // por debajo de esto, un móvil solo ve ruido
const esc = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function mediana(s, w, h, r, lo, hi, val) { // mediana con histograma deslizante; ignora donde val < .5
  const B = 256, k = (B - 1) / (hi - lo), q = new Uint8Array(w * h), o = new Float32Array(w * h);
  for (let i = 0; i < q.length; i++) q[i] = Math.max(0, Math.min(B - 1, (s[i] - lo) * k));
  for (let y = 0; y < h; y++) {
    const H = new Int32Array(B), y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r); let n = 0;
    const col = (x, d) => { for (let j = y0; j <= y1; j++) { const i = j * w + x; if (val && val[i] < .5) continue; H[q[i]] += d; n += d; } };
    for (let x = 0; x < Math.min(r, w); x++) col(x, 1);
    for (let x = 0; x < w; x++) {
      if (x + r < w) col(x + r, 1); if (x - r - 1 >= 0) col(x - r - 1, -1);
      if (n < 3) { o[y * w + x] = s[y * w + x]; continue; }
      let a = 0, b = 0; const m = n / 2; while (a + H[b] < m) a += H[b++];
      o[y * w + x] = lo + (b + (m - a) / H[b] - .5) / k;
    }
  }
  return o;
}
function relieve(L, w, h) { // contraste local normalizado: solo formas, sin luz
  const m = suave(L, w, h, 6), d = new Float32Array(w * h), v = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) { d[i] = L[i] - m[i]; v[i] = d[i] * d[i]; }
  const s = suave(v, w, h, 6); for (let i = 0; i < d.length; i++) d[i] /= Math.sqrt(Math.max(0, s[i])) + .06;
  return d;
}
function alinear(Ra, Ro, w, h) { // desplazamientos pequeños entre la foto de la IA y la original
  const P = 8, R = 9, S = 7, gw = Math.ceil(w / P) + 1, gh = Math.ceil(h / P) + 1, fx = new Float32Array(gw * gh), fy = new Float32Array(gw * gh), cf = new Float32Array(gw * gh);
  for (let g = 0; g < gh; g++) for (let c = 0; c < gw; c++) {
    const X = Math.min(w - 1, c * P), Y = Math.min(h - 1, g * P); let mejor = -1e9, bx = 0, by = 0, cero = 0;
    for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) {
      let s = 0, n = 0;
      for (let j = -R; j <= R; j += 2) { const yo = Y + j, ya = yo + dy; if (yo < 0 || yo >= h || ya < 0 || ya >= h) continue;
        for (let i = -R; i <= R; i += 2) { const xo = X + i, xa = xo + dx; if (xo < 0 || xo >= w || xa < 0 || xa >= w) continue; s += Ro[yo * w + xo] * Ra[ya * w + xa]; n++; } }
      s = s / (n || 1) - .004 * (dx * dx + dy * dy); if (!dx && !dy) cero = s;
      if (s > mejor) { mejor = s; bx = dx; by = dy; }
    }
    const i = g * gw + c; if (mejor > .3 && mejor > cero + .02) { fx[i] = bx; fy[i] = by; } cf[i] = Math.max(0, mejor);
  }
  const mx = suave(mediana(fx, gw, gh, 2, -8, 8), gw, gh, 1), my = suave(mediana(fy, gw, gh, 2, -8, 8), gw, gh, 1);
  const U = new Float32Array(w * h), V = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x / P, b = y / P, x0 = a | 0, y0 = b | 0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), t = a - x0, u = b - y0;
    const l = f => (f[y0 * gw + x0] * (1 - t) + f[y0 * gw + x1] * t) * (1 - u) + (f[y1 * gw + x0] * (1 - t) + f[y1 * gw + x1] * t) * u;
    const i = y * w + x; U[i] = l(mx); V[i] = l(my);
  }
  return { U, V };
}
function mitad(s, w, h) { // reduce a la mitad con filtro 1-4-6-4-1
  const W = (w + 1) >> 1, H = (h + 1) >> 1, t = new Float32Array(W * h), o = new Float32Array(W * H), K = [.0625, .25, .375, .25, .0625];
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -2; k < 3; k++) a += K[k + 2] * s[y * w + Math.max(0, Math.min(w - 1, x * 2 + k))]; t[y * W + x] = a; }
  for (let y = 0; y < H; y++) for (let k = -2; k < 3; k++) { const f = Math.max(0, Math.min(h - 1, y * 2 + k)) * W, p = K[k + 2]; for (let x = 0; x < W; x++) o[y * W + x] += p * t[f + x]; }
  return o;
}
function doble(s, W, H, w, h) { // y vuelve al tamaño de antes
  const t = new Float32Array(w * H), o = new Float32Array(w * h), m = (v, n) => v < 0 ? 0 : v >= n ? n - 1 : v;
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const i = x >> 1, f = y * W; t[y * w + x] = x & 1 ? (s[f + i] + s[f + m(i + 1, W)]) * .5 : s[f + m(i - 1, W)] * .125 + s[f + i] * .75 + s[f + m(i + 1, W)] * .125; }
  for (let y = 0; y < h; y++) { const i = y >> 1, a = m(i - 1, H) * w, b = i * w, c = m(i + 1, H) * w; for (let x = 0; x < w; x++) o[y * w + x] = y & 1 ? (t[b + x] + t[c + x]) * .5 : t[a + x] * .125 + t[b + x] * .75 + t[c + x] * .125; }
  return o;
}

// Hacia dónde va cada contorno, sin mirar si es claro u oscuro: con el flash, lo que era una silueta negra pasa a ser lo más claro
function rumbo(L, x, y) {
  const c = new Float32Array(x * y), s = new Float32Array(x * y);
  for (let j = 1; j < y - 1; j++) for (let i = 1; i < x - 1; i++) { const k = j * x + i, a = L[k + 1] - L[k - 1] + .5 * (L[k + 1 - x] - L[k - 1 - x] + L[k + 1 + x] - L[k - 1 + x]), b = L[k + x] - L[k - x] + .5 * (L[k + x - 1] - L[k - x - 1] + L[k + x + 1] - L[k - x + 1]), m = Math.hypot(a, b), q = 1 / ((m + 1e-6) * (m + .5)); c[k] = (a * a - b * b) * q; s[k] = 2 * a * b * q; }
  return [caja(c, x, y, 1), caja(s, x, y, 1)];
}
// La IA puede mover una cabeza dentro de la foto: cada una se lleva a su sitio (U y V dicen de dónde se coge cada punto)
function cabezas(L, Lo, U, V, w, h, lista) {
  if (!lista.length) return; const [Ca, Sa] = rumbo(L, w, h), [Co, So] = rumbo(Lo, w, h);
  for (const c of lista) {
    const R = c.fw, P = [], paso = Math.max(1, R / 28), D = Math.max(3, Math.min(16, Math.round(R * .28)));
    for (let j = -1.05; j <= 1; j += paso / R) for (let i = -.85; i <= .85; i += paso / R) { const X = Math.round(c.x + i * R), Y = Math.round(c.y + j * R); if (X < 1 || Y < 1 || X > w - 2 || Y > h - 2) continue; const k = Y * w + X; if (Math.hypot(Co[k], So[k]) > .15) P.push(X, Y, Co[k], So[k]); }
    if (P.length < 160) continue;
    const nota = (e, dx, dy) => { let ab = 0, aa = 1e-6, bb = 1e-6; for (let q = 0; q < P.length; q += 4) { const X = Math.round((P[q] - c.x) * e + c.x + dx), Y = Math.round((P[q + 1] - c.y) * e + c.y + dy); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; ab += Ca[k] * P[q + 2] + Sa[k] * P[q + 3]; aa += Ca[k] ** 2 + Sa[k] ** 2; bb += P[q + 2] ** 2 + P[q + 3] ** 2; } return ab / Math.sqrt(aa * bb) - .0004 * (dx * dx + dy * dy) * (28 / R) ** 2 - .4 * Math.abs(e - 1); };
    const cero = nota(1, 0, 0); let m = [cero, 1, 0, 0]; for (const e of [.88, .94, 1, 1.06, 1.12]) for (let dy = -D; dy <= D; dy++) for (let dx = -D; dx <= D; dx++) { const v = nota(e, dx, dy); if (v > m[0]) m = [v, e, dx, dy]; }
    if (m[0] < cero + .03) continue; const [, e, dx, dy] = m;
    for (let y = Math.max(0, c.y - R * 1.7 | 0); y < Math.min(h, c.y + R * 1.7); y++) for (let x = Math.max(0, c.x - R * 1.5 | 0); x < Math.min(w, c.x + R * 1.5); x++) { const p = 1 - esc(.75, 1.5, Math.hypot((x - c.x) / R, (y - c.y) / R * .85)); if (p > 0) { U[y * w + x] += p * ((x - c.x) * (e - 1) + dx); V[y * w + x] += p * ((y - c.y) * (e - 1) + dy); } }
  }
}
// La IA a veces devuelve la foto un poco desplazada o ampliada: se busca la posición y el tamaño que mejor encajan con la original
function encajar(La, Lo, w, h) {
  let A = La, O = Lo, x = w, y = h, z = 1; while (Math.max(x, y) > 280) { A = mitad(A, x, y); O = mitad(O, x, y); x = (x + 1) >> 1; y = (y + 1) >> 1; z *= 2; }
  const [Ca, Sa] = rumbo(A, x, y), [Co, So] = rumbo(O, x, y), P = [], paso = Math.max(1, Math.sqrt(x * y / 9000)), cx = x / 2, cy = y / 2;
  for (let j = 3; j < y - 3; j += paso) for (let i = 3; i < x - 3; i += paso) { const k = (j | 0) * x + (i | 0); if (Math.hypot(Co[k], So[k]) > .2) P.push(i | 0, j | 0, Co[k], So[k]); }
  const nota = (e, dx, dy) => { let ab = 0, aa = 1e-6, bb = 1e-6, n = 0; for (let q = 0; q < P.length; q += 4) { const X = (P[q] - cx) * e + cx + dx, Y = (P[q + 1] - cy) * e + cy + dy, a = X | 0, b = Y | 0; if (X < 0 || Y < 0 || a >= x - 1 || b >= y - 1) continue; const t = X - a, u = Y - b, k = b * x + a, w0 = (1 - t) * (1 - u), w1 = t * (1 - u), w2 = (1 - t) * u, w3 = t * u, c = Ca[k] * w0 + Ca[k + 1] * w1 + Ca[k + x] * w2 + Ca[k + x + 1] * w3, s = Sa[k] * w0 + Sa[k + 1] * w1 + Sa[k + x] * w2 + Sa[k + x + 1] * w3; ab += c * P[q + 2] + s * P[q + 3]; aa += c * c + s * s; bb += P[q + 2] ** 2 + P[q + 3] ** 2; n++; } return n * 4 > P.length * .7 ? ab / Math.sqrt(aa * bb) : -1; };
  const cero = nota(1, 0, 0), D = Math.round(Math.max(x, y) * .06); let m = [cero, 1, 0, 0]; const prueba = (e, dx, dy) => { const v = nota(e, dx, dy); if (v > m[0]) m = [v, e, dx, dy]; };
  for (let e = .92; e < 1.085; e += .02) for (let dy = -D; dy <= D; dy += 2) for (let dx = -D; dx <= D; dx += 2) prueba(e, dx, dy);
  for (const p of [1, .5, .25]) for (let r = 0; r < 3; r++) { const [, e, dx, dy] = m; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) prueba(e + i * p * .01, dx + j * p, dy + k * p); if (m[1] === e && m[2] === dx && m[3] === dy) break; }
  return m[0] > cero * 1.08 + .015 ? { e: m[1], dx: m[2] * z, dy: m[3] * z, nota: m[0], cero } : null;
}

function mover(s, U, V, w, h) {
  const r = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const fx = Math.min(w - 1.001, Math.max(0, x + U[i])), fy = Math.min(h - 1.001, Math.max(0, y + V[i])), x0 = fx | 0, y0 = fy | 0, t = fx - x0, u = fy - y0, j = y0 * w + x0;
    r[i] = (s[j] * (1 - t) + s[j + 1] * t) * (1 - u) + (s[j + w] * (1 - t) + s[j + w + 1] * t) * u;
  }
  return r;
}

// Qué contornos hay en S que no estaban en la foto: unas gafas, otra mirada (de 0 a 1, a mitad de tamaño)
export function nuevos(O, S, w, h) {
  const L = D => { const r = new Float32Array(w * h); for (let i = 0; i < r.length; i++) r[i] = .25 * Math.log2(LIN[D[i * 4]] + E) + .65 * Math.log2(LIN[D[i * 4 + 1]] + E) + .1 * Math.log2(LIN[D[i * 4 + 2]] + E); return r; };
  const nw = (w + 1) >> 1, nh = (h + 1) >> 1, W2 = (nw + 1) >> 1, H2 = (nh + 1) >> 1, banda = D => { const g = mitad(L(D), w, h), u = doble(mitad(g, nw, nh), W2, H2, nw, nh); return g.map((v, i) => v - u[i]); };
  const e = banda(O), f = banda(S), B = s => caja(caja(s, nw, nh, 3), nw, nh, 3), EO = B(e.map(v => v * v)), EA = B(f.map(v => v * v)), X = B(e.map((v, i) => v * f[i]));
  return { nw, nh, nuevo: X.map((x, i) => distinto(Math.sqrt(Math.max(0, EO[i])), Math.sqrt(Math.max(0, EA[i])), Math.abs(x))) };
}
const distinto = (u, v, x) => esc(.12, .3, v) * (1 - esc(.5, 1.1, u / (v + 1e-4))) * (1 - esc(.35, .7, x / (u * v + 1e-4)));

// O: foto original reducida al tamaño de la de la IA; A: la de la IA (RGBA). Devuelve RGBA: la mezcla y, en alfa, cuánto detalle fino de la original admite cada punto
const SALTO = [.45, 1.05]; // en diafragmas
const ALCANCE = 1.7; // diafragmas que pierde el flash en la esquina más lejana
export function fundir(O, A, w, h, { niveles = 5, textura = .85, cielo = null, caras = [], ojos = [] } = {}) {
  const n = w * h, log = D => [0, 1, 2].map(c => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = Math.log2(LIN[D[i * 4 + c]] + E); return r; });
  const lum = c => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = .25 * c[0][i] + .65 * c[1][i] + .1 * c[2][i]; return r; };
  const o = log(O); let a = log(A); const Lo = lum(o);
  const encaje = encajar(lum(a), Lo, w, h), U0 = new Float32Array(n), V0 = new Float32Array(n), espejo = (v, t) => v < 0 ? -v : v > t - 1 ? 2 * (t - 1) - v : v; let previa = lum(a);
  if (encaje) { const { e, dx, dy } = encaje; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { U0[i] = espejo((x - w / 2) * e + w / 2 + dx, w) - x; V0[i] = espejo((y - h / 2) * e + h / 2 + dy, h) - y; } previa = mover(previa, U0, V0, w, h); }
  { const { U, V } = alinear(relieve(previa, w, h), relieve(Lo, w, h), w, h); for (let i = 0; i < n; i++) { U[i] += U0[i]; V[i] += V0[i]; } cabezas(mover(lum(a), U, V, w, h), Lo, U, V, w, h, ojos.filter(c => c.toda)); a = a.map(s => mover(s, U, V, w, h)); }
  const tam = [[w, h]], bajar = L => { const g = [L]; for (let k = 0; k < niveles; k++) { const [x, y] = tam[k]; tam[k + 1] ??= [(x + 1) >> 1, (y + 1) >> 1]; g.push(mitad(g[k], x, y)); } return g; };
  const bandas = g => g.slice(0, -1).map((s, k) => { const u = doble(g[k + 1], ...tam[k + 1], ...tam[k]), r = new Float32Array(s.length); for (let i = 0; i < r.length; i++) r[i] = s[i] - u[i]; return r; });
  const gA = bajar(lum(a)), bO = bandas(bajar(Lo)), bA = bandas(gA), peso = [], gan = [];
  const gO = bajar(Lo), sube = (q, a, b) => { for (let k = a; k > b; k--) q = doble(q, ...tam[k], ...tam[k - 1]); return q; };
  const apagado = Float32Array.from(gO[3], (v, i) => esc(1.8, 3.5, v - gA[3][i]) * esc(-3, -1.8, v)); // donde había cielo claro y ahora es de noche
  const ciego = Float32Array.from(gO[2], (v, i) => 1 - esc(-6.1, -6.9, v) * esc(.7, 1.8, gA[2][i] - v)); // lo que era casi negro y ahora es claro: de ahí solo saldría el ruido
  // Cuánto ha cambiado la luz en cada zona. Donde a un lado sube y al otro baja de golpe, el contorno de la foto era una sombra de sol: no se copia
  const [x3, y3] = tam[3], cambio = caja(gA[3].map((v, i) => v - Math.max(gO[3][i], -7)), x3, y3, 1), salto = new Float32Array(x3 * y3);
  for (let y = 0; y < y3; y++) for (let x = 0; x < x3; x++) { let a = 1e9, b = -1e9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = cambio[Math.max(0, Math.min(y3 - 1, y + j)) * x3 + Math.max(0, Math.min(x3 - 1, x + i))]; a = Math.min(a, v); b = Math.max(b, v); } salto[y * x3 + x] = esc(SALTO[0], SALTO[1], b - a); }
  const enCielo = k => { const [x, y] = tam[k], r = new Float32Array(x * y); if (cielo) for (let j = 0, i = 0; j < y; j++) for (let q = 0; q < x; q++, i++) { // el cielo de antes, visto a este tamaño
    const a = Math.min(cielo.w - 1.001, Math.max(0, (q + .5) * cielo.w / x - .5)), b = Math.min(cielo.h - 1.001, Math.max(0, (j + .5) * cielo.h / y - .5)), a0 = a | 0, b0 = b | 0, t = a - a0, u = b - b0, d = b0 * cielo.w + a0, m = cielo.m; r[i] = (m[d] * (1 - t) + m[d + 1] * t) * (1 - u) + (m[d + cielo.w] * (1 - t) + m[d + cielo.w + 1] * t) * u; } return r; };
  const enCaras = k => { const [x, y] = tam[k], q = x / w, r = new Float32Array(x * y); for (const c of caras) { const X = c.x * q, Y = c.y * q, R = c.r * q; for (let j = Math.max(0, Y - R | 0); j < Math.min(y, Y + R); j++) for (let i = Math.max(0, X - R | 0); i < Math.min(x, X + R); i++) r[j * x + i] = Math.max(r[j * x + i], c.peso * (1 - esc(.6, 1, Math.hypot(i - X, j - Y) / R))); } return r; }; // caras pequeñas: la IA las deforma, y ahí manda la foto
  // Donde la IA cambia unos ojos o unas gafas, y en toda cara pequeña (ahí siempre dibuja otra), manda la foto: de la IA solo queda la luz
  const franja = k => { const [x, y] = tam[k], q = x / w, r = new Float32Array(x * y), f = new Float32Array(x * y); for (const c of ojos) { if (k > (c.toda ? Math.max(1, Math.min(4, Math.floor(Math.log2(c.fw / 5)))) : 3)) continue;
    const co = Math.cos(c.a), se = Math.sin(c.a), X = c.x * q, Y = c.y * q, R = c.fw * .8 * q; for (let j = Math.max(0, Y - R | 0); j < Math.min(y, Y + R + 1); j++) for (let i = Math.max(0, X - R | 0); i < Math.min(x, X + R + 1); i++) { const u = ((i - X) * co + (j - Y) * se) / q / c.fw, v = ((j - Y) * co - (i - X) * se) / q / c.fw, m = c.toda ? 1 - esc(.72, 1.05, Math.hypot(u / .42, (v + .03) / .56)) : (1 - esc(.52, .7, Math.abs(u))) * (1 - esc(.17, .3, Math.abs(v))), t = j * x + i; if (m > r[t]) { r[t] = m; f[t] = c.fiel; } } } return [r, f]; };
  // Cables y ramas finas sobre el cielo: la IA los pone unos puntos más allá y saldrían dobles. Alrededor de ellos manda la foto
  const cables = []; if (cielo) {
    const R = Math.max(5, Math.round(w / 110)), c0 = enCielo(0), sol = caja(c0, w, h, R), duro = caja(bO[0].map(v => v * v), w, h, 2), f1 = doble(bO[1], ...tam[1], w, h).map((v, i) => v + bO[0][i]), osc = caja(f1.map(v => Math.min(0, v) ** 2), w, h, R), cla = caja(f1.map(v => Math.max(0, v) ** 2), w, h, R); // solo lo más oscuro que el cielo: una rama al sol ya no brilla con otra luz
    for (let i = 0; i < n; i++) duro[i] = esc(.07, .2, Math.sqrt(Math.max(0, duro[i]))) * esc(.5, .72, sol[i]) * (1 - esc(.5, .95, cla[i] / (osc[i] + 1e-5)));
    const m = caja(caja(duro, w, h, R), w, h, 2).map((v, i) => esc(.04, .22, v) * esc(.3, .55, sol[i])); if (m.some(v => v > .3)) { cables.push(m); for (let k = 0; k < 3; k++) cables.push(mitad(cables[k], ...tam[k])); }
  }
  const chica0 = caras.length > 0, orla = chica0 ? caja(enCielo(2).map((v, i) => Math.max(v, esc(.08, .4, -bO[2][i] * bA[2][i]))), ...tam[2], 1).map(v => esc(.02, .2, v)) : null, /* silueta: lo que linda con el cielo, o donde lo claro y lo oscuro se han cambiado de lado */ firme = [], T = new Float32Array(tam[1][0] * tam[1][1]), amplio = new Float32Array(tam[3][0] * tam[3][1]);
  for (let k = niveles - 1; k >= 0; k--) { // de lo grande a lo pequeño: donde la forma general es la misma, lo más fino (letras, pelos) es siempre el de la foto
    const antes = k < 3 && firme[k + 1] ? [doble(firme[k + 1], ...tam[k + 1], ...tam[k]), doble(gan[k + 1], ...tam[k + 1], ...tam[k])] : null;
    const nube = k < 3 ? enCielo(k) : null, vale = k < 3 ? sube(gO[2].map(v => 1 - esc(-2.6, -1.6, v)), 2, k) : null, borde = k < 3 ? sube(apagado, 3, k) : null, quieta = k < 3 ? sube(salto, 3, k).map(v => 1 - v) : null, claro = k < 3 ? sube(ciego, 2, k) : null, silueta = chica0 && k < 3 ? sube(orla, 2, k) : null, chica = chica0 && k < 3 ? enCaras(k) : null;
    const [x, y] = tam[k], m = x * y, p = new Float32Array(m), q = new Float32Array(m), r = new Float32Array(m), z = new Float32Array(m), R = k < 2 ? 4 : 3;
    for (let i = 0; i < m; i++) { p[i] = bO[k][i] * bA[k][i]; q[i] = bO[k][i] ** 2; r[i] = bA[k][i] ** 2; z[i] = Math.abs(bO[k][i]); }
    const P = caja(caja(p, x, y, R), x, y, R), Q = caja(caja(q, x, y, R), x, y, R), S = caja(caja(r, x, y, R), x, y, R), Z = caja(caja(z, x, y, R), x, y, R), S2 = k < 3 ? caja(r, x, y, 2) : null, W = new Float32Array(m), G = new Float32Array(m), F = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const eo = Math.sqrt(Math.max(0, Q[i])) + 1e-4, ea = Math.sqrt(Math.max(0, S[i])) + 1e-4, fiel = chica ? chica[i] * (1 - silueta[i]) * (1 - esc(.9, 1.4, ea / eo)) * esc(-.6, -.2, P[i] / (eo * ea + 1.5e-4)) : 0, calma = k < 3 ? Math.max(quieta[i], fiel) : 1, propio = esc(.3, .7, P[i] / (eo * ea + 1.5e-4)) * esc(.12, .3, ea / eo), viene = antes ? esc(.6, .95, antes[0][i]) * esc(.15, .4, ea / eo) * (1 - esc(1.2, 2, ea / eo)) * (1 - nube[i]) : 0, igual = Math.max(propio, viene) * calma, fino = k < 2 ? (1 - esc(.07, .2, eo)) * (1 - esc(.12, .3, ea)) * textura * (1 - nube[i]) : 0, luz = esc(-7, -4.2, gA[k][i]);
      const pelo = k < 3 ? esc(.16, .34, eo) * esc(.05, .13, ea) * (k < 2 ? .92 : .4) * vale[i] * (1 - esc(.03, .3, borde[i])) * (1 - nube[i]) * calma * Math.max(fiel, esc(.04, .12, Math.sqrt(Math.max(0, S2[i])))) * esc(-.4, -.05, P[i] / (eo * ea + 1.5e-4)) * esc(.3, .46, Z[i] * Z[i] / (Q[i] + 1e-6)) : 0; // pelo: muchos trazos juntos. Un contorno suelto suele ser una sombra
      W[i] = Math.max(igual, fino * luz, pelo) * (claro ? claro[i] : 1); F[i] = igual; const g = Math.max(k ? 0 : .3, Math.min(k ? 2.4 : 1.7, ea / eo), viene ? viene * Math.min(1, antes[1][i]) : 0); G[i] = igual >= fino * luz ? g * igual + (1 - igual) * luz : luz;
      if (pelo > igual) G[i] = G[i] * igual / pelo + Math.max(.55, Math.min(1, ea / eo)) * (1 - igual / pelo); const fc = cables[k]?.[i] ?? 0; if (fc) { W[i] += (1 - W[i]) * fc; G[i] += (Math.max(.15, Math.min(1.15, ea / eo)) - G[i]) * fc; }
      if (k === 1) T[i] = pelo; if (k === 3) amplio[i] = eo; // nunca más contraste que el que ha dejado la luz nueva
    }
    peso[k] = k > 2 ? cables[k] ?? new Float32Array(m) : caja(W, x, y, 1); gan[k] = caja(G, x, y, 1); firme[k] = caja(F, x, y, 1);
  }
  // Se repasa el resultado: cuántos contornos de la foto siguen en su sitio, y cuántos nuevos han salido donde no había nada (unas gafas, otra persona)
  const [x1, y1] = tam[1], e1 = bO[1], f1 = bA[1], B = (s, r) => caja(caja(s, x1, y1, r), x1, y1, r), EO = B(e1.map(v => v * v), 3), EA = B(f1.map(v => v * v), 3), X = B(e1.map((v, i) => v * f1[i]), 3);
  const nuevo = new Float32Array(x1 * y1); let con = 0, sigue = 0;
  for (let i = 0; i < nuevo.length; i++) { const u = Math.sqrt(Math.max(0, EO[i])), v = Math.sqrt(Math.max(0, EA[i])), r = Math.abs(X[i]) / (u * v + 1e-4); if (u > .12 && gA[1][i] > -6) { con++; sigue += esc(.3, .7, r); } nuevo[i] = distinto(u, v, Math.abs(X[i])); }
  // Pelos sueltos: de día se ven oscuros sobre el cielo; con el cielo ya negro, se ven porque les llega la misma luz que al pelo de al lado
  const rad = Math.max(3, Math.round(w * .035 / 2)), caido = sube(apagado.map((v, i) => v * (1 - esc(.15, .4, amplio[i]))), 3, 0), cerca = sube(B(T, rad), 1, 0), hilo = new Float32Array(n), hay = caido.some(v => v > .1);
  if (hay) { const d1 = doble(bO[1], x1, y1, w, h); for (let i = 0; i < n; i++) hilo[i] = esc(.12, .7, Math.max(0, -bO[0][i] - .5 * d1[i])) * caido[i] * esc(.06, .3, cerca[i]); }
  const sal = new Uint8ClampedArray(n * 4), manda = [];
  for (const c of ojos) { // con el mismo contraste que les ha dejado la luz nueva, y sin las sombras duras del sol
    let a = 0, b = 0, d = 1e-6, m = 1; const R = c.fw * .5; for (const k of [1, 2, 3]) { const [x, y] = tam[k], q = x / w; for (let j = Math.max(0, (c.y - R * (c.toda ? 1.2 : .4)) * q | 0); j < Math.min(y, (c.y + R * (c.toda ? 1.2 : .4)) * q); j++) for (let i = Math.max(0, (c.x - R) * q | 0); i < Math.min(x, (c.x + R) * q); i++) { const u = bO[k][j * x + i], v = bA[k][j * x + i]; a += u * v; b += v * v; d += u * u; m++; } }
    c.fiel = c.toda ? Math.max(.6, Math.min(1.6, Math.sqrt(b / d), .4 / Math.sqrt(d / m))) : Math.max(.7, Math.min(1.8, a / d));
  }
  if (ojos.length) for (let k = 0; k < niveles; k++) manda.push(franja(k));
  for (let c = 0; c < 3; c++) {
    const go = bandas(bajar(o[c])), ga = bajar(a[c]), ba = bandas(ga); let r = ga[niveles];
    for (let k = niveles - 1; k >= 0; k--) { r = doble(r, ...tam[k + 1], ...tam[k]); const [M, FI] = manda[k] ?? []; for (let i = 0; i < r.length; i++) { const v = ba[k][i] + peso[k][i] * (k < 1 ? gan[k][i] * go[k][i] - ba[k][i] : gan[k][i] * bO[k][i] - bA[k][i]); r[i] += M ? v + (FI[i] * go[k][i] - v) * M[i] : v; } }
    const vec = hay && sube(B(ga[1].map((v, i) => 2 ** v * T[i]), rad), 1, 0);
    for (let i = 0; i < n; i++) { let v = Math.max(0, 2 ** r[i] - E); if (hay && hilo[i] > 0) v = Math.max(v, v * (1 - hilo[i]) + hilo[i] * 1.2 * vec[i] / (cerca[i] + .02)); sal[i * 4 + c] = 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) + .5; }
  }
  for (let i = 0; i < n; i++) { const v = Math.min(1, peso[0][i] * gan[0][i]); sal[i * 4 + 3] = 255 * (manda[0] ? v + (Math.min(1, manda[0][1][i]) - v) * manda[0][0][i] : v); }
  return { fus: sal, encaje, sigue: con ? sigue / con : 1, nuevo, nw: x1, nh: y1 };
}
// El flash de un móvil tiene alcance: ilumina el centro y las caras, y se va perdiendo hacia los pies y las esquinas. Lo que ya está oscuro y las luces del fondo no se tocan
export function alcance(d, w, h, caras) {
  const n = w * h, L = new Float32Array(n), cs = caras.length ? caras : [{ x: w / 2, y: h * .4, fw: 1 }]; let s = 0, cx = 0, cy = 0; for (const c of cs) { s += c.fw; cx += c.x * c.fw; cy += c.y * c.fw; }
  cx = (cx / s + w / 2) / 2; cy = (cy / s + h / 2) / 2; const radio = Math.hypot(w, h) / 2, q = Math.max(3, Math.round(Math.max(w, h) * .025));
  for (let i = 0; i < n; i++) L[i] = Math.log2(.25 * LIN[d[i * 4]] + .65 * LIN[d[i * 4 + 1]] + .1 * LIN[d[i * 4 + 2]] + E);
  const M = caja(caja(L, w, h, q), w, h, q);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const g = 2 ** (-ALCANCE * esc(.2, 1, Math.hypot(x - cx, y - cy) / radio) * esc(-6.5, -3.5, M[i])); if (g < .995) for (let c = 0; c < 3; c++) { const v = LIN[d[i * 4 + c]] * g; d[i * 4 + c] = 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) + .5; }
  }
}
