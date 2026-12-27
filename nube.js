// La IA de Cloudflare (servidor/worker.js, en la cuenta de la familia). Recibe una copia reducida y devuelve otra imagen; no guarda nada.
const SERVIDOR = self.location.hostname === 'localhost' ? '/_ia' : 'https://retoca-ia.polexpositored1.workers.dev', GUARDADAS = 'luces-ia', MAXIMO = 60;
export class Fallo extends Error { constructor(tipo) { super(tipo); this.tipo = tipo; } } // tipo: cuota, clave, red, ia…
const pausa = ms => new Promise(r => setTimeout(r, ms));
const huella = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].slice(0, 12).map(v => v.toString(16).padStart(2, '0')).join('');

// foto: JPEG de 1120 puntos como mucho. Lo ya pedido se guarda en el móvil: repetirlo no gasta
export async function pedirIA({ foto, receta, lugar = '', ancho, alto, semilla, clave }) {
  const guardadas = await caches.open(GUARDADAS).catch(() => null), dir = new URL(`luz-ia/${await huella(foto)}-${receta}-${lugar}-${ancho}-${semilla}`, import.meta.url).href, previa = await guardadas?.match(dir);
  if (previa) return createImageBitmap(await previa.blob());
  for (let intento = 0; ; intento++) {
    const f = new FormData(); f.append('foto0', foto, 'f.jpg'); f.append('receta', receta); f.append('lugar', lugar); f.append('ancho', ancho); f.append('alto', alto); f.append('semilla', semilla);
    let r; try { r = await fetch(SERVIDOR, { method: 'POST', headers: { 'X-Clave': clave }, body: f, signal: AbortSignal.timeout?.(self.location.hostname === 'localhost' ? 600000 : 45000) }); } catch { throw new Fallo('red'); }
    if (r.ok) {
      const b = Uint8Array.from(atob(await r.text()), c => c.charCodeAt(0)), blob = new Blob([b], { type: b[0] === 0x89 ? 'image/png' : 'image/jpeg' }), img = await createImageBitmap(blob).catch(() => { throw new Fallo('ia'); });
      if (guardadas) try { const q = await guardadas.keys(); for (const v of q.slice(0, Math.max(0, q.length - MAXIMO + 1))) await guardadas.delete(v); await guardadas.put(dir, new Response(blob)); } catch { /* poco espacio */ }
      return img;
    }
    const tipo = (await r.json().catch(() => ({}))).error || 'ia';
    if (r.status === 429 && intento < 2) { await pausa(6000); continue; }
    if (r.status === 502 && intento < 1) { await pausa(1200); continue; }
    throw new Fallo(r.status === 402 ? 'cuota' : r.status === 401 ? 'clave' : tipo);
  }
}
