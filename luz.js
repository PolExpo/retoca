// Herramientas para la luz: desenfoques, contornos limpios y qué parte de la foto es cielo.
// Trabajan con capas del tamaño w × h: o, color lineal; Lo, claridad en diafragmas; P, silueta de la persona (0-1).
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
export const suave = (s, w, h, r) => r < 20 || w < 64 || h < 64 ? caja(caja(s, w, h, r), w, h, r) : amplia(suave(reduce(s, w, h), Math.ceil(w / 4), Math.ceil(h / 4), Math.round(r / 4)), w, h);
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

// Color puro de la persona y del fondo junto al borde: evita rebordes claros al cambiar la luz.
export function bordes(o, P, w, h, r = 9) {
  const n = w * h, F = new Float32Array(n * 4), B = new Float32Array(n * 4), q = Float32Array.from(P, v => 1 - v);
  const lado = (S, D) => { for (const e of [r, r * 4, r * 14]) { const z = suave(S, w, h, e); for (let c = 0; c < 3; c++) { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = o[c][i] * S[i]; const u = suave(t, w, h, e); for (let i = 0; i < n; i++) if (e === r || D[i * 4 + 3] < .02) D[i * 4 + c] = u[i] / Math.max(1e-6, z[i]); } for (let i = 0; i < n; i++) if (D[i * 4 + 3] < .02) D[i * 4 + 3] = z[i]; } };
  lado(P.map(v => v * v * v), F); lado(q.map(v => v * v * v), B);
  return { F, B };
}

// Suaviza un dato dentro de su zona y lo prolonga hacia fuera
export function prolongador(w, h) {
  const n = w * h, pesos = new Map(), pesoDe = (V, e) => { const m = pesos.get(V) ?? pesos.set(V, new Map()).get(V); return m.get(e) ?? m.set(e, suave(V, w, h, e)).get(e); }; // la misma zona se suaviza una sola vez
  const extender = (z, V, q, R = [q, Math.max(6, q * 2), 24, 80, 240]) => { // suaviza dentro de su zona y se prolonga hacia fuera
    const zv = new Float32Array(n), res = new Float32Array(n), falta = new Float32Array(n).fill(1); for (let i = 0; i < n; i++) zv[i] = z[i] * V[i];
    for (const e of R) { const x = suave(zv, w, h, e), y = pesoDe(V, e); for (let i = 0; i < n; i++) if (falta[i] > 1e-3 && y[i] > 1e-4) { const t = Math.min(falta[i], y[i] * (e === q ? 3 : 8)); res[i] += t * x[i] / y[i]; falta[i] -= t; } }
    return res;
  };
  extender.olvida = () => pesos.clear(); return extender;
}

