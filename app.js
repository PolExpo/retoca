import { crearMotor, AJUSTES0 } from './motor.js';
import { CAMARAS, FAMILIAS } from './camaras.js';
import { ACABADOS, medir } from './acabados.js';
import { LUCES, ACTIVAS, MOMENTOS, mirar, prepararLuz, esNoche, parametros, luzIA, parametrosIA } from './luces.js';

const $ = id => document.getElementById(id);
const AJUSTES = [['brillo', 'Brillo', -1], ['sombras', 'Aclarar sombras', -1], ['luces', 'Suavizar luces', 0], ['contraste', 'Contraste', -1], ['calidez', 'Frío o cálido', -1], ['viveza', 'Viveza', -1], ['nitidez', 'Detalle', 0]];
const CALIDADES = [
  ['Rápida', 'Para enviar por WhatsApp', { lado: 576, tam: 2048 }],
  ['Alta', 'Para casi todo', { lado: 960, tam: 3072 }],
  ['Máxima', 'Para imprimir. Tarda más', { lado: 1440, tam: 3072 }],
];
const NADA = Object.freeze({ luz: null, version: 1, fLuz: 1, camara: null, fCam: 1, fecha: false, pro: null, fPro: 1, cara: null, aj: AJUSTES0 });
const CARAS = [['Original', null], ['Natural', [.8, .5, .5, .4]], ['Máximo', [1, .95, .9, .8]]], PARTES = ['Granitos', 'Arrugas', 'Tono y ojeras', 'Ojos y sonrisa'];

// La clave de la familia viaja en el enlace (#c=…) y se recuerda en el móvil: con ella, las luces las hace la IA
const guardado = { ver: k => { try { return localStorage.getItem(k); } catch { return null; } }, poner: (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } } };
const clave = new URLSearchParams(location.hash.slice(1)).get('c') || guardado.ver('clave') || ''; if (clave) guardado.poner('clave', clave);
let permiso = guardado.ver('permiso'), descanso = +guardado.ver('descanso') || 0; // descanso: hasta cuándo se ha acabado lo gratis
function sinIA(tipo) { // la IA no puede ahora: sigue el móvil solo. El aviso sale una vez
  if (tipo === 'cuota') { descanso = Math.min(new Date().setUTCHours(24, 0, 0, 0), Date.now() + 72e5); guardado.poner('descanso', descanso); avisar('Por hoy se ha acabado la inteligencia artificial gratis. Puedes seguir sin límite con tu móvil, aunque queda menos real. Vuelve sola, como tarde mañana.'); }
  else if (tipo) descanso = Math.max(descanso, Date.now() + 90000); // sin conexión con ella: no se insiste durante un rato
}
const hayIA = () => !!clave && permiso !== 'no' && Date.now() > descanso && navigator.onLine !== false;

let motor = crearMotor($('lienzo'));
let base = null;            // foto a tamaño completo (canvas), con lo borrado y la calidad mejorada
let original = null;        // la foto tal como llegó, para comparar
let fechaFoto = null, silueta = null, buscando = null, p = NADA, firme = p, historia = [], pestana = 'luz';
let turno = 0, ocupado = false, trazos = false, pincel = 1, urlFinal = null, archivoFinal = null, comparar = null;
let rostro, buscandoCara = null; // undefined: sin mirar todavía; null: no hay ninguna cara
let mirada = null, capas = new Map(), capaPuesta = null; // lo que se sabe de esta foto (distancias, cielo) y sus luces ya calculadas
let verDetalle = false; // en «Calidad»: la lista de cámaras o la de sacar más detalle
const vista = { s: 1, x: 0, y: 0 };

/* ---------- segundo plano ---------- */
const espera = new Map(); let nId = 0, obrero = null;
function arrancar() {
  obrero = new Worker('ia.js', { type: 'module' });
  obrero.onmessage = ({ data }) => {
    if (data.progreso != null) { if (ocupado) estado('Preparando, solo la primera vez', data.progreso); }
    else if (data.progresoLuz != null) { if (ocupado) data.progresoLuz < 1 ? estado('Preparando las luces, solo la primera vez', data.progresoLuz) : estado('Mirando tu foto…'); }
    else if (data.progresoBorrar != null) { if (borrando) data.progresoBorrar < 1 ? estado('Preparando el borrador, solo la primera vez', data.progresoBorrar) : estado(BORRANDO); }
    else { const e = espera.get(data.id); espera.delete(data.id); data.error ? e?.no(new Error(data.error)) : e?.si(data.r); }
  };
  obrero.onerror = e => { console.error(e.message); for (const x of espera.values()) x.no(new Error('obrero')); espera.clear(); obrero = null; preparado = null; mirada = null; };
}
function pedir(op, datos = {}, mover = []) {
  if (!obrero) arrancar();
  return new Promise((si, no) => { const id = ++nId; espera.set(id, { si, no }); obrero.postMessage({ id, op, ...datos }, mover); });
}
let preparado = null;
const preparar = () => preparado ??= pedir('preparar').then(() => { $('aviso-descarga').hidden = true; if (ocupado) estado('Mirando tu foto…'); }, e => { preparado = null; throw e; });

