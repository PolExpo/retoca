// Dibuja la foto (WebGL2): 1) luz de la IA sobre la foto original, 2) óptica, película o sensor de cada cámara.
export const AJUSTES0 = Object.freeze({ brillo: 0, contraste: 0, sombras: 0, luces: 0, calidez: 0, viveza: 0, nitidez: 0 });
// Acabados profesionales: rango (aclara sombras y recupera luces), relieve, detalle fino, limpieza de ruido, exposición y blancos automáticos…
export const PRO0 = Object.freeze({ pRango: 0, pRelieve: 0, pFino: 0, pLimpia: 0, pAuto: 0, pCurva: 0, pViveza: 0, pPiel: 0, pVin: 0, pCielo: 0, pMate: 0, pSujeto: 0, pTono: [1, 1, 1], pSombra: [0, 0, 0], pLuz: [0, 0, 0] });
export const CAMARA0 = Object.freeze({
  ev: 0, wb: [1, 1, 1], mat: [1, 0, 0, 0, 1, 0, 0, 0, 1], curvas: null, bn: null,
  sat: 1, piel: 0, tonos: [0, 0, 0], sats: [1, 1, 1], tinteS: [0, 0, 0], tinteL: [0, 0, 0],
  halo: 0, haloCol: [1, .32, .08], bloom: 0, blando: 0, esquinas: 0, ca: 0, vin: 0, haz: 0,
  grano: 0, granoT: 1, granoC: .35, ruido: 0, ruidoF: 1500, afilado: 0, desvio: 0, marco: null, digital: null,
});
const VS = `#version 300 es
out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }`;
const CAB = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
// v.y=0 es la primera fila de la foto en todas las texturas intermedias; solo la última pasada voltea.
const BIC = `vec4 bic(sampler2D t,vec2 p){ // ampliación suave
  vec2 s=vec2(textureSize(t,0)),q=p*s-.5,f=fract(q); q-=f;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
  vec2 a=(q-.5)/s,b=(q+.5+w2/w12)/s,c=(q+2.5)/s;
  return (texture(t,vec2(b.x,a.y))*w12.x*w0.y+texture(t,vec2(a.x,b.y))*w0.x*w12.y+texture(t,b)*w12.x*w12.y+texture(t,vec2(c.x,b.y))*w3.x*w12.y+texture(t,vec2(b.x,c.y))*w12.x*w3.y)
    /(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y);
}
`, CARA = `  if(uCaja.z>0.&&all(greaterThan(k,vec2(0)))&&all(lessThan(k,vec2(1)))){ // retoque de la cara: granitos, arrugas, tono, ojos y dientes
    vec4 f=(texture(uFino,k)-.49804)*2.008; f*=abs(f)*2.; vec3 u=(texture(uVivo,k).rgb-.49804)*2.008; u*=abs(u)*2.;
    vec3 z=f.rgb*(1.-(1.-uCara.x)*(1.-uCara.x))+f.a*vec3(.88,1.05,1.16)*uCara.y+texture(uTono,k).rgb*uCara.z+u*uCara.w; c=max((c+.012)*exp2(clamp(z,-2.2,2.2))-.012,0.); }
`;
// Cuánto cielo se ve en este punto, entre ramas, cables y pelo (a), y qué queda de la foto al quitárselo (resto)
const MATE = `float mate(vec3 c,float M,vec4 SO,vec4 FO,vec3 cielo,float noche,out vec3 resto){
  vec3 S=SO.rgb,ds=S-FO.rgb,cf=c-FO.rgb; float q=dot(ds,ds)+1e-5,a=clamp(dot(cf,ds)/q,0.,1.),er=length(cf-a*ds)/sqrt(q),cl=smoothstep(.0,.12,length(sqrt(S)-sqrt(FO.rgb)));
  a*=1.-smoothstep(.3,.75,er); a=mix(smoothstep(.35,.65,FO.a),a,cl); a=max(a,smoothstep(.9,1.,FO.a)); float ropa=1.-smoothstep(.9,.99,M)*(1.-FO.a); a*=ropa; resto=max(c-a*S,0.);
  float k=1.1*FO.b/max(max(FO.r,FO.g),.004)+.04,t=(resto.b-k*max(resto.r,resto.g))/max(S.b-k*max(S.r,S.g),.02); // el azul que se cuela en el pelo también es cielo
  t=clamp(t,0.,1.-a)*step(.03,S.b-k*max(S.r,S.g))*cl*ropa; a+=t; resto=max(resto-t*S,0.);
  float osc=clamp(.4*log2((luma(S)+E)/(luma(cielo)+E))-.6,0.,1.)*noche*smoothstep(.0,.08,1.-M+a); if(osc>0.){ // de noche: lo claro del borde era cielo que se colaba entre el pelo, y lo oscuro es pelo
    float lf=luma(FO.rgb)+.002,lc=luma(c),aa=max(a,smoothstep(.0,1.,(lc-lf*1.3)/max(luma(S)*.8-lf*1.3,.02))*smoothstep(1.2,2.4,log2((luma(S)+.002)/lf))); osc*=smoothstep(.8,2.,log2((luma(S)+.002)/lf)); // una calva o una camisa clara no son cielo
    vec3 pelo=mix(FO.rgb+.002,c,.35)*min(1.,lf/(lc+.002)*1.1)*min(1.,lc/lf); a=mix(a,aa,osc); resto=mix(resto,pelo*(1.-aa),osc); }
  resto*=1.-noche*smoothstep(.5,.85,a)*(1.-smoothstep(.02,.2,M)); // lejos de la persona, lo que sobra en un punto que es casi todo cielo eran nubes de antes
  return a; }
// Qué luz le toca a lo que asoma junto al cielo: en cuanto hay algo de persona, es pelo y lleva la suya, no la del fondo
float dePelo(float M,float asp){ float s=0.; for(int i=0;i<6;i++){ float g=float(i)*1.0472; s+=texture(uFo,v+vec2(cos(g),sin(g)*asp)*.009).a; } return max(smoothstep(.02,.5,M),smoothstep(.01,.12,M)*smoothstep(.05,.35,s/6.)); }
float verde(vec3 c){ return smoothstep(0.,.3,log2((c.g+.003)/(max(c.r,c.b)+.003))); }
// Pelos sueltos: líneas más finas que la silueta y que el mapa del cielo. Se reconocen, cerca de la persona, porque son más oscuras que el cielo que tienen a los dos lados (el borde de una nube solo lo es de uno); devuelve cuánto tapan y ajusta cuánto cielo se ve
float hebra(vec3 c,inout vec4 FO,vec4 SO,float asp,inout float a){
  float s=0.; vec4 P=vec4(0); for(int i=0;i<20;i++){ float g=float(i)*2.39996,z=.022+.0075*float(i); vec2 q=v+vec2(cos(g),sin(g)*asp)*z; float m=texture(uMasc,q).r; s+=m; if(m>.5) P+=vec4(texture(uFo,q).rgb,1.)/z; }
  if(P.a>0.){ P.rgb/=P.a; FO.rgb=mix(FO.rgb,P.rgb,(1.-smoothstep(.1,.3,length(sqrt(SO.rgb)-sqrt(FO.rgb))))*step(luma(P.rgb),luma(FO.rgb))); } // entre muchos pelos finos el color calculado sale medio cielo: vale el del pelo de al lado
  float z=smoothstep(.0,.07,s/20.)*smoothstep(.45,.9,FO.a)*smoothstep(.0,.12,length(sqrt(SO.rgb)-sqrt(FO.rgb))); if(z<=0.) return 0.;
  float l=log2(float(textureSize(uFoto,0).x)*.0016),b=0.; vec3 V=vec3(1); z*=(1.-smoothstep(.085,.135,texture(uB,v).a))*(1.-smoothstep(.65,.95,luma(FO.rgb)/(luma(SO.rgb)+.002))); if(z<=0.) return 0.; // entre nubes, lo oscuro son huecos, no pelos
  for(int k=0;k<2;k++) for(int i=0;i<4;i++){ float g=float(i)*.7854; vec2 q=vec2(cos(g),sin(g)*asp)*(k==0?.0026:.0046); vec3 A=textureLod(uFoto,v+q,l).rgb,B=textureLod(uFoto,v-q,l).rgb; float m=min(luma(A),luma(B)); if(m>b){ b=m; V=luma(A)<luma(B)?A:B; } }
  z*=1.-smoothstep(.02,.055,sqrt(max(c.b,0.))-sqrt(max(c.r,0.))-sqrt(max(V.b,0.))+sqrt(max(V.r,0.))); // más azul que lo de al lado: es cielo entre dos nubes, un pelo nunca lo es
  float d=1.-luma(c)/max(b,.004),h=min(1.,1.25*d*smoothstep(.03,.11,d)); a=mix(a,1.-h,z); return h*z; }
`;
// La foto ya iluminada por la IA y unida a la original (fundir.js): entera, sin siluetas. Encima, el detalle más fino de la original donde encaja.
// Junto al cielo no: ahí cada pelo y cada hoja salen de la foto grande, con la luz de su lado (uGep, uGef), y detrás va el cielo de la IA (uCie)
// La misma luz de la IA, unida con guiar.js: su luz y, encima, lo fino de la foto grande, pasado color a color
const LUZGUIADA = CAB + `
uniform sampler2D uFoto,uFus,uFob,uFino,uVivo,uTono,uRuidoT,uDr,uDg,uDb; uniform vec4 uCaja,uCara; uniform float uFuerza,uAsp,uGrano; const float E=.004;
vec3 aPan(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); } vec3 aLuz(vec3 c){ c=clamp(c,0.,1.); return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
${BIC}void main(){
  vec3 fo=texture(uFoto,v).rgb,c=fo; vec2 k=(v-uCaja.xy)/uCaja.zw;
${CARA}  vec3 d=aPan(fo)-aPan(bic(uFob,v).rgb),g=aLuz(aPan(bic(uFus,v).rgb)+vec3(dot(texture(uDr,v).rgb,d),dot(texture(uDg,v).rgb,d),dot(texture(uDb,v).rgb,d)));
  g=max((g+E)*(c+.012)/(fo+.012)-E,0.);
  vec2 q=v*vec2(1.,1./uAsp)*min(1.,uAsp)*3.1; vec3 a=texture(uRuidoT,q).rgb-.498,b=texture(uRuidoT,q*.23+.37).rgb-.498,r=vec3(a.r*.8+a.g*.2)+(a-a.g)*.2+(b-b.g)*.2; g=max(g+uGrano*6.*r*sqrt(1.1e-4*g+3e-7),0.);
  o=vec4(max((c+E)*exp2(uFuerza*log2((g+E)/(c+E)))-E,0.),1);
}`;
const LUZIA = CAB + `
uniform sampler2D uFoto,uFus,uFob,uFino,uVivo,uTono,uRuidoT,uMasc,uSo,uFo,uCie,uGep,uGef,uF,uB; uniform vec4 uCaja,uCara; uniform float uFuerza,uAsp,uGrano,uCielo; const float E=.004;
${BIC}${MATE}void main(){
  vec3 fo=texture(uFoto,v).rgb,c=fo; vec2 k=(v-uCaja.xy)/uCaja.zw;
${CARA}  vec4 f=bic(uFus,v); vec3 z=clamp(log2((fo+E)/(max(bic(uFob,v).rgb,0.)+E)),-1.4,1.4),g=max((max(f.rgb,0.)+E)*exp2(clamp(f.a,0.,1.)*z)-E,0.);
  float M=texture(uMasc,v).r; vec4 SO=texture(uSo,v),gp=bic(uGep,v),gq=bic(uGef,v); vec3 gf=gq.rgb; float veto=clamp(gq.a,0.,1.),corte=clamp((gp.g-gf.g-1.)*.5,0.,1.); gp.a*=1.-veto; if(gp.a>.004){ // el contorno de la persona: cada lado con su color limpio y su luz
    float m=smoothstep(.15,.98,M),q=smoothstep(.3,1.,M); vec3 F=texture(uF,v).rgb,B=texture(uB,v).rgb,fB=sqrt(B)-sqrt(F); vec3 BF=B-F; float t=clamp(dot(fo-F,BF)/max(dot(BF,BF),1e-5),0.,1.),k2=smoothstep(.12,.3,length(fB))*smoothstep(.5,1.5,abs(gp.g-gf.g)); // la silueta no es exacta: cuánto fondo hay en cada punto del borde se ve en su color
    m=mix(m,min(m,1.-t),k2); q=min(q,mix(1.,m,k2)); vec3 r=fo-m*F-(1.-m)*B,fg=max(F+q*r,0.); fg*=mix(1.,min(1.,1.2*(luma(F)+.002)/(luma(fg)+.002)),corte); // con el fondo a oscuras, fuera la línea de sol del contorno
    g=mix(g,max(mix((max(B+(1.-m)*r,0.)+E)*exp2(gf),(fg+E)*exp2(gp.rgb),m)-E,0.),min(gp.a,1.)); }
  if(uCielo>0.&&SO.a>.002){
    vec4 FO=texture(uFo,v); vec3 cielo=max(bic(uCie,v).rgb,0.),resto; float a=mate(fo,M,SO,FO,cielo,1.,resto),h=hebra(fo,FO,SO,uAsp,a); vec3 Fp=texture(uF,v).rgb; float pe=dePelo(M,uAsp)*(1.-verde(resto)*(1.-verde(Fp))*(1.-smoothstep(.93,1.,M))),u=0.; vec3 l=mix(gf,gp.rgb,pe); // una planta que asoma detrás del pelo no es pelo
    for(int i=0;i<8;i++){ float k=float(i)*.7854; u=max(u,luma(max(texture(uFus,v+vec2(cos(k),sin(k)*uAsp)*(i%2==0?.002:.005)).rgb,0.))); }
    float az=log2((resto.b+.002)/(resto.r+.002)),af=max(0.,log2((FO.b+.002)/(FO.r+.002))); resto=mix(resto,luma(resto)*vec3(1.1,.99,.88),corte*smoothstep(0.,.35,az-af)*(1.-smoothstep(.02,.07,luma(FO.rgb)))*(1.-smoothstep(.15,.4,af))); /* solo el pelo: una camisa azul es azul */ vec3 ob=resto*exp2(l)*(1.-smoothstep(.9,1.,FO.a)); ob*=mix(min(1.,(1.25*u+.002)/(luma(ob)+1e-4)),1.,pe); // ni brilla más que lo que hay a su lado
    g=mix(g,max(ob+h*(1.-corte*mix(.45,1.,smoothstep(.35,.6,luma(FO.rgb)/(luma(SO.rgb)+.002))))*FO.rgb*exp2(gp.rgb)+a*cielo,0.),SO.a*(1.-veto)); }
  { float p=corte*(1.-veto)*(1.-verde(texture(uF,v).rgb))*(1.-smoothstep(.95,1.,M)); g=mix(g,min(g,(fo+E)*exp2(gf)),p*verde(textureLod(uFoto,v,1.5).rgb)); g.g=mix(g.g,min(g.g,.5*(g.r+max(g.r,g.b))),p*smoothstep(.02,.2,M)); } // lo verde que se cuela entre el pelo es de detrás: con flash se queda a oscuras
  g=max((g+E)*(c+.012)/(fo+.012)-E,0.); // el retoque de la cara, también con esta luz
  vec2 q=v*vec2(1.,1./uAsp)*min(1.,uAsp)*3.1; vec3 a=texture(uRuidoT,q).rgb-.498,b=texture(uRuidoT,q*.23+.37).rgb-.498,r=vec3(a.r*.8+a.g*.2)+(a-a.g)*.2+(b-b.g)*.2; g=max(g+uGrano*6.*r*sqrt(1.1e-4*g+3e-7),0.); // un mismo grano en toda la foto
  o=vec4(max((c+E)*exp2(uFuerza*log2((g+E)/(c+E)))-E,0.),1);
}`;
const LUZ = CAB + `
uniform sampler2D uFoto,uMasc,uPer,uFon,uF,uB,uIA,uLoc,uSo,uFo,uSn; uniform float uCielo,uFuerza,uBrillo,uCurva,uMl,uAsp,uGan; uniform vec3 uTinS,uSombra,uWb,uBordeI,uBordeD,uVelo,uVeloH; uniform float uHor; uniform sampler2D uFino,uVivo,uTono; uniform vec4 uCaja,uCara,uOjos[8]; uniform vec3 uBri; uniform float uAmb,uGrano,uDuro; uniform sampler2D uRuidoT;
const float E=.0035;
${BIC}${MATE}void main(){
  vec3 c=texture(uFoto,v).rgb; vec2 k=(v-uCaja.xy)/uCaja.zw;
${CARA}  o=vec4(c,1); if(uFuerza<=0.) return;
  float M=texture(uMasc,v).r,m=smoothstep(.15,.98,M),q=smoothstep(.3,1.,M);
  vec3 F=texture(uF,v).rgb,B=texture(uB,v).rgb,r=c-m*F-(1.-m)*B,fg=max(F+q*r,0.),bg=max(B+(1.-m)*r,0.);
  vec4 P=texture(uPer,v),D=bic(uFon,v);
  float t=log2(luma(fg)+E)-uMl;
  vec3 d=P.rgb+uBrillo*P.a+uCurva*(t>0.?.12*min(t,1.5):.32*max(t,-3.));
  vec4 lo=texture(uLoc,v); D.rgb+=clamp(lo.x*(log2(luma(bg)+E)-lo.y),-1.8,lo.x<-.4?3.5:1.)*(1.+uTinS); d+=clamp(lo.z*(log2(luma(fg)+E)-lo.w),-.8,.8);
  float corte=clamp((P.g-D.g-1.)*.5,0.,1.); if(corte>0.){ // el fondo queda a oscuras: fuera la línea clara que dejaba en el contorno la luz de antes
    float s=0.; for(int i=0;i<16;i++){ float a=float(i)*.7854,z=i<8?.003:.006; s+=texture(uMasc,v+vec2(cos(a),sin(a)*uAsp)*z).r; }
    fg*=mix(1.,min(1.,1.2*(luma(F)+.002)/(luma(fg)+.002)),corte*uFuerza*smoothstep(.0,.35,1.-s/16.)); }
  vec3 bg0=bg; fg=max((fg+E)*exp2(d*uFuerza)-E,0.); bg=max((bg+E)*exp2(D.rgb*uFuerza)-E,0.);
  if(uSombra.z>0.){ // sombra del flash: la propia silueta, más desplazada y más blanda cuanto más separado está lo de detrás; solo tapa la luz del flash
    float g=clamp(D.a,0.,1.),k=mix(.35,1.,g),f=(1.-g)*(1.-g),z0=.0012+.6*length(uSombra.xy)*k,s=0.; vec2 q=v-uSombra.xy*k*vec2(1.,uAsp); for(int i=0;i<16;i++){ float a=float(i)*2.39996,z=sqrt((float(i)+.5)/16.)*z0; s+=texture(uMasc,q+vec2(cos(a),sin(a)*uAsp)*z).r; }
    bg*=1.-uSombra.z*uFuerza*smoothstep(0.,1.,s/16.)*smoothstep(.02,.1,g)*(1.-smoothstep(.3,.7,g))*f/(f+uAmb); }
  if(uBri.r>0.&&P.a>.002){ // brillo de la piel: luz blanca encima, rota por el poro
    float po=log2((luma(c)+E)/(luma(textureLod(uFoto,v,log2(max(1.,float(textureSize(uFoto,0).x)/900.))).rgb)+E)); fg+=uBri*uFuerza*P.a*clamp(1.+2.2*po,.25,1.9); }
  if(uBri.r>0.) for(int i=0;i<8;i++) if(uOjos[i].z>0.){ vec2 q=(v-uOjos[i].xy)*vec2(1.,1./uAsp)/uOjos[i].z; float z=length(q-vec2(.10,-.10)); fg=mix(fg,vec3(.93),uFuerza*uOjos[i].w*smoothstep(.15,.075,z)); } // el reflejo del flash en el ojo
  if(uBordeI.r+uBordeD.r+uBordeI.b+uBordeD.b>0.){ // luz desde detrás: enciende el contorno del pelo y los hombros, por cada lado con su color
    float bi=0.,bd=0.; for(int i=0;i<18;i++){ float a=-.2+float(i%6)*.36,z=i<6?.004:i<12?.012:.027; vec2 d=vec2(cos(a),-sin(a)*uAsp)*z; bi+=texture(uMasc,v+vec2(-d.x,d.y)).r; bd+=texture(uMasc,v+d).r; }
    float dentro=smoothstep(.1,.75,M); bi=dentro*pow(clamp(1.-bi/18.,0.,1.),1.8); bd=dentro*pow(clamp(1.-bd/18.,0.,1.),1.8);
    float t=luma(c); fg+=uFuerza*(uBordeI*bi+uBordeD*bd)*mix(.16+2.6*t,.55,smoothstep(.05,.5,t)); }
  vec3 z=mix(bg,fg,m); vec4 SO=texture(uSo,v);
  if(uCielo>0.&&SO.a>.002){ // cuánto cielo se ve en este punto, entre ramas, cables y pelo; lo demás se queda como estaba
    vec4 FO=texture(uFo,v),SN=texture(uSn,v); vec3 S=SO.rgb,resto;
    vec3 cielo=mix(bic(uIA,v).rgb,SN.rgb,SN.a)*exp2(uGan),fino=(c-textureLod(uFoto,v,1.2).rgb)/max(S,.02); fino*=S*(1.-smoothstep(.012,.03,length(fino))); // solo el grano: los bordes de las nubes de antes no
    vec3 g=mix(D.rgb,d,dePelo(M,uAsp)); float a=mate(c,M,SO,FO,cielo,uCielo>1.?0.:uFuerza,resto),h=uCielo>1.?0.:hebra(c,FO,SO,uAsp,a);
    vec3 n=resto*exp2(g*uFuerza)*(1.-smoothstep(.9,1.,FO.a))+h*FO.rgb*exp2(d*uFuerza)+a*mix(S,cielo,uFuerza)+smoothstep(.95,1.,FO.a)*fino*clamp(luma(cielo)/max(luma(S),.02),0.,.8)*.8;
    if(uCielo>1.){ vec3 k=mix(uVelo,uVeloH,smoothstep(.1,1.,v.y/uHor)); k=mix(vec3(1),k,uFuerza); n=mix(resto*exp2(g*uFuerza)+a*S*k,c*k,smoothstep(.9,1.,FO.a)); } // el mismo cielo, con otra luz
    z=mix(z,max(n,0.),SO.a); }
  vec3 zw=z*mix(vec3(1),uWb,uFuerza); zw*=(luma(z)+1e-4)/(luma(zw)+1e-4);
  if(uDuro>0.){ // el contraste seco del flash: lo claro casi se quema y lo oscuro se pierde
    float t=log2((luma(zw)+3e-4)/.2); zw*=exp2(uDuro*uFuerza*(t<0.?-.75*smoothstep(0.,-2.4,t)*(1.-.8*smoothstep(-3.6,-7.,t)):.3*min(t,1.6))); }
  if(uGrano>0.){ // con poca luz todo sensor tiene algo de ruido: un negro perfecto canta
    vec2 q=v*vec2(1.,1./uAsp)*min(1.,uAsp)*3.1; vec3 a=texture(uRuidoT,q).rgb-.498,b=texture(uRuidoT,q*.23+.37).rgb-.498; vec3 r=vec3(a.r*.8+a.g*.2)+(a-a.g)*.2+(b-b.g)*.2; zw=max(zw+uGrano*uFuerza*6.*r*sqrt(1.1e-4*max(zw,0.)+3e-7),0.); }
  o=vec4(mix(c,zw,smoothstep(0.,.12,uFuerza)),1);
}`;
const REDU = CAB + `uniform sampler2D uT; uniform float uUmbral;
void main(){ vec3 c=vec3(0); vec2 e=.25/vec2(textureSize(uT,0))*uUmbral; c=textureLod(uT,v,log2(max(1.,float(textureSize(uT,0).x)/float(${'${N}'})))).rgb; o=vec4(c,1); }`.replace('${N}', '448');
const DESEN = CAB + `uniform sampler2D uT; uniform vec2 uPaso; uniform float uUmbral;
vec3 g(vec2 p){ vec3 c=texture(uT,p).rgb; if(uUmbral>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uUmbral*.6,uUmbral*1.5,l); c=min(c,4.); } return c; }
void main(){ vec3 s=g(v)*.1964826; float w[6]=float[](.1748,.1210,.0656,.0278,.0092,.0024);
  s=g(v)*.1994; for(int i=1;i<=6;i++){ s+=(g(v+uPaso*float(i))+g(v-uPaso*float(i)))*w[i-1]; } o=vec4(s,1); }`;
