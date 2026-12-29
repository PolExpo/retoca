// Las luces, calculadas en el propio móvil: sin servidor y sin límite.
// Con la distancia de cada punto (Z: 1 cerca, 0 lejos) se sabe hacia dónde mira cada superficie y cuánta luz le llega.
// escena(): lo que no depende de la luz elegida, una vez por foto. iluminar(): cuánta luz cambia en cada punto (en diafragmas).
import { caja, suave, bordes, prolongador, zonaCielo } from './luz.js';

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const E = .0035, sube = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mezcla = (a, b, t) => a + (b - a) * t;
const Y = (r, g, b) => .2126 * r + .7152 * g + .0722 * b, mediana = (a, d, q = .5) => a.length ? a.sort((x, y) => x - y)[a.length * q | 0] : d;
const tono = (rg, bg) => { const k = -Math.log2(Y(2 ** rg, 1, 2 ** bg)); return [rg + k, k, bg + k]; }; // color de luz con la misma claridad, en diafragmas

// Quita de la distancia lo más fino que 2r+1 puntos (cables, redes, barrotes): su luz se desbordaría sobre lo que tienen detrás
function sinFinos(Z, w, h, r) {
  const pasa = (a, paso, largo, otras, salto, f) => { const o = new Float32Array(a.length); for (let j = 0; j < otras; j++) for (let i = 0; i < largo; i++) { let v = a[j * salto + i * paso]; for (let k = Math.max(0, i - r); k <= Math.min(largo - 1, i + r); k++) v = f(v, a[j * salto + k * paso]); o[j * salto + i * paso] = v; } return o; };
  const cada = (a, f) => pasa(pasa(a, 1, w, h, w, f), w, h, w, 1, f), menor = (a, b) => a < b ? a : b, mayor = (a, b) => a > b ? a : b;
  return cada(cada(Z, menor), mayor);
}

// Hacia dónde mira cada zona de la cara (frente, nariz, pómulos), con los 478 puntos en relieve: en cada sitio, el plano que mejor pasa por los puntos vecinos
function relieve(cs, w, h) {
  if (!cs.length) return null; const n = w * h, x = new Float32Array(n), y = new Float32Array(n), peso = new Float32Array(n);
  for (const { P, fw } of cs) {
    const giro = Math.abs(Math.atan2(P[454][2] - P[234][2], Math.hypot(P[454][0] - P[234][0], P[454][1] - P[234][1]))), frente = 1 - sube(.4, .7, giro); if (!frente) continue; // de perfil los puntos se amontonan y no sirven
    const s = Math.max(1.4, fw * .11), al = Math.ceil(s * 2.4), [u, v] = [P[10], P[152]], cx = (u[0] + v[0]) / 2, cy = (u[1] + v[1]) / 2, alto = Math.hypot(u[0] - v[0], u[1] - v[1]) / 2 * 1.12, ex = (v[0] - u[0]) / alto / 2 * 1.12, ey = (v[1] - u[1]) / alto / 2 * 1.12, ancho = Math.max(...P.slice(0, 468).map(p => Math.abs((p[0] - cx) * ey - (p[1] - cy) * ex)));
    const x0 = Math.max(0, Math.floor(cx - fw * 1.1)), x1 = Math.min(w - 1, Math.ceil(cx + fw * 1.1)), y0 = Math.max(0, Math.floor(cy - fw * 1.1)), y1 = Math.min(h - 1, Math.ceil(cy + fw * 1.1)), a = x1 - x0 + 1, b = y1 - y0 + 1; if (a < 4 || b < 4) continue;
    const S = new Float64Array(a * b * 9);
    for (const [px, py, pz] of P.slice(0, 468)) for (let j = Math.max(y0, Math.ceil(py - al)); j <= Math.min(y1, py + al); j++) for (let i = Math.max(x0, Math.ceil(px - al)); i <= Math.min(x1, px + al); i++) {
      const dx = px - i, dy = py - j, g = Math.exp(-(dx * dx + dy * dy) / (2 * s * s)), k = ((j - y0) * a + i - x0) * 9; S[k] += g; S[k + 1] += g * dx; S[k + 2] += g * dy; S[k + 3] += g * dx * dx; S[k + 4] += g * dx * dy; S[k + 5] += g * dy * dy; S[k + 6] += g * pz; S[k + 7] += g * dx * pz; S[k + 8] += g * dy * pz; }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
      const k = (j * a + i) * 9, W = S[k]; if (W < .05) continue; const X = i + x0, Y = j + y0, q = frente * (1 - sube(.72, 1.06, Math.hypot(((X - cx) * ex + (Y - cy) * ey) / alto, ((X - cx) * ey - (Y - cy) * ex) / ancho))); if (q <= 0) continue;
      const mx = S[k + 1] / W, my = S[k + 2] / W, mz = S[k + 6] / W, xx = S[k + 3] / W - mx * mx + s * s * .04, xy = S[k + 4] / W - mx * my, yy = S[k + 5] / W - my * my + s * s * .04, xz = S[k + 7] / W - mx * mz, yz = S[k + 8] / W - my * mz, D = xx * yy - xy * xy, gx = (xz * yy - yz * xy) / D, gy = (yz * xx - xz * xy) / D, l = Math.hypot(gx, gy, 1), t = Y * w + X;
      if (q > peso[t]) { x[t] = gx / l; y[t] = gy / l; peso[t] = q; }
    }
  }
  return { x, y, peso };
}