let tEstado;
function estado(texto, v, parar) {
  clearInterval(tEstado); $('estado').hidden = !texto; if (!texto) return;
  if (Array.isArray(texto)) { let i = 0; $('estado-texto').textContent = texto[0]; tEstado = setInterval(() => { $('estado-texto').textContent = texto[i = Math.min(i + 1, texto.length - 1)]; }, 3500); }
  else $('estado-texto').textContent = texto;
  if (v == null) $('barra').removeAttribute('value'); else $('barra').value = v;
  $('parar').hidden = !parar; $('parar').onclick = parar || null;
}
let tMensaje;
function avisar(t) { // abajo de la foto, para no tapar la cara
  const m = $('mensaje'), r = $('escena').getBoundingClientRect(); m.textContent = t; m.hidden = false; m.style.top = r.height ? Math.max(8, r.bottom - m.offsetHeight - 64) + 'px' : ''; m.style.left = r.height ? r.left + r.width / 2 + 'px' : ''; m.style.maxWidth = r.height ? r.width - 24 + 'px' : ''; clearTimeout(tMensaje); tMensaje = setTimeout(() => m.hidden = true, 6000); }
function ocupar(v) { ocupado = v; $('editor').classList.toggle('ocupado', v); for (const b of ['guardar', 'otra']) $(b).disabled = v; $('deshacer').disabled = v || !historia.length; if (!v) estado(null); }

/* ---------- foto ---------- */
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const copia = (o, w = o.width, h = o.height) => { const c = lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, w, h); return c; };
async function abrir(archivo) {
  if (!archivo) return;
  const url = URL.createObjectURL(archivo), img = new Image();
  try { img.src = url; await img.decode(); if (!img.naturalWidth) throw 0; }
  catch { avisar(/hei[cf]/i.test(archivo.type + archivo.name) ? 'Este navegador no abre fotos HEIC. Envíatela por WhatsApp o haz una captura y elige esa.' : 'No he podido abrir esa foto. Prueba con otra.'); return; }
  finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, motor.maximo / Math.max(img.naturalWidth, img.naturalHeight));
  base = copia(img, Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
  { const x = base.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, base.width, base.height); x.globalCompositeOperation = 'source-over'; } // los dibujos sin fondo, sobre blanco
  original = copia(base);
  fechaFoto = new Date(archivo.lastModified || Date.now()); turno++;
  silueta = null; rostro = undefined; buscandoCara = null; verDetalle = false; historia = []; mirada = null; capas = new Map(); capaPuesta = null; p = firme = NADA; enLuz = false; luego = null; $('editor').classList.remove('con-luz'); ponerComparar(null); centrar();
  motor.foto(base); motor.masc(null); motor.luz(null); motor.cara(null); motor.deco(null);
  $('inicio').hidden = $('listo').hidden = true; $('editor').hidden = false; ocupar(false);
  abrirPestana('luz'); ajustarMarco(); buscarPersona().then(() => { if (pestana === 'luz') return mirarFoto(); }).catch(() => {}); // así, al tocar una luz sale al momento
  const m = medida(); if (Math.max(base.width, base.height) < 900) avisar('Es una foto pequeña. En «Calidad», toca «Más detalle» para mejorarla.'); else if (m.ev > .75) avisar('Es una foto oscura. En «Calidad», prueba «Noche limpia».');
}
function buscarPersona() { // en silencio: solo hace falta para las luces
  const mio = turno;
  return buscando = (async () => {
    await preparar();
    const k = Math.min(1, 1100 / Math.max(base.width, base.height)), bitmap = await createImageBitmap(copia(base, Math.round(base.width * k), Math.round(base.height * k)));
    const r = await pedir('analizar', { bitmap }, [bitmap]);
    if (mio === turno) { silueta = r; motor.masc(r); }
    return r;
  })();
}

function buscarCara() { // se mira una sola vez por foto, la primera vez que se abre «Cara»
  const mio = turno, deBase = base;
  return buscandoCara ??= (async () => {
    const masc = await persona(), k = Math.min(1, 2000 / Math.max(base.width, base.height)), bitmap = await createImageBitmap(copia(base, Math.round(base.width * k), Math.round(base.height * k)));
    const r = await pedir('cara', { bitmap, masc: masc?.hay ? { hay: true, W: masc.W, H: masc.H, masc: masc.masc.slice() } : null }, [bitmap]);
    if (mio === turno && deBase === base) { rostro = r; motor.cara(r); }
    return r;
  })().catch(e => { buscandoCara = null; throw e; });
}
const persona = async () => silueta || await buscando?.catch(() => null) || buscarPersona();

