// Cada cámara imita una de verdad: lente, película o sensor, revelado y grano. Los valores son los del motor (CAMARA0).
const S = (...p) => [[0, p[0]], [.12, p[1]], [.25, p[2]], [.5, p[3]], [.75, p[4]], [.9, p[5]], [1, p[6]]];
const CLASICO = [.38, .42, .20], ROJO = [.52, .36, .12]; // cómo ve los colores el blanco y negro

export const CAMARAS = [
  { id: 'profesional', g: 'clasica', nombre: 'Profesional', p: {
    ev: 0.02, mat: [1.08, -.05, -.03, -.03, 1.05, -.02, -.01, -.06, 1.07], curvas: [S(0, .095, .232, .515, .79, .925, .992)],
    sat: 1.02, piel: .25, sats: [1.02, .92, 1.02], afilado: 0.35, vin: .1 } },
  { id: 'alemana', g: 'clasica', nombre: 'Alemana', p: {
    ev: -0.2, wb: [1.015, 1, .985], mat: [1.14, -.10, -.04, -.05, 1.08, -.03, -.02, -.10, 1.12], curvas: [S(.004, .07, .2, .505, .80, .935, .985)],
    sat: 0.84, sats: [1.18, .82, .9], tonos: [-.004, -.012, 0], piel: .2, tinteS: [0, .002, .008], afilado: .42, vin: 0.42, grano: .035 } },
  { id: 'retrato', g: 'carrete', nombre: 'Retrato', p: {
    ev: 0.08, wb: [1.03, 1, .955], mat: [1.02, .01, -.03, .02, .97, .01, .01, .02, .97],
    curvas: [S(.035, .135, .272, .545, .795, .915, .972), S(.034, .128, .262, .532, .785, .908, .968), S(.042, .135, .262, .515, .757, .882, .945)],
    sat: .9, piel: .5, tonos: [.006, -.035, -.01], sats: [.95, .74, .8], halo: .1, bloom: .05, blando: .25, grano: .085, granoT: 1.05, granoC: .4 } },
  { id: 'dorado', g: 'carrete', nombre: 'Carrete dorado', p: {
    ev: 0.02, wb: [1.045, 1.005, .93], mat: [1.06, -.03, -.03, 0, 1.02, -.02, 0, -.04, 1.04],
    curvas: [S(.035, .125, .27, .56, .82, .935, .985), S(.034, .115, .25, .53, .79, .912, .968), S(.03, .1, .222, .486, .742, .878, .948)],
    sat: 1.1, piel: .2, tonos: [.01, -.03, -.012], sats: [1.1, .9, .9], halo: .18, bloom: .06, blando: .5, esquinas: .8, vin: .16, grano: .115, granoT: 1.2, granoC: .45 } },
  { id: 'verde', g: 'carrete', nombre: 'Japonesa', p: {
    ev: 0.02, wb: [.985, 1.02, 1], mat: [1.05, -.04, -.01, -.02, 1.05, -.03, -.01, -.02, 1.03],
    curvas: [S(.022, .092, .222, .515, .795, .92, .975), S(.034, .118, .256, .54, .802, .92, .972), S(.045, .13, .262, .525, .775, .895, .955)],
    sat: 1.02, piel: -.35, tonos: [-.008, .028, -.015], sats: [1.02, 1.08, .95], halo: .1, blando: .4, vin: .12, grano: .12, granoT: 1.15, granoC: .5 } },
  { id: 'diapositiva', g: 'carrete', nombre: 'Diapositiva', p: {
    ev: -0.12, wb: [.995, 1, 1.02], mat: [1.2, -.13, -.07, -.07, 1.16, -.09, -.04, -.14, 1.18],
    curvas: [S(0, .052, .175, .505, .825, .95, .996), S(0, .055, .178, .5, .815, .945, .994), S(.008, .072, .198, .51, .812, .94, .99)],
    sat: 1.1, piel: .1, tonos: [0, .008, .006], sats: [1.05, 1.05, 1.12], halo: .06, vin: .22, grano: .05, granoT: .9, afilado: .18 } },
  { id: 'cine', g: 'carrete', nombre: 'Cine de noche', p: {
    ev: -0.08, wb: [.9, 1, 1.16], mat: [1.04, -.02, -.02, -.02, 1.03, -.01, 0, .01, .99],
    curvas: [S(.028, .1, .225, .512, .795, .925, .98), S(.034, .11, .24, .522, .795, .922, .975), S(.05, .13, .258, .522, .775, .9, .96)],
    sat: .96, piel: .25, tonos: [.012, .025, -.02], sats: [1.08, .85, .95], tinteS: [-.008, .004, .012], halo: 1.0, haloCol: [1, .24, .06], bloom: .22, blando: .4, vin: .14, grano: .13, granoT: 1.15, granoC: .4 } },
  { id: 'desechable', g: 'carrete', nombre: 'Desechable', p: {
    ev: 0.02, wb: [1.02, 1.01, .965], mat: [1.08, -.05, -.03, -.02, 1.05, -.03, -.01, -.03, 1.04],
    curvas: [S(.04, .108, .248, .565, .855, .962, .995), S(.05, .12, .255, .555, .835, .945, .985), S(.05, .115, .238, .518, .792, .915, .965)],
    sat: 1.08, piel: 0, tonos: [.006, .008, -.02], sats: [1.12, .95, .95], halo: .35, bloom: .16, blando: 1.7, esquinas: 4.5, ca: 0.9, vin: .3, haz: .35, grano: .19, granoT: 1.5, granoC: .55 } },
  { id: 'compacta', g: 'dosmil', nombre: 'Digital 2005', p: {
    ev: 0, wb: [1, .998, 1.02], mat: [1.16, -.10, -.06, -.06, 1.12, -.06, -.02, -.10, 1.12],
    curvas: [S(.012, .088, .232, .55, .84, .958, 1), S(.01, .086, .228, .542, .832, .954, 1), S(.02, .1, .244, .555, .84, .958, 1)],
    sat: 1.1, piel: .05, sats: [1.06, 1.02, 1.12], bloom: .1, blando: .75, esquinas: 1.2, ca: 0.6, vin: .1, ruido: .3, afilado: 1.35 } },
  { id: 'fiesta', g: 'dosmil', nombre: 'Flash de fiesta', p: {
    ev: 0.02, wb: [1, .995, 1.02], mat: [1.14, -.09, -.05, -.05, 1.10, -.05, -.02, -.08, 1.10],
    curvas: [S(0, .04, .152, .52, .852, .966, 1), S(0, .039, .147, .506, .84, .96, 1), S(.006, .05, .162, .512, .838, .956, 1)],
    sat: 1.02, piel: .1, sats: [1.05, .95, 1.05], bloom: .16, blando: .6, ca: 0.6, haz: .95, vin: .15, ruido: .24, afilado: 1 } },
  { id: 'instantanea', g: 'carrete', nombre: 'Instantánea', p: {
    ev: 0.06, wb: [1.01, 1.01, .985], mat: [.95, .04, .01, .02, .95, .03, .02, .05, .93],
    curvas: [S(.085, .165, .295, .555, .79, .895, .945), S(.095, .178, .305, .555, .782, .888, .94), S(.115, .195, .31, .53, .738, .845, .9)],
    sat: .88, piel: .1, tonos: [.008, -.015, -.03], sats: [1, .8, .8], bloom: .22, blando: 1.8, esquinas: 1.6, vin: .34, haz: .15, grano: .06, granoT: 1.9, granoC: .3, marco: [.055, .06, .055, .19] } },
  { id: 'setenta', g: 'carrete', nombre: 'Años 70', p: {
    ev: 0.02, wb: [1.08, 1, .86], mat: [.98, .03, -.01, .03, .93, .04, .02, .06, .92],
    curvas: [S(.115, .2, .335, .6, .825, .915, .96), S(.08, .158, .285, .54, .77, .872, .925), S(.09, .16, .27, .485, .682, .782, .84)],
    sat: .82, piel: -.1, tonos: [.014, -.04, -.03], sats: [1.05, .75, .7], halo: .2, bloom: .14, blando: 1.1, esquinas: 1.5, vin: .28, grano: .12, granoT: 1.5, granoC: .3 } },
  { id: 'blanco', g: 'clasica', nombre: 'Blanco y negro', p: {
    ev: .06, bn: CLASICO, curvas: [S(.018, .095, .225, .52, .80, .925, .98)],
    tinteS: [.006, .003, -.002], tinteL: [.004, .002, -.004], halo: .12, haloCol: [1, 1, 1], bloom: .05, blando: .3, vin: .18, grano: .15, granoT: 1.15 } },
  { id: 'reportero', g: 'clasica', nombre: 'Reportero', p: {
    ev: -0.02, bn: ROJO, curvas: [S(0, .03, .135, .52, .855, .955, .988)],
    halo: .1, haloCol: [1, 1, 1], blando: .35, vin: .42, grano: .3, granoT: 1.5, afilado: .35 } },
  // --- Años 2000: sensor pequeño, procesador de la época y JPEG de verdad
  { id: 'bolsillo', g: 'dosmil', nombre: 'Bolsillo 2002', p: {
    ev: -.1, wb: [.965, 1, 1.075], mat: [1.2, -.13, -.07, -.08, 1.16, -.08, -.03, -.16, 1.19],
    curvas: [S(.012, .075, .215, .56, .875, .985, 1), S(.014, .078, .22, .56, .87, .98, 1), S(.026, .1, .245, .575, .875, .98, 1)],
    sat: 1.02, sats: [1, .95, 1.1], tonos: [.008, .01, -.012], bloom: .12, blando: .55, esquinas: 1, ca: 1.1, vin: .12, ruido: .3, ruidoF: 1300,
    digital: { lado: 1600, nr: .28, afil: .95, croma: 1.1, purpura: .9, jpeg: 66 } } },
  { id: 'ultra', g: 'dosmil', nombre: 'Compacta 2008', p: {
    ev: -.08, wb: [1.03, 1, .965], mat: [1.13, -.08, -.05, -.05, 1.08, -.03, -.02, -.07, 1.09],
    curvas: [S(.006, .08, .23, .565, .85, .965, 1), S(.006, .076, .222, .55, .84, .96, 1), S(.01, .078, .22, .54, .83, .955, 1)],
    sat: 1.06, piel: .25, sats: [1.12, 1.05, 1.08], bloom: .1, blando: .4, esquinas: .9, ca: .5, vin: .06, ruido: .16, ruidoF: 1900,
    digital: { lado: 2200, nr: .85, afil: 1.05, croma: .8, purpura: .45, jpeg: 80 } } },
  { id: 'tapa', g: 'dosmil', nombre: 'Móvil con tapa', p: {
    ev: 0, wb: [1, 1.015, 1.03], mat: [.98, .02, 0, .02, .96, .02, .01, .05, .94], curvas: [S(.05, .12, .255, .55, .82, .945, .99), S(.055, .13, .265, .56, .825, .945, .99), S(.075, .155, .29, .57, .82, .935, .98)],
    sat: .82, sats: [1.1, .8, 1], tonos: [.01, -.01, .01], bloom: .3, blando: 2.2, esquinas: 2.5, ca: .9, vin: .22, ruido: .42, ruidoF: 560, desvio: .8,
    digital: { lado: 640, nr: .55, afil: 1.15, croma: 1.6, purpura: .5, jpeg: 48 } } },
  { id: 'primero', g: 'dosmil', nombre: 'Primer smartphone', p: {
    ev: -.04, wb: [1.03, 1, .95], mat: [1.05, -.03, -.02, -.03, 1.04, -.01, 0, -.03, 1.03], curvas: [S(.02, .085, .225, .53, .82, .95, .995), S(.022, .088, .228, .528, .815, .945, .992), S(.03, .098, .235, .515, .79, .93, .985)],
    sat: .9, sats: [1.04, .85, .95], tonos: [.006, -.015, .008], bloom: .2, blando: 1.1, esquinas: 2, ca: .5, vin: .2, ruido: .26, ruidoF: 1200, desvio: 1,
    digital: { lado: 1600, nr: .4, afil: .5, croma: 1, purpura: .25, jpeg: 74 } } },
  { id: 'webcam', g: 'dosmil', nombre: 'Webcam 2006', p: {
    ev: .02, wb: [1.05, 1.02, .88], mat: [.97, .03, 0, .03, .95, .02, .03, .06, .91], curvas: [S(.03, .1, .25, .59, .89, .99, 1), S(.032, .104, .255, .585, .88, .985, 1), S(.045, .115, .255, .56, .85, .97, 1)],
    sat: .84, sats: [1.12, .9, .85], bloom: .32, blando: 1.8, esquinas: 1.8, vin: .16, ruido: .5, ruidoF: 480,
    digital: { lado: 640, nr: .7, afil: .7, croma: 2.4, purpura: 0, jpeg: 34 } } },
  { id: 'cinta', g: 'dosmil', nombre: 'Videocámara', p: {
    ev: -.1, wb: [1.02, 1, 1.03], mat: [1.12, -.06, -.06, -.05, 1.09, -.04, -.01, -.06, 1.07], curvas: [S(.045, .12, .265, .56, .86, .975, .995), S(.045, .118, .26, .555, .855, .97, .992), S(.055, .13, .272, .56, .85, .965, .99)],
    sat: 1.08, sats: [1.18, .95, 1.1], bloom: .26, blando: .9, esquinas: .6, ca: .4, vin: .08, ruido: .3, ruidoF: 620,
    digital: { lado: 860, nr: .2, afil: 1.5, croma: 3.6, purpura: .3, jpeg: 82 } } },
  { id: 'revista', g: 'dosmil', nombre: 'Revista 2000', p: {
    ev: .1, wb: [.99, 1, 1.03], mat: [1.1, -.06, -.04, -.04, 1.06, -.02, -.02, -.06, 1.08], curvas: [S(.004, .062, .21, .59, .89, .985, 1), S(.008, .07, .22, .585, .88, .98, 1), S(.02, .09, .245, .59, .87, .975, 1)],
    sat: .86, piel: .35, sats: [1.02, .7, .95], tonos: [0, .03, -.02], tinteS: [-.012, .004, .016], bloom: .2, halo: .06, blando: .35, vin: .1, grano: .06, granoT: .9, afilado: .3 } },
  { id: 'cruzado', g: 'carrete', nombre: 'Proceso cruzado', p: {
    ev: -.02, wb: [1, 1, 1], mat: [1.14, -.08, -.06, -.06, 1.13, -.07, 0, -.08, 1.08], curvas: [S(.0, .045, .19, .56, .88, .975, 1), S(.004, .06, .22, .59, .885, .975, .998), S(.085, .16, .275, .5, .7, .81, .87)],
    sat: 1, piel: -.1, sats: [1.05, 1, .95], tonos: [.006, -.02, -.02], halo: .15, bloom: .08, blando: .6, esquinas: 1.4, vin: .46, grano: .16, granoT: 1.2, granoC: .5 } },
];
export const FAMILIAS = [['dosmil', 'Años 2000'], ['carrete', 'De carrete'], ['clasica', 'Clásicas']];