// Trozos de persona que la silueta se dejó: la cara (se sabe dónde está) y los huecos de dentro del cuerpo que están a su misma distancia
const OVALO = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
function remendar(P, Z, cs, w, h, o, Lo) {
  const n = w * h, mas = new Float32Array(n); let toca = false;
  for (const { P: Q } of cs) { const V = OVALO.map(k => Q[k]), cx = V.reduce((a, q) => a + q[0], 0) / V.length, cy = V.reduce((a, q) => a + q[1], 0) / V.length, G = V.map(([x, y]) => [cx + (x - cx) * .97, cy + (y - cy) * .97]);
    let den = 0, tot = 0; const pix = [], toda = []; for (let y = Math.max(0, Math.ceil(Math.min(...G.map(q => q[1])))); y < h && y <= Math.max(...G.map(q => q[1])); y++) { const c = []; G.forEach(([x1, y1], i) => { const [x2, y2] = G[(i + 1) % G.length]; if (y1 > y !== y2 > y) c.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1)); }); c.sort((a, b) => a - b); for (let k = 0; k + 1 < c.length; k += 2) for (let x = Math.max(0, Math.ceil(c[k])); x < w && x <= c[k + 1]; x++) { const i = y * w + x; tot++; toda.push(i); if (P[i] > .5) den++; else if (P[i] < .9) pix.push(i); } }
    if (den > tot * .5 && den < tot * .985) { toca = true; for (const i of pix) mas[i] = 1;
      const de = (i, a, b) => Math.log2((o[a][i] + .004) / (o[b][i] + .004)), med = f => toda.filter((_, k) => k % 5 === 0).map(f).sort((a, b) => a - b)[toda.length / 10 | 0], rg = med(i => de(i, 0, 1)), bg = med(i => de(i, 2, 1)), l = med(i => Lo[i]), T = Q[10], B = Q[152], al = Math.hypot(T[0] - B[0], T[1] - B[1]);
      for (let k = 0; k < toda.length; k++) { const i = toda[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w]) if (j >= 0 && !mas[j] && P[j] < .5 && Math.hypot(j % w - T[0], (j / w | 0) - T[1]) < al * .45 && Math.abs(de(j, 0, 1) - rg) < .5 && Math.abs(de(j, 2, 1) - bg) < .7 && Lo[j] > l - 1.3) { mas[j] = 1; toda.push(j); } } // y la frente, siguiendo el color de la piel
    } }
  const visto = new Uint8Array(n); for (let s = 0; s < n; s++) if (P[s] < .5 && !visto[s]) {
    const zona = [s], orilla = []; visto[s] = 1; let fuera = false; for (let k = 0; k < zona.length; k++) { const i = zona[k], x = i % w; if (!x || x === w - 1 || i < w || i >= n - w) fuera = true; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !visto[j]) { if (P[j] < .5) { visto[j] = 1; zona.push(j); } else orilla.push(j); } }
    if (fuera || zona.length < 12 || zona.length > n * .012) continue; const med = (l, q) => l.map(i => Z[i]).sort((a, b) => a - b)[l.length * q | 0]; if (med(zona, .15) > med(orilla, .5) - .05) { toca = true; for (const i of zona) mas[i] = 1; } }
  if (!toca) return null; const sua = caja(caja(mas, w, h, 1), w, h, 1), sal = new Uint8Array(n); for (let i = 0; i < n; i++) { const v = Math.max(mas[i], Math.min(1, sua[i] * 1.6)); sal[i] = v * 255; if (v > P[i]) P[i] = v; } return sal;
}

// De perfil contra el cielo, el cristal de las gafas que asoma por delante de la nariz queda «a medias» en la silueta: lo oscuro a la altura de los ojos es persona del todo
function gafas(P, Rc, Lo, cs, w, h) {
  const mas = new Float32Array(w * h); let toca = false;
  for (const { P: Q } of cs) {
    const al = Math.hypot(Q[10][0] - Q[152][0], Q[10][1] - Q[152][1]), cx = (Q[33][0] + Q[263][0]) / 2, cy = (Q[33][1] + Q[263][1]) / 2; if (Math.abs(Q[33][0] - Q[263][0]) > al * .42) continue;
    const x0 = Math.max(0, cx - al * .6 | 0), x1 = Math.min(w - 1, cx + al * .6 | 0), y0 = Math.max(0, cy - al * .2 | 0), y1 = Math.min(h - 1, cy + al * .2 | 0), claros = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Rc[y * w + x]) claros.push(Lo[y * w + x]); if (claros.length < 40) continue;
    const corte = mediana(claros, 0) - 1.1; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; if (P[i] > .4 && P[i] < .97 && Lo[i] < corte) { mas[i] = 1; toca = true; } } }
  return toca ? caja(mas, w, h, 1).map((v, i) => Math.max(mas[i], Math.min(1, v * 1.5))) : null;
}