/* ---------- luces ---------- */
function mirarFoto() { // una sola vez por foto
  return mirada ??= persona().then(async masc => { const v = await mirar(base, masc, pedir); if (v.tapa && silueta === masc) motor.masc(masc); return v; }).catch(e => { mirada = null; throw e; });
}
let enLuz = false, luego = null; // si tocas otra luz mientras se calcula, gana la última
async function calcularLuz(id, version) { // deja lista esa luz para la foto de ahora
  const llave = id + version, L = LUCES.find(l => l.id === id), mio = turno; let v = null;
  const hacer = async () => {
    v = await mirarFoto(); if (mio !== turno) return null;
    if (hayIA()) try { const c = await luzIA(base, L, v.hayCielo ? 'fuera' : 'dentro', version, clave, pedir); return c; } catch (e) {
      console.warn('luz', e.tipo ?? e); if (mio !== turno) return null;
      sinIA(e.tipo);
    }
    return mio === turno && prepararLuz(L, v, base.width / base.height, version % 2 === 0, pedir);
  };
  enLuz = true; $('editor').classList.add('con-luz'); ocupar(true);
  const t = setTimeout(() => { if ($('estado').hidden) estado(hayIA() ? [`${L.nombre}: preparando la luz…`, 'Colocándola en tu foto…', 'Repasando cada detalle…', 'Ya casi está…'] : 'Mirando tu foto…'); }, 250); // la segunda luz sale tan rápido que no hace falta decir nada
  try {
    const c = await hacer().catch(e => { console.error(e); mirada = null; return hacer(); }); // si el móvil cerró el cálculo por falta de memoria, se empieza de nuevo
    if (mio !== turno) return null;
    for (const k of capas.keys()) if (capas.size > 3 && k !== p.luz + p.version) capas.delete(k);
    capas.set(llave, c); if (capaPuesta === llave) capaPuesta = null;
    return v;
  } catch (e) { console.error(e); if (mio === turno) avisar(navigator.onLine === false ? 'La primera vez, las luces necesitan internet para prepararse.' : 'No he podido poner esa luz. Prueba otra vez.'); return null; }
  finally { clearTimeout(t); if (mio === turno) { enLuz = false; $('editor').classList.remove('con-luz'); ocupar(false); } }
}
function pedirPermiso() { // una sola vez: la foto sale del móvil
  return new Promise(si => { const d = $('permiso'); d.returnValue = ''; d.onclose = () => { if (d.returnValue) { permiso = d.returnValue; guardado.poner('permiso', permiso); } si(); }; d.showModal(); });
}
const senalar = id => document.querySelectorAll('.tira[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === id));
async function ponerLuz(id, version = 1) {
  if (ocupado) { if (enLuz) { luego = [id, version]; senalar(id); } return; }
  if (!id) return cambiar({ ...p, luz: null });
  const L = LUCES.find(l => l.id === id), mio = turno;
  if (L.g === 'cielo' && esNoche(base)) { marcar(); return avisar('Para cambiar el cielo hace falta una foto de día. En esta, prueba las luces de noche.'); }
  if (!capas.has(id + version)) {
    if (clave && !permiso) await pedirPermiso(); if (mio !== turno) return;
    senalar(id); const v = await calcularLuz(id, version); if (mio !== turno) return;
    const otra = luego; luego = null; if (otra && otra + '' !== [id, version] + '') return ponerLuz(...otra);
    if (!v) return marcar();
    if (L.g === 'cielo' && !v.hayCielo) avisar('En esta foto no se ve cielo: he cambiado solo la luz.');
  }
  cambiar({ ...p, luz: id, version, fLuz: p.luz === id ? p.fLuz : 1 }); if (pestana === 'camara') miniaturas();
}
async function rehacerLuz(otraFoto) { // al borrar algo o deshacer, la luz elegida se calcula otra vez sola
  if (!p.luz || !otraFoto && capas.has(p.luz + p.version)) return;
  const mio = turno, v = await calcularLuz(p.luz, p.version); if (mio !== turno) return;
  if (!v) p = firme = { ...p, luz: null };
  const otra = luego; luego = null; marcar(); pintar(); if (otra) ponerLuz(...otra);
}
function fotoCambiada() { // se ha borrado o devuelto un trozo: hay que mirarla de nuevo; mientras, se ve la luz de antes
  cambios++;
  const k = p.luz + p.version, c = p.luz && capas.get(k); mirada = silueta = null; capas = new Map(c ? [[k, c]] : []); motor.foto(base); buscarPersona().catch(() => {});
}
function escena(q, sinMarco) { // de lo elegido a lo que entiende el motor
  const llave = q.luz && q.luz + q.version, capa = capas.get(llave), L = capa && LUCES.find(l => l.id === q.luz);
  if (capa && capaPuesta !== llave) { motor.luz(capa.capa, capa.cielo); capaPuesta = llave; }
  const cam = CAMARAS.find(c => c.id === q.camara)?.p;
  const pro = ACABADOS.find(a => a.id === q.pro)?.p, m = (pro || cam) && medida(), z = m && L ? 1 - .8 * q.fLuz : 1;
  return { cara: rostro && q.cara || null, pro, fPro: q.fPro * (L ? 1 - .35 * q.fLuz : 1), auto: m && { ev: m.ev * z, wb: m.wb.map(v => 1 + (v - 1) * z), ruido: m.ruido, quema: m.quema * z }, luz: L ? { ...(capa.capa.fus ? parametrosIA(L) : parametros(L, capa.capa)), fuerza: q.fLuz } : { fuerza: 0 }, camara: sinMarco && cam ? { ...cam, marco: null } : cam, fuerza: cam ? q.fCam : 0, ajustes: q.aj, sinDeco: !q.fecha || !cam };
}
const medidas = new WeakMap(); // cuánta luz y cuánto ruido tiene la foto
function medida() {
  if (!medidas.has(base)) { const c = copia(base, 96, Math.max(1, Math.round(96 * base.height / base.width))), n = Math.min(600, base.width, base.height); medidas.set(base, medir(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, base.getContext('2d').getImageData((base.width - n) / 2 | 0, (base.height - n) / 2 | 0, n, n))); }
  return medidas.get(base);
}
const marcoDe = q => (pestana !== 'borrar' && CAMARAS.find(c => c.id === q.camara)?.p.marco) || [0, 0, 0, 0];

function fecha() { // números naranjas, como los que grababan las cámaras en la foto
  const W = 1024, H = Math.round(W * base.height / base.width), c = lienzo(W, H), x = c.getContext('2d'), h = Math.min(W, H) * .038, a = h * .56, g = h * .15;
  const d = fechaFoto, t = [String(d.getFullYear()).slice(2), d.getMonth() + 1, d.getDate()], SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
  const palos = [[g, 0, a - g, 0], [0, g, 0, h / 2 - g / 2], [a, g, a, h / 2 - g / 2], [g, h / 2, a - g, h / 2], [0, h / 2 + g / 2, 0, h - g], [a, h / 2 + g / 2, a, h - g], [g, h, a - g, h]];
  let ancho = 0; const dib = []; t.forEach((n, i) => { for (const z of String(n).padStart(2, ' ')) { if (z !== ' ') dib.push([ancho, SEG[+z]]); ancho += a + g * 2.2; } if (i < 2) ancho += a * .55; });
  x.lineCap = 'round'; const X = W - ancho - Math.min(W, H) * .06, Y = H - h - Math.min(W, H) * .07;
  const trazar = () => { for (const [z, s] of dib) palos.forEach((q, i) => { if (s[i] === '1') { x.beginPath(); x.moveTo(X + z + q[0], Y + q[1]); x.lineTo(X + z + q[2], Y + q[3]); x.stroke(); } }); };
  x.lineWidth = g; x.shadowColor = '#ff5a00'; x.shadowBlur = h * .5; x.strokeStyle = 'rgb(255 112 24/.9)'; trazar(); x.shadowBlur = h * .12; x.lineWidth = g * .5; x.strokeStyle = 'rgb(255 190 110/.9)'; trazar(); return c;
}

/* ---------- dibujo ---------- */
let cola = 0;
function pintar() { cola ||= requestAnimationFrame(() => { cola = 0; dibujar(); }); }
function dibujar() {
  if (!base || $('editor').hidden) return;
  const k = marcoDe(p), d = Math.min(devicePixelRatio || 1, 2.5) * vista.s, w = Math.round(Math.min(base.width, $('marco').clientWidth * (1 - k[0] - k[2]) * d, vista.s > 1 ? 2200 : 1400));
  if (w < 2) return;
  motor.pintar(escena(p, pestana === 'borrar'), w, Math.round(w * base.height / base.width));
}
function ajustarMarco() {
  if (!base || $('editor').hidden) return;
  const k = marcoDe(p), a = base.width / (1 - k[0] - k[2]), b = base.height / (1 - k[1] - k[3]), e = $('escena'), z = Math.min(e.clientWidth / a, e.clientHeight / b);
  const m = $('marco'), w = Math.floor(a * z), h = Math.floor(b * z);
  if (m.clientWidth !== w || m.clientHeight !== h) { m.style.width = w + 'px'; m.style.height = h + 'px'; Object.assign($('previa').style, { left: k[0] * 100 + '%', top: k[1] * 100 + '%', width: (1 - k[0] - k[2]) * 100 + '%', height: (1 - k[1] - k[3]) * 100 + '%' }); limpiarTrazos(); }
  if (comparar != null) ponerComparar(comparar); pintar();
}
new ResizeObserver(ajustarMarco).observe($('escena'));

let tandaMini = 0;
async function miniaturas() { // cada cámara y cada acabado, probados con la foto de la persona
  const cs = [...document.querySelectorAll('.tira:is([data-c],[data-a]) canvas')], mia = ++tandaMini; if (!cs.length || !base) return;
  const w = 176, h = 220, k = Math.max(w / base.width, h / base.height), W = Math.round(base.width * k), H = Math.round(base.height * k);
  for (const c of cs) {
    const { c: cam, a } = c.parentNode.dataset;
    motor.pintar(escena(a != null ? { ...p, pro: a || null, fPro: 1, fecha: false } : { ...p, camara: cam || null, fCam: 1, fecha: false }, true), W, H);
    c.width = w; c.height = h; c.getContext('2d').drawImage($('lienzo'), (W - w) / 2, (H - h) * .3, w, h, 0, 0, w, h);
    dibujar(); await new Promise(r => setTimeout(r)); if (mia !== tandaMini) return;
  }
}

/* ---------- acercar con los dedos ---------- */
const dedos = new Map(); let gesto = null, ultToque = 0;
function centrar() { vista.s = 1; vista.x = vista.y = 0; mover(); }
function mover() {
  const m = $('marco'), e = $('escena'), mx = Math.max(0, (m.clientWidth * vista.s - e.clientWidth) / 2), my = Math.max(0, (m.clientHeight * vista.s - e.clientHeight) / 2);
  vista.x = Math.max(-mx, Math.min(mx, vista.x)); vista.y = Math.max(-my, Math.min(my, vista.y));
  m.style.transform = vista.s > 1 ? `translate(${vista.x}px,${vista.y}px) scale(${vista.s})` : ''; $('escena').style.setProperty('--z', 1 / vista.s);
}
function acercar(s, cx, cy) { // manteniendo quieto el punto que se toca
  const r = $('escena').getBoundingClientRect(), x = cx - r.left - r.width / 2, y = cy - r.top - r.height / 2, n = Math.max(1, Math.min(6, s)), k = n / vista.s;
  vista.x = x - (x - vista.x) * k; vista.y = y - (y - vista.y) * k; vista.s = n; mover(); pintar();
}
$('escena').onpointerdown = e => {
  if (e.target.closest('button') || pestana === 'borrar') return;
  dedos.set(e.pointerId, e); $('escena').setPointerCapture(e.pointerId);
  if (dedos.size === 1) { const doble = e.timeStamp - ultToque < 320; ultToque = e.timeStamp; if (doble && comparar == null) { vista.s > 1 ? (centrar(), pintar()) : acercar(2.6, e.clientX, e.clientY); ultToque = 0; } else if (comparar != null) cortina(e); }
  gesto = null;
};
$('escena').onpointermove = e => {
  const a = dedos.get(e.pointerId); if (!a) return; dedos.set(e.pointerId, e);
  if (dedos.size === 2) { const [u, v] = [...dedos.values()], d = Math.hypot(u.clientX - v.clientX, u.clientY - v.clientY), cx = (u.clientX + v.clientX) / 2, cy = (u.clientY + v.clientY) / 2; if (gesto) { vista.x += cx - gesto.cx; vista.y += cy - gesto.cy; acercar(vista.s * d / gesto.d, cx, cy); } gesto = { d, cx, cy }; }
  else if (comparar != null) cortina(e); else if (vista.s > 1) { vista.x += e.clientX - a.clientX; vista.y += e.clientY - a.clientY; mover(); }
};
$('escena').onpointerup = $('escena').onpointercancel = e => { dedos.delete(e.pointerId); gesto = null; };
$('escena').addEventListener('wheel', e => { if (pestana === 'borrar') return; e.preventDefault(); acercar(vista.s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); }, { passive: false });

/* ---------- comparar con la original ---------- */
function ponerComparar(v) {
  comparar = v; const si = v != null, c = $('previa'); c.hidden = $('cortina').hidden = !si; $('antes').setAttribute('aria-pressed', si); $('antes').textContent = si ? 'Dejar de comparar' : 'Comparar';
  if (!si) return; const w = Math.min(original.width, 1600); if (c.width !== w || c.dataset.t !== String(turno)) { const o = copia(original, w, Math.round(w * original.height / original.width)); c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); c.dataset.t = turno; }
  c.style.clipPath = `inset(0 ${100 - v * 100}% 0 0)`; const k = marcoDe(p); $('cortina').style.left = (k[0] + v * (1 - k[0] - k[2])) * 100 + '%';
}
function cortina(e) { const r = $('previa').getBoundingClientRect(); ponerComparar(Math.max(.02, Math.min(.98, (e.clientX - r.left) / r.width))); }

