// Une la foto con la misma foto iluminada por la IA, sin capas ni recortes. En cada rincón se busca qué cuenta sencilla (una por color) convierte los colores de la foto en los de la IA,
// y esa cuenta se aplica a la foto. Así todo el dibujo (caras, pelos, letras, telas) es siempre el de la foto, y la luz es la de la IA. Una sombra de sol que la IA ha quitado no entra en la cuenta y desaparece.
import { caja } from './luz.js';
import { encajar, cabezas, estira, mitad, doble } from './fundir.js';

// I y P: foto y luz nueva, tres canales de 0 a 1 (tal como se ven en pantalla). Devuelve 12 mapas: por cada color, cuánto pone cada color de la foto y cuánto se suma
export function cuentas(I, P, w, h, r = 4, eps = 4e-4, eta = 6e-4) {
  const n = w * h, B = s => caja(s, w, h, r), por = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; };
  const mI = I.map(B), mP = P.map(B), S = {}; for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) { const q = B(por(I[a], I[b])); for (let i = 0; i < n; i++) q[i] -= mI[a][i] * mI[b][i]; S[a + '' + b] = q; }
  const C = P.map((p, c) => I.map((g, a) => { const q = B(por(p, g)); for (let i = 0; i < n; i++) q[i] -= mP[c][i] * mI[a][i]; return q; })), V = P.map((p, c) => { const q = B(por(p, p)); for (let i = 0; i < n; i++) q[i] -= mP[c][i] ** 2; return q; });
  const K = Array.from({ length: 12 }, () => new Float32Array(n)), peso = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = S['00'][i] + eps, b = S['01'][i], c = S['02'][i], d = S['11'][i] + eps, e = S['12'][i], f = S['22'][i] + eps, A = d * f - e * e, D = c * e - b * f, G = b * e - c * d, det = 1 / (a * A + b * D + c * G), E = a * f - c * c, H = b * c - a * e, J = a * d - b * b; let mal = 0;
    for (let q = 0; q < 3; q++) { const x = C[q][0][i], y = C[q][1][i], z = C[q][2][i], u = (A * x + D * y + G * z) * det, v = (D * x + E * y + H * z) * det, t = (G * x + H * y + J * z) * det; K[q * 4][i] = u; K[q * 4 + 1][i] = v; K[q * 4 + 2][i] = t; K[q * 4 + 3][i] = mP[q][i] - u * mI[0][i] - v * mI[1][i] - t * mI[2][i]; mal += Math.max(0, V[q][i] - u * x - v * y - t * z); }
    peso[i] = 1 / (mal + eta) ** 2 * eta * eta + 1e-5; // manda la cuenta que mejor cuadra: junto a una sombra de sol, la del lado bueno
  }
  const W = B(peso); return K.map(k => { const q = B(por(k, peso)); for (let i = 0; i < n; i++) q[i] /= W[i]; return q; });
}
export function aplica(K, I, w, h) { const n = w * h; return [0, 1, 2].map(c => { const o = new Float32Array(n), [a, b, d, e] = K.slice(c * 4); for (let i = 0; i < n; i++) o[i] = a[i] * I[0][i] + b[i] * I[1][i] + d[i] * I[2][i] + e[i]; return o; }); }