// La sombra que el sol echa en el suelo no puede seguir ahí de noche. Se busca desde los pies: suelo del mismo material, bastante más oscuro que el de al lado y pegado a la persona.
// Devuelve cuánta luz le falta (por color), dónde está su contorno (ahí se iguala punto a punto, para que no quede línea) y la claridad del suelo sin sombra
function sombraSol(o, Lo, P, junto, w, h, extender) {
  const n = w * h, lib = Float32Array.from(caja(P, w, h, 1), (v, i) => v < .03 && P[i] < .02 && !(junto && junto[i] > .05) ? 1 : 0), cerca = caja(P, w, h, 5), co = o.map(c => c.map(v => Math.log2(v + E))), o1 = o.map(c => caja(c, w, h, 1)), de = (i, a, b) => Math.log2((o1[a][i] + .006) / (o1[b][i] + .006));
  let ya = h, yb = 0, xa = w, xb = 0; for (let i = 0; i < n; i++) if (P[i] > .9) { const y = i / w | 0, x = i % w; if (y < ya) ya = y; if (y > yb) yb = y; if (x < xa) xa = x; if (x > xb) xb = x; } const al = yb - ya; if (al < h * .12) return null;
  const y0 = yb - al * .42 | 0, aire = al * .8, zona = Float32Array.from(lib, (v, i) => { const x = i % w; return v && (i / w | 0) > y0 && x > xa - aire && x < xb + aire ? 1 : 0; }), m = []; for (let i = 0; i < n; i += 2) if (zona[i]) m.push(Lo[i]); if (m.length < n * .02) return null;
  // El suelo al sol: el color y la claridad que más se repiten arriba
  const L1 = caja(Lo, w, h, 1), alto = mediana(m, 0, .72), a = [], b = []; for (let i = 0; i < n; i += 2) if (zona[i] && Math.abs(Lo[i] - alto) < .35) { a.push(de(i, 0, 1)); b.push(de(i, 2, 1)); } const rg = mediana(a, 0), bg = mediana(b, 0); if (alto < -3.4) return null;
  const sol = Float32Array.from(zona, (v, i) => v && Math.abs(L1[i] - alto) < .6 && Math.abs(de(i, 0, 1) - rg) < .22 && Math.abs(de(i, 2, 1) - bg) < .3 ? 1 : 0), T = extender(Lo, sol, 4, [4, 12, 36, 110, 260]);
  let S, fila, azul = -9; for (let vez = 0; vez < 2; vez++) { // la segunda vez ya se sabe cuánto azul tiene la sombra: una bota marrón no es sombra
    const osc = Float32Array.from(zona, (v, i) => { const d = T[i] - L1[i], u = de(i, 0, 1) - rg, z = de(i, 2, 1) - bg; return v && d > .6 && d < 4.2 && u > -.75 && u < .9 && z > Math.max(-.2, azul - .16) && z < 1.2 ? 1 : 0; }), den = caja(osc, w, h, 1); S = new Float32Array(n); fila = [];
    for (let i = 0; i < n; i++) if (den[i] > .6 && zona[i] && cerca[i] > .03 && (i / w | 0) > yb - al * .22) { S[i] = 1; fila.push(i); }
    for (let k = 0; k < fila.length; k++) { const i = fila[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !S[j] && zona[j] && den[j] > .5) { S[j] = 1; fila.push(j); } }
    if (fila.length < n * .0015) return null; let toda = 0; for (let i = 0; i < n; i++) if (zona[i] && den[i] > .6) toda++; if (vez && fila.length < toda * .7) return null; /* o se quita entera o no se toca */ azul = mediana(fila.filter((_, k) => k % 3 === 0).map(i => de(i, 2, 1) - bg), 0);
  }
  let zt = 0; for (const v of zona) zt += v; if (fila.length > zt * .55) return null;
  const hondo = fila.filter((_, k) => k % 3 === 0).map(i => T[i] - L1[i]); if (mediana(hondo, 0) < .85) return null;
  const lleno = caja(S, w, h, 2).map((v, i) => v > .5 && lib[i] ? 1 : S[i]), den2 = caja(lleno, w, h, 2), den3 = caja(lib, w, h, 2), nuc = Float32Array.from(lleno, (v, i) => v && den2[i] > .97 * den3[i] ? 1 : 0), quien = fila.length && nuc.some(v => v) ? nuc : lleno;
  const M = extender(lleno, lib, 1, [1, 3, 8]).map(v => sube(.3, .7, v)), falta = co.map(c => { const t = extender(c, sol, 4, [4, 12, 36, 110, 260]), u = extender(c, quien, 5, [5, 14, 40]); return t.map((v, i) => Math.max(0, Math.min(4, v - u[i]))); });
  const ds = caja(sol, w, h, 4), orla = caja(M, w, h, 2).map((v, i) => sube(.02, .22, v) * sube(.985, .8, v) * sube(.03, .15, ds[i])); const cuanto = (j, i) => (falta[j][i] - (.21 * falta[0][i] + .72 * falta[1][i] + .07 * falta[2][i])) / Math.max(.4, .21 * falta[0][i] + .72 * falta[1][i] + .07 * falta[2][i]), tinte = [0, 1, 2].map(j => mediana(fila.filter((_, k) => k % 5 === 0).map(i => cuanto(j, i)), 0)); for (let i = 0; i < n; i++) M[i] *= sube(-.2, .5, T[i] - Lo[i]); return { M, falta, orla: caja(orla, w, h, 1), T, medio: extender(Float32Array.from(Lo, v => 2 ** v), sol, 4, [4, 12, 36, 110, 260]).map(v => Math.log2(v)), tinte }; // el contorno, solo donde al otro lado hay suelo al sol
}

