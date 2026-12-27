// Pasa la luz de la foto que devuelve la IA a la foto original, sin tocar la cara ni la ropa.
// O y A: RGBA (0-255) del mismo tamaño. P: silueta de la persona (0-1).
// Devuelve dos capas de "cuánta luz cambia" (en diafragmas), una para la persona y otra para el fondo,
// y dónde conviene usar directamente el fondo de la IA (farolas, cielo, gente quitada…).
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const E = .0035;

export function caja(s, w, h, r) { // media en ventana (2r+1)², en dos pasadas
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let a = 0, n = 0; const f = y * w;
    for (let x = 0; x < Math.min(r, w); x++) { a += s[f + x]; n++; }
    for (let x = 0; x < w; x++) { if (x + r < w) { a += s[f + x + r]; n++; } if (x - r - 1 >= 0) { a -= s[f + x - r - 1]; n--; } t[f + x] = a / n; }
  }
  const ac = new Float64Array(w); let n = 0;
  for (let y = 0; y < Math.min(r, h); y++) { for (let x = 0; x < w; x++) ac[x] += t[y * w + x]; n++; }
  for (let y = 0; y < h; y++) {
    if (y + r < h) { const f = (y + r) * w; for (let x = 0; x < w; x++) ac[x] += t[f + x]; n++; }
    if (y - r - 1 >= 0) { const f = (y - r - 1) * w; for (let x = 0; x < w; x++) ac[x] -= t[f + x]; n--; }
    const f = y * w; for (let x = 0; x < w; x++) o[f + x] = ac[x] / n;
  }
  return o;
}
const suave = (s, w, h, r) => r < 20 || w < 64 || h < 64 ? caja(caja(s, w, h, r), w, h, r) : amplia(suave(reduce(s, w, h), Math.ceil(w / 4), Math.ceil(h / 4), Math.round(r / 4)), w, h);
// Los desenfoques grandes se calculan a un cuarto de tamaño: se ve igual y tarda mucho menos
function reduce(s, w, h) {
  const W = Math.ceil(w / 4), H = Math.ceil(h / 4), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0, n = 0; for (let j = y * 4; j < Math.min(h, y * 4 + 4); j++) for (let i = x * 4; i < Math.min(w, x * 4 + 4); i++) { a += s[j * w + i]; n++; } o[y * W + x] = a / n; }
  return o;
}
function amplia(s, w, h) {
  const W = Math.ceil(w / 4), H = Math.ceil(h / 4), o = new Float32Array(w * h), X = new Int32Array(w), T = new Float32Array(w);
  for (let x = 0; x < w; x++) { const f = Math.max(0, Math.min(W - 1.001, (x + .5) / 4 - .5)); X[x] = f; T[x] = f - X[x]; }
  for (let y = 0; y < h; y++) {
    const f = Math.max(0, Math.min(H - 1.001, (y + .5) / 4 - .5)), a = (f | 0) * W, u = f - (f | 0), b = a + W;
    for (let x = 0; x < w; x++) { const i = X[x], t = T[x]; o[y * w + x] = (s[a + i] * (1 - t) + s[a + i + 1] * t) * (1 - u) + (s[b + i] * (1 - t) + s[b + i + 1] * t) * u; }
  }
  return o;
}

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
  const s = suave(v, w, h, 6); for (let i = 0; i < d.length; i++) d[i] /= Math.sqrt(s[i]) + .06;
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
  const U = new Float32Array(w * h), V = new Float32Array(w * h), C = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x / P, b = y / P, x0 = a | 0, y0 = b | 0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), t = a - x0, u = b - y0;
    const l = f => (f[y0 * gw + x0] * (1 - t) + f[y0 * gw + x1] * t) * (1 - u) + (f[y1 * gw + x0] * (1 - t) + f[y1 * gw + x1] * t) * u;
    const i = y * w + x; U[i] = l(mx); V[i] = l(my); C[i] = l(cf);
  }
  return { U, V, C };
}

// Color puro de la persona y del fondo junto al borde: evita rebordes claros al cambiar la luz.
export function bordes(o, P, w, h, r = 9) {
  const n = w * h, F = new Float32Array(n * 4), B = new Float32Array(n * 4), q = Float32Array.from(P, v => 1 - v);
  const lado = (S, D) => { for (const e of [r, r * 4, r * 14]) { const z = suave(S, w, h, e); for (let c = 0; c < 3; c++) { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = o[c][i] * S[i]; const u = suave(t, w, h, e); for (let i = 0; i < n; i++) if (e === r || D[i * 4 + 3] < .02) D[i * 4 + c] = u[i] / Math.max(1e-6, z[i]); } for (let i = 0; i < n; i++) if (D[i * 4 + 3] < .02) D[i * 4 + 3] = z[i]; } };
  lado(P.map(v => v * v * v), F); lado(q.map(v => v * v * v), B);
  return { F, B };
}

