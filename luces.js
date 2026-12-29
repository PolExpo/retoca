// Las luces. Con la clave de la familia, la luz la hace una IA (servidor/) y fundir.js la une con la foto original.
// Sin clave, sin internet o cuando se acaba lo gratis del día, se calcula en el móvil (local.js, lo que sigue): sin límite, aunque más sencilla.
// q: [claridad en diafragmas, hacia rojo, hacia azul] para la persona (per), lo cercano y lo lejano; luz: la que entra por «dir» [derecha, abajo, de frente]
// gris: el cielo nuevo solo si el de la foto es gris; azul: solo si es azul. expone: claridad a la que la cámara deja a la persona. cae: la luz está junto a la persona y se pierde con la distancia. plano: cuánto se ablandan las sombras. El cielo: tex (foto), cielo (degradado: arriba, medio, horizonte) o velo (el mismo cielo, con otro color: arriba y horizonte)
import { pedirIA } from './nube.js';
export const MOMENTOS = [['cielo', 'Cambiar el cielo'], ['dia', 'De día'], ['noche', 'De noche']];
export const LUCES = [
  { id: 'amanecer', g: 'cielo', nombre: 'Amanecer', q: { tex: 'amanecer', per: [-.25, .12, -.05], cerca: [-.5, .1, .05], lejos: [-.15, .25, 0], luz: [.7, .55, -.5], dir: [-.8, -.25, .5], plano: .12 } },
  { id: 'ocaso', g: 'cielo', nombre: 'Atardecer', q: { tex: 'ocaso', per: [-.45, .4, -.5], cerca: [-.85, .35, -.3], lejos: [-.4, .6, -.6], luz: [1.2, 1.0, -1.2], dir: [-.85, -.2, .45], plano: .18 } },
  { id: 'crepusculo', g: 'cielo', nombre: 'Anochecer', q: { tex: 'crepusculo', per: [-1.5, -.3, .35], cerca: [-2.1, -.4, .6], lejos: [-2.2, -.4, .6], luz: [.5, 0, .2], dir: [0, -.8, .6], plano: .25 } },
  { id: 'rojo', g: 'cielo', nombre: 'Cielo rojo', q: { tex: 'rojo', per: [-.75, .4, -.15], cerca: [-1.1, .35, -.05], lejos: [-1, .55, -.1], luz: [.9, .95, -.5], dir: [-.7, -.3, .6], plano: .18 } },
  { id: 'atardecer', g: 'dia', nombre: 'Hora dorada', q: { velo: [[.80, .74, .70], [1.0, .78, .50]], per: [-.35, .5, -.55], cerca: [-.7, .45, -.45], lejos: [-.4, .6, -.65], luz: [1.5, .95, -1.2], dir: [-.9, -.15, .4], plano: .15 } },
  { id: 'sol', g: 'dia', nombre: 'Día de sol', q: { gris: true, cielo: [[38, 102, 186], [92, 156, 218], [186, 212, 232]], velo: [[.86, .95, 1.06], [1, 1, 1]], per: [.1, .02, -.05], cerca: [.05, .02, -.05], lejos: [.05, 0, 0], luz: [1, .25, -.3], dir: [-.6, -.65, .5], lejosF: .3, plano: -.1 } },
  { id: 'bonita', g: 'dia', nombre: 'Luz suave', q: { velo: [[1.05, 1.05, 1.04], [1.05, 1.05, 1.03]], per: [.35, .05, -.06], cerca: [.3, .04, -.04], lejos: [.3, .04, -.04], luz: [.35, .1, -.12], dir: [-.45, -.4, .8], plano: .15 } },
  { id: 'playa', g: 'dia', nombre: 'Playa', q: { gris: true, cielo: [[58, 124, 190], [116, 178, 218], [200, 224, 232]], velo: [[.84, .96, 1.07], [.96, 1, 1.03]], per: [.2, .08, -.08], cerca: [.2, .06, -.06], lejos: [.2, 0, .02], luz: [.8, .25, -.3], dir: [-.5, -.65, .55], luz2: [.4, .3, -.35], dir2: [.2, .85, .5], plano: .08 } },
  { id: 'contraluz', g: 'dia', nombre: 'Contraluz', q: { velo: [[1.02, .97, .9], [1.25, 1.05, .8]], per: [-.45, .15, -.12], cerca: [-.3, .35, -.35], lejos: [.15, .4, -.45], plano: .1 }, luz: { bordeI: [.55, .36, .2], bordeD: [.3, .2, .11] } },
  { id: 'nublado', g: 'dia', nombre: 'Nublado', q: { azul: true, cielo: [[138, 147, 158], [168, 175, 182], [196, 200, 203]], per: [-.25, -.1, .08], cerca: [-.35, -.1, .08], lejos: [-.3, -.12, .12], luz: [.3, -.05, .05], dir: [0, -.8, .6], plano: .3 } },
  { id: 'azul', g: 'noche', nombre: 'Hora azul', q: { tex: 'azul', per: [-1.5, -.45, .5], cerca: [-1.9, -.5, .6], lejos: [-1.9, -.35, .6], luz: [.4, .1, 0], dir: [-.3, -.7, .6], plano: .22 } },
  { id: 'flash', g: 'noche', nombre: 'Noche con flash', q: { cielo: [[8, 9, 16], [12, 12, 20], [32, 26, 27]], limpia: .8, per: [0, 0, 0], cerca: [0, 0, 0], lejos: [0, 0, 0], flash: { casa: [-3.6, .4, -.75], fuera: [-4.3, .1, .05], piel: -1.75, expone: -1.85, techo: -1.4, caida: [.9, 2.1], tono: [-.03, .04], esquinas: 1.3, canto: 1.3, aplana: [.65, .75], palida: [0, .02], pelo: .6, mechas: .45, brilla: 1.25, refilon: .8 } }, luz: { curva: .3, brillo: 0, sombra: [.0065, .003, .85], brilloPiel: [.12, .12, .122], grano: 2.2, duro: 1, movil: { lado: 1600, nr: .3, afil: .3, croma: 1, purpura: 0, jpeg: 80 } } },
  { id: 'farola', g: 'noche', nombre: 'Farola', q: { cielo: [[7, 8, 14], [10, 11, 18], [24, 20, 20]], cae: 1.1, expone: -1.4, per: [-1.4, .55, -.8], cerca: [-1.7, .6, -.8], lejos: [-5, .2, .1], luz: [2.2, .8, -1.3], dir: [-.55, -.8, .3], plano: .12, mezcla: .8 } },
  { id: 'neon', g: 'noche', nombre: 'Neón', q: { cielo: [[6, 7, 16], [9, 10, 24], [20, 14, 38]], cae: 1.3, expone: -1.5, per: [-1.5, .3, .9], cerca: [-2.3, .3, 1.2], lejos: [-5, .2, 1.2], luz: [1.5, 2.4, 1.2], dir: [-.95, -.1, .25], luz2: [1, -1.2, 1.9], dir2: [.95, -.1, .2], mezcla: .95 } },
  { id: 'guirnalda', g: 'noche', nombre: 'Bombillas', q: { cielo: [[8, 14, 34], [15, 24, 52], [38, 38, 60]], cae: .9, per: [-1.0, .7, -1.0], cerca: [-1.5, .7, -1.1], lejos: [-4, .3, -.1], luz: [1, .8, -1.2], dir: [-.4, -.8, .5], plano: .15 } },
  { id: 'velas', g: 'noche', nombre: 'Velas', q: { cielo: [[4, 4, 7], [6, 6, 9], [10, 8, 8]], cae: 1.7, expone: -1.6, per: [-1, 1, -1.45], cerca: [-1.4, .95, -1.6], lejos: [-6, .5, -.6], luz: [2, .75, -1.05], dir: [-.45, .7, .5], plano: .08 } },
  { id: 'luna', g: 'noche', nombre: 'Luna llena', q: { cielo: [[14, 23, 46], [23, 36, 64], [40, 54, 82]], per: [-1.9, -.55, .7], cerca: [-2.2, -.55, .75], lejos: [-2.7, -.55, .85], luz: [1.3, .1, 0], dir: [-.5, -.75, .35], plano: .15 } },
  { id: 'disco', g: 'noche', nombre: 'Discoteca', q: { cielo: [[5, 4, 12], [8, 6, 18], [14, 8, 26]], cae: 1.5, expone: -1.5, per: [-1.5, .4, .9], cerca: [-2.4, .5, 1.2], lejos: [-5.5, .4, 1.2], luz: [1.6, 1.4, 2.4], dir: [-.9, -.35, .25], luz2: [1.5, 2, -1], dir2: [.95, -.2, .2], mezcla: .95 } },
];
// Todavía en pruebas: no salen en la app hasta que queden naturales con todo tipo de fotos (al sacarlas: miniatura en luces/ y en sw.js)
const EN_PRUEBAS = ['contraluz'];
export const ACTIVAS = LUCES.filter(l => !EN_PRUEBAS.includes(l.id));
const NORMAL = { curva: .35, brillo: .25 }, DE_NOCHE = { grano: 1.2, movil: { lado: 2000, nr: .2, afil: .2, croma: .6, purpura: 0, jpeg: 86 } }; // con poca luz ningún móvil hace una foto limpia

