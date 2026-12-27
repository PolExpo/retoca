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

export function escena(O, P, prof, w, h) {
  const n = w * h, o = [0, 1, 2].map(c => Float32Array.from({ length: n }, (_, i) => LIN[O[i * 4 + c]])), Lo = Float32Array.from({ length: n }, (_, i) => Math.log2(E + Y(o[0][i], o[1][i], o[2][i]))), Z = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.min(prof.W - 1.001, Math.max(0, (x + .5) * prof.W / w - .5)), v = Math.min(prof.H - 1.001, Math.max(0, (y + .5) * prof.H / h - .5)), a = u | 0, b = v | 0, s = u - a, t = v - b, j = b * prof.W + a, z = prof.z;
    Z[y * w + x] = (z[j] * (1 - s) + z[j + 1] * s) * (1 - t) + (z[j + prof.W] * (1 - s) + z[j + prof.W + 1] * s) * t; }
  const zona = zonaCielo(o, Lo, P, w, h, Z), extender = prolongador(w, h), ancha = caja(P, w, h, 5), junto = zona && caja(zona.Rc, w, h, 1);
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
    const az = []; for (let i = 0; i < n; i += 5) if (Rc[i]) az.push(zona.ce.ro[i]); fijas.azul = mediana(az, 0) > .4; // un cielo nublado también tira algo a azul
    let y1 = 8; for (let i = n - 1; i >= 0; i--) if (Rc[i] && Z[i] < .06) { y1 = Math.max(8, i / w | 0); break; } fijas.hayCielo = 1; fijas.horizonte = y1 / h;
  }
  return { w, h, Zp, per, fon, br, claro, calor, lado: fijas.lado, fijas };
}

// q: la receta (luces.js). espejo: la luz entra por el otro lado
export function iluminar(e, q, espejo = false) {
  const frena = Math.max(.35, 1 - .55 * Math.max(0, e.calor - .55)), tinte = (rg, bg) => tono(rg > bg ? rg * frena : rg, rg > bg ? bg * frena : bg); // si la foto ya es cálida, menos naranja
  const { w, h, Zp } = e, n = w * h, per = new Float32Array(n * 4), fon = new Float32Array(n * 4), lado = e.lado * (espejo ? -1 : 1), kp = tinte(q.per[1], q.per[2]), kc = tinte(q.cerca[1], q.cerca[2]), kl = tinte(q.lejos[1], q.lejos[2]);
  const abre = t => Math.max(0, Math.min(1, (t + .35) / 1.35)), focos = [[q.luz, q.dir], [q.luz2, q.dir2]].filter(f => f[0]).map(([l, [x, y, z]]) => { const d = Math.hypot(x, y, z), centro = abre(z / d); return { f: l[0], k: tinte(l[1], l[2]), x: x * lado / d, y: y / d, z: z / d, centro, corte: centro * .55 }; }), parte = q.mezcla ?? .7;
  const punto = (sal, i, x, y, g, k, cuanto, techo) => { // suma los focos a la luz general
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); let d = g; const c = [k[0], k[1], k[2]];
    for (const F of focos) { const a = abre(x * F.x + y * F.y + z * F.z), s = parte * cuanto * Math.max(0, a - F.corte) / (1 - F.corte); d += F.f * (a - F.centro) * cuanto; for (let j = 0; j < 3; j++) c[j] = mezcla(c[j], F.k[j], s); }
    if (d > techo) d = Math.min(d, techo + .4 * (1 - Math.exp(-(d - techo) / .4))); // los blancos conservan el tejido
    for (let j = 0; j < 3; j++) sal[i * 4 + j] = d + c[j];
  };
  const ex = q.expone == null ? 0 : Math.max(-1.3, Math.min(.7, q.expone - e.claro)); // la cámara ajusta sola: ni caras quemadas ni a oscuras
  for (let i = 0, k = [0, 0, 0]; i < n; i++) {
    punto(per, i, e.per.x[i], e.per.y[i], q.per[0] + ex, kp, 1, -.65 - e.per.l[i]); per[i * 4 + 3] = e.br[i];
    const z = e.fon.z[i], t = sube(0, Zp * .9, z), g = q.cae ? Math.max(q.lejos[0], Math.min(q.cerca[0], q.cerca[0] + q.cae * Math.log2((z + .02) / (Zp + .02)))) : mezcla(q.lejos[0], q.cerca[0], t); // cae: la luz está junto a la persona y se pierde con la distancia
    for (let j = 0; j < 3; j++) k[j] = mezcla(kl[j], kc[j], t); punto(fon, i, e.fon.x[i], e.fon.y[i], g + ex, k, (q.lejosF ?? .6) * (.4 + .6 * t), -.35 - e.fon.l[i]);
  }
  return { per, fon, gira: lado * (q.sol ?? 1) < 0, plano: q.plano ?? 0 };
}