// Cielo de la foto original: zona lisa, azul o muy clara, que llega al borde de arriba; luego se añaden los huecos entre cables, hojas y pelo.
function buscarCielo(o, Lo, P, w, h) {
  const n = w * h, G = new Float32Array(n), l1 = caja(Lo, w, h, 1), ro = new Float32Array(n);
  for (let i = 0; i < n; i++) ro[i] = Math.log2((o[2][i] + .01) / (o[0][i] + .01)); // azul frente a rojo
  const r1 = caja(ro, w, h, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, a = x ? i - 1 : i, b = x < w - 1 ? i + 1 : i, c = y ? i - w : i, d = y < h - 1 ? i + w : i; G[i] = Math.max(Math.abs(l1[a] - l1[b]), Math.abs(l1[c] - l1[d]), .7 * Math.abs(r1[a] - r1[b]), .7 * Math.abs(r1[c] - r1[d])); }
  const liso = caja(G, w, h, 1), cand = new Uint8Array(n), R = new Uint8Array(n);
  const azul = i => ro[i] > .1 && o[2][i] > .10 && o[2][i] > o[1][i] * .93, claro = i => Math.min(o[0][i], o[1][i], o[2][i]) > .3 && ro[i] > -.12 && ro[i] < .5;
  for (let i = 0; i < n; i++) cand[i] = P[i] < .04 && liso[i] < .16 && (azul(i) || claro(i)) ? 1 : 0;
  // Trozos lisos que tocan arriba. Si hay cielo azul, uno blanco del todo es una pared
  const trozos = []; for (let i = 0; i < w * Math.max(2, h * .03 | 0); i++) if (cand[i] && !R[i]) {
    const z = [i]; let az = 0; R[i] = 1;
    for (let k = 0; k < z.length; k++) { const j = z[k], x = j % w; if (azul(j)) az++; for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (q >= 0 && q < n && cand[q] && !R[q]) { R[q] = 1; z.push(q); } }
    trozos.push({ z, az });
  }
  const hayAzul = trozos.reduce((t, c) => t + (c.az > c.z.length * .25 ? c.z.length : 0), 0) > n * .02;
  R.fill(0); let area = 0, abajo = 0; for (const { z, az } of trozos) if (az > z.length * .25 || (!hayAzul && z.length > n * .01)) for (const j of z) { R[j] = 1; area++; abajo = Math.max(abajo, j / w | 0); }
  if (area < n * .015) return null;
  return { R: Float32Array.from(R), abajo, area, G, ro, liso, azul: hayAzul };
}
// Nubes: manchas claras y de borde suave, rodeadas de cielo por casi todas partes (una torre blanca no lo está)
function nubes(R, claras, G, w, h, cerco = .7, borde = .5) {
  const n = w * h, visto = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (claras[i] && !R[i] && !visto[i]) {
    const z = [i]; visto[i] = 1; let con = 0, sin = 0, g = 0;
    for (let k = 0; k < z.length; k++) { const j = z[k], x = j % w; for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) { if (q < 0 || q >= n) continue; if (R[q]) { con++; g += G[q]; } else if (!claras[q]) sin++; else if (!visto[q]) { visto[q] = 1; z.push(q); } } }
    if (z.length < n * .05 && con > (con + sin) * cerco && g < con * borde) for (const j of z) R[j] = 1;
  }
}
// En la foto de la IA, el cielo limpio es lo que se alcanza desde el centro del cielo sin cruzar ningún borde
function cieloLimpio(La, dentro, w, h) {
  const n = w * h, l = caja(La, w, h, 1), fondo = caja(dentro, w, h, 5), S = new Uint8Array(n), pila = [];
  const borde = i => { const x = i % w, y = i / w | 0; return Math.max(Math.abs(l[x ? i - 1 : i] - l[x < w - 1 ? i + 1 : i]), Math.abs(l[y ? i - w : i] - l[y < h - 1 ? i + w : i])) > .4; };
  for (let i = 0; i < n; i++) if (fondo[i] > .97 && !borde(i)) { S[i] = 1; pila.push(i); }
  while (pila.length) { const j = pila.pop(), x = j % w; for (const q of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (q >= 0 && q < n && !S[q] && dentro[q] && !borde(q)) { S[q] = 1; pila.push(q); } }
  return Float32Array.from(S);
}

export function pasarLuz(O, A, P, w, h, op = {}, PA = null) { // PA: silueta de la persona en la foto de la IA
  // cara: claridad final de la persona; real: cuanto manda la IA en ella; tono y sK: color de la luz; nivel: cuánto cambia la claridad de lo que queda iluminado en el fondo; soloNoche: usar el fondo de la IA solo donde queda a oscuras; fondo: cuánto cambia el fondo (por debajo de 1 se queda siempre el original); blancos: cuánto compensa la cámara el color de la luz
  const { cara = .1, real = 0, tono = .8, sP = 9, sK = 45, amp = .7, sF = 1, tonoF = 1, nivel = null, soloNoche = false, fondo = 1, blancos = 0, alin = true, cielo = false } = op, n = w * h;
  const o = [0, 1, 2].map(() => new Float32Array(n)), a = [0, 1, 2].map(() => new Float32Array(n)), Lo = new Float32Array(n), La = new Float32Array(n);
  const lum = c => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = Math.log2(E + .2126 * c[0][i] + .7152 * c[1][i] + .0722 * c[2][i]); return r; };
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { o[c][i] = LIN[O[i * 4 + c]]; a[c][i] = LIN[A[i * 4 + c]]; }
  Lo.set(lum(o)); La.set(lum(a));
  let Lw = La, aw = a, parecido = null;
  if (alin) {
    const Ro = relieve(Lo, w, h), { U, V } = alinear(relieve(La, w, h), Ro, w, h);
    aw = a.map(s => { const r = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, fx = Math.min(w - 1.001, Math.max(0, x + U[i])), fy = Math.min(h - 1.001, Math.max(0, y + V[i])), x0 = fx | 0, y0 = fy | 0, t = fx - x0, u = fy - y0, j = y0 * w + x0;
      r[i] = (s[j] * (1 - t) + s[j + 1] * t) * (1 - u) + (s[j + w] * (1 - t) + s[j + w + 1] * t) * u; } return r; });
    Lw = lum(aw);
    const Rw = relieve(Lw, w, h), z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = Rw[i] * Ro[i]; parecido = suave(z, w, h, 7);
  }
  const D = new Float32Array(n), K = [0, 1, 2].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) { D[i] = Lw[i] - Lo[i]; for (let c = 0; c < 3; c++) K[c][i] = Math.max(-4, Math.min(2.5, Math.log2((aw[c][i] + E) / (o[c][i] + E)) - D[i])); }
  const ce = cielo ? buscarCielo(o, Lo, P, w, h) : null; let Rc = null;
  const ancha = caja(PA ? P.map((v, i) => Math.max(v, PA[i])) : P, w, h, 5), Pp = new Float32Array(n), Pf = new Float32Array(n);
  for (let i = 0; i < n; i++) { Pp[i] = P[i] > .95 ? 1 : 0; Pf[i] = ancha[i] < .015 ? 1 : 0; }
  const pesos = new Map(), pesoDe = (V, e) => { const m = pesos.get(V) ?? pesos.set(V, new Map()).get(V); return m.get(e) ?? m.set(e, suave(V, w, h, e)).get(e); }; // la misma zona se suaviza una sola vez
  const extender = (z, V, q, R = [q, Math.max(6, q * 2), 24, 80, 240]) => { // suaviza dentro de su zona y se prolonga hacia fuera
    const zv = new Float32Array(n), res = new Float32Array(n), falta = new Float32Array(n).fill(1); for (let i = 0; i < n; i++) zv[i] = z[i] * V[i];
    for (const e of R) { const x = suave(zv, w, h, e), y = pesoDe(V, e); for (let i = 0; i < n; i++) if (falta[i] > 1e-3 && y[i] > 1e-4) { const t = Math.min(falta[i], y[i] * (e === q ? 3 : 8)); res[i] += t * x[i] / y[i]; falta[i] -= t; } }
    return res;
  };
  let So = null, vecino = null;
  if (ce) { // huecos: del mismo color que el cielo que tienen cerca
    Rc = ce.R.slice(); let ll, cerca0; const lo = o.map(c => c.map(v => Math.log2(v + E)));
    for (let k = 0, bajo = ce.abajo; k < 5; k++) { // va bajando: detrás de un cable suele seguir el cielo
      const nucleo = caja(Rc, w, h, 1).map(v => v > .99 ? 1 : 0); ll = lo.map(c => extender(c, nucleo, 2, [2, 7, 26])); cerca0 = suave(Rc, w, h, 26); let mas = 0, y1 = bajo;
      for (let i = 0; i < n; i++) if (!Rc[i] && P[i] < .5 && (i / w | 0) <= bajo + 24 && cerca0[i] > .02 && (ce.azul || (ce.liso[i] < .1 && P[i] < .04))) { let d = 0; for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(lo[c][i] - ll[c][i])); if (d < (ce.azul ? .3 : .15)) { Rc[i] = 1; mas++; y1 = Math.max(y1, i / w | 0); } }
      bajo = y1; pesos.clear(); if (mas < n * .002) break;
    }
    const lc = new Float32Array(n), claras = new Uint8Array(n); for (let i = 0; i < n; i++) { lc[i] = Math.log2(E + .2126 * 2 ** ll[0][i] + .7152 * 2 ** ll[1][i] + .0722 * 2 ** ll[2][i]); claras[i] = P[i] < .04 && Lo[i] > lc[i] - .35 && ce.ro[i] > -.15 && cerca0[i] > .02 ? 1 : 0; }
    nubes(Rc, claras, ce.G, w, h);
    // Azul que asoma entre nubes: no es liso, pero está dentro del cielo. Un pájaro o un cable son más oscuros que cualquier cielo
    const tonos = []; for (let i = 0; i < n; i += 7) if (ce.R[i]) tonos.push(Lo[i]); const minimo = tonos.sort((x, y) => x - y)[tonos.length * .05 | 0] - .5;
    for (let i = 0; i < n; i++) claras[i] = P[i] < .04 && Lo[i] > minimo && ce.ro[i] > -.15 ? 1 : 0;
    nubes(Rc, claras, ce.G, w, h, .85, 9);
    { const den = Float32Array.from(Rc), l2 = o.map(c => extender(c.map(v => Math.log2(v + E)), den, 1, [1, 3, 8, 26, 80])); for (let c = 0; c < 3; c++) ll[c] = l2[c]; }
    So = ll.map(c => c.map(v => Math.max(0, 2 ** v - E)));
    vecino = suave(Rc, w, h, 9); // cerca del cielo
    for (let i = 0; i < n; i++) if (Rc[i]) Pf[i] = 0; // el cielo no cuenta para la luz del suelo y las cosas
    const pf1 = caja(Rc, w, h, 1); for (let i = 0; i < n; i++) if (pf1[i] > .12) Pf[i] = 0;
    pesos.clear();
  }
  // En la persona: fuera lo que no encaja (gafas o pelo movidos por la IA) y sin cambios bruscos
  const vals = []; for (let i = 0; i < n; i += 3) if (Pp[i]) vals.push(D[i]);
  const md = vals.length ? vals.sort((x, y) => x - y)[vals.length >> 1] : 0, Vp = new Float32Array(n), Dp = new Float32Array(n);
  for (let i = 0; i < n; i++) { const e = D[i] - md; Vp[i] = Pp[i] && Math.abs(e) < 1.1 ? 1 : 0; Dp[i] = amp * Math.max(-1, Math.min(1, e)); }
  const cp = [extender(Dp, Vp, sP), ...K.map(k => extender(k, Vp, sK))];
  const cf = [extender(mediana(D, w, h, 2, -8, 4, Pf), Pf, sF), ...K.map(k => extender(mediana(k, w, h, 4, -4, 2.5, Pf), Pf, 4))];
  if (cielo && !Rc) for (let i = 0; i < n; i++) cf[0][i] = Math.min(.5, cf[0][i]); // sin cielo a la vista no se aclara el fondo: dejaría un cerco en el pelo
  if (fondo < 1) for (const z of cf) for (let i = 0; i < n; i++) z[i] *= fondo;
  let gan = 0; if (nivel != null) { // la IA no siempre ilumina igual de fuerte: se lleva a un nivel fijo
    const q = []; for (let i = 0; i < n; i += 5) if (Pf[i] && cf[0][i] > -3) q.push(cf[0][i]);
    if (q.length > n * .012) { gan = Math.max(-1.2, Math.min(1.3, nivel - q.sort((x, y) => x - y)[q.length * .8 | 0])); for (let i = 0; i < n; i++) cf[0][i] += gan; }
  }
  let s = 0, m = 0, l = 0; for (let i = 0; i < n; i++) if (Pp[i]) { s += cp[0][i]; l += Lo[i]; m++; }
  const corr = m ? (cara - s / m) * (1 - real) + (s / m + md - s / m) * real : 0, ml = m ? l / m : -2;
  // Brillo de flash: volumenes que ya tiene la cara (frente, nariz, pomulos); nunca se inventan
  const g = extender(Lo, Pp, 12), f = extender(Lo, Pp, 2);
  const per = new Float32Array(n * 4), fon = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    let d = Math.max(-2.5, Math.min(1.3, cp[0][i] + corr)); const techo = -.65 - f[i]; if (d > techo) d = Math.min(d, techo + .4 * (1 - Math.exp(-(d - techo) / .4))); // los blancos conservan el tejido
    for (let c = 0; c < 3; c++) { per[i * 4 + c] = d + cp[1 + c][i] * tono; }
    per[i * 4 + 3] = Math.max(0, Math.min(.8, f[i] - g[i])) * Math.max(0, Math.min(1, -.3 - f[i]));
  }
  // Donde la IA ha cambiado de verdad el fondo (no solo la luz)
  const dif = new Float32Array(n); for (let i = 0; i < n; i++) dif[i] = Math.abs(Math.sqrt(2 ** (Lw[i] + gan)) - Math.sqrt(2 ** (Lo[i] + cf[0][i]))) * Pf[i];
  const dm = suave(dif, w, h, 2), cs = soloNoche ? suave(cf[0], w, h, 4) : null; for (let i = 0; i < n; i++) {
    const negro = Math.max(0, Math.min(1, (-2.6 - cf[0][i]) / 1.4)); // lo que queda casi a oscuras, mejor el fondo de la IA: sin relieves fantasma
    const otro = parecido ? Math.max(0, Math.min(1, (.30 - parecido[i]) / .22)) : 0; // la IA ha puesto ahí otra cosa
    fon[i * 4 + 3] = Math.max(Math.max(0, Math.min(1, (dm[i] - .05) / .10)), negro, otro) * Pf[i] * (cs ? Math.max(0, Math.min(1, (-1.5 - cs[i]) / .9)) : 1) * (fondo < 1 ? 0 : 1);
    if (cielo) fon[i * 4 + 3] = !Rc ? 0 : Pf[i] * Math.max(0, Math.min(1, (dm[i] - .09) / .12)) * (Lw[i] + gan > Lo[i] + cf[0][i] ? 1 : 0); // solo las luces nuevas: farolas, ventanas, reflejos del sol
  }
  if (cielo) { const lejos = suave(P, w, h, 6), z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = fon[i * 4 + 3] * (1 - Math.min(1, lejos[i] * 12)); const zz = suave(z, w, h, 1); for (let i = 0; i < n; i++) fon[i * 4 + 3] = zz[i]; }
  // Junto a la persona, el color del fondo se va igualando al de la IA para que no quede un cerco
  const peso = Float32Array.from({ length: n }, (_, i) => fon[i * 4 + 3]), cerca = extender(peso, Pf, 8);
  for (let i = 0; i < n; i++) { const t = tonoF + (1 - tonoF) * Math.min(1, cerca[i] * 1.3); for (let c = 0; c < 3; c++) fon[i * 4 + c] = cf[0][i] + cf[1 + c][i] * t; }
  // Entre la silueta y ese fondo quedaba una franja con la pared original: se prolonga hasta el pelo el fondo de la IA
  const rel = new Float32Array(n * 4), color = a.map(c => extender(c.map(v => Math.log2(v + E)), Pf, 2, [2, 4, 7, 11, 17, 26, 80, 240])); // en diafragmas: una bombilla no aclara toda la franja
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) rel[i * 4 + c] = Math.max(0, 2 ** color[c][i] - E); const t = Math.min(1, ancha[i] / .2); rel[i * 4 + 3] = t * t * (3 - 2 * t); if (!Pf[i] && !cielo) fon[i * 4 + 3] = Math.min(1, cerca[i]); if (cielo) rel[i * 4 + 3] = 0; }
  // Ajuste fino: dentro de cada zona, lo claro y lo oscuro no cambian igual (hojas brillantes, sombras duras del mediodía)
  const loc = new Float32Array(n * 4);
  if (cielo) {
    const R = 14, V = Pf, m1 = suave(V, w, h, R), mu = f => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = f(i) * V[i]; const u = suave(t, w, h, R); for (let i = 0; i < n; i++) u[i] /= Math.max(1e-4, m1[i]); return u; };
    const a1 = mu(i => Lo[i]), a2 = mu(i => D[i]), a3 = mu(i => Lo[i] * D[i]), a4 = mu(i => Lo[i] * Lo[i]), b = new Float32Array(n);
    for (let i = 0; i < n; i++) b[i] = Math.max(-.7, Math.min(.2, (a3[i] - a1[i] * a2[i]) / (Math.max(0, a4[i] - a1[i] * a1[i]) + .12)));
    const bb = extender(b, V, 6), lm = extender(Lo, V, 1); for (let i = 0; i < n; i++) { loc[i * 4] = bb[i]; loc[i * 4 + 1] = lm[i]; }
    // En la persona, solo para ablandar sombras duras cuando la nueva luz es suave
    const W = Vp, q1 = suave(W, w, h, 9), mp = f => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = f(i) * W[i]; const u = suave(t, w, h, 9); for (let i = 0; i < n; i++) u[i] /= Math.max(1e-4, q1[i]); return u; };
    const c1 = mp(i => Lo[i]), c2 = mp(i => D[i]), c3 = mp(i => Lo[i] * D[i]), c4 = mp(i => Lo[i] * Lo[i]), bp = new Float32Array(n);
    for (let i = 0; i < n; i++) bp[i] = Math.max(-.45, Math.min(0, (c3[i] - c1[i] * c2[i]) / (Math.max(0, c4[i] - c1[i] * c1[i]) + .15)));
    const b2 = extender(bp, W, 7), l2 = extender(Lo, W, 9); for (let i = 0; i < n; i++) { loc[i * 4 + 2] = b2[i]; loc[i * 4 + 3] = l2[i]; }
  }
  let hayCielo = false; const so = new Float32Array(n * 4), fo = new Float32Array(n * 4), sn = new Float32Array(n * 4);
  if (Rc) {
    let dc = 0, m = 0; for (let i = 0; i < n; i += 3) if (ce.R[i]) { let t = 0; for (let c = 0; c < 3; c++) t = Math.max(t, Math.abs(Math.sqrt(a[c][i]) - Math.sqrt(Math.max(0, o[c][i] * 2 ** (cf[0][i] + cf[1 + c][i]))))); dc += t; m++; }
    hayCielo = m > 0 && dc / m > .05;
    const e3 = caja(Rc, w, h, 3), pura = cieloLimpio(La, e3.map(v => v > .995 ? 1 : 0), w, h), e4 = caja(Rc, w, h, 4), p7 = caja(P, w, h, 7), otroV = Float32Array.from(e4, (v, i) => P[i] > .5 ? (p7[i] > .96 ? 1 : 0) : v < .02 && P[i] < .02 ? 1 : 0), blando = caja(Rc, w, h, 1);
    let hp = 0; for (let i = 0; i < n; i++) hp += pura[i]; if (hp < 200) hayCielo = false;
    if (hayCielo) {
      const f = o.map(c => extender(c, otroV, 3, [3, 7, 15, 40])), nue = a.map(c => extender(c.map(v => Math.log2(v + E)), pura, 1, [1, 3, 6, 12, 24, 60, 160])), pb = suave(pura, w, h, 2);
      for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { so[i * 4 + c] = So[c][i]; fo[i * 4 + c] = f[c][i]; sn[i * 4 + c] = Math.max(0, 2 ** nue[c][i] - E); } const z = Math.min(1, vecino[i] * 14); so[i * 4 + 3] = z * z * (3 - 2 * z); fo[i * 4 + 3] = blando[i]; const t = 1 - pb[i]; sn[i * 4 + 3] = Math.min(1, Math.max(0, (t - .02) / .5)); }
    }
  }
  // Balance de blancos: una cámara de verdad quita parte del tinte de una luz muy de color
  const to = [0, 0, 0], sa = [0, 0, 0]; for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) { to[c] += o[c][i]; sa[c] += a[c][i]; }
  const Y = v => .2126 * v[0] + .7152 * v[1] + .0722 * v[2], wb = to.map((v, c) => Math.max(.6, Math.min(1.7, ((sa[c] / Y(sa)) / (v / Y(to))) ** -blancos)));
  return { per, fon, rel, loc, so, fo, sn, ...bordes(o, P, w, h), w, h, ml, gan, wb, hayCielo };
}