export function escena(O, P, prof, w, h, cs = []) {
  const n = w * h, o = [0, 1, 2].map(c => Float32Array.from({ length: n }, (_, i) => LIN[O[i * 4 + c]])), Lo = Float32Array.from({ length: n }, (_, i) => Math.log2(E + Y(o[0][i], o[1][i], o[2][i]))), Z = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.min(prof.W - 1.001, Math.max(0, (x + .5) * prof.W / w - .5)), v = Math.min(prof.H - 1.001, Math.max(0, (y + .5) * prof.H / h - .5)), a = u | 0, b = v | 0, s = u - a, t = v - b, j = b * prof.W + a, z = prof.z;
    Z[y * w + x] = (z[j] * (1 - s) + z[j + 1] * s) * (1 - t) + (z[j + prof.W] * (1 - s) + z[j + prof.W + 1] * s) * t; }
  let tapa = remendar(P, Z, cs, w, h, o, Lo), zona = zonaCielo(o, Lo, P, w, h, Z);
  const gf = zona && cs.length && gafas(P, zona.Rc, Lo, cs, w, h); if (gf) { tapa ??= new Uint8Array(n); for (let i = 0; i < n; i++) if (gf[i] > P[i]) { P[i] = gf[i]; tapa[i] = Math.max(tapa[i], gf[i] * 255); } zona = zonaCielo(o, Lo, P, w, h, Z); }
  const extender = prolongador(w, h), ancha = caja(P, w, h, 5), junto = zona && caja(zona.Rc, w, h, 1);
  const Pp = Float32Array.from(P, v => v > .95 ? 1 : 0), Pf = Float32Array.from(ancha, (v, i) => v < .015 && !(junto && junto[i] > .12) ? 1 : 0), dentro = caja(P, w, h, 3).map(v => v > .97 ? 1 : 0);
  const zp = []; for (let i = 0; i < n; i += 5) if (dentro[i]) zp.push(Z[i]); const hay = zp.length > n * .001, Zp = mediana(zp, .7);
  // Hacia dónde mira cada superficie (x: derecha, y: abajo). La escala sale de la propia persona
  const zs = caja(caja(Z, w, h, 4), w, h, 4), nx = new Float32Array(n), ny = new Float32Array(n), g = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; nx[i] = zs[i - 1] - zs[i + 1]; ny[i] = zs[i - w] - zs[i + w]; if (dentro[i] || (!hay && Z[i] > .1)) g.push(Math.hypot(nx[i], ny[i])); }
  const k = 1 / Math.max(.004, mediana(g, .01, .8)); for (let i = 0; i < n; i++) { const a = nx[i] * k, b = ny[i] * k, l = Math.hypot(a, b, 1); nx[i] = a / l; ny[i] = b / l; }
  // De qué lado venía ya la luz: la nueva entra por el mismo, para que las sombras cuadren
  let sx = 0, sy = 0, m = 0; for (let i = 0; i < n; i++) if (dentro[i]) { sx += nx[i]; sy += Lo[i]; m++; } sx /= m || 1; sy /= m || 1;
  let cov = 0; for (let i = 0; i < n; i++) if (dentro[i]) cov += (nx[i] - sx) * (Lo[i] - sy);
  // ¿Hay algo cerca detrás de la persona donde pueda caer una sombra? (0 no, 1 una pared pegada)
  let ya = h, yb = 0; for (let i = 0; i < n; i += 3) if (dentro[i]) { const y = i / w | 0; if (y < ya) ya = y; if (y > yb) yb = y; }
  const orla = caja(P, w, h, 9), medio = ya + (yb - ya) * .45; let sz = 0, sn = 0; for (let i = 0; i < n && i < medio * w; i++) if (P[i] < .02 && orla[i] > .05) { sz += sube(.45, .85, Z[i] / Zp); sn++; }
  const lisas = [8, 11, 14].map(r => sinFinos(Z, w, h, r)), fondo = caja(caja(Float32Array.from(Z, (_, i) => (lisas[0][i] + lisas[1][i] + lisas[2][i]) / 3), w, h, 3), w, h, 3);
  const lejosP = caja(P, w, h, 10), Pz = Float32Array.from(Pf, (v, i) => v && lejosP[i] < .004 ? 1 : 0); // junto a la persona el modelo mezcla su distancia con la del fondo
  const R = [7, 18, 50, 140], per = { x: extender(nx, dentro, 7, R), y: extender(ny, dentro, 7, R), l: extender(Lo, Pp, 2, [2, 8, 30]) }, fon = { x: extender(nx, Pf, 7, R), y: extender(ny, Pf, 7, R), z: extender(fondo, Pz, 1, [1, 6, 24, 90]), l: extender(Lo, Pf, 2, [2, 8, 30]) };
  const sombra = zona ? sombraSol(o, Lo, P, junto, w, h, extender) : null; if (sombra) fon.l = fon.l.map((v, i) => mezcla(v, sombra.T[i], sombra.M[i]));
  let fijasY = 0; if (zona) for (let i = n - 1; i >= 0; i--) if (zona.Rc[i] && Z[i] < .06) { fijasY = i / w | 0; break; }
  { const f = extender(Z, Float32Array.from(Pf, (v, i) => v && lejosP[i] < .02 ? 1 : 0), 1, [1, 3, 8, 24, 90]); fon.zf = f.map((v, i) => Math.max(v, fon.z[i]));
    if (zona) { const cl = [[], [], []]; for (let i = 0; i < n; i += 5) if (zona.Rc[i]) { cl[0].push(Lo[i]); cl[1].push(Math.log2((o[0][i] + .01) / (o[1][i] + .01))); cl[2].push(Math.log2((o[2][i] + .01) / (o[1][i] + .01))); } const [a, b, c] = cl.map(v => mediana(v, 0)), m1 = caja(Lo, w, h, 8), m2 = caja(Lo.map(v => v * v), w, h, 8); // el cielo que se ve por una rejilla o un ventilador sigue siendo cielo
      const ve = caja(Float32Array.from(Lo, (v, i) => sube(-1.6, -.6, v - a) * sube(.7, .3, Math.hypot(Math.log2((o[0][i] + .01) / (o[1][i] + .01)) - b, Math.log2((o[2][i] + .01) / (o[1][i] + .01)) - c)) * sube(.2, .5, Math.sqrt(Math.max(0, m2[i] - m1[i] * m1[i])))), w, h, 1); for (let i = 0; i < n; i++) if ((i / w | 0) < fijasY) fon.zf[i] *= 1 - ve[i]; } } // con lo fino (una barandilla, una silla): al flash le importa mucho si está al lado o al fondo
  per.z = extender(Z, dentro, 4, [4, 12, 40, 140]);
  let foco = null; for (const f of cs) if (!foco || f.fw > foco.fw) foco = f;
  const Zs = foco ? mediana(foco.P.slice(0, 468).map(([x, y]) => Z[Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))]), Zp) : Zp; // la distancia de la cara principal
  // A cuántos metros está la persona: una cara mide unos 15 cm de ancho. Y dentro de casa, lo más lejano es una pared unos pasos más allá, no el infinito
  const metros = foco ? Math.max(.35, Math.min(6, .15 * .72 * Math.max(w, h) / foco.fw)) : 2, parte = Math.max(.13, Math.min(.42, metros / (metros + 3.5))), pared = zona ? .02 : Zs * parte / (1 - parte) + .02;
  // Con qué inclinación llega a cada superficie una luz puesta en la cámara: de frente a una pared, de refilón al suelo o a una pared de lado
  { const F = .72 * Math.max(w, h), b = pared, S = caja(caja(fon.z, w, h, 5), w, h, 5), co = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, x0 = Math.max(0, x - 3), x1 = Math.min(w - 1, x + 3), y0 = Math.max(0, y - 3), y1 = Math.min(h - 1, y + 3), A = (S[y * w + x1] - S[y * w + x0]) / (x1 - x0) * F, B = (S[y1 * w + x] - S[y0 * w + x]) / (y1 - y0) * F, X = (x - w / 2) / F, Y = (y - h / 2) / F, z = S[i] + b; co[i] = Math.log2(Math.max(.16, z / Math.hypot(A, B, z - A * X - B * Y) / Math.hypot(X, Y, 1))); }
    fon.refilon = caja(caja(co, w, h, 9), w, h, 9); }
  const cara = relieve(cs, w, h); if (cara) for (let i = 0; i < n; i++) if (cara.peso[i]) { per.x[i] = mezcla(per.x[i], cara.x[i], cara.peso[i]); per.y[i] = mezcla(per.y[i], cara.y[i], cara.peso[i]); }
  // Cuánto de la luz de antes venía de un lado: se podrá quitar para que mande la nueva. Se compara cada fila consigo misma: así el pelo o el pantalón no cuentan
  let vv = 0, vl = 0; for (let y = 0; y < h; y += 2) { let a = 0, b = 0, c = 0; for (let i = y * w; i < y * w + w; i++) if (dentro[i]) { a += per.x[i]; b += per.l[i]; c++; } if (c < 6) continue; a /= c; b /= c; for (let i = y * w; i < y * w + w; i++) if (dentro[i]) { vv += (per.x[i] - a) ** 2; vl += (per.x[i] - a) * (per.l[i] - b); } }
  const deLado = Math.max(-1.6, Math.min(1.6, vl / (vv + n * .0004)));
  // La piel: color y claridad en la cara; con eso, qué partes de la persona son piel y cuáles están en sombra
  const piel = new Float32Array(n), falta = new Float32Array(n); let tez = null, palido = null;
  if (foco) {
    const a = [], b = [], c = [], X = foco.P.slice(0, 468).map(q => q[0]), Y = foco.P.slice(0, 468).map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), u0 = (x0 + x1) / 2, v0 = (y0 + y1) / 2, ua = (x1 - x0) * .36, va = (y1 - y0) * .36;
    for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) { const i = y * w + x; if (P[i] < .9 || ((x - u0) / ua) ** 2 + ((y - v0) / va) ** 2 > 1) continue; a.push(Math.log2((o[0][i] + .004) / (o[1][i] + .004))); b.push(Math.log2((o[2][i] + .004) / (o[1][i] + .004))); c.push(per.l[i]); }
    if (a.length > 12) { tez = { rg: mediana(a, .8), bg: mediana(b, -.6), l: mediana(c, -2, .72) }; const pr = new Float32Array(n), pb = new Float32Array(n);
      for (let i = 0; i < n; i++) if (P[i] > .4) { const u = Math.log2((o[0][i] + .004) / (o[1][i] + .004)) - tez.rg, v = Math.log2((o[2][i] + .004) / (o[1][i] + .004)) - tez.bg; piel[i] = Math.exp(-(u * u + v * v * .6) / .16) * sube(-3.6, -2.2, Lo[i] - tez.l); const q = (cara?.peso[i] ?? 0) * sube(-.4, .5, Lo[i] - tez.l) * sube(-2.2, -1, Lo[i]); pr[i] = q * Math.max(0, Math.min(.7, -u)); pb[i] = q * Math.max(0, Math.min(.9, v)); }
      palido = [caja(caja(pr, w, h, 1), w, h, 1), caja(caja(pb, w, h, 1), w, h, 1)]; // piel tan iluminada que perdió su color: al oscurecerla hay que devolvérselo
      const lisa = caja(caja(piel, w, h, 2), w, h, 2); for (let i = 0; i < n; i++) { piel[i] = lisa[i]; falta[i] = lisa[i] * Math.max(0, Math.min(2, tez.l - per.l[i])); } } }
  for (const { P: Q } of cs) for (const [d, c] of [[33, 133], [263, 362]]) { // los ojos no son piel: sin brillo encima, para no aclarar el iris
    const u = (Q[d][0] + Q[c][0]) / 2, v = (Q[d][1] + Q[c][1]) / 2, a = Math.hypot(Q[d][0] - Q[c][0], Q[d][1] - Q[c][1]) * .72 + 1, b = a * .62; for (let y = Math.max(0, v - b * 1.4 | 0); y <= Math.min(h - 1, v + b * 1.4); y++) for (let x = Math.max(0, u - a * 1.4 | 0); x <= Math.min(w - 1, u + a * 1.4); x++) piel[y * w + x] *= sube(.85, 1.3, Math.hypot((x - u) / a, (y - v) / b)); }
  if (junto) for (let i = 0; i < n; i++) fon.z[i] = mezcla(fon.z[i], Z[i], junto[i]); // un cable o una rama contra el cielo están a su distancia, no a la de la casa de al lado
  const cal = []; for (let i = 0; i < n; i += 9) if (!(junto && junto[i] > .1)) cal.push(Math.log2((o[0][i] + .01) / (o[2][i] + .01))); const calor = mediana(cal, .3); // cuánto tira ya la foto a naranja
  // Brillo de la piel: volúmenes que ya tiene la cara (frente, nariz, pómulos); nunca se inventan
  const ancho = extender(Lo, Pp, 12), br = Float32Array.from(per.l, (f, i) => Math.max(0, Math.min(.8, f - ancho[i])) * Math.max(0, Math.min(1, -.3 - f)));
  const lp = []; for (let i = 0; i < n; i += 7) if (Pp[i]) lp.push(per.l[i]); const claro = mediana(lp, -1.4, .9); // la parte clara de la persona: la piel o la ropa blanca
  let ml = 0, mp = 0; for (let i = 0; i < n; i++) if (Pp[i]) { ml += Lo[i]; mp++; }
  const fijas = { ...bordes(o, P, w, h), w, h, ml: mp ? ml / mp : -2, hayCielo: 0, pared: sn ? sz / sn : 0, lado: cov < 0 ? -1 : 1, azul: false, horizonte: 1 };
  if (zona) { // cuánto cielo hay en cada punto y de qué color era, para cambiarlo entre ramas y pelo
    const { Rc, So } = zona, vecino = suave(Rc, w, h, 9), e4 = caja(Rc, w, h, 4), p7 = caja(P, w, h, 7), otro = Float32Array.from(e4, (v, i) => P[i] > .5 ? (p7[i] > .96 ? 1 : 0) : v < .02 && P[i] < .02 ? 1 : 0), blando = junto, f = o.map(c => extender(c, otro, 3, [3, 7, 15, 40]));
    const so = fijas.so = new Float32Array(n * 4), fo = fijas.fo = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { so[i * 4 + c] = So[c][i]; fo[i * 4 + c] = f[c][i]; } so[i * 4 + 3] = sube(0, 1, vecino[i] * 14); fo[i * 4 + 3] = blando[i]; }
    { // cuánta nube hay por ahí, medido en cielo abierto, lejos del pelo: un hueco entre nubes se parece a un pelo suelto y no lo es
      const orden = (z, f, r) => { for (const [p, m, q] of [[1, w, h], [w, h, w]]) { const t = new Float32Array(n); for (let k = 0; k < q; k++) for (let j = 0; j < m; j++) { let u = z[k * (p === 1 ? w : 1) + j * p]; for (let e = Math.max(0, j - r); e <= Math.min(m - 1, j + r); e++) u = f(u, z[k * (p === 1 ? w : 1) + e * p]); t[k * (p === 1 ? w : 1) + j * p] = u; } z = t; } return z; };
      const L = orden(orden(orden(orden(Lo, Math.max, 3), Math.min, 3), Math.min, 3), Math.max, 3), V = Float32Array.from(caja(Rc, w, h, 2), (v, i) => v > .98 && lejosP[i] < .02 ? 1 : 0), t = L.map((v, i) => V[i] * v), N = caja(V, w, h, 8), a = caja(t, w, h, 8), b = caja(t.map((v, i) => v * L[i]), w, h, 8), d = extender(Float32Array.from(N, (v, i) => v > .1 ? Math.sqrt(Math.max(0, b[i] / v - (a[i] / v) ** 2)) : 0), V, 6, [6, 20, 60, 160]); // sin las líneas oscuras finas ni los brillos sueltos del pelo
      const D = suave(d, w, h, 18); for (let i = 0; i < n; i++) fijas.B[i * 4 + 3] = Math.max(d[i], 1.5 * D[i]); }
    const az = []; for (let i = 0; i < n; i += 5) if (Rc[i]) az.push(zona.ce.ro[i]); fijas.azul = mediana(az, 0) > .4; // un cielo nublado también tira algo a azul
    let y1 = 8; for (let i = n - 1; i >= 0; i--) if (Rc[i] && Z[i] < .06) { y1 = Math.max(8, i / w | 0); break; } fijas.hayCielo = 1; fijas.horizonte = y1 / h;
  }
  // Lámparas y luces encendidas: de noche siguen encendidas. Solo dentro de casa o en fotos oscuras; a pleno día serían paredes blancas
  const grupo = Lo.filter((_, i) => i % 7 === 0), tenue = mediana(Array.from(grupo), -3), propia = new Float32Array(n); if (!zona || tenue < -4) { const l1 = caja(Lo, w, h, 45), l2 = caja(Lo, w, h, 6), grande = caja(Float32Array.from(Lo, (v, i) => v > -1 && P[i] < .1 ? 1 : 0), w, h, 22); for (let i = 0; i < n; i++) { const t = Math.max(o[0][i], o[1][i], o[2][i]); propia[i] = (1 - Math.min(1, P[i] * 4)) * Math.max(sube(.8, .97, t) * sube(1.6, 2.6, Lo[i] - l1[i]), sube(.35, .8, t) * sube(1.5, 2.6, Lo[i] - l2[i])) * sube(-1.6, -2.6, tenue) * (1 - sube(.28, .5, grande[i])) * (1 - sube(.1, .4, Math.log2((o[2][i] + .01) / (o[0][i] + .01)))); } } // lo grande o azulado es una ventana: de noche se apaga
  if (tapa) fijas.tapa = tapa;
  fijas.ojos = cs.flatMap(({ P }) => [[468, 159, 145, 33, 133], [473, 386, 374, 263, 362]].map(([c, a, b, d, e]) => ({ x: P[c][0] / w, y: P[c][1] / h, r: Math.hypot(P[c + 1][0] - P[c][0], P[c + 1][1] - P[c][1]) / w, abierto: Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]) / (Math.hypot(P[d][0] - P[e][0], P[d][1] - P[e][1]) + 1e-3) }))).filter(q => q.abierto > .2).slice(0, 8);
  { const a = caja(Lo, w, h, 2), b = caja(Lo.map(v => v * v), w, h, 2); per.rizo = extender(a.map((v, i) => sube(.25, .7, Math.sqrt(Math.max(0, b[i] - v * v)))), Pp, 3, [3, 8, 24]); } // rizos y trenzas ya tienen contraste de sobra
  [per.azul, per.rojo] = [2, 0].map(c => extender(Float32Array.from(Lo, (_, i) => Math.log2((o[c][i] + .003) / (o[1][i] + .003))), Pp, 3, [3, 8, 24]));
  per.pelo = new Float32Array(n); for (const { P: Q } of cs) { const al = Math.hypot(Q[10][0] - Q[152][0], Q[10][1] - Q[152][1]) + 1, cx = (Q[10][0] + Q[152][0]) / 2, cy = Q[10][1] * .7 + Q[152][1] * .3; for (let y = Math.max(0, cy - al * 2 | 0); y < Math.min(h, cy + al * 2); y++) for (let x = Math.max(0, cx - al * 2 | 0); x < Math.min(w, cx + al * 2); x++) { const d = Math.hypot(x - cx, y - cy) / al, abajo = sube(.75, 1, (y - cy) / al); per.pelo[y * w + x] = Math.max(per.pelo[y * w + x], sube(1.9, 1.5, d) * (1 - abajo) + sube(1.35, 1, d) * abajo); } }
  const liso = materiales(o, per.l, Pp, w, h), R2 = [1, 3, 8, 24]; per.liso = liso ? extender(liso, Pp, 1, R2) : new Float32Array(n);
  return { w, h, Zp, Zs, dentroCasa: !zona, per, fon, br, claro, calor, cara, piel, falta, tez, palido, pared, deLado, propia, lado: fijas.lado, cielo: junto || null, sombra, fijas };
}