/* ---------- panel ---------- */
const crea = (t, props = {}, ...hijos) => { const { data, ...o } = props, e = Object.assign(document.createElement(t), o); Object.assign(e.dataset, data); e.append(...hijos); return e; };
function abrirPestana(t) {
  pestana = t; $('mensaje').hidden = true;
  for (const b of $('pestanas').children) b.setAttribute('aria-selected', b.dataset.t === t);
  $('pintura').hidden = t !== 'borrar'; $('antes').hidden = t === 'borrar'; if (t === 'borrar') ponerComparar(null);
  montarPanel(); ajustarMarco();
  if (t === 'cara' && rostro === undefined) mirarCara();
  if (t === 'borrar') ojear();
}
async function mirarCara() {
  const mio = turno; estado('Buscando caras…');
  try { await buscarCara(); } catch (e) { console.error(e); if (mio === turno) { rostro = undefined; avisar(navigator.onLine === false ? 'La primera vez hace falta internet.' : 'No he podido mirar la cara. Prueba otra vez.'); } }
  if (!ocupado) estado(null); if (mio === turno && pestana === 'cara') { montarPanel(); if (rostro && !p.cara) cambiar({ ...p, cara: CARAS[1][1] }); }
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const llevar = b => b?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
const grupos = (primera, G, lista, hacer) => crea('div', { className: 'tiras' }, crea('div', { className: 'grupo' }, crea('h3', { textContent: '\u00a0' }), crea('div', {}, hacer(primera))), ...G.map(([g, n]) => crea('div', { className: 'grupo' }, crea('h3', { textContent: n }), crea('div', {}, ...lista.filter(x => x.g === g).map(hacer)))));
function mando(texto, leer, poner) { // deslizador de intensidad
  const r = crea('input', { type: 'range', min: 0, max: 1, step: .01 }); r.leer = leer; r.oninput = () => { p = poner(+r.value); relleno(r); pintar(); }; r.onchange = apuntar;
  return crea('label', { className: 'mando' }, crea('span', { textContent: texto }), r);
}
const PANELES = {
  luz() {
    return [
      grupos({ id: '', nombre: 'Original' }, MOMENTOS.filter(m => ACTIVAS.some(l => l.g === m[0])), ACTIVAS, l => crea('button', { className: 'tira', data: { l: l.id }, onclick: e => { llevar(e.currentTarget); ponerLuz(l.id, p.luz === l.id ? p.version : 1); } },
        l.id ? crea('img', { src: `luces/${l.id}.jpg`, alt: '', width: 176, height: 220, loading: 'lazy' }) : mini(), l.nombre)),
      crea('div', { className: 'pie', data: { si: 'luz', ia: 'no' } }, mando('Intensidad', () => p.fLuz, v => ({ ...p, fLuz: v })), crea('button', { className: 'suave', textContent: 'Luz del otro lado', onclick: () => ponerLuz(p.luz, p.version % 2 + 1) })),
      crea('div', { className: 'pie', data: { si: 'luz', ia: 'si' } }, crea('p', { className: 'nota', textContent: '¿No te convence? Pide otra.' }), crea('button', { className: 'suave', textContent: 'Otra versión', onclick: () => ponerLuz(p.luz, p.version % 3 + 1) })),
      crea('p', { className: 'pie nota', data: { no: 'luz' }, textContent: 'Toca una luz. Puedes probar todas las que quieras.' })];
  },
  camara() {
    return [
      grupos({ id: '', nombre: 'Tu móvil' }, FAMILIAS, CAMARAS, c => crea('button', { className: 'tira', data: { c: c.id }, onclick: e => { llevar(e.currentTarget); cambiar({ ...p, camara: c.id || null, fCam: 1 }); } }, crea('canvas'), c.nombre)),
      crea('div', { className: 'pie', data: { si: 'camara' } }, mando('Intensidad', () => p.fCam, v => ({ ...p, fCam: v })), crea('button', { id: 'fecha', className: 'suave', textContent: 'Fecha', onclick: () => cambiar({ ...p, fecha: !p.fecha }) })),
      crea('p', { className: 'pie nota', data: { no: 'camara' }, textContent: 'Elige con qué cámara se hizo la foto.' })];
  },
  cara() {
    if (rostro === undefined) return [crea('p', { className: 'nota', textContent: 'Buscando caras…' })];
    if (!rostro) return [crea('p', { className: 'nota', textContent: 'No veo ninguna cara de cerca en esta foto.' })];
    return [crea('div', { className: 'ajustes' },
      crea('div', { className: 'fila', role: 'group', ariaLabel: 'Cuánto retocar' }, ...CARAS.map(([n, v], i) => crea('button', { className: 'pincel', textContent: n, data: { cara: i }, onclick: () => cambiar({ ...p, cara: v }) }))),
      ...PARTES.map((n, i) => { const r = crea('input', { type: 'range', min: 0, max: 1, step: .01 }); r.leer = () => p.cara?.[i] ?? 0;
        r.oninput = () => { const v = [...p.cara ?? [0, 0, 0, 0]]; v[i] = +r.value; p = { ...p, cara: v }; relleno(r); pintar(); }; r.onchange = () => { apuntar(); marcar(); };
        return crea('label', { className: 'ajuste' }, crea('span', { textContent: n }), r); }))];
  },
  calidad() {
    if (verDetalle) return [crea('div', { className: 'calidades' }, crea('div', { className: 'titulo' }, crea('p', { textContent: 'Reconstruye el detalle de fotos borrosas, antiguas o de WhatsApp.' }), crea('button', { className: 'suave', textContent: 'Volver', onclick: () => { verDetalle = false; montarPanel(); } })),
      ...CALIDADES.map(([n, t, o]) => crea('button', { className: 'calidad', onclick: () => mejorar(o) }, crea('strong', { textContent: n }), crea('span', { textContent: t }))))];
    const mas = () => crea('button', { className: 'suave', textContent: 'Más detalle', onclick: () => { verDetalle = true; montarPanel(); } });
    return [
      crea('div', { className: 'tiras' }, ...[{ id: '', nombre: 'Original' }, ...ACABADOS].map(a => crea('button', { className: 'tira', data: { a: a.id }, onclick: e => { llevar(e.currentTarget); cambiar({ ...p, pro: a.id || null, fPro: 1 }); } }, crea('canvas'), a.nombre))),
      crea('div', { className: 'pie', data: { si: 'pro' } }, mando('Intensidad', () => p.fPro, v => ({ ...p, fPro: v })), mas()),
      crea('div', { className: 'pie', data: { no: 'pro' } }, crea('p', { className: 'nota', textContent: 'Elige una cámara profesional.' }), mas())];
  },
  borrar() {
    return [crea('div', { className: 'borrador' },
      crea('p', { textContent: 'Pasa el dedo por encima de lo que quieras quitar. No hace falta cubrirlo entero.' }),
      crea('div', { className: 'fila', role: 'group', ariaLabel: 'Tamaño del pincel' }, ...['Fino', 'Medio', 'Grueso'].map((n, i) =>
        crea('button', { className: 'pincel', textContent: n, ariaPressed: String(i === pincel), onclick: e => { pincel = i; [...e.currentTarget.parentNode.children].forEach((b, j) => b.setAttribute('aria-pressed', j === i)); } }))),
      crea('button', { id: 'quitar', className: 'principal', textContent: 'Borrar lo pintado', disabled: !trazos || ocupado, onclick: quitar }))];
  },
  ajustes() {
    return [crea('div', { className: 'ajustes' }, crea('button', { className: 'suave', textContent: 'Arreglar sola', onclick: automatico }), ...AJUSTES.map(([k, n, min]) => {
      const r = crea('input', { type: 'range', min, max: 1, step: .01 }); r.leer = () => p.aj[k];
      r.oninput = () => { p = { ...p, aj: { ...p.aj, [k]: Math.abs(+r.value) < .03 ? 0 : +r.value } }; relleno(r); pintar(); }; r.onchange = apuntar;
      return crea('label', { className: 'ajuste' }, crea('span', { textContent: n }), r);
    }))];
  },
};
function mini() { const c = lienzo(176, 220), k = Math.max(176 / base.width, 220 / base.height), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(base, (176 - base.width * k) / 2, (220 - base.height * k) * .3, base.width * k, base.height * k); return c; }
function montarPanel() { $('panel').dataset.t = pestana; $('panel').replaceChildren(...PANELES[pestana]()); $('panel').scrollTop = 0; marcar(); if (pestana === 'camara' || pestana === 'calidad') miniaturas(); document.querySelector('.tira[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
function relleno(r) {
  const f = v => `calc(15px + (100% - 30px) * ${(v - r.min) / (r.max - r.min)})`, v = +r.value;
  r.style.setProperty('--a', f(Math.min(0, v))); r.style.setProperty('--b', f(Math.max(0, v)));
}
function marcar() {
  document.querySelectorAll('.tira').forEach(b => { const { l, c, a } = b.dataset; b.setAttribute('aria-pressed', (l ?? c ?? a) === ((l != null ? p.luz : c != null ? p.camara : p.pro) || '')); });
  document.querySelectorAll('[data-cara]').forEach(b => b.setAttribute('aria-pressed', igual(CARAS[b.dataset.cara][1], p.cara?.some(v => v) ? p.cara : null)));
  document.querySelectorAll('#panel input[type=range]').forEach(r => { r.value = r.leer(); relleno(r); });
  const conIA = capas.get(p.luz + p.version)?.capa.fus ? 'si' : 'no'; document.querySelectorAll('.pie').forEach(e => e.hidden = e.dataset.si ? !p[e.dataset.si] || !!e.dataset.ia && e.dataset.ia !== conIA : !!p[e.dataset.no]);
  $('fecha')?.setAttribute('aria-pressed', p.fecha);
}
function apuntar() {
  if (igual(p, firme)) return;
  historia.push({ p: firme }); if (historia.length > 40) historia.shift();
  firme = p; $('deshacer').disabled = ocupado;
}
function cambiar(n) { if (n.fecha && !p.fecha) motor.deco(fecha()); p = n; apuntar(); marcar(); ajustarMarco(); }
function deshacer() {
  if (ocupado) return; const h = historia.pop(); if (!h) return;
  if (h.p) p = firme = h.p;
  if (h.base) { base = h.base; motor.foto(base); }
  if (h.trozos) { for (const t of h.trozos.reverse()) base.getContext('2d').putImageData(t.d, t.x, t.y); fotoCambiada(); }
  if (p.fecha) motor.deco(fecha());
  $('deshacer').disabled = !historia.length; marcar(); ajustarMarco(); if (h.base || h.trozos) montarPanel(); rehacerLuz(!!h.trozos);
}
function automatico() { // mira cómo está la foto y corrige lo justo
  const c = copia(base, 96, Math.max(1, Math.round(96 * base.height / base.width))), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, l = [], col = [];
  for (let i = 0; i < d.length; i += 4) { const a = d[i], b = d[i + 1], e = d[i + 2]; l.push((.3 * a + .59 * b + .11 * e) / 255); col.push((Math.max(a, b, e) - Math.min(a, b, e)) / 255); }
  l.sort((a, b) => a - b); const q = x => l[Math.min(l.length - 1, l.length * x | 0)], m = q(.5), sat = col.reduce((a, b) => a + b, 0) / col.length, r = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)) * 100) / 100;
  cambiar({ ...p, aj: { ...p.aj, brillo: r((.47 - m) * .9, -.25, .45), sombras: r((.2 - q(.1)) * 2, 0, .5), luces: r((q(.95) - .86) * 3, 0, .5), contraste: r((.62 - (q(.95) - q(.05))) * .8, 0, .35), viveza: r((.32 - sat) * 1.1, .04, .35), nitidez: .18 } });
}

