// Retoque de cara. Separa la piel en capas: el poro no se toca nunca; granitos, arrugas y tono se corrigen por separado y con medida.
// No cambia la forma de la cara. Devuelve mapas de corrección (en diafragmas) que el motor aplica con los deslizadores.
const OVALO = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const OJOS = [[263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466], [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]];
const CEJAS = [[276, 283, 282, 295, 285, 336, 296, 334, 293, 300], [46, 53, 52, 65, 55, 107, 66, 105, 63, 70]];
const LABIOS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], BOCA = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const OJERAS = [[[263, 359], [249, 255], [390, 339], [373, 254], [374, 253], [380, 252], [381, 256], [382, 341], [362, 463]], [[33, 130], [7, 25], [163, 110], [144, 24], [145, 23], [153, 22], [154, 26], [155, 112], [133, 243]]];
export const MAX = 2; // diafragmas; se guarda con más precisión cerca de cero

/* ---------- detector ---------- */
export function caras(sal, W, H) { // salidas del detector → cajas y ojos, sin repetidas
  const c = [];
  for (const s of [8, 16, 32]) {
    const cls = sal['cls_' + s].data, obj = sal['obj_' + s].data, b = sal['bbox_' + s].data, k = sal['kps_' + s].data, n = W / s;
    for (let i = 0; i < cls.length; i++) {
      const p = Math.sqrt(Math.max(0, Math.min(1, cls[i])) * Math.max(0, Math.min(1, obj[i]))); if (p < .7) continue;
      const x = i % n, y = i / n | 0, w = Math.exp(b[i * 4 + 2]) * s, h = Math.exp(b[i * 4 + 3]) * s, q = j => [(k[i * 10 + j * 2] + x) * s, (k[i * 10 + j * 2 + 1] + y) * s];
      c.push({ p, x: (x + b[i * 4]) * s, y: (y + b[i * 4 + 1]) * s, w, h, od: q(0), oi: q(1) });
    }
  }
  c.sort((a, b) => b.p - a.p); const r = [];
  for (const a of c) if (!r.some(b => { const x = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2), y = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2); return x > 0 && y > 0 && x * y > .3 * Math.min(a.w * a.h, b.w * b.h); })) r.push(a);
  return r.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 10);
}

/* ---------- utilidades ---------- */
function caja(a, w, h, r, o) { // media móvil horizontal y vertical, con borde repetido
  const k = 1 / (2 * r + 1), t = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { const f = y * w; let s = a[f] * r; for (let x = 0; x < r; x++) s += a[f + Math.min(w - 1, x)]; for (let x = 0; x < w; x++) { s += a[f + Math.min(w - 1, x + r)]; t[f + x] = s * k; s -= a[f + Math.max(0, x - r)]; } }
  const s = new Float32Array(w); for (let x = 0; x < w; x++) { s[x] = t[x] * r; for (let y = 0; y < r; y++) s[x] += t[Math.min(h - 1, y) * w + x]; }
  for (let y = 0; y < h; y++) { const m = Math.min(h - 1, y + r) * w, q = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { s[x] += t[m + x]; o[y * w + x] = s[x] * k; s[x] -= t[q + x]; } }
  return o;
}
function gb(a, w, h, s) { // desenfoque suave de radio s
  if (s < 1.2) { const o = new Float32Array(a.length), p = Math.exp(-.5 / (s * s)), k = 1 / (1 + 2 * p), t = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = k * (a[i] + p * (a[x ? i - 1 : i] + a[x < w - 1 ? i + 1 : i])); } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = k * (t[i] + p * (t[y ? i - w : i] + t[y < h - 1 ? i + w : i])); } return o; }
  const L = Math.sqrt(4 * s * s + 1), r = Math.max(1, Math.round((L - 1) / 2)); let o = new Float32Array(a.length); caja(a, w, h, r, o); caja(o, w, h, r, o); return caja(o, w, h, r, o);
}
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function pinta(m, w, h, p, v = 1) { // rellena un polígono
  let y0 = h, y1 = 0; for (const q of p) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(h - 1, Math.ceil(y1)); y++) {
    const xs = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i])); x <= Math.min(w - 1, xs[i + 1]); x++) m[y * w + x] = v;
  }
  return m;
}
const crece = (p, k, ky = k) => { const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length; return p.map(q => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * ky]); };
const mediana = (a, q = .5) => { a.sort((x, y) => x - y); return a[a.length * q | 0] ?? 0; };

