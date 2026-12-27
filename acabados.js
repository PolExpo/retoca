// Acabados de cámara profesional. Los valores son los del motor (PRO0). La exposición y los blancos se miden en cada foto.
export const ACABADOS = [
  { id: 'reflex', nombre: 'Réflex', p: { pAuto: .9, pRango: .55, pRelieve: 0.53, pFino: 0.64, pLimpia: .5, pCurva: .38, pViveza: .22, pPiel: .12, pCielo: .35, pSujeto: .4 } },
  { id: 'estudio', nombre: 'Estudio', p: { pAuto: .9, pRango: .45, pRelieve: 0.26, pFino: 0.48, pLimpia: .6, pCurva: .42, pViveza: .08, pPiel: .3, pVin: .3, pSujeto: 1, pTono: [1.02, 1, .975], pLuz: [.008, .003, -.006] } },
  { id: 'portada', nombre: 'Portada', p: { pAuto: 1, pRango: .45, pRelieve: 0.44, pFino: 0.8, pLimpia: .5, pCurva: .7, pViveza: .16, pPiel: .22, pSujeto: .75, pTono: [1.1, 1.1, 1.12], pSombra: [-.004, 0, .008] } },
  { id: 'formato', nombre: 'Gran formato', p: { pAuto: .8, pRango: .8, pRelieve: 0.75, pFino: 0.88, pLimpia: .4, pCurva: .3, pViveza: -.02, pPiel: .18, pCielo: .45, pSujeto: .3, pMate: .15 } },
  { id: 'paisaje', nombre: 'Paisaje', p: { pAuto: .8, pRango: .85, pRelieve: 0.88, pFino: 0.84, pLimpia: .4, pCurva: .45, pViveza: .45, pCielo: .9 } },
  { id: 'deporte', nombre: 'Reportaje', p: { pAuto: .8, pRango: .5, pRelieve: 0.92, pFino: 0.96, pLimpia: .3, pCurva: .6, pViveza: -.14, pVin: .24, pSujeto: .3, pTono: [.985, 1, 1.02] } },
  { id: 'cinedigital', nombre: 'Cine', p: { pAuto: .7, pRango: .7, pRelieve: 0.37, pFino: 0.4, pLimpia: .5, pCurva: .5, pViveza: -.08, pPiel: .35, pVin: .32, pSujeto: .75, pMate: .6, pSombra: [-.024, .006, .034], pLuz: [.03, .008, -.03] } },
  { id: 'nocturna', nombre: 'Noche limpia', p: { pAuto: 1.15, pRango: .85, pRelieve: 0.35, pFino: 0.4, pLimpia: 1, pCurva: .3, pViveza: .16, pPiel: .2, pSujeto: .35 } },
];
// Mide cómo está la foto: cuánta luz le falta y qué tinte tiene
export function medir(d, cerca) { // d: la foto en pequeño; cerca: trozos a tamaño real, para medir el ruido
  const L = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }, l = [], s = [0, 0, 0]; let n = 0;
  for (let i = 0; i < d.length; i += 4) { const r = L(d[i]), g = L(d[i + 1]), b = L(d[i + 2]), y = .2126 * r + .7152 * g + .0722 * b, M = Math.max(d[i], d[i + 1], d[i + 2]), m = Math.min(d[i], d[i + 1], d[i + 2]); l.push(y); if (M > 40 && M < 250 && (M - m) / M < .28) { s[0] += r; s[1] += g; s[2] += b; n++; } }
  l.sort((a, b) => a - b); const q = x => l[Math.min(l.length - 1, l.length * x | 0)], log = l.reduce((t, v) => t + Math.log2(v + .004), 0) / l.length;
  // sube las fotos oscuras sin quemar lo claro; una foto ya bien expuesta casi no cambia
  let ev = Math.max(-.5, Math.min(1.5, (-2.45 - log) * .55)); if (ev > 0) ev = Math.min(ev, Math.max(.12, Math.log2(.92 / (q(.97) + .02)) * .75 + .1)); else ev *= .15; // una escena clara es así, no hay que apagarla
  const wb = [1, 1, 1]; if (n > l.length * .06) { const g = s[1] / n; for (const c of [0, 2]) wb[c] = Math.max(.84, Math.min(1.2, (g / (s[c] / n)) ** (s[2] > s[0] ? .18 : .5))); const y = .2126 * wb[0] + .7152 + .0722 * wb[2]; for (let c = 0; c < 3; c++) wb[c] /= y; }
  let quema = l.filter(v => v > .86).length / l.length; quema = Math.max(0, Math.min(1, (quema - .06) / .3)); // cuánta foto está ya quemada: las cámaras no la aclaran más
  let ruido = 0; if (cerca) { const { data: q, width: w, height: h } = cerca, r = []; // en las zonas más lisas, lo que cambia de un punto a otro es ruido
    for (let y = 1; y + 9 < h; y += 8) for (let x = 1; x + 9 < w; x += 8) { let s = 0, m = 0; for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { const i = ((y + b) * w + x + a) * 4 + 1; s += Math.abs(4 * q[i] - q[i - 4] - q[i + 4] - q[i - w * 4] - q[i + w * 4]); m += q[i]; } if (m > 64 * 14 && m < 64 * 235) r.push(s / 64); }
    r.sort((a, b) => a - b); ruido = Math.max(0, Math.min(1, ((r[r.length * .25 | 0] ?? 0) - 7) / 16)); }
  return { ev, wb, ruido, quema };
}