const GUIA = CAB + `uniform sampler2D uT; uniform float uUmbral;
void main(){ vec3 c=texture(uT,v).rgb; if(uUmbral<.5){ float l=(log2(luma(c)+.004)+8.)*.1; o=vec4(l,l*l,0,1); } else { float s=max(c.g-c.r*c.r,0.),a=s/(s+.0016); o=vec4(a,c.r*(1.-a),0,1); } }`;
const CAM = CAB + `
uniform sampler2D uEsc,uBase,uHalo,uBloom,uCurvas,uRuidoT,uDeco,uGuia,uMasc; uniform float uPro,pRango,pRelieve,pFino,pLimpia,pAuto,pCurva,pViveza,pPiel,pVin,pCielo,pMate,pSujeto,aEv,aRuido,aQuema,desvio,ruidoF; uniform vec3 pTono,pSombra,pLuz,aWb; uniform vec2 uTam; uniform vec4 uMarco; uniform float uCam,uHayDeco;
uniform float brillo,contraste,sombras,luces,calidez,viveza,nitidez;
uniform float ev,sat,piel,halo,bloom,blando,esquinas,ca,vin,haz,grano,granoT,granoC,ruido,afilado,uBN;
uniform vec3 wb,bn,tonos,sats,tinteS,tinteL,haloCol; uniform mat3 mat;
vec3 aG(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 hsv(vec3 c){ vec4 K=vec4(0,-1./3.,2./3.,-1),p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)),q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-9)),d/(q.x+1e-9),q.x); }
vec3 rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1),clamp(p-1.,0.,1.),c.y); }
float cerca(float h,float a,float r){ float d=abs(fract(h-a+.5)-.5); return smoothstep(r,0.,d); }
vec3 E(vec2 p){ return texture(uEsc,clamp(p,.0005,.9995)).rgb; }
void main(){
  vec2 u=vec2(v.x,1.-v.y),p=(u-uMarco.xy)/(1.-uMarco.xy-uMarco.zw);
  vec2 px=1./(uTam*(1.-uMarco.xy-uMarco.zw)); // un píxel de foto
  if(any(lessThan(p,vec2(0)))||any(greaterThan(p,vec2(1)))){ // papel de la instantánea
    float n=texture(uRuidoT,gl_FragCoord.xy/512.).r-.5; vec2 d=max(-p,p-1.)/px; float s=smoothstep(10.,0.,max(d.x,d.y)*1000./max(uTam.x,uTam.y));
    o=vec4(vec3(.955,.95,.935)+n*.018-s*.05,1); return; }
  float asp=px.y/px.x,alto=1./px.y; vec2 k=(p-.5)*vec2(asp,1.)/max(asp,1.); float r2=dot(k,k)*2.;
  // --- óptica
  vec2 dir=(p-.5)*ca*uCam*r2*.012; float R=(blando+esquinas*r2*r2)*uCam*.0016;
  vec3 c=vec3(E(p+dir).r,E(p).g,E(p-dir).b);
  if(R*alto>.35){ vec3 s=c; for(int i=0;i<12;i++){ float a=float(i)*2.39996,z=sqrt((float(i)+.7)/12.)*R; vec2 q=p+vec2(cos(a)/asp,sin(a))*z; s+=vec3(E(q+dir).r,E(q).g,E(q-dir).b); } c=s/13.; }
  float li=pLimpia*uPro*aRuido; if(li>.01){ // quita el ruido sin borrar los bordes
    float g=pow(max(luma(c),1e-5),.4545),w=1.,sg=.03+.06*li; vec3 s=c; for(int i=0;i<20;i++){ float a=float(i)*2.39996,z=sqrt((float(i)+.7)/20.)*max(3.2*px.y,.0032); vec3 q=E(p+vec2(cos(a)/asp,sin(a))*z); float e=(pow(max(luma(q),1e-5),.4545)-g)/sg,k=exp(-e*e); s+=q*k; w+=k; } c=mix(c,s/w,min(1.,li*1.3)); }
  float pielD=smoothstep(1.02,1.25,c.r/max(c.g,1e-4))*smoothstep(3.6,2.2,c.r/max(c.g,1e-4))*smoothstep(.95,1.15,c.g/max(c.b,1e-4)); // parece piel
  float af=afilado*uCam+max(nitidez,0.)*.9+pFino*uPro*(1.-.55*pielD)*(1.-.75*aRuido);
  if(af>.001){ float e=max(1.,alto/1500.); vec2 d=px*e; vec3 b=(E(p+vec2(d.x,0))+E(p-vec2(d.x,0))+E(p+vec2(0,d.y))+E(p-vec2(0,d.y)))*.25;
    float g0=pow(max(luma(c),1e-5),.4545),g1=pow(max(luma(b),1e-5),.4545),q=clamp((g0-g1)*af*1.6,-.12,.12); q=mix(q,q>0.?q/(1.+q*14.):q/(1.-q*5.),uPro); q*=smoothstep(.004,.02,abs(g0-g1)); c*=pow(max(g0+q,1e-4)/max(g0,1e-4),2.2); }
  // --- ajustes de la persona
  vec3 ba=texture(uBase,p).rgb; float lb=log2(luma(ba)+.004),lp=log2(luma(c)+.004),lm=mix(lb,lp,.35);
  vec2 gu=texture(uGuia,p).rg; float le=clamp((gu.x*(lp+8.)*.1+gu.y)*10.-8.,-8.,3.); lm=le;
  c*=exp2(brillo*1.4+sombras*1.3*smoothstep(-1.6,-5.,lm)*smoothstep(-8.5,-6.,lm)*1.2-luces*1.1*smoothstep(-2.4,-.1,lm));
  if(uPro>0.){
    float e0=aEv*pAuto*(aEv>0.?1.-.65*smoothstep(-2.6,-.8,le):1.),l2=le+e0; c*=mix(vec3(1),aWb,pAuto*uPro)*exp2(uPro*(e0+pRango*(1.5*smoothstep(-2.4,-5.2,l2)*smoothstep(-9.,-6.5,l2)-.5*smoothstep(-1.7,-.8,l2)*(1.-smoothstep(-.7,-.12,l2)))));
    float sj=smoothstep(.2,.95,texture(uMasc,p).r); c*=exp2(uPro*pSujeto*(sj*.42*smoothstep(-.7,-2.2,l2)-.4*(1.-sj)*smoothstep(-.9,-2.6,l2)));
    float d=clamp(lp-le,-1.2,1.2),f=pRelieve*uPro*(1.-.6*pielD)*smoothstep(-7.5,-4.5,le); c*=exp2(f*d*.9);
    float az=smoothstep(1.12,1.7,c.b/max(c.r,1e-4)); c*=mix(vec3(1),vec3(.80,.90,.98),pCielo*uPro*az*smoothstep(-4.,-1.5,le));
    c*=mix(vec3(1),pTono,uPro); }
  if(nitidez>0.) c*=exp2(clamp(lp-lb,-1.,1.)*nitidez*.22);
  c*=mix(vec3(1),calidez>0.?vec3(1.16,1.01,.76):vec3(.82,.98,1.2),abs(calidez));
  // --- halos de luz
  if(desvio*uCam>0.) c*=mix(vec3(1),mix(vec3(1.05,.97,1.02),vec3(.93,1.04,.96),smoothstep(.05,.9,r2)),desvio*uCam);
  c+=max(texture(uHalo,p).rgb-luma(c)*.85,0.)*haloCol*halo*uCam*1.5+max(texture(uBloom,p).rgb-c*.6,0.)*bloom*uCam*(1.-.6*aQuema); // solo alrededor de las luces, no dentro
  // --- exposición y luz de flash de la cámara
  float vi=(1.-vin*uCam*smoothstep(.08,1.25,r2))*(1.-pVin*uPro*smoothstep(.1,1.2,r2)); vi*=mix(1.,mix(1.12,.55,smoothstep(.0,.95,r2)),haz*uCam);
  c*=exp2(uCam*(ev-.55*aQuema*(1.-smoothstep(.55,.97,max(c.r,max(c.g,c.b))))))*vi*mix(vec3(1),wb,uCam);
  c=max(mix(c,mat*c,uCam),0.);
  float bw=uBN*uCam; if(bw>0.) c=mix(c,vec3(dot(c,bn)),bw);
  // --- revelado
  vec3 h=max(c-.75,0.); c=min(c,.75)+.25*(1.-exp(-h/.25)); c=clamp(aG(c),0.,1.);
  if(uPro>0.){ // revelado profesional: curva suave con los negros y los blancos en su sitio
    float y=dot(c,vec3(.3,.59,.11)),s=y*y*(3.-2.*y),y2=mix(y,s,pCurva*uPro); y2=mix(y2,.035+y2*.945,pMate*uPro); c=mix(c+(y2-y),c*(y2+.002)/(y+.002),.6);
    float q=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); y=dot(c,vec3(.3,.59,.11)); c=mix(vec3(y),c,1.+pViveza*uPro*(1.-.75*q)*(1.-.6*pielD));
    c=mix(c,vec3(y)*vec3(1.13,.975,.87)+(c-vec3(y)*vec3(1.13,.975,.87))*.86,pPiel*uPro*pielD); // tono de piel limpio
    c+=uPro*(pSombra*(1.-y)*(1.-y)+pLuz*y*y); c=clamp(c,0.,1.); }
  vec3 z=vec3(texture(uCurvas,vec2(c.r*.99609+.00195,.5)).r,texture(uCurvas,vec2(c.g*.99609+.00195,.5)).g,texture(uCurvas,vec2(c.b*.99609+.00195,.5)).b);
  c=mix(c,z,uCam);
  vec3 S=c*c*(3.-2.*c); c=contraste>0.?mix(c,S,contraste*.8):mix(c,vec3(.48)+(c-.48)*.6,-contraste);
  if(bw<1.){
    vec3 H=hsv(c); float wr=cerca(H.x,.99,.09),wg=cerca(H.x,.30,.19),wb2=cerca(H.x,.60,.17),wp=cerca(H.x,.065,.07)*smoothstep(.08,.25,H.y);
    H.x=fract(H.x+uCam*(tonos.x*wr+tonos.y*wg+tonos.z*wb2+piel*wp*.03)); H.y*=mix(1.,1.+(sats.x-1.)*wr+(sats.y-1.)*wg+(sats.z-1.)*wb2,uCam);
    c=rgb(vec3(H.x,clamp(H.y,0.,1.),H.z));
    float y=dot(c,vec3(.3,.59,.11)),q=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); float vv=viveza>0.?1.+viveza*(1.-.7*q)*mix(.85,.45,wp):1.+viveza;
    c=mix(vec3(y),c,mix(1.,sat,uCam)*vv*(1.-.32*uCam*(1.-smoothstep(.04,.26,y)))); // en lo oscuro, menos color
    { float M=max(c.r,max(c.g,c.b)),S=1.-min(c.r,min(c.g,c.b))/max(M,1e-3),t=min(mix(.84,.7,smoothstep(.0,.05,c.b-max(c.r,c.g))),mix(1.,.5,wp*pielD)),l=S>t?t+(1.-t)*.62*(1.-exp(-(S-t)/((1.-t)*.62))):S; y=dot(c,vec3(.3,.59,.11)); if(S>t) c=mix(c,mix(vec3(M),c,l/S),max(uCam,uPro)); } // ningún color llega a parecer fluorescente
  }
  float y=clamp(dot(c,vec3(.3,.59,.11)),0.,1.); c+=uCam*(tinteS*(1.-y)*(1.-y)+tinteL*y*y);
  // --- grano de película y ruido de sensor
  if(grano*uCam>.001){ vec2 q=p*vec2(asp,1.)*(1150./granoT)/512.; vec3 n=texture(uRuidoT,q).rgb-.5; n=mix(vec3(n.r),n,granoC*(1.-bw)); c+=n*grano*uCam*(.30+.70*smoothstep(1.02,.45,y))*smoothstep(-.12,.22,y)*.55; }
  if(ruido*uCam>.001){ vec2 q=p*vec2(asp,1.)*ruidoF/512.; float s=smoothstep(.85,.05,y); vec3 n=texture(uRuidoT,q+.37).rgb-.5,m=texture(uRuidoT,q*.23+.11).rgb-.5; c+=(vec3(n.g)*.22+(n-n.g)*.14+(m-dot(m,vec3(.333)))*.16*s)*ruido*uCam*(.35+.65*s)*smoothstep(-.05,.12,y+.03); }
  if(uHayDeco>0.){ vec4 d=texture(uDeco,p); c=mix(c,vec3(1),0.)*(1.-d.a)+d.rgb; }
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  o=vec4(clamp(c,0.,1.),1);
}`;