/* ---------- más calidad ---------- */
let nitidez = null;
async function mejorar(op) {
  if (ocupado) return;
  let sigue = true; const mio = turno; ocupar(true); const frase = 'Sacando detalle a tu foto…', parar = () => { sigue = false; }; estado(frase, null, parar);
  try {
    if (!nitidez) { const [{ crearNitidez }, r] = await Promise.all([import('./nitidez.js'), fetch('modelos/nitidez.bin')]); if (!r.ok) throw new Error('descarga'); await new Promise(z => setTimeout(z, 50)); nitidez = crearNitidez(new Uint8Array(await r.arrayBuffer())); }
    const r = await nitidez.mejorar(base, { ...op, tam: Math.min(op.tam, motor.maximo), seguir: () => sigue, avisar: v => estado(frase, v, parar) });
    if (r && mio === turno) {
      historia.push({ base }); const b = historia.filter(h => h.base); if (b.length > 2) historia.splice(0, historia.indexOf(b[0]) + 1);
      base = copia(r); motor.foto(base); verDetalle = false; montarPanel(); ajustarMarco(); ponerComparar(.5); avisar('Lista. Mueve la raya para comparar.');
    }
  } catch (e) { console.error(e); nitidez?.soltar(); nitidez = null; avisar(navigator.onLine === false ? 'La primera vez hace falta internet.' : 'Este móvil no puede con esa calidad. Prueba con «Rápida».'); }
  ocupar(false); pintar();
}