const lienzo = (o, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (o) x.drawImage(o, 0, 0, w, h); return c; };
const dato = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
// Con el cielo negro no se distingue el pelo del cielo: mejor avisar que dejar un cerco
export function esNoche(base) {
  const w = 48, h = Math.max(8, Math.round(48 * base.height / base.width)), d = dato(lienzo(base, w, h)), n = w * Math.round(h * .3); let s = 0;
  for (let i = 0; i < n; i++) if (.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2] < 48) s++;
  return s > n * .6;
}

// Lo que hace falta saber de una foto antes de ponerle luces: distancia, cielo y contornos. Una vez por foto
export async function mirar(base, masc, pedir) {
  const e = 640 / Math.max(base.width, base.height), w = Math.round(base.width * e), h = Math.round(base.height * e), mc = lienzo(null, masc.W, masc.H), id = new ImageData(masc.W, masc.H);
  for (let i = 0; i < masc.masc.length; i++) { id.data[i * 4] = masc.masc[i]; id.data[i * 4 + 3] = 255; } mc.getContext('2d').putImageData(id, 0, 0);
  const pd = dato(lienzo(mc, w, h)), P = Float32Array.from({ length: w * h }, (_, i) => pd[i * 4] / 255), bitmap = await createImageBitmap(base);
  const v = await pedir('escena', { O: dato(lienzo(base, w, h)), P, w, h, bitmap }, [bitmap]);
  if (v.tapa) { const c = lienzo(null, w, h), d = new ImageData(w, h); for (let i = 0; i < w * h; i++) { d.data[i * 4] = v.tapa[i]; d.data[i * 4 + 3] = 255; } c.getContext('2d').putImageData(d, 0, 0); const g = dato(lienzo(c, masc.W, masc.H)); for (let i = 0; i < masc.masc.length; i++) masc.masc[i] = Math.max(masc.masc[i], g[i * 4]); } // un trozo de cara que la silueta se había dejado
  return v;
}