// Cámaras digitales antiguas: el procesador de la cámara (ruido, nitidez, color) y después un JPEG auténtico de bloques de 8×8
const SENSOR = CAB + `uniform sampler2D uT; uniform float nr,afil,croma,purpura;
vec3 Y(vec3 c){ return vec3(dot(c,vec3(.299,.587,.114)),dot(c,vec3(-.1687,-.3313,.5)),dot(c,vec3(.5,-.4187,-.0813))); }
void main(){ vec2 e=1./vec2(textureSize(uT,0)); vec3 rgb0=texture(uT,v).rgb,c=Y(rgb0),s=c; float w=1.,sg=.02+.09*nr;
  for(int i=0;i<16;i++){ float a=float(i)*2.39996,z=sqrt((float(i)+.7)/16.)*(1.+2.2*nr); vec3 q=Y(texture(uT,v+vec2(cos(a),sin(a))*z*e).rgb); float d=(q.x-c.x)/sg,k=exp(-d*d); s+=q*k; w+=k; }
  float y=mix(c.x,s.x/w,min(1.,nr*1.4)),b=0.; vec2 k=vec2(0); float t=0.;
  for(int i=-4;i<=4;i++){ float g=exp(-float(i*i)/7.); vec3 q=Y(texture(uT,v+vec2(float(i)*(.6+croma),0)*e).rgb),r=Y(texture(uT,v+vec2(0,float(i)*(.6+croma*.35))*e).rgb); k+=(q.yz+r.yz)*g; t+=2.*g; } k/=t;
  for(int i=0;i<8;i++){ float a=float(i)*.7854; b+=Y(texture(uT,v+vec2(cos(a),sin(a))*1.5*e).rgb).x; } b/=8.;
  float h=(c.x-b)*afil; y+=clamp(h,-.22,.22);
  if(purpura>0.){ float m=0.; for(int i=0;i<16;i++){ float a=float(i)*.3927,z=i%2==0?2.:4.5; vec3 q=texture(uT,v+vec2(cos(a),sin(a))*z*e).rgb; m=max(m,smoothstep(.9,1.,min(q.r,min(q.g,q.b)))); } float q=purpura*m*smoothstep(.85,.35,c.x); k+=vec2(.13,.055)*q; y+=.03*q; }
  o=vec4(y,k,1); }`;