/* ---------- borrar objetos ---------- */
const cp = $('pintura'), xp = cp.getContext('2d', { willReadFrequently: true });
let ultimo = null;
function limpiarTrazos() {
  cp.width = $('marco').clientWidth || 1; cp.height = $('marco').clientHeight || 1; trazos = false; ultimo = null;
  if ($('quitar')) $('quitar').disabled = true;
}
function trazo(e) {
  const b = cp.getBoundingClientRect(), x = (e.clientX - b.left) * cp.width / b.width, y = (e.clientY - b.top) * cp.height / b.height;
  xp.strokeStyle = '#e5402e'; xp.lineCap = xp.lineJoin = 'round'; xp.lineWidth = [14, 28, 52][pincel];
  xp.beginPath(); xp.moveTo(ultimo?.x ?? x, ultimo?.y ?? y); xp.lineTo(x + .01, y); xp.stroke(); ultimo = { x, y };
  trazos = true; if ($('quitar')) $('quitar').disabled = false;
}
cp.onpointerdown = e => { if (ocupado || !e.isPrimary) return; cp.setPointerCapture(e.pointerId); ultimo = null; trazo(e); };
cp.onpointermove = e => { if (ultimo && e.isPrimary && !ocupado) trazo(e); };
cp.onpointerup = cp.onpointercancel = () => ultimo = null;