const fotos = new Map(), abrir = n => fotos.get(n) ?? fotos.set(n, (async () => { const i = new Image(); i.src = new URL(`cielos/${n}.jpg`, import.meta.url); await i.decode(); return i; })().catch(e => { fotos.delete(n); throw e; })).get(n);
// El cielo nuevo, apoyado en el horizonte de la foto
function pintarCielo(q, foto, prop, horizonte, gira) {
  const W = prop > 1 ? 1400 : Math.round(1400 * prop), H = prop > 1 ? Math.round(1400 / prop) : 1400, y1 = Math.max(8, Math.round(H * horizonte)), c = lienzo(null, W, H), x = c.getContext('2d');
  if (foto) {
    const a = foto.naturalWidth, b = foto.naturalHeight, z = Math.max(W / a, y1 / b); if (gira) { x.translate(W, 0); x.scale(-1, 1); }
    x.drawImage(foto, (W - a * z) / 2, y1 - b * z, a * z, b * z); if (y1 < H) x.drawImage(foto, 0, b - 1, a, 1, (W - a * z) / 2, y1 - 1, a * z, H - y1 + 1);
  } else {
    const d = x.createImageData(W, H), G = q.cielo; for (let y = 0, i = 0; y < H; y++) { const t = Math.min(1, y / y1), k = t < .6 ? 0 : 1, r = k ? (t - .6) / .4 : t / .6; for (let X = 0; X < W; X++, i += 4) { const u = Math.random() - .5; for (let j = 0; j < 3; j++) d.data[i + j] = G[k][j] + (G[k + 1][j] - G[k][j]) * r + u * 1.6 + .5; d.data[i + 3] = 255; } } // con algo de grano: un degradado limpio hace escalones
    x.putImageData(d, 0, 0);
  }
  return c;
}

// La luz elegida, lista para el motor: { capa, cielo }
export async function prepararLuz(L, vista, prop, espejo, pedir) {
  const q = L.q, nuevo = vista.hayCielo && (q.tex || q.cielo) && !(q.gris && vista.azul) && !(q.azul && !vista.azul), [foto, r] = await Promise.all([nuevo && q.tex ? abrir(q.tex) : null, pedir('luz', { q, espejo })]);
  return { capa: { ...vista, per: r.per, fon: r.fon, sombraA: r.sombraA, tinS: r.tinS, espejo: r.espejo, loc: r.loc ?? [-r.plano, -2.4, -r.plano * .4, -2.4], velo: q.velo?.[0], veloH: q.velo?.[1] }, cielo: nuevo ? pintarCielo(q, foto, prop, vista.horizonte, r.gira) : null };
}
export const parametros = (L, vista) => { const l = { ...NORMAL, ...(L.g === 'noche' && L.q.cae ? DE_NOCHE : null), ...L.luz }; if (l.sombra && vista) { l.ambiente = vista.sombraA; if (vista.espejo) l.sombra = [-l.sombra[0], l.sombra[1], l.sombra[2]]; } return l; };