// Separa la ropa, el pelo y la piel por su color y dice qué claridad tendría cada uno con una luz pareja.
// Lo que se aparta de ahí es la luz que había al hacer la foto (el sol de lado, los pliegues en sombra): se podrá quitar.
function materiales(o, l, V, w, h) {
  const n = w * h, m = caja(V, w, h, 2), c = o.map(z => { const t = caja(Float32Array.from(z, (v, i) => V[i] ? v : 0), w, h, 2); return t.map((v, i) => v / Math.max(m[i], .02)); }), K = 7, puntos = [];
  const rasgo = i => [1.7 * Math.log2((c[0][i] + .012) / (c[1][i] + .012)), 1.3 * Math.log2((c[2][i] + .012) / (c[1][i] + .012)), .42 * l[i], .9 * (i / w | 0) / h], dist = (a, b) => { let s = 0; for (let j = 0; j < 4; j++) s += (a[j] - b[j]) ** 2; return s; };
  let hay = 0; for (let i = 0; i < n; i++) hay += V[i]; const paso = Math.max(1, hay / 1800); let t = 0; for (let i = 0; i < n; i++) if (V[i] && (t += 1) >= paso) { t -= paso; puntos.push(rasgo(i)); } if (puntos.length < 60) return null;
  const C = [puntos[puntos.length >> 1]]; while (C.length < K) { let mejor = 0, q = null; for (const z of puntos) { const d = Math.min(...C.map(k => dist(k, z))); if (d > mejor) { mejor = d; q = z; } } if (!q) break; C.push(q); }
  for (let v = 0; v < 8; v++) { const S = C.map(() => [0, 0, 0, 0, 0]); for (const z of puntos) { let a = 0, b = 1e9; C.forEach((k, j) => { const d = dist(k, z); if (d < b) { b = d; a = j; } }); for (let j = 0; j < 4; j++) S[a][j] += z[j]; S[a][4]++; } S.forEach((q, j) => { if (q[4]) C[j] = q.slice(0, 4).map(v => v / q[4]); }); }
  const grupo = C.map(() => []); for (const z of puntos) { let a = 0, b = 1e9; C.forEach((k, j) => { const d = dist(k, z); if (d < b) { b = d; a = j; } }); grupo[a].push(z[2] / .42); } const nivel = grupo.map(g => { g.sort((a, b) => a - b); return g.length ? g[g.length * .6 | 0] : 0; });
  const base = new Float32Array(n); for (let i = 0; i < n; i++) if (m[i] > .02) { const z = rasgo(i); let a = 0, b = 0; for (let j = 0; j < C.length; j++) { if (!grupo[j].length) continue; const q = Math.exp(-dist(C[j], z) / .09) + 1e-9; a += q * nivel[j]; b += q; } base[i] = a / b - l[i]; }
  const D = caja(base.map((v, i) => V[i] ? v : 0), w, h, 2); return D.map((v, i) => m[i] > .02 ? v / m[i] : 0);
}

