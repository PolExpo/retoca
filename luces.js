// Las luces: qué se le pide a la IA está en el servidor (RECETAS); aquí, cómo se pasa esa luz a la foto original.
export const MOMENTOS = [['cielo', 'Cambiar el cielo'], ['dia', 'De día'], ['noche', 'De noche']];
export const LUCES = [
  { id: 'amanecer', g: 'cielo', nombre: 'Amanecer', op: { cielo: true, blancos: .25, real: .7, tono: .8, sK: 16, amp: 1 } },
  { id: 'ocaso', g: 'cielo', nombre: 'Atardecer', op: { cielo: true, blancos: .2, real: .5, tono: 1, sK: 16, amp: 1 } },
  { id: 'crepusculo', g: 'cielo', nombre: 'Anochecer', op: { cielo: true, blancos: .2, real: .9, tono: .9, sK: 16, amp: 1 } },
  { id: 'rojo', g: 'cielo', nombre: 'Cielo rojo', op: { cielo: true, blancos: .35, real: .85, tono: .8, tonoF: .7, sK: 16, amp: 1 } },
  { id: 'flash', g: 'noche', nombre: 'Noche con flash', op: { nivel: -.1, soloNoche: true, tono: .5, tonoF: .45 }, luz: { curva: .75, brillo: .5, sombra: [.032, .012, .93] } },
  { id: 'guirnalda', g: 'noche', nombre: 'Bombillas', op: { blancos: .33, real: .7, tono: 1, sK: 16, amp: 1 } },
  { id: 'atardecer', g: 'dia', nombre: 'Hora dorada', op: { blancos: .3, real: .5, tono: 1, sK: 16, amp: 1 } },
  { id: 'azul', g: 'noche', nombre: 'Hora azul', op: { blancos: .2, real: .6, tono: .9, sK: 16, amp: 1 } },
  { id: 'sol', g: 'dia', nombre: 'Día de sol', op: { real: .6, tono: .8, sK: 16, amp: 1 } },
  { id: 'bonita', g: 'dia', nombre: 'Luz suave', op: { fondo: .5, real: .6, tono: .8, sK: 20, amp: 1 } },
  { id: 'farola', g: 'noche', nombre: 'Farola', op: { blancos: .33, real: .7, tono: 1, sK: 16, amp: 1 } },
  { id: 'neon', g: 'noche', nombre: 'Neón', op: { real: .75, tono: 1, sK: 12, amp: 1 } },
  { id: 'velas', g: 'noche', nombre: 'Velas', op: { blancos: .3, real: .85, tono: 1, sK: 16, amp: 1 } },
  { id: 'contraluz', g: 'dia', nombre: 'Contraluz', op: { blancos: .15, cara: -.25, real: .5, tono: 1, sK: 14, amp: 1 }, luz: { bordeI: [1.5, .95, .5], bordeD: [1.5, .95, .5] } },
  { id: 'playa', g: 'dia', nombre: 'Playa', op: { real: .6, tono: .8, sK: 16, amp: 1 } },
  { id: 'navidad', g: 'noche', nombre: 'Navidad', op: { blancos: .33, real: .7, tono: 1, sK: 16, amp: 1 } },
  { id: 'luna', g: 'noche', nombre: 'Luna llena', op: { blancos: .35, real: .7, tono: .8, sK: 16, amp: 1 } },
  { id: 'lluvia', g: 'dia', nombre: 'Tras la lluvia', op: { blancos: .2, real: .7, tono: 1, sK: 14, amp: 1 } },
  { id: 'disco', g: 'noche', nombre: 'Discoteca', op: { real: .75, tono: 1, sK: 12, amp: 1 }, luz: { bordeI: [1.1, .1, 1.1], bordeD: [1.3, .7, .15] } },
];
// Todavía en pruebas: no salen en la app hasta que queden naturales con todo tipo de fotos (al sacarlas: miniatura en luces/ y en sw.js)
const EN_PRUEBAS = ['amanecer', 'ocaso', 'crepusculo', 'rojo', 'velas', 'contraluz', 'playa', 'navidad', 'luna', 'lluvia', 'disco'];
export const ACTIVAS = LUCES.filter(l => !EN_PRUEBAS.includes(l.id));
const NORMAL = { curva: .35, brillo: .25 };
export const SERVIDOR = 'https://retoca-ia.polexpositored1.workers.dev';

const lienzo = (o, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (o) x.drawImage(o, 0, 0, w, h); return c; };
const dato = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
const pausa = ms => new Promise(r => setTimeout(r, ms));
export class Fallo extends Error { constructor(tipo) { super(tipo); this.tipo = tipo; } }

// Con el cielo negro no se distingue el pelo del cielo: mejor avisar que dejar un cerco (y no se gasta una luz)
export function esNoche(base) {
  const w = 48, h = Math.max(8, Math.round(48 * base.height / base.width)), d = dato(lienzo(base, w, h)), n = w * Math.round(h * .3); let s = 0;
  for (let i = 0; i < n; i++) if (.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2] < 48) s++;
  return s > n * .6;
}

// Envía una copia pequeña de la foto y recibe la misma foto con otra luz
export async function pedirLuz(base, id, semilla, clave) {
  const k = 496 / Math.max(base.width, base.height), m = v => Math.max(128, Math.round(v * k / 16) * 16), w = m(base.width), h = m(base.height);
  const foto = await new Promise(r => lienzo(base, w, h).toBlob(r, 'image/jpeg', .93));
  for (let intento = 0; ; intento++) {
    const f = new FormData(); f.append('foto0', foto, 'f.jpg'); f.append('receta', id); f.append('ancho', w * 2); f.append('alto', h * 2); f.append('semilla', semilla);
    let r; try { r = await fetch(SERVIDOR, { method: 'POST', headers: { 'X-Clave': clave }, body: f, signal: AbortSignal.timeout?.(60000) }); }
    catch (e) { throw new Fallo(navigator.onLine === false ? 'red' : e.name === 'TimeoutError' ? 'lenta' : 'red'); }
    if (r.ok) { const i = new Image(); i.src = 'data:image/jpeg;base64,' + await r.text(); try { await i.decode(); } catch { throw new Fallo('ia'); } return i; }
    const tipo = (await r.json().catch(() => ({}))).error || 'ia';
    if (tipo === 'espera' && intento < 4) { await pausa(9000); continue; }
    if (r.status === 502 && intento < 1) { await pausa(1200); continue; }
    throw new Fallo(r.status === 402 ? 'cuota' : r.status === 422 ? 'rechazo' : tipo);
  }
}

// Pasa esa luz a la foto original. masc: silueta de la persona; pedir: habla con ia.js
export async function aplicarLuz(base, img, masc, L, pedir) {
  const e = 640 / Math.max(img.naturalWidth, img.naturalHeight), w = Math.round(img.naturalWidth * e), h = Math.round(img.naturalHeight * e);
  const mc = lienzo(null, masc.W, masc.H), id = new ImageData(masc.W, masc.H); for (let i = 0; i < masc.masc.length; i++) { id.data[i * 4] = masc.masc[i]; id.data[i * 4 + 3] = 255; } mc.getContext('2d').putImageData(id, 0, 0);
  const pd = dato(lienzo(mc, w, h)), P = Float32Array.from({ length: w * h }, (_, i) => pd[i * 4] / 255), bitmap = await createImageBitmap(img);
  return pedir('luz', { O: dato(lienzo(base, w, h)), A: dato(lienzo(img, w, h)), P, w, h, opciones: L.op, bitmap }, [bitmap]);
}
export const parametros = L => ({ ...NORMAL, ...L.luz });