/* ---------- la luz hecha por la IA ---------- */
const NOCHE_IA = { grano: 1.1, movil: { lado: 1900, nr: .12, afil: .3, croma: .5, purpura: 0, jpeg: 88 } }, FLASH_IA = { grano: 1.2, movil: { lado: 1700, nr: .15, afil: .35, croma: .7, purpura: 0, jpeg: 84 } }, DIA_IA = { grano: .45 };
export const parametrosIA = L => L.id === 'flash' ? FLASH_IA : L.g === 'noche' || L.id === 'crepusculo' ? NOCHE_IA : DIA_IA;
const jpeg = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
// Envía una copia reducida (como mucho 1120 puntos) y recibe la misma foto con otra luz, al mismo tamaño: así respeta la postura, el pelo y las letras
// Con una salida pequeña la IA cambia más la luz (quita las sombras del sol); con una grande respeta más las cosas. Cada luz empieza por la suya
const CALOR = { velas: 3.5, guirnalda: 3, farola: 3, neon: 9, disco: 9 }; // cuánto puede teñir la piel cada luz, en diafragmas de rojo frente a azul (las demás, 1,4)
const GRANDES = ['farola', 'neon', 'guirnalda', 'velas', 'disco'];
async function pedirLuz(base, id, lugar, semilla, clave, grande) {
  const k = grande ? 992 / Math.max(base.width, base.height) : Math.sqrt(553e3 / (base.width * base.height)), m = v => Math.max(256, Math.min(1120, Math.round(v * k / 16) * 16)), w = m(base.width), h = m(base.height);
  return { img: await pedirIA({ foto: await jpeg(lienzo(base, w, h), .93), receta: id, lugar, ancho: w, alto: h, semilla, clave }), w, h };
}
// lugar: 'fuera' si se ve cielo, 'dentro' si no (así la IA no se inventa ventanas).
// Pide la luz, la une con la foto y repasa el resultado. Si ha salido algo que no estaba (unas gafas) o se ha movido la foto, prueba otra vez y se queda con la mejor
// La foto ya unida y, si se ve cielo, lo necesario para rematar el borde del pelo y de las hojas en la foto grande
// De noche la luz de la IA se pone entera, sobre el dibujo de la foto (guiar.js); de día se une rincón a rincón (fundir.js), que respeta mejor el cielo
export const guiadaDe = L => L.g === 'noche';
export const calorDe = id => CALOR[id], deNoche = L => L.g === 'noche' || L.id === 'crepusculo';
export function capaIA(u, O, w, h, vista) { const c = { fus: u.fus, fob: new Uint8Array(O.buffer), w, h, ml: 0, ...(u.dr && { dr: u.dr, dg: u.dg, db: u.db }) }, q = u.orillas; if (q) { const t = [q.w, q.h], v = [vista.w, vista.h]; Object.assign(c, { gep: q.gep, gef: q.gef, F: vista.F, B: vista.B, tam: { cie: t, gep: t, gef: t, so: v, fo: v, F: v, B: v } }, q.cie && vista.so && { cie: q.cie, so: vista.so, fo: vista.fo }); } return c; }
export async function luzIA(base, L, vista, version, clave, pedir) {
  let mejor = null; const flash = L.id === 'flash'; let suave = false, otro = false;
  for (let i = 0; i < 3; i++) {
    let r; try { r = await pedirLuz(base, flash && suave ? 'flash_suave' : L.id, vista.hayCielo ? 'fuera' : 'dentro', version * 10 + i, clave, flash ? otro : GRANDES.includes(L.id) !== (i === 1)); } catch (e) { if (mejor) break; if (e.tipo === 'ia' && !i) { otro = true; continue; } throw e; } // el filtro de Cloudflare rechaza a veces una foto normal: con otro tamaño suele pasar
    const { w, h } = r, O = dato(lienzo(base, w, h)), A = dato(lienzo(r.img, w, h)), ojos = await createImageBitmap(lienzo(base, w, h)); r.img.close();
    const u = await pedir('fundir', { O, A, w, h, bitmap: ojos, flash, guiada: guiadaDe(L), calor: CALOR[L.id], noche: deNoche(L) }, [A.buffer, ojos]); u.capa = capaIA(u, O, w, h, vista);
    if (!mejor || u.nota > mejor.nota) mejor = u; if (mejor.nota > (flash ? .75 : .55)) break; suave = u.juez && (u.juez.quemada > .1 || u.juez.blanco > .05); // si el flash ha quemado la cara o la ropa, la siguiente se pide más suave
  }
  if (mejor.nota < .3) throw new Error('la IA ha cambiado a la persona'); // antes que enseñar a otra persona, la calcula el móvil
  return { capa: mejor.capa, cielo: null };
}