// q: la receta (luces.js). espejo: la luz entra por el otro lado
export function iluminar(e, q, espejo = false) {
  const frena = Math.max(.35, 1 - .55 * Math.max(0, e.calor - .55)), tinte = (rg, bg) => tono(rg > bg ? rg * frena : rg, rg > bg ? bg * frena : bg); // si la foto ya es cálida, menos naranja
  const { w, h, Zp } = e, n = w * h, per = new Float32Array(n * 4), fon = new Float32Array(n * 4), lado = e.lado * (espejo ? -1 : 1), kp = tinte(q.per[1], q.per[2]), kc = tinte(q.cerca[1], q.cerca[2]), kl = tinte(q.lejos[1], q.lejos[2]);
  const b = e.dentroCasa ? .5 * e.Zs + .02 : .02; // dentro de casa, lo más lejano es una pared a dos o tres pasos, no el infinito
  const limpia = e.deLado * (q.limpia ?? (espejo ? .75 : .25)), junta = (x, y) => Math.log2(2 ** x + 2 ** y), frena2 = (d, techo) => d > techo ? Math.min(d, techo + .4 * (1 - Math.exp(-(d - techo) / .4))) : d; // los blancos conservan el tejido
  if (q.flash) return flash(e, q, { per, fon, b: e.pared, limpia, junta, frena2, espejo });
  const abre = t => Math.max(0, Math.min(1, (t + .35) / 1.35)), suaveC = t => (t + Math.sqrt(t * t + .006)) / 2, focos = [[q.luz, q.dir], [q.luz2, q.dir2]].filter(f => f[0]).map(([l, [x, y, z]]) => { const d = Math.hypot(x, y, z), centro = abre(z / d); return { f: l[0], k: tinte(l[1], l[2]), x: x * lado / d, y: y / d, z: z / d, centro, corte: centro * .55 }; }), parte = q.mezcla ?? .7;
  const punto = (sal, i, x, y, g, k, cuanto, techo, piel = 0, palido) => { // suma los focos a la luz general
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); let d = g; const c = [k[0], k[1], k[2]];
    for (const F of focos) { const a = abre(x * F.x + y * F.y + z * F.z), s = parte * cuanto * Math.min(1, suaveC(a - F.corte) / (1 - F.corte)); d += F.f * (a - F.centro) * cuanto; for (let j = 0; j < 3; j++) c[j] = mezcla(c[j], F.k[j], s); if (piel) { const t = piel * Math.max(0, F.centro - a) * F.f; c[0] += .16 * t; c[2] -= .05 * t; } } // la luz se cuela bajo la piel: la sombra tira a rojo, no a gris
    d = frena2(d, techo); if (palido) { const t = Math.min(1, Math.max(0, -d / 1.2)) * .8; c[0] += t * palido[0][i]; c[2] -= t * palido[1][i]; } for (let j = 0; j < 3; j++) sal[i * 4 + j] = d + c[j];
  };
  const mide = e.tez ? mezcla(e.claro, e.tez.l + .3, .5) : e.claro, ex = q.expone == null ? 0 : Math.max(-1.3, Math.min(1, q.expone - mide)); // la cámara ajusta sola: ni caras quemadas ni a oscuras
  for (let i = 0, k = [0, 0, 0]; i < n; i++) {
    punto(per, i, e.per.x[i], e.per.y[i], q.per[0] + ex - limpia * e.per.x[i], kp, 1, -.65 - e.per.l[i], e.piel[i], e.palido); per[i * 4 + 3] = e.br[i];
    const z = e.fon.z[i], t = sube(0, Zp * .9, z), g = q.cae ? junta(Math.min(q.cerca[0], q.cerca[0] + q.cae * Math.log2((z + b) / (Zp + b))), q.lejos[0]) : mezcla(q.lejos[0], q.cerca[0], t); // cae: la luz está junto a la persona y se pierde con la distancia
    for (let j = 0; j < 3; j++) k[j] = mezcla(kl[j], kc[j], t); punto(fon, i, e.fon.x[i], e.fon.y[i], g + ex, k, (q.lejosF ?? .6) * (.4 + .6 * t), -.35 - e.fon.l[i]);
    if (q.cae || q.noche) { const p = e.propia[i]; if (p) for (let j = 0; j < 3; j++) fon[i * 4 + j] = mezcla(fon[i * 4 + j], -.5, p); }
  }
  return { per, fon, gira: lado * (q.sol ?? 1) < 0, plano: q.plano ?? 0 };
}

