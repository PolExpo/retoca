import { crearMotor, NEUTRO } from './motor.js';

const $ = id => document.getElementById(id);
const ESTILOS = [
  ['Original', {}],
  ['Noche con flash', { noche: 1, flash: .85, sombra: 1, luces: .12, calidez: .1, viveza: .12, contraste: .12, grano: .12 }],
  ['Noche cálida', { noche: .95, flash: .65, sombra: .6, luces: .75, calidez: .2, viveza: .1, grano: .1 }],
  ['Día bonito', { brillo: .22, cielo: .8, viveza: .35, contraste: .15, calidez: .08, flash: .15 }],
  ['Atardecer', { brillo: -.02, calidez: 1, luces: .55, viveza: .4, contraste: .2, flash: .12 }],
  ['Fondo suave', { borroso: .7, brillo: .1, viveza: .1, flash: .1 }],
  ['Cámara antigua', { grano: .4, calidez: .4, contraste: -.2, viveza: -.08, flash: .4, brillo: .08 }],
  ['Blanco y negro', { byn: 1, contraste: .35, grano: .25, flash: .15 }],
];
const AJUSTES = {
  luz: [['brillo', 'Brillo', -1], ['flash', 'Flash', 0], ['sombra', 'Sombra detrás', 0]],
  ambiente: [['noche', 'De noche', 0], ['luces', 'Luces cálidas', 0], ['cielo', 'Cielo azul', 0], ['borroso', 'Fondo borroso', 0]],
  color: [['calidez', 'Frío o cálido', -1], ['viveza', 'Viveza', -1], ['contraste', 'Contraste', -1], ['grano', 'Grano antiguo', 0]],
};

let motor = crearMotor($('lienzo'));
let base = null;            // foto a tamaño completo (canvas), ya con lo borrado
let original = null;        // copia sin tocar, para «Ver antes»
let analisis = null, p = { ...NEUTRO }, firme = p, historia = [], pestana = 'estilos';
let turno = 0, ocupado = false, verAntes = false, trazos = false, pincel = 1, urlFinal = null, archivoFinal = null;

/* ---------- segundo plano ---------- */
const espera = new Map(); let nId = 0, obrero = null, fase = null, progreso = null;
function arrancar() {
  obrero = new Worker('ia.js', { type: 'module' });
  obrero.onmessage = ({ data }) => {
    if (data.fase) { fase = data.fase; pintarEstado(); }
    else if (data.progreso != null) { progreso = data.progreso; pintarEstado(); }
    else if (data.progresoBorrar != null) { if (ocupado) estado('Preparando el borrador, solo la primera vez', data.progresoBorrar); }
    else { const e = espera.get(data.id); espera.delete(data.id); data.error ? e?.no(new Error(data.error)) : e?.si(data.r); }
  };
  obrero.onerror = e => { console.error(e.message); for (const x of espera.values()) x.no(new Error('obrero')); espera.clear(); obrero = null; preparado = null; };
}
function pedir(op, datos = {}, mover = []) {
  if (!obrero) arrancar();
  return new Promise((si, no) => { const id = ++nId; espera.set(id, { si, no }); obrero.postMessage({ id, op, ...datos }, mover); });
}
let preparado = null;
const preparar = () => preparado ??= pedir('preparar').then(() => { progreso = null; $('aviso-descarga').hidden = true; }, e => { preparado = null; progreso = null; throw e; });

function estado(texto, v) {
  $('estado').hidden = !texto; if (!texto) return;
  $('estado-texto').textContent = texto;
  if (v == null) $('barra').removeAttribute('value'); else $('barra').value = v;
}
let analizando = false, enSilencio = false;
function pintarEstado() {
  if (!analizando || ocupado || enSilencio) return;
  if (progreso != null) estado('Preparando, solo la primera vez', progreso);
  else estado(fase === 'fondo' ? 'Mirando el fondo de la foto…' : 'Buscando a la persona…');
}
let tMensaje;
function avisar(t) { const m = $('mensaje'); m.textContent = t; m.hidden = false; clearTimeout(tMensaje); tMensaje = setTimeout(() => m.hidden = true, 5000); }