const esc = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const luma = X => { const r = new Float32Array(X[0].length); for (let i = 0; i < r.length; i++) r[i] = .299 * X[0][i] + .587 * X[1][i] + .114 * X[2][i]; return r; };
function trae(s, U, V, w, h, min = 0) { // cada punto, de donde lo ha puesto la IA. Con filtro cúbico, para no perder nitidez
  const r = new Float32Array(w * h), k = t => [((-.5 * t + 1) * t - .5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + .5) * t, (.5 * t - .5) * t * t];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const X = Math.min(w - 1, Math.max(0, x + U[i])), Y = Math.min(h - 1, Math.max(0, y + V[i])), a = X | 0, b = Y | 0, p = k(X - a), q = k(Y - b); let v = 0; for (let j = 0; j < 4; j++) { const f = Math.min(h - 1, Math.max(0, b + j - 1)) * w; let u = 0; for (let g = 0; g < 4; g++) u += p[g] * s[f + Math.min(w - 1, Math.max(0, a + g - 1))]; v += q[j] * u; } r[i] = Math.min(1, Math.max(min, v)); }
  return r;
}
// Hacia dónde va cada contorno, sin mirar si es claro u oscuro (con el flash se invierten)
function rumbos(L, w, h) { const c = new Float32Array(w * h), s = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x, a = L[k + 1] - L[k - 1] + .5 * (L[k + 1 - w] - L[k - 1 - w] + L[k + 1 + w] - L[k - 1 + w]), b = L[k + w] - L[k - w] + .5 * (L[k + w - 1] - L[k - w - 1] + L[k + w + 1] - L[k - w + 1]), m = Math.hypot(a, b), q = 1 / ((m + 1e-6) * (m + .06)); c[k] = (a * a - b * b) * q; s[k] = 2 * a * b * q; } return [caja(c, w, h, 1), caja(s, w, h, 1)]; }
// Afina la colocación. La IA mueve un poco a la gente, y cada parte (cabeza, brazo, letras) se va a un sitio distinto: de lejos a cerca, a 1/4, 1/2 y tamaño entero,
// cada zona se mueve hasta que sus contornos casan con los de la foto. sG y sA: siluetas de las personas en la foto y en la de la IA (si se sabe); casan también, que con la noche hay bordes que no se ven
export function afina(I, P, U, V, w, h, quieto = null, sG = null, sA = null) { // quieto: donde ya se sabe el sitio exacto (caras), no se mueve
  const Io = [raiz(luma(I))], Pa = [raiz(luma(P))], Gs = sG && sA ? [sG] : null, As = Gs && [sA], T = [[w, h]]; for (let k = 0; k < 2; k++) { const [x, y] = T[k]; Io.push(mitad(Io[k], x, y)); Pa.push(mitad(Pa[k], x, y)); if (Gs) { Gs.push(mitad(Gs[k], x, y)); As.push(mitad(As[k], x, y)); } T.push([(x + 1) >> 1, (y + 1) >> 1]); }
  for (const [k, R, D] of [[2, 7, 4], [2, 5, 2], [1, 7, 2], [0, 10, 1]]) {
    const [x, y] = T[k], n = x * y, z = 1 << k; let u = U, v = V; for (let j = 0; j < k; j++) { u = mitad(u, T[j][0], T[j][1]); v = mitad(v, T[j][0], T[j][1]); } if (k) { u = u.map(q => q / z); v = v.map(q => q / z); }
    const [Co, So] = rumbos(Io[k], x, y), [Ca, Sa] = rumbos(trae(Pa[k], u, v, x, y, -9), x, y), G = Gs?.[k], A = Gs && trae(As[k], u, v, x, y), nota = [], L = 2 * D + 1; let mejor = new Float32Array(n).fill(-9), cual = new Uint8Array(n);
    for (let dy = -D; dy <= D; dy++) for (let dx = -D; dx <= D; dx++) {
      const s = new Float32Array(n); for (let b = 0, i = 0; b < y; b++) { const f = Math.min(y - 1, Math.max(0, b + dy)) * x; for (let a = 0; a < x; a++, i++) { const j = f + Math.min(x - 1, Math.max(0, a + dx)); let q = Co[i] * Ca[j] + So[i] * Sa[j]; if (G) { const e = G[i] - A[j]; q -= 1.2 * e * e; } s[i] = q; } }
      const q = caja(caja(s, x, y, R), x, y, R), pe = .0012 * (dx * dx + dy * dy); for (let i = 0; i < n; i++) { q[i] -= pe; if (q[i] > mejor[i]) { mejor[i] = q[i]; cual[i] = nota.length; } } nota.push(q);
    }
    const cero = nota[D * L + D], bu = new Float32Array(n), bv = new Float32Array(n), p = new Float32Array(n), fino = (a, b, c) => { const d = a - 2 * b + c; return d < -1e-6 ? Math.max(-.5, Math.min(.5, .5 * (a - c) / d)) : 0; };
    for (let i = 0; i < n; i++) { const c = cual[i], X = c % L, Y = c / L | 0, m = mejor[i]; bu[i] = X - D + (X && X < L - 1 ? fino(nota[c - 1][i], m, nota[c + 1][i]) : 0); bv[i] = Y - D + (Y && Y < L - 1 ? fino(nota[c - L][i], m, nota[c + L][i]) : 0); const g = m - cero[i]; if (g < .012) bu[i] = bv[i] = 0; p[i] = Math.max(0, m) ** 2 + 1e-4; } // manda lo que gana de verdad al moverse, y lo que ya casaba se queda
    const S = q => caja(caja(q, x, y, R * 2), x, y, R), W = S(p), mu = S(bu.map((q, i) => q * p[i])), mv = S(bv.map((q, i) => q * p[i])); for (let i = 0; i < n; i++) { mu[i] /= W[i]; mv[i] /= W[i]; }
    let du = mu, dv = mv; for (let j = k; j--;) { du = doble(du, T[j + 1][0], T[j + 1][1], T[j][0], T[j][1]); dv = doble(dv, T[j + 1][0], T[j + 1][1], T[j][0], T[j][1]); } for (let i = 0; i < U.length; i++) { const q = z * (quieto ? 1 - quieto[i] : 1); U[i] += q * du[i]; V[i] += q * dv[i]; }
  }
}
const raiz = L => L.map(v => Math.log2(v + .03) * .5);
// Cada cara, con sus 478 puntos en la foto y en la de la IA: se lleva a la forma exacta de la foto. pares: [{ P, Q, fw }]
// Los puntos solo valen si las dos caras son la misma cara un poco movida. De perfil o con gafas de sol a veces salen en cualquier sitio, y deformarían la cara
export function fiable({ P, Q, fw }) {
  const { A, B, resto } = movida(P, Q, fw), malla = Math.max(Math.abs(A[0]), Math.abs(A[1]), Math.abs(B[0]), Math.abs(B[1])) / fw; return { bien: malla < .1 && resto < Math.max(.03, 2.2 / fw) && Math.hypot(A[2], B[2]) < fw * .35, malla, resto };
}
function movida(P, Q, fw) { // giro, tamaño y sitio que mejor llevan una cara a la otra, y cuánto se aparta lo demás
  let cx = 0, cy = 0; for (const p of P) { cx += p[0] / P.length; cy += p[1] / P.length; }
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0]; P.forEach((p, i) => { const v = [(p[0] - cx) / fw, (p[1] - cy) / fw, 1], dx = Q[i][0] - p[0], dy = Q[i][1] - p[1]; for (let a = 0; a < 3; a++) { bx[a] += v[a] * dx; by[a] += v[a] * dy; for (let b = 0; b < 3; b++) M[a][b] += v[a] * v[b]; } });
  const A = resuelve(M, bx), B = resuelve(M, by), R = P.map((p, i) => { const x = (p[0] - cx) / fw, y = (p[1] - cy) / fw; return [p[0], p[1], Q[i][0] - p[0] - (A[0] * x + A[1] * y + A[2]), Q[i][1] - p[1] - (B[0] * x + B[1] * y + B[2])]; }), o = R.map(r => Math.hypot(r[2], r[3]) / fw).sort((a, b) => a - b); return { A, B, R, cx, cy, resto: o[o.length * .9 | 0] };
}
export function caraEnSuSitio(pares, U, V, w, h) {
  const quieto = new Float32Array(w * h);
  for (const { P, Q, fw } of pares) {
    const { A, B, R, cx, cy } = movida(P, Q, fw);
    const paso = Math.max(2, Math.round(fw / 40)), s = 1 / (2 * (fw * .055) ** 2), X0 = Math.max(0, cx - fw * 1.9 | 0), Y0 = Math.max(0, cy - fw * 2 | 0), X1 = Math.min(w, cx + fw * 1.9), Y1 = Math.min(h, cy + fw * 1.8), gw = Math.ceil((X1 - X0) / paso) + 2, gh = Math.ceil((Y1 - Y0) / paso) + 2, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh), ga = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = X0 + i * paso, y = Y0 + j * paso; let a = 1e-6, u = 0, v = 0; for (const r of R) { const d = ((x - r[0]) ** 2 + (y - r[1]) ** 2) * s; if (d < 9) { const e = Math.exp(-d); a += e; u += e * r[2]; v += e * r[3]; } } const k = j * gw + i, f = Math.min(1, a / 1.2); gx[k] = u / a * f; gy[k] = v / a * f; ga[k] = f; }
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const nx = (x - cx) / fw, ny = (y - cy) / fw, zona = 1 - esc(1, 1.8, Math.hypot(nx, ny * .85)); if (!zona) continue; const i = y * w + x, a = (x - X0) / paso, b = (y - Y0) / paso, a0 = a | 0, b0 = b | 0, t = a - a0, u = b - b0, k = b0 * gw + a0, l = g => (g[k] * (1 - t) + g[k + 1] * t) * (1 - u) + (g[k + gw] * (1 - t) + g[k + gw + 1] * t) * u;
      U[i] += (A[0] * nx + A[1] * ny + A[2] + l(gx) - U[i]) * zona; V[i] += (B[0] * nx + B[1] * ny + B[2] + l(gy) - V[i]) * zona; quieto[i] = Math.max(quieto[i], l(ga));
    }
  }
  return quieto;
}
function resuelve(M, b) { const m = M.map((r, i) => [...r, b[i]]); for (let i = 0; i < 3; i++) { let p = i; for (let j = i + 1; j < 3; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j; [m[i], m[p]] = [m[p], m[i]]; for (let j = 0; j < 3; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let k = i; k < 4; k++) m[j][k] -= f * m[i][k]; } } return m.map((r, i) => r[3] / r[i]); }
export { trae, luma, esc };
// Los trazos finos de la foto, con la fuerza de la luz nueva. Un contorno fuerte de la foto que la IA no tiene cerca es una sombra de sol: no entra. Rostro: dónde hay cara (0-1); ahí no vale ni un trazo de la IA.
// En lo demás se parte de la foto de la IA ya colocada (el pelo contra la noche, el fondo) y encima van los trazos de la foto donde los dos coinciden.
// Devuelve la unión (tres canales) y, para la foto grande, cuánto pasa de cada color de la foto a cada color del resultado (9 mapas)
const LUM = [.299, .587, .114];
export function trazos(I, P, K, w, h, rostro, M = null) {
  const n = w * h, Q = aplica(K, I, w, h), LI = luma(I), LP = luma(P), baja = (s, r) => caja(caja(s, w, h, r), w, h, r), cua = s => s.map(v => v * v);
  const bI = baja(LI, 3), gana = P.map(p => baja(p, 3).map((v, i) => Math.min(2.2, (v + .012) / (bI[i] + .03)))), g = luma(gana); // solo la claridad de cada trazo; su color es el que tiene con la luz nueva
  if (M) { // dentro de la persona, donde los dos tienen trazos fuertes que no coinciden (letras, dedos, un reloj) manda el dibujo de la foto: si no, se vería doble
    const f = s => { const b = baja(s, 3); return s.map((v, i) => v - b[i]); }, a = f(LI), b = f(LP), R = 4, ea = baja(cua(a), R), eb = baja(cua(b), R), ab = baja(a.map((v, i) => v * b[i]), R), den = minimo(M, w, h, 5), x = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = Math.sqrt(Math.max(0, ea[i])), q = Math.sqrt(Math.max(0, eb[i])); x[i] = esc(.8, .98, den[i]) * esc(.018, .035, p) * esc(.012, .03, q) * (1 - esc(.35, .7, ab[i] / (p * q + 1e-5))); }
    const y = caja(maximo(x, w, h, 3), w, h, 3); rostro = rostro.map((v, i) => Math.max(v, y[i]));
  }
  const base = Q.map((q, c) => q.map((v, i) => P[c][i] + (v - P[c][i]) * rostro[i]));
  // En el fondo, lo que la IA ha dejado liso (un cielo de noche donde había nubes o ramas) se queda liso: sin esto se verían como arañazos
  const suyo = M ? maximo(M, w, h, 4) : new Float32Array(n), liso = new Float32Array(n);
  let nivI = LI, nivP = LP, nivQ = base; const sal = base.map(q => new Float32Array(q)); let pasa0 = null;
  [1, 2, 4].forEach((r, k) => {
    const sI = baja(nivI, r), sP = baja(nivP, r), dI = nivI.map((v, i) => v - sI[i]), dP = nivP.map((v, i) => v - sP[i]), R = r + 1, eI = baja(cua(dI), R), eL = baja(cua(dP), R), eP = maximo(eL, w, h, r + 1), eX = baja(dI.map((v, i) => v * dP[i]), R), pasa = new Float32Array(n), t = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = Math.sqrt(Math.max(0, eI[i])), a = u * g[i] + 1e-4, q = Math.sqrt(Math.max(0, eP[i])) / a, l = Math.sqrt(Math.max(0, eL[i])), casa = eX[i] / (u * l + 2e-4), f = rostro[i];
      pasa[i] = Math.max(esc(.22, .5, q), (1 - esc(.012, .035, a)) * suyo[i]) * (f + (1 - f) * esc(-.25, .05, casa) * (k < 2 ? 1 : esc(.2, .5, casa))); const c = l / a; pasa[i] *= 1 - (1 - f) * esc(1.4, 2, c); if (!k) liso[i] = suyo[i] + (1 - suyo[i]) * esc(.22, .5, q); t[i] = f * Math.max(.9, Math.min(2.2, c)) + (1 - f) * Math.max(.7, Math.min(1.5, c)); } // si la IA dibuja un borde mucho más fuerte (una manga contra la noche) se queda el suyo, que es nítido; en la cara, siempre el de la foto, con la fuerza que pide la luz
    const pa = caja(pasa, w, h, 1), ta = caja(t, w, h, r), sQ = nivQ.map(s => baja(s, r)); if (!k) pasa0 = pa.map((v, i) => v * ta[i]);
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) sal[c][i] += pa[i] * (ta[i] * gana[c][i] * dI[i] - (nivQ[c][i] - sQ[c][i]));
    nivI = sI; nivP = sP; nivQ = sQ;
  });
  const D = Array.from({ length: 9 }, (_, j) => { const c = j / 3 | 0, b = j % 3, k = K[c * 4 + b], o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = Math.min(1, pasa0[i]); o[i] = k[i] * (1 - p) * .8 * liso[i] + gana[c][i] * pasa0[i] * LUM[b]; } return o; });
  return { sal, D };
}
const minimo = (s, w, h, r) => maximo(s.map(v => -v), w, h, r, -9).map(v => -v);
function maximo(s, w, h, r, m0 = 0) { const t = new Float32Array(w * h), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = m0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, s[y * w + k]); t[y * w + x] = m; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = m0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, t[k * w + x]); o[y * w + x] = m; } return o; }
// Dónde hay cara: con los puntos de su contorno, o un óvalo si es muy pequeña. M: silueta de la persona
export function rostroDe(caras, M, w, h) {
  const f = new Float32Array(w * h), den = M && caja(M, w, h, 2).map(v => esc(.8, .99, v)); for (const c of caras) { const co = Math.cos(c.a), se = Math.sin(c.a); for (let y = Math.max(0, c.y - c.fw | 0); y < Math.min(h, c.y + c.fw); y++) for (let x = Math.max(0, c.x - c.fw | 0); x < Math.min(w, c.x + c.fw); x++) { const i = x - c.x, j = y - c.y, d = Math.hypot((i * co + j * se) / c.fw / .5, (j * co - i * se) / c.fw / .66), v = (1 - esc(.82, 1.05, d)) * (den ? den[y * w + x] : 1), k = y * w + x; if (v > f[k]) f[k] = v; } } return f;
}
const medidas = P => ({ x: (P[10][0] + P[152][0]) / 2, y: (P[10][1] + P[152][1]) / 2 });
// Todo junto. O y A: foto y luz de la IA (RGBA, mismo tamaño). cs y ca: las caras que se ven en cada una. gente: silueta
export function guiar(O, A, w, h, { cs = [], ca = [], gente = null, genteIA = null, flash = true } = {}) {
  const n = w * h, canal = D => [0, 1, 2].map(c => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = D[i * 4 + c] / 255; return r; }), I = canal(O), P0 = canal(A), log = X => luma(X).map(v => Math.log2(v ** 2.2 + .004)), Lo = log(I), La = log(P0), U = new Float32Array(n), V = new Float32Array(n), en = encajar(La, Lo, w, h);
  if (en) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { U[i] = Math.max(-x, Math.min(w - 1 - x, (x - w / 2) * en.e + w / 2 + en.dx - x)); V[i] = Math.max(-y, Math.min(h - 1 - y, (y - h / 2) * en.e + h / 2 + en.dy - y)); }
  const pares = [], solas = [], fia = [], usadas = new Set(); for (const c of cs) { let m = null, d0 = c.fw * .7; if (c.P) for (const q of ca) if (q.P && !usadas.has(q)) { const u = medidas(c.P), v = medidas(q.P), d = Math.hypot(u.x - v.x, u.y - v.y); if (d < d0) { d0 = d; m = q; } } const par = m && { P: c.P, Q: m.P, fw: c.fw }, f = par && fiable(par); if (f) fia.push(f); if (f?.bien) { usadas.add(m); pares.push(par); } else solas.push(c); }
  if (solas.length) cabezas(trae(La.map(v => v / 16 + 1), U, V, w, h).map(v => (v - 1) * 16), Lo, U, V, w, h, solas.map(({ fw, r }) => ({ x: r.x, y: r.y, fw })));
  const quieto = caraEnSuSitio(pares, U, V, w, h); const M = gente && estira(gente, w, h), Ma = genteIA && estira(genteIA, w, h); afina(I, P0, U, V, w, h, quieto, M, Ma);
  const P = P0.map(s => trae(s, U, V, w, h)), rostros = cs.map(({ P, fw, r }) => ({ ...(P ? medidas(P) : { x: r.x, y: r.y }), a: r.a, fw })), rostro = rostroDe(rostros, M, w, h), juez = examina({ I, P, M, Ma: Ma && trae(Ma, U, V, w, h), rostro }, w, h, flash); juez.quitado = sinSol({ I, P, M, rostro }, w, h, juez);
  const K = cuentas(I, P, w, h), { sal, D } = trazos(I, P, K, w, h, rostro, M);
  const luz = expone({ sal, D, I, P, M, rostro }, w, h, flash);
  return { I, P, sal, D, M, rostro, rostros, encaje: en, pares: pares.length, fia, luz, juez };
}
// El juez de las luces de noche. Mira lo que ha mandado la IA, ya colocado sobre la foto, y lo compara con la foto y con lo que miden las fotos de flash de verdad. Cada fallo resta; devuelve la nota (0 a 1) y las medidas
export function examina({ I, P, M, Ma, rostro }, w, h, flash = true) { // flash: la cara tiene que salir clara y los colores no pueden cambiar; con una vela, un neón o la luna, sí
  const n = w * h, LI = luma(I), LP = luma(P), log = s => s.map(v => Math.log2(Math.max(0, v) ** 2.2 + .004)), med = (a, q = .5) => a.length ? a[Math.min(a.length - 1, a.length * q | 0)] : 0, orden = f => { const r = []; for (let i = 0; i < n; i += 2) { const v = f(i); if (v >= 0) r.push(v); } return Float32Array.from(r).sort(); }, r = {};
  const cara = orden(i => rostro[i] > .8 ? LP[i] : -1); r.cara = cara.length > 20 ? med(cara) : -1; let q = 0; for (const v of cara) if (v > .965) q++; r.quemada = cara.length > 20 ? q / cara.length : 0; // cara a oscuras o en blanco
  if (M) { let p = 0, x = 0; for (let i = 0; i < n; i++) if (M[i] > .8) { p++; if (LP[i] > .96 && LI[i] < .8) x++; } r.blanco = p ? x / p : 0; } // cuerpo y ropa quemados
  if (M) { const f = orden(i => M[i] < .05 ? LP[i] : -1); r.fondo = f.length > n * .02 ? med(f) : -1; r.luces = f.length > n * .02 ? med(f, .95) : -1; let p = 0, u = 0, x = 0; if (Ma) { const cerca = maximo(M, w, h, 9); for (let i = 0; i < n; i++) { if (M[i] > .5) p++; if (Ma[i] > .6 && cerca[i] < .15) x++; if (M[i] > .8 && Ma[i] < .2) u++; } r.nuevos = x / Math.max(1, p); r.faltan = u / Math.max(1, p); } } // gente que no estaba, o que falta
  const a = log(LI), b = log(LP), B = (s, k) => caja(caja(s, w, h, k), w, h, k), mI = B(a, 2), mP = B(b, 2), bI = B(a, 13), bP = B(b, 13), dI = mI.map((v, i) => v - bI[i]), dP = mP.map((v, i) => v - bP[i]), den = M && minimo(M, w, h, 7);
  // Lo inventado: en el fondo, bultos del resultado que en la foto no están. Las luces de la noche (puntos muy claros y su reflejo) sí pueden ser nuevas
  if (M) { const [ci, si] = rumbos(a.map(v => v / 4), w, h), [cp, sp] = rumbos(b.map(v => v / 4), w, h), R = 6, u = B(cp.map((v, i) => Math.hypot(v, sp[i])), R), v = B(ci.map((q, i) => q * cp[i] + si[i] * sp[i]), R), claro = maximo(LP, w, h, 14), cerca = maximo(M, w, h, 11); let f = 0, x = 0; for (let i = 0; i < n; i++) { if (cerca[i] > .1) continue; f++; if (claro[i] < .42 && u[i] > .16 && v[i] / u[i] < .12) x++; } r.inventa = f > n * .02 ? x / f : 0; }
  // El sol que queda: en el cuerpo, los cambios de luz de la foto (mismo color, distinta claridad) que siguen en el resultado
  const C = [0, 2].map(c => { const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = Math.log2((I[c][i] + .02) / (I[1][i] + .02)); const x = B(s, 2), y = B(s, 13); return x.map((v, i) => v - y[i]); });
  { let s = 0, t = 0, z = 0, g = 0, e = 0; for (let i = 0; i < n; i++) { if (den ? den[i] < .9 || rostro[i] > .1 : true) continue; z++; if (dI[i] < .4 || Math.abs(C[0][i]) > .22 || Math.abs(C[1][i]) > .3) continue; s++; if (dP[i] > .3) t++; if (dI[i] > .7) { g += dP[i]; e += dI[i]; } } r.sol = z ? t / z : 0; r.solFoto = z ? s / z : 0; r.solF = e ? g / e : 0; }
  // Colores: lo que en la foto tiene un color vivo no puede salir de otro
  let k0 = 0, k1 = 0; for (let i = 0; i < n; i += 2) { const t = c => { const m = (c[0][i] + c[1][i] + c[2][i]) / 3; return [(c[0][i] - .5 * (c[1][i] + c[2][i])) / (m + .05), .866 * (c[1][i] - c[2][i]) / (m + .05)]; }; if (LP[i] < .12 || LI[i] < .08) continue; const [x, y] = t(I), [u, v] = t(P), e = Math.hypot(x, y), g = Math.hypot(u, v); if (e < .45 || g < .2) continue; k0++; if ((x * u + y * v) / (e * g) < .9) k1++; } r.vira = k0 > n * .01 ? k1 / k0 : 0;
  let mal = 0; const resta = (v, a, b, m) => { if (v >= 0) mal += m * esc(a, b, v); }; resta(r.quemada, .1, .28, .6); resta(r.blanco, .05, .2, .6); if (r.cara >= 0) { resta(r.cara, .9, .97, .3); mal += .6 * (1 - (flash ? esc(.3, .5, r.cara) : esc(.08, .17, r.cara))); } if (r.solFoto > .1) resta(r.solF, .1, .7, .1); /* poco: entre dos versiones, la que menos sol deja */ if (flash) resta(r.vira, .2, .6, .35); resta(r.fondo, .42, .65, .4);
  r.nota = Math.max(0, 1 - mal); return r;
}
// Los restos de sol en la ropa. Si en esta foto la IA ya ha quitado casi todas las manchas de sol (o sea, eran luz y no dibujo de la tela), las que quedan se igualan con la misma tela de alrededor
export function sinSol({ I, P, M, rostro }, w, h, juez) {
  if (!M || !(juez.solFoto > .08) || !(juez.solF < .36)) return 0;
  const n = w * h, log = s => luma(s).map(v => Math.log2(Math.max(0, v) ** 2.2 + .004)), a = log(I), b = log(P), R = Math.round(Math.sqrt(n) / 26), B = (s, k) => caja(caja(s, w, h, k), w, h, k), am = B(a, 1), base = B(a, R), den = minimo(M, w, h, 3), dentro = B(den, 1);
  const tono = X => [0, 2].map(c => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = Math.log2((X[c][i] + .03) / (X[1][i] + .03)); return B(o, 2); }), T = tono(P), F = tono(I), Z = new Float32Array(n), N = new Float32Array(n), cara = maximo(rostro, w, h, Math.round(R / 2)), piel = maximo(T[0].map((v, i) => Math.max(esc(.12, .24, v) * esc(.05, .16, -T[1][i]), esc(.24, .4, F[0][i]) * esc(.1, .25, -F[1][i]))), w, h, 3); // la piel no se toca: solo la ropa
  for (let i = 0; i < n; i++) { const d = am[i] - base[i]; dentro[i] *= 1 - piel[i]; Z[i] = dentro[i] * (1 - esc(.02, .2, cara[i])) * esc(.15, .45, d); N[i] = dentro[i] * (1 - esc(-.05, .2, d)) * esc(-1.8, -1, d) + 1e-5; } // Z: al sol en la foto; N: la misma ropa a la sombra
  const W = B(N, R), sombra = B(b.map((v, i) => v * N[i]), R), antes = B(am.map((v, i) => v * N[i]), R), t0 = B(T[0].map((v, i) => v * N[i]), R), t1 = B(T[1].map((v, i) => v * N[i]), R), z = caja(Z, w, h, 1), bl = B(b, 2); let q = 0;
  for (let i = 0; i < n; i++) { if (z[i] < .02 || W[i] < .02) continue; const m = sombra[i] / W[i], sobra = bl[i] - m - .06, igual = 1 - esc(.35, .7, Math.hypot(T[0][i] - t0[i] / W[i], T[1][i] - t1[i] / W[i])); if (sobra <= 0) continue; const queda = sobra / Math.max(.2, am[i] - antes[i] / W[i]), k = 2 ** (-z[i] * igual * (1 - esc(.35, .6, queda)) * .95 * sobra / 2.2); for (let c = 0; c < 3; c++) P[c][i] *= k; q++; } // solo si es del mismo color que la tela de al lado (una mano o una correa no se tocan) y la IA ya había quitado casi toda la diferencia: si la mantiene, es otra prenda (un pantalón blanco bajo un polo azul)
  return q / n;
}
// La exposición de un flash de verdad: caras claras pero sin quemar. Si la IA se pasa, se baja todo a la vez (como en la cámara) y la textura fina y el color de la piel que se han perdido se recuperan (el relieve no: traería las sombras del sol)
export function expone({ sal, D, I, P, M, rostro }, w, h, flash = true) {
  const n = w * h, L = luma(sal), piel = []; for (let i = 0; i < n; i += 3) if (rostro[i] > .8) piel.push(L[i]); piel.sort((a, b) => a - b); const med = piel.length > 30 ? piel[piel.length >> 1] : 0, k = !med ? 1 : med > .83 ? Math.max(.82, (.83 / med) ** 2.2) : med < (flash ? .62 : .33) ? Math.min(flash ? 1.35 : 2, ((flash ? .62 : .33) / med) ** 2.2) : 1; // de 158 a 212 sobre 255: lo que miden las fotos de flash que ha puesto Pol de meta
  const LI = luma(I), LP = luma(P), bI = caja(caja(LI, w, h, 2), w, h, 2), bP = caja(LP, w, h, 2), q = k ** (1 / 2.2), res = { claro: med, sube: k };
  for (let i = 0; i < n; i++) {
    const m = M ? M[i] : 1, s = m * esc(.86, .985, bP[i]), f = 1 + s * (Math.max(.88, Math.min(1.06, ((LI[i] + .04) / (bI[i] + .04)) ** .7)) - 1), a = I[0][i], b = I[1][i], d = I[2][i], cu = s * rostro[i] * esc(1.05, 1.14, a / (b + .02)) * esc(1, 1.1, b / (d + .02)); let mx = 0; // cu: piel quemada
    if (cu) { const u = sal[0][i], g = Math.min(sal[1][i], u * .86), z = Math.min(sal[2][i], u * .77); sal[1][i] += cu * (g - sal[1][i]); sal[2][i] += cu * (z - sal[2][i]); }
    for (let c = 0; c < 3; c++) { sal[c][i] = Math.max(0, sal[c][i]) * q * f; mx = Math.max(mx, sal[c][i]); }
    const hombro = mx > .8 ? (.8 + .17 * (1 - Math.exp(-(mx - .8) / .17))) / mx : 1; for (let c = 0; c < 3; c++) sal[c][i] *= hombro; for (let j = 0; j < 9; j++) D[j][i] *= q * hombro;
  }
  return res;
}
// Para el motor: la unión en 8 bits y los nueve mapas en tres texturas
export function empaqueta({ sal, D }, w, h) {
  const n = w * h, fus = new Uint8ClampedArray(n * 4), det = [0, 1, 2].map(() => new Float32Array(n * 4)); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { fus[i * 4 + c] = sal[c][i] * 255 + .5; for (let b = 0; b < 3; b++) det[c][i * 4 + b] = D[c * 3 + b][i]; } fus[i * 4 + 3] = 255; } return { fus, det };
}