// El flash de un móvil: una luz blanca y pequeña pegada a la cámara, que se SUMA a la que ya había.
// Se pierde con el cuadrado de la distancia, rellena las sombras, brilla en la piel que mira de frente y llega menos a las esquinas.
function flash(e, q, { per, fon, b, limpia, junta, frena2, espejo }) {
  const { w, h, Zs } = e, n = w * h, F = q.flash, casa = e.dentroCasa, amb = casa ? F.casa : F.fuera, ka = tono(amb[1] * (casa ? Math.max(.2, 1 - .6 * Math.max(0, e.calor - .4)) : 1), amb[2] * (casa ? Math.max(.2, 1 - .6 * Math.max(0, e.calor - .4)) : 1));
  const fl = e.tez ? Math.max(-.5, Math.min(1.6, F.piel - e.tez.l, mezcla(F.piel - e.tez.l, F.expone + .15 - e.claro, .6))) * .85 : Math.max(-.7, Math.min(.7, F.expone - e.claro)); // la cámara mide la cara, sin quemar la ropa clara
  // La cámara toma el flash como blanco: la piel vuelve a su color de verdad, sin el naranja de la bombilla ni el azul de la sombra
  const vira = e.tez ? [Math.max(.72, Math.min(1.08, e.tez.rg)) - e.tez.rg, Math.max(-.62, Math.min(-.36, e.tez.bg)) - e.tez.bg] : [-.4 * Math.max(0, Math.min(.7, e.calor - .8)), .5 * Math.max(0, Math.min(.7, e.calor - .8))], kf = tono(.5 * vira[0] + F.tono[0], .5 * vira[1] + F.tono[1]);
  const suma = (sal, i, f, a, techo, l) => { const t = junta(f, a), p = 2 ** (f - t), d = frena2(t, techo - l) - t; for (let j = 0; j < 3; j++) sal[i * 4 + j] = Math.log2(p * 2 ** kf[j] + (1 - p) * 2 ** ka[j]) + t + d; };
  const claraP = e.tez ? mezcla(.4, 1, sube(-3.6, -1.8, e.tez.l + fl)) : 1, loc = new Float32Array(n * 4), sombraAzul = e.tez ? sube(-.45, -.1, e.tez.bg) : 0; // lo oscuro (pelo, ropa negra) devolvía el azul del cielo
  let cy = 0, cn = 0; if (e.cara) for (let i = 0; i < n; i += 5) { cy += e.cara.peso[i] * (i / w | 0) / h; cn += e.cara.peso[i]; } cy = cn > 1 ? cy / cn : .3; const caida = F.caida[casa ? 0 : 1], tope = casa ? -.8 : -1.5; // el móvil apunta a la cara: a las piernas y al suelo les llega mucho menos
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const u = (x / w - .5) * 2, v = (y / h - .5) * 2, bajo = -caida * sube(cy + .08, cy + .8, y / h), r2 = (u * u * w * w + v * v * h * h) / (w * w + h * h), esq = -F.esquinas * r2;
    { const X = e.per.x[i], Y = e.per.y[i], nz = Math.sqrt(Math.max(.02, 1 - X * X - Y * Y)), d = Math.max(-2.2, Math.min(.35, 2 * Math.log2((e.per.z[i] + b + .05) / (Zs + b + .05)))), c = e.cara?.peso[i] ?? 0;
      const s = Math.max(e.piel[i], Math.min(1, c * 1.4)), o = (1 - s) * sube(-4.2, -6.4, e.per.l[i] + e.per.liso[i]), t = Math.max(-2.8, Math.min(1.7, e.per.liso[i])), a = t * (t > 0 ? mezcla(F.aplana[0], F.aplana[1], s) : mezcla(F.aplana[0] + .15 * sube(-.6, -1.8, t), .12, s)) + F.pelo * o; // en la piel solo se levantan sombras: un brillo apagado sería una mancha gris // fuera la luz de antes: con la luz pegada a la cámara no hay lado de sol ni pliegues en sombra
      suma(per, i, fl + d + bajo + esq * .85 + F.canto * (1 - .6 * o) * Math.log2(.18 + .82 * nz) + a, amb[0] + fl * .3, F.techo - .4 * (1 - s), e.per.l[i] + a); per[i * 4] += (.4 * vira[0] - F.palida[0]) * s; per[i * 4 + 2] += (.4 * vira[1] + F.palida[1]) * s - sombraAzul * o * e.per.pelo[i] * Math.max(0, e.per.azul[i] + .1 + kf[2] - kf[1]); per[i * 4] += sombraAzul * o * e.per.pelo[i] * Math.max(0, Math.min(.6, .24 - e.per.rojo[i] - kf[0] + kf[1])); loc[i * 4 + 2] = F.mechas * o * (1 - e.per.rizo[i]); loc[i * 4 + 3] = e.per.l[i]; // el flash saca brillo a cada mechón
      if (e.palido) { per[i * 4] += .45 * e.palido[0][i]; per[i * 4 + 2] -= .45 * e.palido[1][i]; }
      const t2 = 1 / (nz * nz) - 1; per[i * 4 + 3] = c ? c * Math.min(1, e.piel[i] * 1.3) * (.62 * Math.exp(-t2 / .055) + .38 * Math.exp(-t2 / .22)) * 2 ** Math.min(.3, d) * F.brilla * claraP : 0; }
    { const z = e.fon.zf[i], d = Math.min(.5, 2 * Math.log2((z + b) / (Zs + b)));
      suma(fon, i, fl + Math.min(.15, d + F.refilon * e.fon.refilon[i]) + esq + bajo * 1.25, amb[0] + fl * .3, tope + bajo, e.fon.l[i]); const p = e.propia[i]; if (p) for (let j = 0; j < 3; j++) fon[i * 4 + j] = mezcla(fon[i * 4 + j], -.4, p);
      fon[i * 4 + 3] = Math.max(0, Math.min(1, 1 - (z + b) / (Zs + b))); } // lo separado que está de la persona: cuánto se desplaza la sombra
  }
  if (e.sombra) { const { M, falta, orla, medio } = e.sombra; for (let i = 0; i < n; i++) { const k = .88 * orla[i]; for (let j = 0; j < 3; j++) fon[i * 4 + j] += (1 - k) * M[i] * falta[j][i]; loc[i * 4] = -k; loc[i * 4 + 1] = medio[i] + .16; } }
  return { per, fon, loc, tinS: e.sombra?.tinte, gira: false, plano: 0, sombraA: 2 ** (amb[0] - fl * .7), espejo };
}