/* ---------- foto ---------- */
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
async function abrir(archivo) {
  if (!archivo) return;
  const url = URL.createObjectURL(archivo), img = new Image();
  try { img.src = url; await img.decode(); if (!img.naturalWidth) throw 0; }
  catch { avisar('No he podido abrir esa foto. Prueba con otra.'); return; }
  finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, motor.maximo / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
  base = lienzo(w, h);
  const x = base.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
  original = null; analisis = null; historia = []; p = { ...NEUTRO }; firme = p; verAntes = false; $('antes').setAttribute('aria-pressed', false); $('antes').textContent = 'Ver antes';
  motor.foto(base); motor.mapa(null);
  $('inicio').hidden = $('listo').hidden = true; $('editor').hidden = false;
  $('deshacer').disabled = true;
  abrirPestana('estilos'); ajustarMarco();
  analizar();
}
async function analizar(silencioso) {
  const mio = ++turno; analizando = true; enSilencio = !!silencioso; fase = null; pintarEstado();
  try {
    await preparar();
    if (mio !== turno) return;
    const k = Math.min(1, 1100 / Math.max(base.width, base.height));
    const c = lienzo(Math.round(base.width * k), Math.round(base.height * k)), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(base, 0, 0, c.width, c.height);
    const bitmap = await createImageBitmap(c);
    const r = await pedir('analizar', { bitmap }, [bitmap]);
    if (mio !== turno) return;
    analisis = r; motor.mapa(r);
  } catch (e) {
    if (mio !== turno) return;
    console.error(e); avisar(navigator.onLine === false ? 'La primera vez hace falta internet. Conéctate y vuelve a elegir la foto.' : 'No he podido preparar el fondo de la foto. Los colores sí funcionan.');
  } finally {
    if (mio === turno) { analizando = false; if (!ocupado) estado(null); pintar(); miniaturas(); }
  }
}

/* ---------- dibujo ---------- */
let cola = 0;
function pintar() { cola ||= requestAnimationFrame(() => { cola = 0; dibujar(); }); }
function dibujar() {
  if (!base || $('editor').hidden) return;
  const m = $('marco'), d = Math.min(devicePixelRatio || 1, 2.5), w = Math.min(base.width, Math.round(m.clientWidth * d), 1500), h = Math.round(w * base.height / base.width);
  if (w < 2) return;
  motor.pintar(verAntes ? NEUTRO : p, w, h);
}
function ajustarMarco() {
  if (!base || $('editor').hidden) return;
  const e = $('escena'), W = e.clientWidth, H = e.clientHeight, k = Math.min(W / base.width, H / base.height);
  const m = $('marco'), w = Math.floor(base.width * k), h = Math.floor(base.height * k);
  if (m.clientWidth !== w || m.clientHeight !== h) { m.style.width = w + 'px'; m.style.height = h + 'px'; limpiarTrazos(); }
  pintar();
}
new ResizeObserver(ajustarMarco).observe($('escena'));

function miniaturas() {
  const cs = [...document.querySelectorAll('.estilo canvas')]; if (!cs.length || !base) return;
  const w = 216, k = Math.max(w / base.width, 270 / base.height), W = Math.round(base.width * k), H = Math.round(base.height * k);
  cs.forEach((c, i) => {
    motor.pintar({ ...NEUTRO, ...ESTILOS[i][1] }, W, H);
    c.width = w; c.height = 270; c.getContext('2d').drawImage($('lienzo'), (W - w) / 2, (H - 270) * .3, w, 270, 0, 0, w, 270);
  });
  dibujar();
}

