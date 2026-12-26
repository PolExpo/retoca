// Cada cámara imita una de verdad: lente, película o sensor, revelado y grano. Los valores son los del motor (CAMARA0).
const S = (...p) => [[0, p[0]], [.12, p[1]], [.25, p[2]], [.5, p[3]], [.75, p[4]], [.9, p[5]], [1, p[6]]];
const CLASICO = [.38, .42, .20], ROJO = [.52, .36, .12]; // cómo ve los colores el blanco y negro

export const CAMARAS = [
  { id: 'profesional', nombre: 'Profesional', p: {
    ev: 0.02, mat: [1.08, -.05, -.03, -.03, 1.05, -.02, -.01, -.06, 1.07], curvas: [S(0, .095, .232, .515, .79, .925, .992)],
    sat: 1.02, piel: .25, sats: [1.02, .92, 1.02], afilado: 0.35, vin: .1 } },
  { id: 'alemana', nombre: 'Alemana', p: {
    ev: -0.2, wb: [1.015, 1, .985], mat: [1.14, -.10, -.04, -.05, 1.08, -.03, -.02, -.10, 1.12], curvas: [S(.004, .07, .2, .505, .80, .935, .985)],
    sat: 0.84, sats: [1.18, .82, .9], tonos: [-.004, -.012, 0], piel: .2, tinteS: [0, .002, .008], afilado: .42, vin: 0.42, grano: .035 } },
  { id: 'retrato', nombre: 'Retrato', p: {
    ev: 0.08, wb: [1.03, 1, .955], mat: [1.02, .01, -.03, .02, .97, .01, .01, .02, .97],
    curvas: [S(.035, .135, .272, .545, .795, .915, .972), S(.034, .128, .262, .532, .785, .908, .968), S(.042, .135, .262, .515, .757, .882, .945)],
    sat: .9, piel: .5, tonos: [.006, -.035, -.01], sats: [.95, .74, .8], halo: .1, bloom: .05, blando: .25, grano: .085, granoT: 1.05, granoC: .4 } },
  { id: 'dorado', nombre: 'Carrete dorado', p: {
    ev: 0.02, wb: [1.045, 1.005, .93], mat: [1.06, -.03, -.03, 0, 1.02, -.02, 0, -.04, 1.04],
    curvas: [S(.035, .125, .27, .56, .82, .935, .985), S(.034, .115, .25, .53, .79, .912, .968), S(.03, .1, .222, .486, .742, .878, .948)],
    sat: 1.1, piel: .2, tonos: [.01, -.03, -.012], sats: [1.1, .9, .9], halo: .18, bloom: .06, blando: .5, esquinas: .8, vin: .16, grano: .115, granoT: 1.2, granoC: .45 } },
  { id: 'verde', nombre: 'Japonesa', p: {
    ev: 0.02, wb: [.985, 1.02, 1], mat: [1.05, -.04, -.01, -.02, 1.05, -.03, -.01, -.02, 1.03],
    curvas: [S(.022, .092, .222, .515, .795, .92, .975), S(.034, .118, .256, .54, .802, .92, .972), S(.045, .13, .262, .525, .775, .895, .955)],
    sat: 1.02, piel: -.35, tonos: [-.008, .028, -.015], sats: [1.02, 1.08, .95], halo: .1, blando: .4, vin: .12, grano: .12, granoT: 1.15, granoC: .5 } },
  { id: 'diapositiva', nombre: 'Diapositiva', p: {
    ev: -0.12, wb: [.995, 1, 1.02], mat: [1.2, -.13, -.07, -.07, 1.16, -.09, -.04, -.14, 1.18],
    curvas: [S(0, .052, .175, .505, .825, .95, .996), S(0, .055, .178, .5, .815, .945, .994), S(.008, .072, .198, .51, .812, .94, .99)],
    sat: 1.1, piel: .1, tonos: [0, .008, .006], sats: [1.05, 1.05, 1.12], halo: .06, vin: .22, grano: .05, granoT: .9, afilado: .18 } },
  { id: 'cine', nombre: 'Cine de noche', p: {
    ev: -0.08, wb: [.9, 1, 1.16], mat: [1.04, -.02, -.02, -.02, 1.03, -.01, 0, .01, .99],
    curvas: [S(.028, .1, .225, .512, .795, .925, .98), S(.034, .11, .24, .522, .795, .922, .975), S(.05, .13, .258, .522, .775, .9, .96)],
    sat: .96, piel: .25, tonos: [.012, .025, -.02], sats: [1.08, .85, .95], tinteS: [-.008, .004, .012], halo: 1.0, haloCol: [1, .24, .06], bloom: .22, blando: .4, vin: .14, grano: .13, granoT: 1.15, granoC: .4 } },
  { id: 'desechable', nombre: 'Desechable', p: {
    ev: 0.02, wb: [1.02, 1.01, .965], mat: [1.08, -.05, -.03, -.02, 1.05, -.03, -.01, -.03, 1.04],
    curvas: [S(.04, .108, .248, .565, .855, .962, .995), S(.05, .12, .255, .555, .835, .945, .985), S(.05, .115, .238, .518, .792, .915, .965)],
    sat: 1.08, piel: 0, tonos: [.006, .008, -.02], sats: [1.12, .95, .95], halo: .35, bloom: .16, blando: 1.7, esquinas: 4.5, ca: 0.9, vin: .3, haz: .35, grano: .19, granoT: 1.5, granoC: .55 } },
  { id: 'compacta', nombre: 'Digital 2005', p: {
    ev: 0, wb: [1, .998, 1.02], mat: [1.16, -.10, -.06, -.06, 1.12, -.06, -.02, -.10, 1.12],
    curvas: [S(.012, .088, .232, .55, .84, .958, 1), S(.01, .086, .228, .542, .832, .954, 1), S(.02, .1, .244, .555, .84, .958, 1)],
    sat: 1.1, piel: .05, sats: [1.06, 1.02, 1.12], bloom: .1, blando: .75, esquinas: 1.2, ca: 0.6, vin: .1, ruido: .3, afilado: 1.35 } },
  { id: 'fiesta', nombre: 'Flash de fiesta', p: {
    ev: 0.02, wb: [1, .995, 1.02], mat: [1.14, -.09, -.05, -.05, 1.10, -.05, -.02, -.08, 1.10],
    curvas: [S(0, .04, .152, .52, .852, .966, 1), S(0, .039, .147, .506, .84, .96, 1), S(.006, .05, .162, .512, .838, .956, 1)],
    sat: 1.02, piel: .1, sats: [1.05, .95, 1.05], bloom: .16, blando: .6, ca: 0.6, haz: .95, vin: .15, ruido: .24, afilado: 1 } },
  { id: 'instantanea', nombre: 'Instantánea', p: {
    ev: 0.06, wb: [1.01, 1.01, .985], mat: [.95, .04, .01, .02, .95, .03, .02, .05, .93],
    curvas: [S(.085, .165, .295, .555, .79, .895, .945), S(.095, .178, .305, .555, .782, .888, .94), S(.115, .195, .31, .53, .738, .845, .9)],
    sat: .88, piel: .1, tonos: [.008, -.015, -.03], sats: [1, .8, .8], bloom: .22, blando: 1.8, esquinas: 1.6, vin: .34, haz: .15, grano: .06, granoT: 1.9, granoC: .3, marco: [.055, .06, .055, .19] } },
  { id: 'setenta', nombre: 'Años 70', p: {
    ev: 0.02, wb: [1.08, 1, .86], mat: [.98, .03, -.01, .03, .93, .04, .02, .06, .92],
    curvas: [S(.115, .2, .335, .6, .825, .915, .96), S(.08, .158, .285, .54, .77, .872, .925), S(.09, .16, .27, .485, .682, .782, .84)],
    sat: .82, piel: -.1, tonos: [.014, -.04, -.03], sats: [1.05, .75, .7], halo: .2, bloom: .14, blando: 1.1, esquinas: 1.5, vin: .28, grano: .12, granoT: 1.5, granoC: .3 } },
  { id: 'blanco', nombre: 'Blanco y negro', p: {
    ev: .06, bn: CLASICO, curvas: [S(.018, .095, .225, .52, .80, .925, .98)],
    tinteS: [.006, .003, -.002], tinteL: [.004, .002, -.004], halo: .12, haloCol: [1, 1, 1], bloom: .05, blando: .3, vin: .18, grano: .15, granoT: 1.15 } },
  { id: 'reportero', nombre: 'Reportero', p: {
    ev: -0.02, bn: ROJO, curvas: [S(0, .03, .135, .52, .855, .955, .988)],
    halo: .1, haloCol: [1, 1, 1], blando: .35, vin: .42, grano: .3, granoT: 1.5, afilado: .35 } },
];
