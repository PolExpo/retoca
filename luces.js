// Las luces: qué se le pide a la IA está en el servidor (RECETAS); aquí, cómo se pasa esa luz a la foto original.
export const LUCES = [
  { id: 'flash', nombre: 'Noche con flash', op: { nivel: -.1, soloNoche: true, tono: .5, tonoF: .45 }, luz: { curva: .75, brillo: .5, sombra: [.032, .012, .93] } },
  { id: 'guirnalda', nombre: 'Bombillas', op: { blancos: .33, real: .7, tono: 1, sK: 16, amp: 1 } },
  { id: 'atardecer', nombre: 'Atardecer', op: { blancos: .3, real: .5, tono: 1, sK: 16, amp: 1 } },
  { id: 'azul', nombre: 'Anochecer', op: { blancos: .2, real: .6, tono: .9, sK: 16, amp: 1 } },
  { id: 'sol', nombre: 'Día de sol', op: { real: .6, tono: .8, sK: 16, amp: 1 } },
  { id: 'bonita', nombre: 'Luz suave', op: { fondo: .5, real: .6, tono: .8, sK: 20, amp: 1 } },
  { id: 'farola', nombre: 'Farola', op: { blancos: .33, real: .7, tono: 1, sK: 16, amp: 1 } },
  { id: 'neon', nombre: 'Neón', op: { real: .75, tono: 1, sK: 12, amp: 1 } },
];
const NORMAL = { curva: .35, brillo: .25 };
export const SERVIDOR = 'https://retoca-ia.polexpositored1.workers.dev';

const lienzo = (o, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (o) x.drawImage(o, 0, 0, w, h); return c; };
const dato = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
const pausa = ms => new Promise(r => setTimeout(r, ms));
export class Fallo extends Error { constructor(tipo) { super(tipo); this.tipo = tipo; } }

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