/* ---------- panel ---------- */
const crea = (t, props = {}, ...hijos) => { const e = Object.assign(document.createElement(t), props); e.append(...hijos); return e; };
function abrirPestana(t) {
  pestana = t;
  for (const b of $('pestanas').children) b.setAttribute('aria-selected', b.dataset.t === t);
  $('pintura').hidden = t !== 'borrar'; $('antes').hidden = t === 'borrar'; if (t === 'borrar') ponerAntes(false);
  limpiarTrazos(); montarPanel();
}
const igual = (a, b) => Object.keys(NEUTRO).every(k => Math.abs(a[k] - b[k]) < .005);
function montarPanel() {
  const panel = $('panel');
  if (pestana === 'estilos') {
    panel.replaceChildren(crea('div', { className: 'tiras' }, ...ESTILOS.map(([n, v]) => {
      const b = crea('button', { className: 'estilo', onclick: () => cambiar({ ...NEUTRO, ...v }) }, crea('canvas'), n);
      return b;
    })));
    miniaturas(); marcar();
  } else if (pestana === 'borrar') {
    panel.replaceChildren(crea('div', { className: 'borrador' },
      crea('p', { textContent: 'Pinta con el dedo encima de lo que quieras quitar.' }),
      crea('div', { className: 'fila', role: 'group', ariaLabel: 'Tamaño del pincel' }, ...['Fino', 'Medio', 'Grueso'].map((n, i) =>
        crea('button', { className: 'pincel', textContent: n, ariaPressed: String(i === pincel), onclick: e => { pincel = i; [...e.currentTarget.parentNode.children].forEach((b, j) => b.setAttribute('aria-pressed', j === i)); } }))),
      crea('button', { id: 'quitar', className: 'principal', textContent: 'Borrar lo pintado', disabled: !trazos || ocupado, onclick: quitar })));
  } else {
    panel.replaceChildren(crea('div', { className: 'ajustes' }, ...AJUSTES[pestana].map(([k, n, min]) => {
      const r = crea('input', { type: 'range', min, max: 1, step: .01 }); r.dataset.k = k;
      r.oninput = () => { p = { ...p, [k]: Math.abs(+r.value) < .03 ? 0 : +r.value }; relleno(r); if (verAntes) ponerAntes(false); pintar(); };
      r.onchange = () => apuntar();
      return crea('label', { className: 'ajuste' }, crea('span', { textContent: n }), r);
    })));
    marcar();
  }
}
function relleno(r) {
  const f = v => `calc(15px + (100% - 30px) * ${(v - r.min) / (r.max - r.min)})`, v = +r.value;
  r.style.setProperty('--a', f(Math.min(0, v))); r.style.setProperty('--b', f(Math.max(0, v)));
}
function marcar() {
  document.querySelectorAll('.estilo').forEach((b, i) => b.setAttribute('aria-pressed', igual(p, { ...NEUTRO, ...ESTILOS[i][1] })));
  document.querySelectorAll('.ajuste input').forEach(r => { r.value = p[r.dataset.k]; relleno(r); });
}
function apuntar() {
  if (igual(p, firme)) return;
  historia.push({ p: firme }); if (historia.length > 40) historia.shift();
  firme = p; $('deshacer').disabled = false;
}
function cambiar(n) { p = n; apuntar(); ponerAntes(false); marcar(); pintar(); }
function deshacer() {
  const h = historia.pop(); if (!h || ocupado) return;
  if (h.p) { p = firme = h.p; }
  else { for (const t of h.trozos.reverse()) base.getContext('2d').putImageData(t.d, t.x, t.y); motor.foto(base); analizar(true); }
  $('deshacer').disabled = !historia.length; ponerAntes(false); marcar(); pintar();
}