/* ---------- retoque de una cara ---------- */
// d: RGBA del recorte; P: 478 puntos en píxeles del recorte; fw: ancho de la cara; per: silueta de la persona (0-1) o null
export function retocar(d, w, h, P, fw, per) {
  const n = w * h, C = [0, 1, 2].map(() => new Float32Array(n)), LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.log2((c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) + .012); });
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) C[c][i] = LIN[d[i * 4 + c]];
  const Y = new Float32Array(n); for (let i = 0; i < n; i++) Y[i] = .3 * C[0][i] + .59 * C[1][i] + .11 * C[2][i];
  // --- dónde hay piel
  const pol = l => l.map(i => P[i]), nuca = P[152], frente = P[10], ov = pol(OVALO).map(q => { const t = ((q[0] - nuca[0]) * (frente[0] - nuca[0]) + (q[1] - nuca[1]) * (frente[1] - nuca[1])) / ((frente[0] - nuca[0]) ** 2 + (frente[1] - nuca[1]) ** 2), k = .16 * ss(.72, 1, t); return [q[0] + (frente[0] - nuca[0]) * k, q[1] + (frente[1] - nuca[1]) * k]; });
  let S = pinta(new Float32Array(n), w, h, ov); S = gb(S, w, h, fw * .012);
  const no = new Float32Array(n); for (const o of OJOS) pinta(no, w, h, crece(pol(o), 1.22, 1.75)); for (const c of CEJAS) pinta(no, w, h, crece(pol(c), 1.08, 1.5)); pinta(no, w, h, crece(pol(LABIOS), 1.05, 1.1));
  const N = gb(no, w, h, fw * .009), trozos = [];
  for (const q of [50, 280, 205, 425, 151, 101, 330, 187, 411]) { const [x, y] = P[q].map(Math.round), r = Math.max(1, fw * .03 | 0), mej = []; trozos.push(mej); for (let b = -r; b <= r; b += Math.max(1, r / 4 | 0)) for (let a = -r; a <= r; a += Math.max(1, r / 4 | 0)) { const i = (y + b) * w + x + a; if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) mej.push(i); } }
  // el color de referencia sale de los trozos que se parecen entre sí: un móvil, una mano o el pelo delante no cuentan
  const med = trozos.filter(t => t.length > 3).map(t => ({ t, y: mediana(t.map(i => Y[i])), r: mediana(t.map(i => C[0][i] - C[1][i])), b: mediana(t.map(i => C[2][i] - C[1][i])) }));
  const grupo = med.map(a => med.filter(b => Math.abs(a.y - b.y) < 1.5 && Math.hypot(a.r - b.r, a.b - b.b) < .4)).sort((a, b) => b.length - a.length || b[0].r - a[0].r)[0] ?? [], mej = grupo.flatMap(g => g.t);
  if (mej.length < 20 || grupo.length < 3) return null;
  const Lm = mediana(mej.map(i => Y[i])), rg = mediana(mej.map(i => C[0][i] - C[1][i]), .4), bg = mediana(mej.map(i => C[2][i] - C[1][i]));
  const s0 = Math.max(.8, fw * .0042), Cs = C.map(c => gb(c, w, h, s0)), Ys = new Float32Array(n); for (let i = 0; i < n; i++) Ys[i] = .3 * Cs[0][i] + .59 * Cs[1][i] + .11 * Cs[2][i];
  const parecido = new Float32Array(n); { const a = gb(C[0], w, h, fw * .008), b = gb(C[1], w, h, fw * .008), c = gb(C[2], w, h, fw * .008); for (let i = 0; i < n; i++) { const y = .3 * a[i] + .59 * b[i] + .11 * c[i], x = a[i] - b[i] - rg, z = c[i] - b[i] - bg; parecido[i] = (1 - ss(.55, 1.1, Math.hypot(x > 0 ? x * .4 : x, (z < 0 ? .45 : .8) * z))) * ss(-2.6, -1.5, y - Lm); } }
  let hay = 0, cabe = 0; for (let i = 0; i < n; i++) { cabe += S[i] * (1 - N[i]); S[i] *= (1 - N[i]) * parecido[i] * (per ? ss(.4, .9, per[i]) : 1); hay += S[i]; }
  const vista = hay / (cabe + 1), todo = ss(.22, .5, vista); // con la cara medio tapada se retoca menos: ahí los puntos no son de fiar
  S = S.map((v, i) => v * ss(.35, .8, v)); { const q = gb(S, w, h, fw * .006); for (let i = 0; i < n; i++) S[i] = Math.min(S[i], q[i] * 1.15); }
  const nb = (a, W, s) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = a[i] * W[i]; const u = gb(x, w, h, s), v = gb(W, w, h, s); for (let i = 0; i < n; i++) u[i] = v[i] > .003 ? u[i] / v[i] : a[i]; return u; };
  // --- cuánto se aparta cada punto de la piel que tiene alrededor
  const Sb = S.map(v => v + 1e-4), raro = new Uint8Array(n), cor = [0, 1, 2, 3].map(() => new Float32Array(n)), tapa = new Float32Array(n), quien = new Int32Array(n), fino = new Uint8Array(n * 4), gris = v => Math.max(0, Math.min(255, Math.round(127.5 + Math.sign(v) * Math.sqrt(Math.abs(v) / MAX) * 127.5))), sitios = [null];
  let F = Cs.map(c => nb(c, Sb, fw * .024)); const V = new Float32Array(n), Dy = new Float32Array(n), Dr = new Float32Array(n);
  for (let i = 0; i < n; i++) if (S[i] > .3) { const y = .3 * F[0][i] + .59 * F[1][i] + .11 * F[2][i], r = F[0][i] - F[1][i]; Dy[i] = Ys[i] - y; Dr[i] = Cs[0][i] - Cs[1][i] - r; V[i] = Math.max(Dr[i] / .055, -Dy[i] / .09, (Dr[i] - Dy[i] * .7) / .1); }
  // --- granitos y manchas: cada uno se busca por separado; si es redondo y pequeño, se tapa con piel de al lado, poros incluidos
  const maxA = 3.14 * (fw * .036) ** 2, minA = Math.max(3, (fw * .0045) ** 2);
  for (const nivel of [2.6, 1.6, 1]) { // primero los más marcados; así dos granitos juntos no se confunden con uno alargado
   for (let i = 0; i < n; i++) raro[i] = S[i] > .45 && tapa[i] < .3 && (V[i] > nivel) ? 1 : 0;
   for (let i = 0; i < n; i++) if (raro[i] === 1) {
    const z = [i]; raro[i] = 2; let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0, osc = 0, roj = 0;
    for (let k = 0; k < z.length; k++) { const j = z[k], x = j % w, y = j / w | 0; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y; osc += Dy[j]; roj += Dr[j]; for (const q of [j - 1, j + 1, j - w, j + w]) if (q >= 0 && q < n && raro[q] === 1) { raro[q] = 2; z.push(q); } }
    const A = z.length; if (A < minA || A > maxA) continue; const mx = sx / A, my = sy / A, vx = xx / A - mx * mx, vy = yy / A - my * my, vxy = xy / A - mx * my, t = (vx + vy) / 2, q = Math.hypot((vx - vy) / 2, vxy), alarg = Math.sqrt((t + q + .1) / Math.max(.1, t - q + .1)), lleno = A / (12.6 * Math.sqrt(Math.max(.05, (t + q) * (t - q))));
    if (alarg > 2.1 || lleno < .66 || (A > maxA * .5 && nivel < 1.6)) continue; osc /= A; roj /= A;
    const lunar = ss(.32, .6, -osc) * (1 - ss(.12, .3, roj)), r = Math.sqrt(A / 3.14); // un lunar oscuro es de la persona: se queda
    let mejor = null; for (const m of [2.2, 3.2]) for (let g = 0; g < 8; g++) { const d = r * m + fw * .014, dx = Math.round(Math.cos(g * .785) * d), dy = Math.round(Math.sin(g * .785) * d); let c = 0; for (let k = 0; k < A; k += Math.max(1, A / 24 | 0)) { const x = z[k] % w + dx, y = (z[k] / w | 0) + dy; c += x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? 9 : (1 - S[y * w + x]) * 4 + (V[y * w + x] > .8 ? 1 : 0); } if (!mejor || c < mejor.c) mejor = { c, dx, dy }; }
    const pelo = (1 - ss(.0, .05, roj)) * (1 - ss(.011, .017, r / fw)); // un pelo de la barba tampoco es una mancha
    sitios.push({ ...mejor, k: (1 - .9 * lunar) * (1 - .85 * pelo) }); const id = sitios.length - 1, m = Math.ceil(r + fw * .014), rr = r + fw * .0075, ang = .5 * Math.atan2(2 * vxy, vx - vy), ca = Math.cos(ang), sa = Math.sin(ang), e1 = Math.min(1.5, Math.sqrt(alarg)), M = Math.ceil(m * e1);
    for (let y = Math.max(0, my - M | 0); y <= Math.min(h - 1, my + M); y++) for (let x = Math.max(0, mx - M | 0); x <= Math.min(w - 1, mx + M); x++) { const a = (x - mx) * ca + (y - my) * sa, b = -(x - mx) * sa + (y - my) * ca, d = Math.hypot(a / e1, b * e1), v = (1 - ss(rr, rr + fw * .008, d)) * sitios[id].k, i2 = y * w + x; if (v > tapa[i2]) { tapa[i2] = v; quien[i2] = id; } }
  }
  }
  const W = new Float32Array(n), yb = new Float32Array(n);
  for (let i = 0; i < n; i++) { const q = Math.min(0, Dy[i]) / .22; W[i] = Sb[i] * (1 - Math.min(1, tapa[i] * 1.2)) * Math.exp(-q * q) + 1e-5; }
  F = Cs.map(c => nb(c, W, fw * .022)); for (let i = 0; i < n; i++) yb[i] = .3 * F[0][i] + .59 * F[1][i] + .11 * F[2][i];
  // --- arrugas: líneas finas y oscuras, en la dirección en que la piel se pliega
  const G = gb(Ys, w, h, fw * .005), e = Math.max(1, Math.round(fw * .0065)), linea = new Float32Array(n);
  for (let y = e; y < h - e; y++) for (let x = e; x < w - e; x++) {
    const i = y * w + x; if (S[i] < .02) continue; const a = G[i + e] + G[i - e] - 2 * G[i], b = G[i + e * w] + G[i - e * w] - 2 * G[i], c = (G[i + e * w + e] + G[i - e * w - e] - G[i + e * w - e] - G[i - e * w + e]) / 4;
    const t = (a + b) / 2, q = Math.hypot((a - b) / 2, c); linea[i] = ss(.012, .055, t + q) * ss(.15, .6, q / (Math.abs(t) + q * .3 + 1e-4) - .1);
  }
  // y los pliegues anchos (de la nariz a la boca, el entrecejo), más suave
  const yc = nb(yb, Sb, fw * .055), G2 = gb(yb, w, h, fw * .012), e2 = Math.max(1, Math.round(fw * .018)), ancha = new Float32Array(n);
  for (let y = e2; y < h - e2; y++) for (let x = e2; x < w - e2; x++) {
    const i = y * w + x; if (S[i] < .02) continue; const a = G2[i + e2] + G2[i - e2] - 2 * G2[i], b = G2[i + e2 * w] + G2[i - e2 * w] - 2 * G2[i], c = (G2[i + e2 * w + e2] + G2[i - e2 * w - e2] - G2[i + e2 * w - e2] - G2[i - e2 * w + e2]) / 4;
    const t = (a + b) / 2, q = Math.hypot((a - b) / 2, c); ancha[i] = ss(.05, .22, t + q) * ss(.05, .5, q / (Math.abs(t) + q * .3 + 1e-4) - .1);
  }
  const la = gb(ancha, w, h, fw * .014);
  const li = gb(linea, w, h, fw * .006), Y1 = gb(Y, w, h, .8);
  for (let i = 0; i < n; i++) {
    if (S[i] < .004) continue;
    const dy = Ys[i] - yb[i], dr = Cs[0][i] - Cs[1][i] - F[0][i] + F[1][i], db = Cs[2][i] - Cs[1][i] - F[2][i] + F[1][i], t = tapa[i] * Math.min(1, S[i] * 1.4), z = sitios[quien[i]];
    const lr = -dr * .4 * S[i], lb = -db * .3 * S[i], ly = -dy * .25 * S[i] * (1 - ss(.1, .3, -dy)), g = ly - .3 * lr - .11 * lb, j = z ? Math.max(0, Math.min(n - 1, i + z.dy * w + z.dx)) : i; // piel un poco más pareja en general
    const base = [g + lr, g, g + lb]; for (let c = 0; c < 3; c++) cor[c][i] = todo * (z ? base[c] * (1 - t) + t * (F[c][i] - C[c][i] + (Y[j] - Ys[j]) * .85) : base[c]);
    const d1 = Y1[i] - yb[i], L = Math.min(1, li[i] * 1.5); cor[3][i] = todo * S[i] * (1 - tapa[i]) * (d1 < 0 ? Math.min(1.3, -d1) * Math.min(1, Math.max(L, la[i] * 1.6)) * .92 * (1 - ss(1.7, 2.5, -d1)) : -d1 * .5 * L) + S[i] * Math.min(1, la[i] * 1.3) * Math.max(0, Math.min(.45, yc[i] - yb[i])) * .6 * todo;
  }
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) fino[i * 4 + c] = gris(cor[c][i]);
  // --- tono: ojeras, brillos y rojeces, muy suave
  const sL = fw * .1, Ty = nb(yb, Sb, sL), oj = new Float32Array(n), Sg = gb(S, w, h, fw * .01);
  for (const l of OJERAS) { const a = l.map(q => P[q[0]]), b = l.map(q => { const x = P[q[0]], z = P[q[1]]; return [z[0] + (z[0] - x[0]) * 1.7, z[1] + (z[1] - x[1]) * 1.7]; }); pinta(oj, w, h, [...a, ...b.reverse()]); }
  const O = gb(oj, w, h, fw * .022), tono = [0, 1, 2].map(() => new Float32Array(n)); let ref = mediana(mej.filter(i => S[i] > .5).map(i => yb[i])) || Lm;
  for (let i = 0; i < n; i++) { if (Sg[i] < .004) continue; const s = Sg[i] * todo, cr = F[0][i] - F[1][i], cb = F[2][i] - F[1][i], y = yb[i];
    const br = ss(.3, .9, y - Lm), lr = (rg - cr) * (cr > rg ? .6 : .22 + .6 * br) * s, lb = (bg - cb) * (.3 + .5 * br) * s, ly = s * (Math.max(0, Math.min(.7, Math.min(ref, Ty[i] + .25) - y)) * .75 * O[i] - .4 * ss(.35, 1.1, y - Lm) * Math.max(0, y - Lm - .35) + (Ty[i] - y) * .22), g = ly - .3 * lr - .11 * lb;
    tono[0][i] = g + lr; tono[1][i] = g; tono[2][i] = g + lb; }
  for (let c = 0; c < 3; c++) tono[c] = gb(tono[c], w, h, fw * .012);
  // --- ojos y dientes: un poco de luz, sin blanco de anuncio
  const vivo = [0, 1, 2].map(() => new Float32Array(n)), bo = gb(pinta(new Float32Array(n), w, h, pol(BOCA)), w, h, fw * .004), dientes = []; for (let i = 0; i < n; i++) if (bo[i] > .8) dientes.push(Y[i]);
  if (dientes.length > fw * fw * .004) { const u = mediana(dientes); for (let i = 0; i < n; i++) if (bo[i] > .01) { const cr = Cs[0][i] - Cs[1][i], cb = Cs[2][i] - Cs[1][i], k = todo * bo[i] * ss(u - .7, u + .1, Ys[i]) * ss(Lm - 1.3, Lm - .5, Ys[i]) * (1 - ss(rg * .85, rg * 1.25 + .1, cr)); vivo[0][i] += k * (.3 - .35 * cr); vivo[1][i] += k * .3; vivo[2][i] += k * (.3 - .5 * Math.min(0, cb)); } }
  // un ojo sin nada oscuro dentro está cerrado, borroso o con reflejo del flash: ese se deja como está
  const abierto = o => { const m = pinta(new Float32Array(n), w, h, crece(pol(o), 1, 1.06)), d = []; for (let i = 0; i < n; i++) if (m[i] > .5) d.push(Ys[i]); d.sort((a, b) => a - b); return d.length > 8 && d[d.length * .15 | 0] < Lm - 1.1; };
  const oz = gb(OJOS.filter(abierto).reduce((m, o) => pinta(m, w, h, crece(pol(o), 1, 1.06)), new Float32Array(n)), w, h, fw * .006), Yo = gb(Y, w, h, fw * .022);
  for (let i = 0; i < n; i++) if (oz[i] > .01) { const v = todo * oz[i] * (.16 + .3 * Math.max(-.6, Math.min(.6, Ys[i] - Yo[i]))) * (1 - ss(-1.2, -.3, Ys[i])); for (let c = 0; c < 3; c++) vivo[c][i] += v; }
  const viv = new Uint8Array(n * 4); for (let c = 0; c < 3; c++) { const a = gb(vivo[c], w, h, 1); for (let i = 0; i < n; i++) viv[i * 4 + c] = gris(a[i]); } for (let i = 0; i < n; i++) viv[i * 4 + 3] = S[i] * 255;
  return { fino, vivo: viv, tono, vista };
}