// Cielo de la foto original: zona lisa, azul o muy clara, que llega al borde de arriba; luego se añaden los huecos entre cables, hojas y pelo.
function buscarCielo(o, Lo, P, w, h, Z) {
  const n = w * h, G = new Float32Array(n), l1 = caja(Lo, w, h, 1), ro = new Float32Array(n);
  for (let i = 0; i < n; i++) ro[i] = Math.log2((o[2][i] + .01) / (o[0][i] + .01)); // azul frente a rojo
  const r1 = caja(ro, w, h, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, a = x ? i - 1 : i, b = x < w - 1 ? i + 1 : i, c = y ? i - w : i, d = y < h - 1 ? i + w : i; G[i] = Math.max(Math.abs(l1[a] - l1[b]), Math.abs(l1[c] - l1[d]), .7 * Math.abs(r1[a] - r1[b]), .7 * Math.abs(r1[c] - r1[d])); }
  const liso = caja(G, w, h, 1), cand = new Uint8Array(n), R = new Uint8Array(n);
  const azul = i => ro[i] > .1 && o[2][i] > .10 && o[2][i] > o[1][i] * .93, claro = i => Math.min(o[0][i], o[1][i], o[2][i]) > .3 && ro[i] > -.12 && ro[i] < .5;
  for (let i = 0; i < n; i++) cand[i] = P[i] < .04 && liso[i] < .16 && (azul(i) || (claro(i) && !(Z && Z[i] > .06))) ? 1 : 0; // una pared blanca está más cerca que un cielo blanco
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
// Todo el cielo que se ve en la foto original, con los huecos entre nubes, hojas y cables, y de qué color era. Z: distancia (1 cerca, 0 lejos)
export function zonaCielo(o, Lo, P, w, h, Z = null) {
  const n = w * h, ce = buscarCielo(o, Lo, P, w, h, Z), extender = prolongador(w, h); if (!ce) return null;
  // Huecos: del mismo color que el cielo que tienen cerca
  const Rc = ce.R.slice(); let ll, cerca0; const lo = o.map(c => c.map(v => Math.log2(v + E)));
  for (let k = 0, bajo = ce.abajo; k < 5; k++) { // va bajando: detrás de un cable suele seguir el cielo
    const nucleo = caja(Rc, w, h, 1).map(v => v > .99 ? 1 : 0); ll = lo.map(c => extender(c, nucleo, 2, [2, 7, 26])); cerca0 = suave(Rc, w, h, 26); let mas = 0, y1 = bajo;
    for (let i = 0; i < n; i++) if (!Rc[i] && P[i] < .5 && (i / w | 0) <= bajo + 24 && cerca0[i] > .02 && (ce.azul || (ce.liso[i] < .1 && P[i] < .04))) { let d = 0; for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(lo[c][i] - ll[c][i])); if (d < (ce.azul ? .3 : .15)) { Rc[i] = 1; mas++; y1 = Math.max(y1, i / w | 0); } }
    bajo = y1; extender.olvida(); if (mas < n * .002) break;
  }
  const lc = new Float32Array(n), claras = new Uint8Array(n); for (let i = 0; i < n; i++) { lc[i] = Math.log2(E + .2126 * 2 ** ll[0][i] + .7152 * 2 ** ll[1][i] + .0722 * 2 ** ll[2][i]); claras[i] = P[i] < .04 && Lo[i] > lc[i] - .35 && ce.ro[i] > -.15 && cerca0[i] > .02 ? 1 : 0; }
  nubes(Rc, claras, ce.G, w, h);
  // Azul que asoma entre nubes: no es liso, pero está dentro del cielo. Un pájaro o un cable son más oscuros que cualquier cielo
  const tonos = []; for (let i = 0; i < n; i += 7) if (ce.R[i]) tonos.push(Lo[i]); const minimo = tonos.sort((x, y) => x - y)[tonos.length * .05 | 0] - .5;
  for (let i = 0; i < n; i++) claras[i] = P[i] < .04 && Lo[i] > minimo && ce.ro[i] > -.15 ? 1 : 0;
  nubes(Rc, claras, ce.G, w, h, .85, 9);
  if (Z) { for (let i = 0; i < n; i++) claras[i] = P[i] < .04 && i < ce.abajo * .82 * w && Z[i] < .02 && Lo[i] > minimo && ce.ro[i] > -.15 ? 1 : 0; nubes(Rc, claras, ce.G, w, h, .35, 99); } // lo que está infinitamente lejos y rodeado de cielo o de ramas también es cielo (cerca del horizonte no: serían casas)
  if (Z) { // la distancia aclara las dudas: una pared blanca está más cerca que el cielo, y el azul vivo que asoma detrás del pelo o de unas ramas sí es cielo
    let tope = ce.abajo - 2; for (let y = tope + 1; y < h; y++) { let f = 0, l = 0; for (let i = y * w; i < y * w + w; i++) if (P[i] < .04) { f++; if (Z[i] < .008) l++; } if (l > f * .2 && l > w * .03) tope = y; } tope *= w; const az = []; for (let i = 0; i < n; i += 7) if (ce.R[i]) az.push(ce.ro[i]); const medio = az.sort((x, y) => x - y)[az.length >> 1] ?? 0, cerca = [], suelo = (ce.abajo - 2) * w; for (let i = (ce.abajo * .8 | 0) * w; i < n; i += 3) if (ce.R[i]) cerca.push(Lo[i]); const orilla = (cerca.sort((x, y) => x - y)[cerca.length >> 1] ?? 0) - .45, vivo = medio > .8 ? .48 * medio : 9; // hasta qué fila llega el cielo: el mar también es azul, pero se va acercando y es más oscuro
    for (let i = 0; i < n; i++) if (Rc[i]) { if (Z[i] > .2 && !(ce.azul && ce.ro[i] > .4)) Rc[i] = 0; } else if (ce.azul && i < tope && P[i] < .3 && Z[i] < .3 && ce.ro[i] > vivo && o[2][i] > .08 && o[2][i] > o[1][i] * 1.1 && Lo[i] > (i < suelo ? minimo - .8 : orilla)) Rc[i] = 1;
  }
  { const den = Float32Array.from(Rc), l2 = o.map(c => extender(c.map(v => Math.log2(v + E)), den, 1, [1, 3, 8, 26, 80])); for (let c = 0; c < 3; c++) ll[c] = l2[c]; }
  return { ce, Rc, So: ll.map(c => c.map(v => Math.max(0, 2 ** v - E))) };
}