const BORRANDO = ['Mirando qué has pintado…', 'Quitándolo…', 'Rellenando con tu propia foto…', 'Mirando que no quede nada raro…', 'Ya casi está…'];
let borrando = false, ojeada = null, cambios = 0, fotosVistas = 0; const numero = new WeakMap(), versionFoto = () => { if (!numero.has(base)) numero.set(base, ++fotosVistas); return numero.get(base) + '.' + cambios; }; // de qué foto se ha adelantado ya el trabajo
async function ojear() { // en silencio, mientras se pinta: así «Borrar» tarda menos
  const mio = versionFoto(); if (ojeada === mio) return; ojeada = mio;
  try { await pedir('traer'); await persona().catch(() => {}); if (mio !== versionFoto() || pestana !== 'borrar') { ojeada = null; return; } const bitmap = await createImageBitmap(copia(base, 1024, 1024)); await pedir('mirar', { bitmap, llave: mio }, [bitmap]); } catch { ojeada = null; }
}
async function quitar() {
  if (ocupado || !trazos) return;
  const w = cp.width, h = cp.height, px = xp.getImageData(0, 0, w, h).data, d = new Uint8Array(w * h); let hay = 0; for (let i = 0; i < d.length; i++) if (px[i * 4 + 3] > 60) { d[i] = 1; hay++; }
  if (hay < 12) { limpiarTrazos(); return; }
  if (clave && !permiso) await pedirPermiso();
  ocupar(true); borrando = true; const mio = base; $('quitar').disabled = true; estado(BORRANDO);
  const trozos = [], x = base.getContext('2d');
  try {
    const m = await persona().catch(() => null), bitmap = await createImageBitmap(base);
    const { T, fallo } = await pedir('borrar', { clave: hayIA() ? clave : '', bitmap, trazos: { d, w, h }, masc: m?.hay ? { hay: true, W: m.W, H: m.H, masc: m.masc.slice() } : null, llave: versionFoto() }, [bitmap]); sinIA(fallo);
    if (mio === base) for (const t of T) { trozos.push({ x: t.x, y: t.y, d: x.getImageData(t.x, t.y, t.w, t.h) }); x.putImageData(new ImageData(t.d, t.w, t.h), t.x, t.y); }
  } catch (e) {
    console.error(e); avisar(navigator.onLine === false ? 'La primera vez, borrar necesita internet.' : 'No he podido borrarlo. Prueba a pintar una zona más pequeña.');
  }
  if (trozos.length && mio === base) {
    historia.push({ trozos, p }); while (historia.filter(t => t.trozos).length > 6) historia.shift();
    rostro = undefined; buscandoCara = null; motor.cara(null); if (p.cara) p = firme = { ...p, cara: null };
    fotoCambiada();
  }
  borrando = false; ocupar(false); limpiarTrazos(); pintar(); if (trozos.length && mio === base) Promise.resolve(rehacerLuz(true)).then(() => pestana === 'borrar' && ojear());
}

