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
  const P = 8, R = 9, gw = Math.ceil(w / P) + 1, gh = Math.ceil(h / P) + 1, fx = new Float32Array(gw * gh), fy = new Float32Array(gw * gh), cf = new Float32Array(gw * gh);
  for (let g = 0; g < gh; g++) for (let c = 0; c < gw; c++) {
    const X = Math.min(w - 1, c * P), Y = Math.min(h - 1, g * P); let mejor = -1e9, bx = 0, by = 0, cero = 0;
    const prueba = (dx, dy) => {
      let s = 0, n = 0; const i0 = Math.max(-R, -X, -X - dx), i1 = Math.min(R, w - 1 - X, w - 1 - X - dx);
      for (let j = -R; j <= R; j += 2) { const yo = Y + j, ya = yo + dy; if (yo < 0 || yo >= h || ya < 0 || ya >= h) continue; const fo = yo * w + X, fa = ya * w + X + dx; for (let i = i0; i <= i1; i += 2) { s += Ro[fo + i] * Ra[fa + i]; n++; } }
      s = s / (n || 1) - .004 * (dx * dx + dy * dy); if (!dx && !dy) cero = s; if (s > mejor) { mejor = s; bx = dx; by = dy; }
    };
    for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) prueba(dx, dy); // primero a saltos, y luego alrededor del mejor
    { const x = bx, y = by; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) prueba(x + dx, y + dy); }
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
function estira({ m, w: W, h: H }, w, h) { // un mapa, a otro tamaño
  const r = new Float32Array(w * h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const a = Math.min(W - 1.001, Math.max(0, (x + .5) * W / w - .5)), b = Math.min(H - 1.001, Math.max(0, (y + .5) * H / h - .5)), a0 = a | 0, b0 = b | 0, t = a - a0, u = b - b0, d = b0 * W + a0; r[i] = (m[d] * (1 - t) + m[d + 1] * t) * (1 - u) + (m[d + W] * (1 - t) + m[d + W + 1] * t) * u; } return r;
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
// Las personas van aparte: la IA no dibuja nada en ellas. Cada trazo (ojos, gafas, pelo, manos, letras) es el de la foto; de la IA solo entra la luz, que es lo grande y suave.
// Una sombra dura del sol se reconoce porque la foto tiene ahí un contorno fuerte y la IA nada: ese contorno se quita, pero no se pone otro.
// o, a: foto e IA en log2, por canales. M: persona (0–1). rostros: { x, y, a, fw }. Devuelve los tres canales y cuánto detalle fino lleva cada punto
function rellena(X, S, w, h, N) { // alrededor de la persona siguen sus mismos colores, para que el fondo no manche el borde
  const t = [[w, h]], A = [X.map((v, i) => v * S[i])], B = [S]; for (let k = 0; k < N; k++) { A.push(mitad(A[k], ...t[k])); B.push(mitad(B[k], ...t[k])); t.push([(t[k][0] + 1) >> 1, (t[k][1] + 1) >> 1]); }
  let a = 0, b = 1e-6; for (let i = 0; i < A[N].length; i++) { a += A[N][i]; b += B[N][i]; } let F = A[N].map((v, i) => { const q = Math.min(1, B[N][i] * 4); return a / b * (1 - q) + (q ? v / B[N][i] * q : 0); });
  for (let k = N - 1; k >= 0; k--) { const U = doble(F, ...t[k + 1], ...t[k]), q = k ? 3 : 1; F = A[k].map((v, i) => { const b = B[k][i], p = Math.min(1, b * q); return p > .002 ? U[i] + (v / b - U[i]) * p : U[i]; }); } return F;
}
const elipse = (c, x, y, a = .5, b = .68) => { const co = Math.cos(c.a), se = Math.sin(c.a), i = x - c.x, j = y - c.y; return Math.hypot((i * co + j * se) / c.fw / a, (j * co - i * se) / c.fw / b); };
function limpia(o, M, S, w, h, N) { // en el borde del pelo se mezcla el cielo de antes: se le quita, para que no quede un cerco claro o azul
  const Sf = caja(M, w, h, 3).map(v => 1 - esc(.02, .15, v)), Sp = M.map(v => esc(.25, .5, v)); return o.map(X => { const d = rellena(X, S, w, h, N), f = rellena(X, Sf, w, h, N); return rellena(X.map((v, i) => { const m = M[i]; if (m > .97 || m < .2) return v; const q = Math.log2(Math.max(E, (2 ** v - (1 - m) * 2 ** f[i]) / m)); return Math.max(d[i] - .6, Math.min(d[i] + 1, q)); }), Sp, w, h, N); });
}
function personas(o, a, w, h, M, MA, MD, rostros, N, noche) {
  const S = caja(M, w, h, 2).map(v => esc(.8, 1, v)), Sa = MA ? caja(MA, w, h, 2).map((v, i) => S[i] * esc(.7, 1, v)) : S, tam = [[w, h]]; for (let k = 0; k < N; k++) tam.push([(tam[k][0] + 1) >> 1, (tam[k][1] + 1) >> 1]);
  const capas = X => { const g = [X]; for (let k = 0; k < N; k++) g.push(mitad(g[k], ...tam[k])); return [g.slice(0, -1).map((s, k) => { const u = doble(g[k + 1], ...tam[k + 1], ...tam[k]); return s.map((v, i) => v - u[i]); }), g[N]]; };
  const lum = c => c[0].map((v, i) => .25 * v + .65 * c[1][i] + .1 * c[2][i]), fo = limpia(o, M, S, w, h, N + 2), fa = a.map(X => rellena(X, Sa, w, h, N + 2)), [LO] = capas(lum(fo)), [LA] = capas(lum(fa)), [RG] = capas(fo[0].map((v, i) => v - fo[1][i])), [BG] = capas(fo[2].map((v, i) => v - fo[1][i])), G = [], den = [];
  let area = 0; for (const v of M) area += v; const fw = rostros.length ? rostros.map(c => c.fw).sort((p, q) => p - q)[rostros.length >> 1] : Math.sqrt(area) / 3.5, tope = (l, k) => Math.max(0, Math.min(1, Math.log2(Math.max(1, l / 4)) - k + 1));
  const oscuro = [lum(fo).map(v => 1 - esc(-2.6, -1.8, v))]; for (let k = 1; k < N; k++) oscuro.push(mitad(oscuro[k - 1], ...tam[k - 1])); // el pelo es más oscuro que la piel y que casi toda la ropa
  let sombra = null; for (let k = N - 1; k >= 0; k--) {
    const [x, y] = tam[k], q = x / w, m = x * y, dos = L => caja(caja(L.map(v => v * v), x, y, 2), x, y, 2), eo = dos(LO[k]), ea = dos(LA[k]), er = dos(RG[k]), eb = dos(BG[k]), mu = caja(eo, x, y, 7), viene = k < 3 && doble(sombra, ...tam[k + 1], x, y), so2 = new Float32Array(m), g = new Float32Array(m), d = new Float32Array(m), cuerpo = tope(Math.min(fw * .5, 24), k);
    for (let i = 0; i < m; i++) { // sombra de sol: un contorno fuerte, del mismo color a los dos lados, que va solo (no es un dibujo que se repite) y que en la foto de la IA no está. Lo demás (letras, manos, costuras) es de la foto y se queda
      const u = Math.sqrt(Math.max(0, eo[i])) + 1e-4, r = Math.sqrt(Math.max(0, ea[i])) / u, sol = esc(...(k < 3 ? [.1, .22] : [.12, .3]), u) * (1 - esc(.3, .55, r)) * (1 - esc(.25, .45, Math.sqrt(Math.max(0, er[i] + eb[i]) / 2) / u)) * (k < 3 ? Math.min(1, viene[i] * 1.6) * (1 - esc(.6, .85, mu[i] / (eo[i] + 1e-6))) : 1); so2[i] = sol; g[i] = Math.max(mezcla(.75, .45, esc(.35, .8, u)), Math.min(k < 2 ? 1.15 : mezcla(2, 1.15, esc(.15, .3, u)), r)); d[i] = cuerpo * (1 - sol); } // una letra o un dibujo es fino; una sombra se ve también de lejos (nivel 3)
    sombra = caja(so2, x, y, k < 3 ? 1 : 2);
    for (const c of rostros) { // la cara, entera: ni un trazo menos. Solo se suaviza el claro y oscuro grande
      const l = tope(Math.max(c.fw * .12, Math.min(c.fw * .9, 36)), k); if (!l) continue; const X0 = Math.max(0, (c.x - c.fw) * q | 0), X1 = Math.min(x, (c.x + c.fw) * q), Y0 = Math.max(0, (c.y - c.fw) * q | 0), Y1 = Math.min(y, (c.y + c.fw) * q); let so = 1e-6, sa = 0, n = 1;
      for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) if (elipse(c, i / q, j / q) < .9) { const t = j * x + i; so += LO[k][t] ** 2; sa += LA[k][t] ** 2; n++; }
      const palida = 1 - esc(.2, .34, Math.sqrt(so / n)), z = Math.max(mezcla(.9, .6, esc(.1, .3, 2 ** k * 4 / c.fw) * esc(100, 200, c.fw)), Math.min(mezcla(1.1, k ? 2.4 : 1.5, palida), Math.sqrt(sa / so))); // una cara lavada por el sol recupera contraste; una normal se queda como está
      for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) { const f = 1 - esc(.85, 1.2, elipse(c, i / q, j / q, .6, .82)), t = j * x + i; if (f > 0) { g[t] += (z - g[t]) * f; d[t] += (l - d[t]) * f; } }
    }
    for (const c of rostros) { // y el pelo, igual: mechones y pelitos son los de la foto, con todo su contraste. Rebajarlo lo dejaba como una mancha recortada
      const l = tope(Math.max(c.fw * .12, noche ? Math.min(c.fw * .4, 18) : Math.min(c.fw * .9, 56)), k); if (!l) continue; const X0 = Math.max(0, (c.x - c.fw * 1.5) * q | 0), X1 = Math.min(x, (c.x + c.fw * 1.5) * q), Y0 = Math.max(0, (c.y - c.fw * 1.7) * q | 0), Y1 = Math.min(y, (c.y + c.fw * 1.5) * q);
      for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) { const t = j * x + i, f = esc(.85, 1.1, elipse(c, i / q, j / q, .6, .82)) * (1 - esc(1, 1.3, elipse(c, i / q, j / q, 1.05, 1.15))) * oscuro[k][t]; if (f > 0) { g[t] += (Math.max(g[t], PELO[k] ?? .6) - g[t]) * f; d[t] += (l - d[t]) * f; } }
    }
    G[k] = caja(g, x, y, 1); den[k] = d;
  }
  const sal = fo.map((X, c) => { const [bo] = capas(X), [ba, base] = capas(fa[c]); let r = base; for (let k = N - 1; k >= 0; k--) { r = doble(r, ...tam[k + 1], ...tam[k]); for (let i = 0; i < r.length; i++) { const g = G[k][i], t = g > 1.1 ? 1.1 : g; r[i] += ba[k][i] + (t * bo[k][i] + (g - t) * LO[k][i] - ba[k][i]) * den[k][i]; } } return r; });
  { // El color del pelo: de día es el de la foto, pero nunca más azul que con la luz nueva (era el cielo de antes); de noche tampoco más dorado (era el sol)
    const H = oscuro[0].map((v, i) => { let f = 0; const x = i % w, y = i / w | 0; for (const c of rostros) f = Math.max(f, esc(.85, 1.1, elipse(c, x, y, .6, .82)) * (1 - esc(1, 1.3, elipse(c, x, y, 1.05, 1.15)))); return v * f * esc(.3, .8, M[i]); });
    if (H.some(v => v > .1)) { const r = Math.max(3, Math.round(fw * .05)), D = suave(sal[0].map((v, i) => (v - sal[2][i]) - (fa[0][i] - fa[2][i])), w, h, r); for (let i = 0; i < H.length; i++) if (H[i]) { const d = D[i] < 0 ? .8 * Math.min(0, D[i] + .1) : noche ? .8 * Math.max(0, D[i] - .15) : 0; sal[0][i] -= .35 * d * H[i]; sal[2][i] += .65 * d * H[i]; } }
  }
  if (noche) { // el sol de antes dejaba una línea clara en el contorno (cuello, brazos, hombros): de noche no tiene sentido
    const R = Math.max(4, Math.round(fw * .16)), G = Math.max(8, Math.round(fw * .45)), e0 = caja(M, w, h, R).map((v, i) => (1 - esc(.8, .98, v)) * esc(.2, .6, M[i])), dif = lum(sal).map((v, i) => v - .25 * fa[0][i] - .65 * fa[1][i] - .1 * fa[2][i]), X = caja(dif, w, h, 1), Md = M.map((v, i) => esc(.9, 1, v) * (1 - e0[i]) + 1e-4), nu = suave(dif.map((v, i) => v * Md[i]), w, h, G), de = suave(Md, w, h, G);
    const e = caja(X.map((v, i) => .9 * Math.max(0, v - nu[i] / de[i] - .15) * e0[i]), w, h, 1); for (const Y of sal) for (let i = 0; i < e.length; i++) Y[i] -= e[i];
  }
  { // Lo negro sigue negro: junto a una cara muy iluminada, el pelo o la sombra no se aclaran más que la propia cara (quedaría un velo gris)
    const lo = lum(fo), u = mitad(mitad(lum(sal).map((v, i) => v - lo[i]), w, h), ...tam[1]), [x, y] = tam[2], b = mitad(mitad(lo, w, h), ...tam[1]), p = mitad(mitad(M, w, h), ...tam[1]).map((m, i) => m * 2 ** b[i] + 1e-6), R = Math.max(2, Math.round(fw * .8 / 4)), nu = suave(u.map((v, i) => v * p[i]), x, y, R), de = suave(p, x, y, R);
    const e = doble(doble(caja(u.map((v, i) => Math.max(0, v - nu[i] / de[i] - .35) * (1 - esc(-7, -6.2, b[i])) * Math.max(0, ...rostros.map(c => 1 - esc(1.2, 2, elipse(c, (i % x) * 4 + 2, (i / x | 0) * 4 + 2, 1, 1.2))))), x, y, 1), x, y, ...tam[1]), ...tam[1], w, h); for (const X of sal) for (let i = 0; i < X.length; i++) X[i] -= e[i];
  }
  return { sal, fino: G[0].map((v, i) => v * den[0][i]), D: caja(MD ? M.map((v, i) => { const t = .15 + 2 * MD[i]; if (t >= v) return v; const x = i % w, y = i / w | 0; let c = 0; for (const r of rostros) c = Math.max(c, 1 - esc(.8, 1, elipse(r, x, y, 1.3, 1.5))); return Math.min(v, Math.max(t, esc(.7, .92, v) * c)); }) : M, w, h, 1).map(v => esc(.25, .8, v)) };
}
const mezcla = (a, b, t) => a + (b - a) * t, PELO = [1, 1, .95, .9, .8];
const ALCANCE = 1.7; // diafragmas que pierde el flash en la esquina más lejana
export function fundir(O, A, w, h, { niveles = 5, textura = .85, cielo = null, caras = [], gente = null, genteIA = null, rostros = [], calor = 1.4, noche = false } = {}) {
  const n = w * h, log = D => [0, 1, 2].map(c => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = Math.log2(LIN[D[i * 4 + c]] + E); return r; });
  const lum = c => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = .25 * c[0][i] + .65 * c[1][i] + .1 * c[2][i]; return r; };
  const o = log(O); let a = log(A); const Lo = lum(o);
  const encaje = encajar(lum(a), Lo, w, h), U0 = new Float32Array(n), V0 = new Float32Array(n), espejo = (v, t) => v < 0 ? -v : v > t - 1 ? 2 * (t - 1) - v : v; let previa = lum(a), U, V;
  if (encaje) { const { e, dx, dy } = encaje; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { U0[i] = espejo((x - w / 2) * e + w / 2 + dx, w) - x; V0[i] = espejo((y - h / 2) * e + h / 2 + dy, h) - y; } previa = mover(previa, U0, V0, w, h); }
  { const f = alinear(relieve(previa, w, h), relieve(Lo, w, h), w, h); U = f.U; V = f.V; for (let i = 0; i < n; i++) { U[i] += U0[i]; V[i] += V0[i]; } cabezas(mover(lum(a), U, V, w, h), Lo, U, V, w, h, rostros.filter(c => c.fw <= 110)); a = a.map(s => mover(s, U, V, w, h)); }
  const mancha = gente && !noche ? sinSombras(o, a, Lo, lum(a), estira(gente, w, h), w, h) : 0;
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
  const sal = new Uint8ClampedArray(n * 4);
  let R = null, resto = null; {
    const M = gente ? estira(gente, w, h) : new Float32Array(n); for (const c of rostros) { let s = 0, k = 1e-6; for (let j = -.3; j < .31; j += .1) for (let i = -.3; i < .31; i += .1) { const x = Math.round(c.x + i * c.fw), y = Math.round(c.y + j * c.fw); if (x >= 0 && y >= 0 && x < w && y < h) { s += M[y * w + x]; k++; } } if (s / k > .4) continue; // ya está en la silueta, que es más exacta (de perfil, media cara es fondo)
      for (let y = Math.max(0, c.y - c.fw | 0); y < Math.min(h, c.y + c.fw); y++) for (let x = Math.max(0, c.x - c.fw | 0); x < Math.min(w, c.x + c.fw); x++) { const v = 1 - esc(.85, 1.05, elipse(c, x, y)); if (v > M[y * w + x]) M[y * w + x] = v; } }
    let MA = genteIA && mover(estira(genteIA, w, h), U, V, w, h); if (MA) { // pelo oscuro sobre fondo oscuro: el detector no lo ve, pero si ahí la foto era oscura y la IA también, es la misma persona
      const d = caja(lum(a).map((v, i) => (1 - esc(-4.3, -3.4, Lo[i])) * (1 - esc(.2, .7, v - Lo[i]))), w, h, 2); for (let i = 0; i < n; i++) { const v = M[i] * esc(.4, .8, d[i]); if (v > MA[i]) MA[i] = v; } }
    let x0 = w, y0 = h, x1 = 0, y1 = 0, am = 0, jun = 0; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (M[i] > .02) { am += M[i]; if (MA) jun += Math.min(M[i], MA[i]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (jun < am * .75) MA = null; // en la foto de la IA no se la distingue bien: no sirve de guía
    let S, dif, otro, falta, MS = MA; if (MA) { // otra claridad u otro color que el fondo de al lado: ahí en la foto hay algo, aunque el detector no lo vea en la de la IA
      S = caja(MA.map((v, i) => Math.max(v, M[i])), w, h, 5).map(v => 1 - esc(.01, .08, v)); const rb = o[0].map((v, i) => v - o[2][i]), Fo = rellena(Lo, S, w, h, niveles + 2), Frb = rellena(rb, S, w, h, niveles + 2); dif = caja(Lo.map((v, i) => Math.abs(v - Fo[i])), w, h, 2); otro = caja(rb.map((v, i) => Math.abs(v - Frb[i])), w, h, 2).map((v, i) => Math.max(esc(.08, .25, dif[i]), esc(.1, .22, v)));
      const Sp = caja(MA.map((v, i) => Math.min(v, M[i])), w, h, 2).map(v => esc(.85, 1, v)), Pl = rellena(Lo, Sp, w, h, niveles + 2), Pc = rellena(rb, Sp, w, h, niveles + 2), L1 = caja(Lo, w, h, 1), C1 = caja(rb, w, h, 2); falta = caja(otro.map((v, i) => v * esc(.7, .95, M[i]) * (1 - esc(.5, .9, Math.abs(L1[i] - Pl[i]))) * (1 - esc(.12, .24, Math.abs(C1[i] - Pc[i])))), w, h, 2); // y si es del color de la ropa de al lado, es un trozo de la persona (un codo en sombra), no un hueco entre dos
      const la = lum(a), ra = a[0].map((v, i) => v - a[2][i]), Fa = rellena(la, S, w, h, niveles + 2), Fr = rellena(ra, S, w, h, niveles + 2), da = caja(la.map((v, i) => Math.abs(v - Fa[i])), w, h, 2), dr = caja(ra.map((v, i) => Math.abs(v - Fr[i])), w, h, 2), dentro = caja(M, w, h, Math.max(4, Math.round(Math.max(20, ...rostros.map(c => c.fw)) * .14))), si = caja(otro.map((v, i) => Math.max(v, esc(.96, .99, dentro[i])) * esc(.85, .97, M[i]) * Math.max(esc(.25, .6, da[i]), esc(.3, .6, dr[i]))), w, h, 2); for (let i = 0; i < n; i++) if (si[i] > falta[i]) falta[i] = si[i]; MS = MA.map((v, i) => Math.max(v, si[i])); } // o si no se parece al fondo ni en la foto ni en la de la IA (un pantalón blanco)
    if (am > 60) {
      x0 = Math.max(0, x0 - 24); y0 = Math.max(0, y0 - 24); x1 = Math.min(w, x1 + 25); y1 = Math.min(h, y1 + 25); const W = x1 - x0, H = y1 - y0, trozo = X => { const r = new Float32Array(W * H); for (let y = 0; y < H; y++) r.set(X.subarray((y + y0) * w + x0, (y + y0) * w + x1), y * W); return r; };
      R = personas(o.map(trozo), a.map(trozo), W, H, trozo(M), MA && trozo(MS), MA && trozo(MA.map((v, i) => Math.max(v, falta[i]))), rostros.map(c => ({ ...c, x: c.x - x0, y: c.y - y0 })), niveles, noche); R.x = x0; R.y = y0; R.w = W; R.h = H;
      if (MA) { // la IA ha dibujado más pelo o más hombro que en la foto: fuera de la persona, ahí va el fondo de al lado. Lejos de la cabeza, solo si en la foto eso ya era fondo: a la silueta le falta a veces medio zapato
        const cx1 = tam[1][0], cy1 = tam[1][1], igual = new Float32Array(cx1 * cy1), ju = caja(caja(M, w, h, 1), w, h, 1), ce = caja(M, w, h, Math.max(6, Math.round(Math.sqrt(am) / 14))); for (let i = 0; i < igual.length; i++) igual[i] = esc(.35, .7, X[i] / (Math.sqrt(Math.max(0, EO[i] * EA[i])) + 1e-3));
        const ig = doble(igual, cx1, cy1, w, h), lejos = Float32Array.from(Lo, (_, i) => Math.min(1, ...rostros.map(c => esc(1.6, 2.2, elipse(c, i % w, i / w | 0, 1, 1))))), q = caja(MA, w, h, 3).map((v, i) => esc(.03, .25, v) * (1 - esc(.3, .7, ju[i])) * esc(.01, .06, ce[i]) * (1 - ig[i] * otro[i]) * Math.max(1 - esc(.3, .7, dif[i]), ...rostros.map(c => 1 - esc(.8, 1, elipse(c, i % w, i / w | 0, 2.4, 2.2))))); if (q.some(v => v > .2)) {
          const f = a.map(X => rellena(X, S, w, h, niveles + 2)), la = lum(a), lf = lum(f), fm = Math.max(12, ...rostros.map(c => c.fw)), nuc = caja(q.map((v, i) => v * esc(.4, 1, la[i] - lf[i]) * (1 - esc(.4, .8, MA[i]) * lejos[i])), w, h, Math.max(3, Math.round(fm * .06))).map((v, i) => Math.max(esc(.55, .85, v), q[i] > .1 ? Math.max(esc(-.7, -.3, la[i]), esc(-3, -2.2, la[i]) * (1 - esc(.1, .5, a[0][i] - a[2][i])) * (1 - esc(.4, .8, MA[i]) * lejos[i])) * esc(1, 2, la[i] - lf[i]) : 0)); // el resplandor de una vela o del flash en la pared es ancho y claro: no es pelo de más, y se queda
          if (nuc.some(v => v > .5)) { const luce = caja(nuc, w, h, 2).map(v => Math.min(1, v * 2)), cerca = suave(nuc, w, h, Math.round(fm * .4)); for (let i = 0; i < n; i++) q[i] *= 1 - Math.max(luce[i], Math.min(1, cerca[i] * 12)) * esc(-.1, .15, la[i] - lf[i]); }
          { // en ese hueco la foto enseña el fondo de verdad (suelo, mar, pared): se pone ese mismo dibujo con la luz nueva. Un relleno liso se ve como un cerco
            const fino = X => { const m = caja(X, w, h, 4); return X.map((v, i) => (v - m[i]) ** 2); }, ea = rellena(fino(la), S, w, h, niveles + 2), eo = rellena(fino(Lo), S, w, h, niveles + 2), sin = ju.map((v, i) => (1 - esc(.02, .2, v)) * Math.min(1, Math.sqrt(Math.max(0, ea[i]) / (Math.max(0, eo[i]) + 6e-4))));
            f.forEach((F, c) => { const Fc = rellena(o[c], S, w, h, niveles + 2); for (let i = 0; i < n; i++) if (q[i] > 0) F[i] += sin[i] * .7 * Math.tanh((o[c][i] - Fc[i]) / .7); }); resto = { q, f, sin };
          }
        }
      }
    }
  }
  const fin = [], c0 = cielo && enCielo(0), vecs = [];
  for (let c = 0; c < 3; c++) {
    const go = bandas(bajar(o[c])), ga = bajar(a[c]), ba = bandas(ga); let r = ga[niveles];
    for (let k = niveles - 1; k >= 0; k--) { r = doble(r, ...tam[k + 1], ...tam[k]); for (let i = 0; i < r.length; i++) { const v = ba[k][i] + peso[k][i] * (k < 1 ? gan[k][i] * go[k][i] - ba[k][i] : gan[k][i] * bO[k][i] - bA[k][i]); r[i] += v; } }
    if (resto) for (let i = 0; i < n; i++) r[i] += (resto.f[c][i] - r[i]) * resto.q[i];
    if (R) for (let y = 0, j = 0; y < R.h; y++) for (let x = 0, i = (y + R.y) * w + R.x; x < R.w; x++, i++, j++) r[i] += (R.sal[c][j] - r[i]) * R.D[j];
    fin.push(r); vecs.push(hay && sube(B(ga[1].map((v, i) => 2 ** v * T[i]), rad), 1, 0));
  }
  const vira = gente && !noche ? templar(o, fin, Lo, estira(gente, w, h), c0, calor, w, h) : 0;
  for (let c = 0; c < 3; c++) {
    const r = fin[c], vec = vecs[c]; for (let i = 0; i < n; i++) { let v = Math.max(0, 2 ** r[i] - E); if (hay && hilo[i] > 0) v = Math.max(v, v * (1 - hilo[i]) + hilo[i] * 1.2 * vec[i] / (cerca[i] + .02)); sal[i * 4 + c] = 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) + .5; }
  }
  for (let i = 0; i < n; i++) sal[i * 4 + 3] = 255 * Math.min(1, peso[0][i] * gan[0][i]) * (resto ? 1 - resto.q[i] : 1) + (resto ? 255 * resto.q[i] * resto.sin[i] : 0);
  if (R) for (let y = 0, j = 0; y < R.h; y++) for (let x = 0, i = ((y + R.y) * w + R.x) * 4 + 3; x < R.w; x++, i += 4, j++) sal[i] += (255 * Math.min(1, R.fino[j]) - sal[i]) * R.D[j];
  const orillas = (cielo || gente) && junto(o, a, fin, c0, w, h, gente && estira(gente, w, h), genteIA && mover(estira(genteIA, w, h), U, V, w, h), niveles + 2, rostros);
  return { fus: sal, orillas, mancha, vira, encaje, sigue: con ? sigue / con : 1, nuevo, nw: x1, nh: y1 };
}
// La IA a veces dibuja sobre la persona una sombra dura que en la foto no está (la de una baranda en la camiseta). Se busca ese contorno nuevo y, si lo hay, la luz se reparte suave en esa zona.
// Devuelve cuánto contorno nuevo hay, comparado con el tamaño de la persona
function sinSombras(o, a, Lo, La, M, w, h) {
  const t = [[w, h]], baja = X => { let r = X; for (let k = 0; k < 3; k++) { t[k + 1] ??= [(t[k][0] + 1) >> 1, (t[k][1] + 1) >> 1]; r = mitad(r, ...t[k]); } return r; }, o3 = baja(Lo), a3 = baja(La), m3 = baja(M), [x, y] = t[3], E3 = new Float32Array(x * y); let s = 0, area = 1;
  for (let j = 1; j < y - 1; j++) for (let i = 1; i < x - 1; i++) { let a0 = 9, a1 = -99, b0 = 9, b1 = -99, m = 1; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (j + q) * x + i + p; a0 = Math.min(a0, a3[k]); a1 = Math.max(a1, a3[k]); b0 = Math.min(b0, o3[k]); b1 = Math.max(b1, o3[k]); m = Math.min(m, m3[k]); } if (m3[j * x + i] > .5) area++; if (m > .93) s += E3[j * x + i] = esc(.8, 1.6, a1 - a0 - 1.4 * (b1 - b0)); }
  const mide = s / Math.sqrt(area), fuerza = esc(.25, .7, mide); if (!fuerza) return mide;
  const R = Math.max(6, Math.round(Math.sqrt(area) * 8 / 4)), zona = doble(doble(doble(suave(suave(E3, x, y, Math.max(2, R >> 4)).map(v => esc(.002, .02, v)), x, y, Math.max(2, R >> 5)), x, y, ...t[2]), ...t[2], ...t[1]), ...t[1], w, h), Ms = M.map(v => esc(.85, 1, v)), gR = suave(Ms, w, h, R);
  for (let c = 0; c < 3; c++) { const q = suave(Ms.map((v, i) => v * (a[c][i] - o[c][i])), w, h, R); for (let i = 0; i < q.length; i++) if (Ms[i] > 0) a[c][i] += fuerza * Math.min(1, zona[i]) * Ms[i] * (o[c][i] + q[i] / Math.max(1e-4, gR[i]) - a[c][i]); }
  return mide;
}
// Una piel puede ponerse dorada, pero no naranja de foco ni a trozos rojos y amarillos: a una persona le llega un solo color de luz. Su tinte se reparte por igual y, si se pasa, se baja;
// en lo demás se baja solo donde también se pasa. Y una luz cálida va del amarillo al rojo, nunca al verde. El cielo no se toca. Devuelve cuánto viraba la persona (diafragmas de rojo frente a azul)
function templar(o, r, Lo, M, c0, tope, w, h) {
  const n = w * h, tinte = D => { const l = D[0].map((v, i) => .25 * v + .65 * D[1][i] + .1 * D[2][i]); return D.map(X => X.map((v, i) => v - l[i])); }, frena = v => v > tope ? (tope + (v - tope) * .25) / v : 1;
  const T = tinte([0, 1, 2].map(c => r[c].map((v, i) => v - o[c][i]))), ve = Lo.map(v => esc(-7, -5, v)), g = [[], [], []]; for (let i = 0; i < n; i += 3) if (M[i] > .97 && Lo[i] > -4) for (let c = 0; c < 3; c++) g[c].push(T[c][i]);
  const media = (S, R) => { const d = suave(S, w, h, R); return T.map(X => { const q = suave(X.map((v, i) => v * S[i]), w, h, R); return q.map((v, i) => v / Math.max(1e-4, d[i])); }); };
  const Ms = M.map((v, i) => esc(.5, 1, v) * ve[i]), Fs = M.map((v, i) => (1 - esc(0, .3, v)) * (c0 ? 1 - c0[i] : 1) * ve[i]), hay = g[0].length > 60, Z = hay ? g.map(v => v.sort((p, q) => p - q)[v.length >> 1]) : null, vira = hay ? Z[0] - Z[2] : 0;
  const P = hay && media(Ms, Math.max(5, Math.round(w / 90))), F = media(Fs, Math.max(3, Math.round(w / 160))), kz = hay ? frena(vira) : 1, igual = mezcla(1, .3, esc(.7 * tope, 1.3 * tope, vira));
  const calida = (R, G, B) => { const v = R - B, t = tope < 5 ? esc(.5, 1.2, v) : 0; if (!t) return [R, G, B]; const g = G + t * (Math.min(G, B + .62 * v) - G), l = .25 * R + .65 * g + .1 * B; return [R - l, g - l, B - l]; }, Zf = hay && calida(...Z.map(v => v * kz));
  for (let i = 0; i < n; i++) { const m = hay ? esc(.2, .9, M[i]) : 0, f = (1 - m) * (c0 ? 1 - c0[i] : 1), kf = frena(F[0][i] - F[2][i]), Ff = f && calida(F[0][i] * kf, F[1][i] * kf, F[2][i] * kf); for (let c = 0; c < 3; c++) { if (m) r[c][i] += m * (Zf[c] + (P[c][i] - Z[c]) * igual - P[c][i]); if (f) r[c][i] += f * (Ff[c] - F[c][i]); } }
  return vira;
}
// Lo que linda con el cielo (pelo, hojas, cables) se termina en la foto grande (motor.js). Aquí se le prepara: el cielo de la IA, limpio y seguido también por detrás de la persona (cie),
// y cuánta luz ha ganado la persona (gep) y lo demás (gef), en diafragmas y prolongado hasta más allá de su borde. En el resto del contorno de la persona pasa lo mismo: el cuarto valor de gep dice
// dónde poner la foto tal cual, con la luz de cada lado (la IA dibuja el cuerpo un poco más ancho y se veía un cerco). A mitad de tamaño: son mapas suaves
function junto(o, a, fin, c0, w, h, M, MA, N, rostros) {
  const n = w * h, W = (w + 1) >> 1, H = (h + 1) >> 1, P = M ?? new Float32Array(n), PA = P.map((v, i) => Math.max(v, MA ? MA[i] : 0)), cerca = caja(PA, w, h, Math.max(5, Math.round(w / 90))), a3 = caja(PA, w, h, 2), c3 = c0 ? caja(c0, w, h, 3) : new Float32Array(n), p3 = caja(P, w, h, 3);
  const media = (X, S, r) => { const s = suave(S, w, h, r), x = suave(X.map((v, i) => v * S[i]), w, h, r); return rellena(x.map((v, i) => v / Math.max(1e-4, s[i])), s.map(v => esc(.05, .35, v)), w, h, N); };
  const Sk = c3.map((v, i) => esc(.93, 1, v) * (1 - esc(.004, .05, cerca[i]))), Sp = p3.map(v => esc(.93, 1, v)), Sf = c3.map((v, i) => (1 - esc(.01, .08, v)) * (1 - esc(.01, .08, p3[i])) * (1 - esc(.02, .15, a3[i])));
  const pon = (F, f) => { const r = new Float32Array(W * H * 4); F.forEach((X, c) => { const m = mitad(X, w, h); for (let i = 0; i < m.length; i++) r[i * 4 + c] = f(m[i]); }); return r; }, dif = c => fin[c].map((v, i) => v - o[c][i]), D = [0, 1, 2].map(dif);
  const cie = c0 && a.map(X => rellena(X, Sk, w, h, N)); if (cie && M) { // los pelos sueltos que ha dibujado la IA en el cielo no valen: los de verdad los pone la foto. Se borra lo oscuro y fino cerca de la persona
    const R = Math.max(3, Math.round(w / 130)), pasa = (s, f) => { const t = new Float32Array(n), u = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = s[y * w + x]; for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); k++) v = f(v, s[y * w + k]); t[y * w + x] = v; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = t[y * w + x]; for (let k = Math.max(0, y - R); k <= Math.min(h - 1, y + R); k++) v = f(v, t[k * w + x]); u[y * w + x] = v; } return u; };
    const zona = suave(P, w, h, Math.round(w / 9)).map(v => esc(.004, .05, v)); for (const X of cie) { const q = caja(caja(pasa(pasa(X, (p, q) => p > q ? p : q), (p, q) => p < q ? p : q), w, h, R), w, h, R); for (let i = 0; i < n; i++) X[i] += (q[i] - X[i]) * zona[i]; } }
  const Gp = M ? D.map(X => media(X, Sp, 4)) : D.map(X => new Float32Array(n)), Gf = D.map(X => media(X, Sf, 5)), gep = pon(Gp, v => v); if (M) { // si la luz de un lado y la del otro no se parecen (el flash), el borde se queda como estaba, salvo que detrás todo sea negro
    const lf = fin[0].map((v, i) => .25 * v + .65 * fin[1][i] + .1 * fin[2][i]), negro = media(lf, Sf, 5).map(v => 1 - esc(-7, -6, v));
    const y = G => G[0].map((v, i) => .25 * v + .65 * G[1][i] + .1 * G[2][i]), u = y(Gp), v = y(Gf), b = mitad(caja(caja(P, w, h, 3), w, h, 2).map((p, i) => esc(.12, .5, 4 * p * (1 - p)) * (1 - esc(3.2 + 2.8 * negro[i], 4.4 + 3.6 * negro[i], Math.abs(u[i] - v[i])))), w, h); for (let i = 0; i < b.length; i++) gep[i * 4 + 3] = b[i]; }
  const gef = pon(Gf, v => v); if (M && c0) { // de noche, unas gafas de perfil contra el cielo no son pelo: ahí vale la unión de siempre
    const y = G => G[0].map((v, i) => .25 * v + .65 * G[1][i] + .1 * G[2][i]), u = mitad(y(Gp), w, h), v = mitad(y(Gf), w, h); for (let i = 0; i < u.length; i++) { let f = 0; for (const c of rostros) { const x = ((i % W) * 2 - c.x) / c.fw, y = ((i / W | 0) * 2 - c.y) / c.fw; f = Math.max(f, (1 - esc(.8, .95, Math.hypot(x, y))) * esc(-.16, -.04, y)); } gef[i * 4 + 3] = f * esc(1.5, 3, u[i] - v[i]); } }
  return { w: W, h: H, cie: cie && pon(cie, v => Math.max(0, 2 ** v - E)), gep, gef };
}
// El flash de un móvil tiene alcance: ilumina el centro y las caras, y se va perdiendo hacia los pies y las esquinas. Lo que ya está oscuro y las luces del fondo no se tocan
export function alcance(d, w, h, caras, bordes) { // los bordes de la persona y el cielo (junto) pierden la misma luz
  const n = w * h, L = new Float32Array(n), cs = caras.length ? caras : [{ x: w / 2, y: h * .4, fw: 1 }]; let s = 0, cx = 0, cy = 0; for (const c of cs) { s += c.fw; cx += c.x * c.fw; cy += c.y * c.fw; }
  cx = (cx / s + w / 2) / 2; cy = (cy / s + h / 2) / 2; const radio = Math.hypot(w, h) / 2, q = Math.max(3, Math.round(Math.max(w, h) * .025));
  for (let i = 0; i < n; i++) L[i] = Math.log2(.25 * LIN[d[i * 4]] + .65 * LIN[d[i * 4 + 1]] + .1 * LIN[d[i * 4 + 2]] + E);
  const M = caja(caja(L, w, h, q), w, h, q);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const e = -ALCANCE * esc(.2, 1, Math.hypot(x - cx, y - cy) / radio) * esc(-6.5, -3.5, M[i]), g = 2 ** e; if (bordes && !(x & 1) && !(y & 1)) { const j = ((y >> 1) * bordes.w + (x >> 1)) * 4; for (let c = 0; c < 3; c++) { bordes.gep[j + c] += e; bordes.gef[j + c] += e; if (bordes.cie) bordes.cie[j + c] *= g; } }
    if (g < .995) for (let c = 0; c < 3; c++) { const v = LIN[d[i * 4 + c]] * g; d[i * 4 + c] = 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) + .5; }
  }
}
// ¿Sigue siendo la misma persona? Se comparan los trazos de cada cara (ojos, nariz, boca, gafas) con los de la foto, sin mirar la luz. 1 = iguales
export function parecido(O, S, w, h, rostros, gente) {
  const L = D => { const r = new Float32Array(w * h); for (let i = 0; i < r.length; i++) r[i] = Math.log2(.25 * LIN[D[i * 4]] + .65 * LIN[D[i * 4 + 1]] + .1 * LIN[D[i * 4 + 2]] + E); return r; }, a = L(O), b = L(S), M = gente && caja(estira(gente, w, h), w, h, 2); // de perfil, media cara es fondo: solo cuenta la persona
  return rostros.map(c => {
    const X0 = Math.max(0, c.x - c.fw | 0), Y0 = Math.max(0, c.y - c.fw | 0), W = Math.min(w, Math.ceil(c.x + c.fw)) - X0, H = Math.min(h, Math.ceil(c.y + c.fw)) - Y0; if (W < 8 || H < 8) return 1;
    const corta = s => { const r = new Float32Array(W * H); for (let y = 0; y < H; y++) r.set(s.subarray((y + Y0) * w + X0, (y + Y0) * w + X0 + W), y * W); return r; }, f = Math.max(1, Math.round(c.fw / 45)), g = Math.max(2, Math.round(c.fw / 9)), m = M ? corta(M).map(v => v > .95 ? 1 : 0) : new Float32Array(W * H).fill(1), mf = f > 1 ? caja(m, W, H, f - 1) : m, mg = suave(m, W, H, g);
    const trozo = s => { const r = corta(s).map((v, i) => v * m[i]), p = f > 1 ? caja(r, W, H, f - 1) : r, q = suave(r, W, H, g); return p.map((v, i) => m[i] ? v / mf[i] - q[i] / mg[i] : 0); }, u = trozo(a), v = trozo(b);
    let ab = 0, aa = 1e-6, bb = 1e-6; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (elipse(c, x + X0, y + Y0) < .72 && m[i]) { ab += u[i] * v[i]; aa += u[i] ** 2; bb += v[i] ** 2; } return ab / Math.sqrt(aa * bb);
  });
}
// Lo mismo con el cuerpo, a cuadros: qué parte de la ropa, las manos y las piernas conserva su dibujo. Las sombras de sol sí pueden irse, por eso no se pide todo
// Nada en la persona puede salir más claro que en la foto y que en la de la IA a la vez: eso es inventado (un pelo negro que sale blanco). Qué parte de la cabeza, o del cuerpo, tiene ese fallo
export function inventado(O, A, S, w, h, rostros, gente) {
  if (!gente) return 0; const G = estira(gente, w, h), Yl = D => caja(Float32Array.from({ length: w * h }, (_, i) => .25 * LIN[D[i * 4]] + .65 * LIN[D[i * 4 + 1]] + .1 * LIN[D[i * 4 + 2]]), w, h, 3).map(v => Math.log2(v + E)), o = Yl(O), a = Yl(A), s = Yl(S), mal = Float32Array.from(G, (v, i) => v > .9 ? esc(.7, 1.3, s[i] - Math.max(o[i], a[i])) : 0);
  let m = 0, n = 1; for (let i = 0; i < mal.length; i++) if (G[i] > .9) { m += mal[i]; n++; } let peor = m / n;
  for (const c of rostros) { m = 0; n = 30; for (let y = Math.max(0, c.y - c.fw * 1.6 | 0); y < Math.min(h, c.y + c.fw); y++) for (let x = Math.max(0, c.x - c.fw * 1.3 | 0); x < Math.min(w, c.x + c.fw * 1.3); x++) { const i = y * w + x; if (G[i] > .9) { m += mal[i]; n++; } } peor = Math.max(peor, m / n); } return peor;
}
export function cuerpoIgual(O, S, w, h, gente) {
  if (!gente) return 1; const M = estira(gente, w, h), L = D => { const r = new Float32Array(w * h); for (let i = 0; i < r.length; i++) r[i] = Math.log2(.25 * LIN[D[i * 4]] + .65 * LIN[D[i * 4 + 1]] + .1 * LIN[D[i * 4 + 2]] + E); const q = caja(r, w, h, 6); return r.map((v, i) => v - q[i]); }, a = L(O), b = L(S), T = 24; let bien = 0, n = 0;
  for (let y = 0; y + T <= h; y += T) for (let x = 0; x + T <= w; x += T) {
    let m = 0, ab = 0, aa = 1e-6, bb = 1e-6; for (let j = y; j < y + T; j++) for (let i = j * w + x, f = i + T; i < f; i++) { m += M[i] > .97; ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
    if (m < T * T * .9 || aa < T * T * .003) continue; n++; bien += ab / Math.sqrt(aa * bb) > .6; // sin dibujo no hay nada que comparar
  } return n > 5 ? bien / n : 1;
}
// Cuánto se ha quedado en blanco puro y antes no lo estaba: en toda la foto o, peor, en una cara
export function quemado(O, S, w, h, rostros) {
  const zona = (x0, y0, x1, y1) => { let a = 0, n = 1; for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) { const i = (y * w + x) * 4; n++; a += (Math.min(S[i], S[i + 1], S[i + 2]) > 247) - (Math.min(O[i], O[i + 1], O[i + 2]) > 247); } return a / n; };
  return Math.max(.6 * zona(0, 0, w, h), ...rostros.map(c => .8 * zona(c.x - c.fw * .4, c.y - c.fw * .4, c.x + c.fw * .4, c.y + c.fw * .4)));
}