/* ---------- ver antes ---------- */
function ponerAntes(v) {
  if (v === verAntes) return;
  verAntes = v; $('antes').setAttribute('aria-pressed', v); $('antes').textContent = v ? 'Ver después' : 'Ver antes';
  if (original) motor.foto(v ? original : base);
  pintar();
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

function zonas() { // separa lo pintado en manchas independientes
  const w = cp.width, h = cp.height, d = xp.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  let total = 0, enPersona = 0;
  const per = i => { if (!analisis?.hay) return 0; const x = Math.min(analisis.W - 1, ((i % w) + .5) * analisis.W / w | 0), y = Math.min(analisis.H - 1, ((i / w | 0) + .5) * analisis.H / h | 0); return analisis.datos[(y * analisis.W + x) * 4 + 2]; };
  for (let i = 0; i < m.length; i++) if (d[i * 4 + 3] > 60) { m[i] = 1; total++; if (per(i) > .5) enPersona++; }
  // Si casi todo lo pintado está fuera de la persona, no se la toca aunque el dedo la roce.
  if (enPersona < total * .6) for (let i = 0; i < m.length; i++) if (m[i] && per(i) > .4) m[i] = 0;
  const res = [], visto = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) if (m[i] && !visto[i]) {
    const pila = [i], px = []; visto[i] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (pila.length) {
      const j = pila.pop(), x = j % w, y = j / w | 0; px.push(j);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (a >= 0 && b >= 0 && a < w && b < h && m[b * w + a] && !visto[b * w + a]) { visto[b * w + a] = 1; pila.push(b * w + a); }
    }
    if (px.length > 12) res.push({ px, x0, x1, y0, y1 });
  }
  return { res, w, h, m };
}
async function quitar() {
  if (ocupado || !trazos) return;
  const { res, w, h, m } = zonas(); if (!res.length) { limpiarTrazos(); return; }
  ocupado = true; const mio = base; $('quitar').disabled = $('deshacer').disabled = $('guardar').disabled = $('otra').disabled = true;
  estado('Borrando…');
  const trozos = [], x = base.getContext('2d'), k = base.width / w;
  original ??= (() => { const c = lienzo(base.width, base.height); c.getContext('2d').drawImage(base, 0, 0); return c; })();
  const todo = lienzo(w, h); { const c = todo.getContext('2d'), d = c.createImageData(w, h); for (let i = 0; i < m.length; i++) if (m[i]) d.data[i * 4 + 3] = 255; c.putImageData(d, 0, 0); }
  try {
    for (const z of res) {
      // Recorte cuadrado con contexto alrededor de la mancha
      const lado = Math.round(Math.min(Math.max((Math.max(z.x1 - z.x0, z.y1 - z.y0) + 1) * k * 2.4, 320), Math.max(base.width, base.height)));
      const cx = (z.x0 + z.x1 + 1) / 2 * k, cy = (z.y0 + z.y1 + 1) / 2 * k;
      const L = Math.min(lado, base.width), A = Math.min(lado, base.height);
      const sx = Math.round(Math.min(Math.max(0, cx - L / 2), base.width - L)), sy = Math.round(Math.min(Math.max(0, cy - A / 2), base.height - A));
      const c = lienzo(512, 512), q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high';
      q.drawImage(base, sx, sy, L, A, 0, 0, 512, 512);
      const rgba = q.getImageData(0, 0, 512, 512).data;
      const mc = lienzo(512, 512), mq = mc.getContext('2d', { willReadFrequently: true });
      mq.drawImage(todo, sx / k, sy / k, L / k, A / k, 0, 0, 512, 512);
      const md = mq.getImageData(0, 0, 512, 512).data; let masc = new Uint8Array(512 * 512);
      for (let i = 0; i < masc.length; i++) masc[i] = md[i * 4 + 3] > 20 ? 1 : 0;
      masc = Uint8Array.from(suavizar(masc, 512, 4), v => v > .02 ? 1 : 0); // un poco más ancho que el trazo
      const r = await pedir('borrar', { rgba, masc });
      estado('Borrando…');
      // Pega solo lo pintado, con el borde difuminado
      const parche = lienzo(512, 512), pq = parche.getContext('2d'), al = suavizar(masc, 512, 3);
      for (let i = 0; i < masc.length; i++) r[i * 4 + 3] = Math.round(255 * Math.min(1, al[i] * 2));
      pq.putImageData(new ImageData(r, 512, 512), 0, 0);
      trozos.push({ x: sx, y: sy, d: x.getImageData(sx, sy, L, A) });
      x.imageSmoothingQuality = 'high'; x.drawImage(parche, 0, 0, 512, 512, sx, sy, L, A);
    }
  } catch (e) {
    console.error(e); avisar(navigator.onLine === false ? 'La primera vez, borrar necesita internet.' : 'No he podido borrarlo. Prueba a pintar una zona más pequeña.');
  }
  ocupado = false; estado(null); $('guardar').disabled = $('otra').disabled = false;
  if (trozos.length && mio === base) { historia.push({ trozos }); while (historia.filter(t => t.trozos).length > 6) historia.shift(); motor.foto(base); analizar(true); }
  $('deshacer').disabled = !historia.length; limpiarTrazos(); pintar();
}
function suavizar(m, n, r) {
  const t = new Float32Array(n * n), o = new Float32Array(n * n), k = 2 * r + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) s += m[y * n + Math.min(n - 1, Math.max(0, x + i))]; t[y * n + x] = s / k; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[Math.min(n - 1, Math.max(0, y + i)) * n + x]; o[y * n + x] = s / k; }
  return o;
}

/* ---------- guardar ---------- */
const esApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function guardar() {
  if (ocupado) return;
  ponerAntes(false); estado('Preparando tu foto…'); $('guardar').disabled = true;
  await new Promise(r => setTimeout(r, 60));
  try {
    motor.pintar(p, base.width, base.height);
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
  estado(null); $('guardar').disabled = false; pintar();
}
const compartir = () => navigator.share({ files: [archivoFinal] }).catch(e => { if (e.name !== 'AbortError') avisar('No se ha podido abrir el menú de compartir.'); });

/* ---------- botones ---------- */
if (!motor) { $('elegir').disabled = true; avisar('Este navegador es muy antiguo. Actualízalo o prueba con Chrome.'); }
$('elegir').onclick = $('otra').onclick = () => { $('archivo').value = ''; $('archivo').click(); };
$('archivo').onchange = e => abrir(e.target.files[0]);
$('deshacer').onclick = deshacer; $('guardar').onclick = guardar;
$('antes').onclick = () => ponerAntes(!verAntes);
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
  motor.foto(verAntes && original ? original : base); motor.mapa(analisis); pintar();
});

if (motor) {
  caches?.open('modelos-v1').then(c => c.keys()).then(k => { if (k.length < 2) $('aviso-descarga').hidden = false; }).catch(() => {});
  preparar().catch(() => {});
}
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw'))) navigator.serviceWorker.register('sw.js').catch(() => {});