const JPEG = paso => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; uniform sampler2D uT; uniform float uQ; out vec4 o;
const int L[64]=int[64](16,11,10,16,24,40,51,61,12,12,14,19,26,58,60,55,14,13,16,24,40,57,69,56,14,17,22,29,51,87,80,62,18,22,37,56,68,109,103,77,24,35,55,64,81,104,113,92,49,64,78,87,103,121,120,101,72,92,95,98,112,100,103,99);
const int C[64]=int[64](17,18,24,47,99,99,99,99,18,21,26,66,99,99,99,99,24,26,56,99,99,99,99,99,47,66,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99);
vec3 T(ivec2 p){ ivec2 m=textureSize(uT,0)-1; ${paso === 0 ? 'vec3 a=texelFetch(uT,min(p,m),0).rgb; ivec2 c=(p/2)*2; vec2 k=texelFetch(uT,min(c,m),0).yz+texelFetch(uT,min(c+ivec2(1,0),m),0).yz+texelFetch(uT,min(c+ivec2(0,1),m),0).yz+texelFetch(uT,min(c+1,m),0).yz; return vec3(a.x-.5,k*.25)*255.;' : 'return texelFetch(uT,min(p,m),0).rgb;'} }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int k=p.${paso === 0 || paso === 3 ? 'x' : 'y'}&7; ivec2 b=p; b.${paso === 0 || paso === 3 ? 'x' : 'y'}-=k; vec3 s=vec3(0);
  for(int n=0;n<8;n++){ ivec2 q=b; q.${paso === 0 || paso === 3 ? 'x' : 'y'}+=n; int f=${paso < 2 ? 'k' : 'n'},z=${paso < 2 ? 'n' : 'k'}; s+=T(q)*cos(float((2*z+1)*f)*.19634954)*(f==0?.35355339:.5); }
  ${paso === 1 ? 'int i=(p.y&7)*8+(p.x&7); float e=uQ<50.?50./uQ:2.-uQ*.02; vec3 q=max(vec3(1),floor(vec3(L[i],C[i],C[i])*e+.5)); s=floor(s/q+.5)*q;' : ''}
  ${paso === 3 ? 's=s/255.+vec3(.5,0,0); s=vec3(s.x+1.402*s.z,s.x-.344136*s.y-.714136*s.z,s.x+1.772*s.y);' : ''} o=vec4(s,1); }`;
const FIN = CAB + `uniform sampler2D uT;
vec3 f(vec2 p){ vec2 s=vec2(textureSize(uT,0)),q=p*s-.5,t=fract(q); q=(floor(q)+.5+t*t*(3.-2.*t))/s; return mix(texture(uT,p).rgb,texture(uT,q).rgb,.45); }
void main(){ o=vec4(clamp(f(v)+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.,0.,1.),1); }`;

function curva(ptos) { // interpolación monótona por puntos (0-1)
  const n = ptos.length, x = ptos.map(p => p[0]), y = ptos.map(p => p[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return Float32Array.from({ length: 256 }, (_, k) => {
    const t = k / 255; let i = 0; while (i < n - 2 && t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], s = Math.min(1, Math.max(0, (t - x[i]) / h));
    return (2 * s ** 3 - 3 * s * s + 1) * y[i] + (s ** 3 - 2 * s * s + s) * h * m[i] + (-2 * s ** 3 + 3 * s * s) * y[i + 1] + (s ** 3 - s * s) * h * m[i + 1];
  });
}
function ruidoTex() { // ruido gaussiano que se repite sin costura, con grumos de grano
  const N = 512, a = new Float32Array(N * N * 4), sal = new Uint8Array(N * N * 4); let s = 1234567;
  const al = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let c = 0; c < 3; c++) {
    const r = Float32Array.from({ length: N * N }, () => Math.sqrt(-2 * Math.log(al() + 1e-9)) * Math.cos(6.28318 * al())), t = new Float32Array(N * N), M = N - 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) t[y * N + x] = r[y * N + x] * .5 + (r[y * N + ((x + 1) & M)] + r[y * N + ((x - 1) & M)]) * .25;
    let v = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = t[y * N + x] * .5 + (t[((y + 1) & M) * N + x] + t[((y - 1) & M) * N + x]) * .25; a[(y * N + x) * 4 + c] = q; v += q * q; }
    v = Math.sqrt(v / N / N); for (let i = 0; i < N * N; i++) sal[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + a[i * 4 + c] / v * 42));
  }
  return sal;
}

export function crearMotor(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const flot = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  gl.bindVertexArray(gl.createVertexArray()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const programa = fs => {
    const P = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(P, x); }
    gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    const u = {}, n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(P, i); u[a.name] = { l: gl.getUniformLocation(P, a.name), t: a.type }; }
    return { P, u };
  };
  const pLuz = programa(LUZ), pIA = programa(LUZIA), pGui = programa(LUZGUIADA), pRedu = programa(REDU), pDes = programa(DESEN), pCam = programa(CAM), pGuia = programa(GUIA); let pDig = null; const digitales = () => pDig ??= { sen: programa(SENSOR), j: [0, 1, 2, 3].map(k => programa(JPEG(k))), fin: programa(FIN) };
  const T = {}; // texturas por nombre
  const nueva = (n, min = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) => { const t = T[n] ??= gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, x] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x); return t; };
  const datos = (n, w, h, d) => { nueva(n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, d instanceof Uint16Array ? gl.HALF_FLOAT : gl.FLOAT, d); };
  const uno = (n, v) => datos(n, 1, 1, Float32Array.from(v));
  const usar = (p, vals, tex) => {
    gl.useProgram(p.P); let i = 0;
    for (const [n, t] of Object.entries(tex)) if (p.u[n]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[t]); gl.uniform1i(p.u[n].l, i++); }
    for (const [n, x] of Object.entries(vals)) { const u = p.u[n]; if (!u) continue;
      if (u.t === gl.FLOAT) gl.uniform1f(u.l, x); else if (u.t === gl.FLOAT_VEC2) gl.uniform2fv(u.l, x); else if (u.t === gl.FLOAT_VEC3) gl.uniform3fv(u.l, x); else if (u.t === gl.FLOAT_VEC4) gl.uniform4fv(u.l, x); else if (u.t === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.l, true, x); }
  };
  const L = {}; // lienzos intermedios
  const destino = (n, w, h, mip) => {
    let d = L[n]; if (!d || d.w !== w || d.h !== h) {
      nueva(n, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, flot ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, flot ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      const f = d?.f ?? gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T[n], 0); d = L[n] = { f, w, h };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, d.f); gl.viewport(0, 0, w, h);
  };
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  nueva('ruido', gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, ruidoTex()); gl.generateMipmap(gl.TEXTURE_2D);
  const CAPAS = ['per', 'fon', 'F', 'B', 'loc', 'so', 'fo', 'sn', 'cie', 'gep', 'gef', 'dr', 'dg', 'db']; const ojos = new Float32Array(32); let hayCielo = 0, hayLuz = false, ml = 0, gan = 0, wb = [1, 1, 1], tinS = [0, 0, 0], velo = [1, 1, 1], veloH = velo, hor = 1, prop = 1, ultCurva; for (const n of ['ia', 'fus', 'fob']) uno(n, [0, 0, 0, 1]); let conIA = 0, conCielo = 0, guiada = 0; uno('deco', [0, 0, 0, 0]); let hayDeco = 0, cj = [0, 0, 0, 0]; for (const n of ['fino', 'vivo', 'tono']) uno(n, [0, 0, 0, 0]);
  const m = {
    maximo: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 3072),
    foto(c) { nueva('foto', gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); prop = c.width / c.height; },
    masc(a) { nueva('masc'); if (a) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, a.W, a.H, 0, gl.RED, gl.UNSIGNED_BYTE, a.masc); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1)); },
    luz(l, img) { // cuánta luz cambia en cada punto (luces.js) + el cielo nuevo, si lo hay
      conIA = l?.fus ? 1 : 0; guiada = l?.dr ? 1 : 0; conCielo = l?.cie && l.so ? 1 : 0; for (const n of ['fus', 'fob']) if (l?.[n]) { nueva(n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, l.w, l.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, l[n]); } else uno(n, [0, 0, 0, 1]);
      hayLuz = !!l; hayCielo = l?.hayCielo ? img ? 1 : 2 : 0; if (!l) { for (const n of CAPAS) uno(n, [0, 0, 0, 0]); return; }
      for (const n of CAPAS) if (l[n]?.length > 4) datos(n, ...(l.tam?.[n] ?? [l.w, l.h]), l[n]); else uno(n, l[n] ?? [0, 0, 0, 0]); ml = l.ml; ojos.fill(0); (l.ojos ?? []).forEach((q, i) => ojos.set([q.x, q.y, q.r, q.w ?? 1], i * 4)); gan = l.gan ?? 0; wb = l.wb ?? [1, 1, 1];
      tinS = l.tinS ?? [0, 0, 0]; velo = l.velo ?? [1, 1, 1]; veloH = l.veloH ?? velo; hor = l.horizonte ?? 1; if (!img) return uno('ia', [0, 0, 0, 1]);
      nueva('ia', gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    },
    cara(r) { cj = r?.caja ?? [0, 0, 0, 0]; if (!r) return; for (const n of ['fino', 'vivo']) { nueva(n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, r.w, r.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, r[n]); } datos('tono', r.tw, r.th, r.tono); },
    deco(c) { hayDeco = c ? 1 : 0; if (!c) return; nueva('deco'); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); },
    // e = { luz: {fuerza, brillo, curva}, camara, fuerza, ajustes }
    pintar(e, w, h) {
      const c = { ...CAMARA0, ...e.camara }, mk = e.camara?.marco && e.fuerza > 0 ? e.camara.marco : [0, 0, 0, 0], W = Math.round(w / (1 - mk[0] - mk[2])), H = Math.round(h / (1 - mk[1] - mk[3]));
      gl.disable(gl.BLEND);
      destino('esc', w, h, true); if (conIA) usar(guiada ? pGui : pIA, { uCaja: e.cara ? cj : [0, 0, 0, 0], uCara: e.cara ?? [0, 0, 0, 0], uFuerza: e.luz?.fuerza ?? 1, uAsp: w / h, uGrano: e.luz?.grano ?? 0, uCielo: conCielo }, { uDr: 'dr', uDg: 'dg', uDb: 'db', uFoto: 'foto', uFus: 'fus', uFob: 'fob', uFino: 'fino', uVivo: 'vivo', uTono: 'tono', uRuidoT: 'ruido', uMasc: 'masc', uSo: 'so', uFo: 'fo', uCie: 'cie', uGep: 'gep', uGef: 'gef', uF: 'F', uB: 'B' }); else usar(pLuz, { uCaja: e.cara ? cj : [0, 0, 0, 0], uCara: e.cara ?? [0, 0, 0, 0], uCielo: hayCielo, uFuerza: hayLuz ? e.luz?.fuerza ?? 1 : 0, uBrillo: e.luz?.brillo ?? .5, uCurva: e.luz?.curva ?? 1, uMl: ml, uGan: gan, uAsp: w / h, uSombra: e.luz?.sombra ?? [0, 0, 0], uAmb: e.luz?.ambiente ?? 0, uBri: e.luz?.brilloPiel ?? [0, 0, 0], 'uOjos[0]': ojos, uGrano: e.luz?.grano ?? 0, uDuro: e.luz?.duro ?? 0, uWb: wb, uTinS: tinS, uVelo: velo, uVeloH: veloH, uHor: hor, uBordeI: e.luz?.bordeI ?? [0, 0, 0], uBordeD: e.luz?.bordeD ?? [0, 0, 0] }, { uFoto: 'foto', uRuidoT: 'ruido', uMasc: 'masc', uPer: 'per', uFon: 'fon', uF: 'F', uB: 'B', uIA: 'ia', uLoc: 'loc', uSo: 'so', uFo: 'fo', uSn: 'sn', uFino: 'fino', uVivo: 'vivo', uTono: 'tono' }); tri();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.esc); gl.generateMipmap(gl.TEXTURE_2D);
      const s = 448 / Math.max(w, h), a = Math.max(8, Math.round(w * s)), b = Math.max(8, Math.round(h * s));
      destino('red', a, b); usar(pRedu, { uUmbral: 0 }, { uT: 'esc' }); tri();
      const des = (o, d, r, um) => { destino('tmp', a, b); usar(pDes, { uPaso: [r / a, 0], uUmbral: um }, { uT: o }); tri(); destino(d, a, b); usar(pDes, { uPaso: [0, r / b], uUmbral: 0 }, { uT: 'tmp' }); tri(); };
      des('red', 'base', 3.2, 0); destino('ga', a, b); usar(pGuia, { uUmbral: 0 }, { uT: 'red' }); tri(); des('ga', 'gb', 2.6, 0); destino('gc', a, b); usar(pGuia, { uUmbral: 1 }, { uT: 'gb' }); tri(); des('gc', 'guia', 1.6, 0); des('red', 'halo', 1.1, .8); des('red', 'bl0', 2.2, .62); des('bl0', 'bloom', 6.5, 0);
      if (ultCurva !== c.curvas) { ultCurva = c.curvas; const R = [0, 1, 2].map(i => curva(c.curvas?.[i] ?? c.curvas?.[0] ?? [[0, 0], [1, 1]])), d = new Float32Array(1024); for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = R[k][i]; datos('curvas', 256, 1, d); }
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const { marco, curvas, bn, digital: dc, ...num } = c, f = e.fuerza ?? 0, movil = hayLuz && !(dc && f > 0) ? e.luz?.movil : null, dg = movil ?? dc, fd = movil ? Math.min(1, (e.luz.fuerza ?? 1) * 1.5) : f, // de noche y con flash, la foto entera pierde algo de detalle
        pro = e.pro ? { ...PRO0, ...e.pro } : PRO0, au = e.auto ?? { ev: 0, wb: [1, 1, 1], ruido: 0 };
      const revelar = (an, al) => { usar(pCam, { ...AJUSTES0, ...e.ajustes, ...num, ...pro, uPro: e.pro ? e.fPro ?? 1 : 0, aEv: au.ev, aWb: au.wb, aRuido: au.ruido ?? 0, aQuema: au.quema ?? 0, bn: bn ?? [0, 0, 0], uBN: bn ? 1 : 0, uCam: f, uTam: [an, al], uMarco: mk, uHayDeco: hayDeco && !e.sinDeco ? 1 : 0 }, { uEsc: 'esc', uBase: 'base', uHalo: 'halo', uBloom: 'bloom', uCurvas: 'curvas', uRuidoT: 'ruido', uDeco: 'deco', uGuia: 'guia', uMasc: 'masc' }); tri(); };
      const pantalla = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); };
      if (!dg || fd <= 0) { pantalla(); revelar(W, H); return; }
      const z = dg.lado / Math.max(w, h), dw = Math.max(16, Math.round(w * z)), dh = Math.max(16, Math.round(h * z)), D = digitales();
      if (fd < 1) { pantalla(); revelar(W, H); }
      destino('d0', dw, dh); revelar(dw, dh);
      destino('d1', dw, dh); usar(D.sen, { nr: dg.nr ?? 0, afil: dg.afil ?? 0, croma: dg.croma ?? 0, purpura: dg.purpura ?? 0 }, { uT: 'd0' }); tri();
      let de = 'd1', a2 = 'd0'; for (const P of D.j) { destino(a2, dw, dh); usar(P, { uQ: dg.jpeg ?? 75 }, { uT: de }); tri(); [de, a2] = [a2, de]; }
      pantalla(); if (fd < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, fd); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); }
      usar(D.fin, {}, { uT: de }); tri(); gl.disable(gl.BLEND);
    },
  };
  m.masc(null); m.luz(null);
  return m;
}