/* ---------- guardar ---------- */
const esApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function guardar() {
  if (ocupado) return;
  ponerComparar(null); ocupar(true); estado('Preparando tu foto…');
  await new Promise(r => setTimeout(r, 60));
  try {
    motor.pintar(escena(p), base.width, base.height);
    const blob = await new Promise(r => $('lienzo').toBlob(r, 'image/jpeg', .93));
    if (!blob) throw new Error('jpeg');
    const f = new Date(), dd = n => String(n).padStart(2, '0');
    archivoFinal = new File([blob], `foto-${f.getFullYear()}${dd(f.getMonth() + 1)}${dd(f.getDate())}-${dd(f.getHours())}${dd(f.getMinutes())}${dd(f.getSeconds())}.jpg`, { type: 'image/jpeg' });
    if (urlFinal) URL.revokeObjectURL(urlFinal);
    urlFinal = URL.createObjectURL(blob); $('resultado').src = urlFinal;
    const puede = !!navigator.canShare?.({ files: [archivoFinal] });
    $('compartir').hidden = !puede || esApple;
    $('pista').hidden = !esApple; $('pista').textContent = puede ? 'En el menú que se abre, toca «Guardar imagen». Desde ahí también puedes enviarla.' : 'Mantén el dedo sobre la foto y toca «Guardar en Fotos».';
    $('descargar').hidden = esApple && !puede; $('descargar').textContent = 'Guardar en el móvil';
    $('editor').hidden = true; $('listo').hidden = false; $('listo').querySelector('h2').focus();
  } catch (e) { console.error(e); avisar('No he podido preparar la foto. Inténtalo otra vez.'); }
  ocupar(false); pintar();
}
const compartir = () => navigator.share({ files: [archivoFinal] }).catch(e => { if (e.name !== 'AbortError') avisar('No se ha podido abrir el menú de compartir.'); });

/* ---------- botones ---------- */
if (!motor) { $('elegir').disabled = true; avisar('Este navegador es muy antiguo. Actualízalo o prueba con Chrome.'); }
$('elegir').onclick = $('otra').onclick = () => { $('archivo').value = ''; $('archivo').click(); };
$('archivo').onchange = e => abrir(e.target.files[0]);
$('deshacer').onclick = deshacer; $('guardar').onclick = guardar;
$('antes').onclick = () => ponerComparar(comparar == null ? .5 : null);
$('volver').onclick = () => { $('listo').hidden = true; $('editor').hidden = false; ajustarMarco(); };
$('compartir').onclick = compartir;
$('descargar').onclick = () => {
  if (esApple) return compartir();
  Object.assign(document.createElement('a'), { href: urlFinal, download: archivoFinal.name }).click();
  $('descargar').textContent = 'Guardada en Descargas';
};
$('pestanas').onclick = e => { const b = e.target.closest('button'); if (b && !ocupado) abrirPestana(b.dataset.t); };
// Al cambiar de app, el móvil puede vaciar la memoria gráfica: se vuelve a cargar todo sin perder nada.
$('lienzo').addEventListener('webglcontextlost', e => e.preventDefault());
$('lienzo').addEventListener('webglcontextrestored', () => {
  motor = crearMotor($('lienzo')); if (!base) return;
  motor.foto(base); motor.masc(silueta); motor.cara(rostro ?? null); capaPuesta = null; if (p.fecha) motor.deco(fecha()); pintar();
});

if (motor) {
  caches?.open('modelos-v1').then(async c => { if (!(await c.keys()).length) $('aviso-descarga').hidden = false; }).catch(() => {});
  preparar().catch(() => {});
}
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw'))) {
  const habia = !!navigator.serviceWorker.controller; // versión nueva: se recarga sola si no hay ninguna foto abierta
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !base) location.reload(); });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
