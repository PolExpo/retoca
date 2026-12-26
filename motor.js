// Dibuja la foto (WebGL2): 1) luz de la IA sobre la foto original, 2) óptica, película o sensor de cada cámara.
export const AJUSTES0 = Object.freeze({ brillo: 0, contraste: 0, sombras: 0, luces: 0, calidez: 0, viveza: 0, nitidez: 0 });
export const CAMARA0 = Object.freeze({
  ev: 0, wb: [1, 1, 1], mat: [1, 0, 0, 0, 1, 0, 0, 0, 1], curvas: null, bn: null,
  sat: 1, piel: 0, tonos: [0, 0, 0], sats: [1, 1, 1], tinteS: [0, 0, 0], tinteL: [0, 0, 0],
  halo: 0, haloCol: [1, .32, .08], bloom: 0, blando: 0, esquinas: 0, ca: 0, vin: 0, haz: 0,
  grano: 0, granoT: 1, granoC: .35, ruido: 0, afilado: 0, marco: null,
});
const VS = `#version 300 es
out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0,1); }`;
const CAB = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
// v.y=0 es la primera fila de la foto en todas las texturas intermedias; solo la última pasada voltea.
const LUZ = CAB + `
uniform sampler2D uFoto,uMasc,uPer,uFon,uF,uB,uIA,uRel; uniform float uFuerza,uBrillo,uCurva,uMl,uAsp,uGan; uniform vec3 uSombra,uWb;
const float E=.0035;
vec4 bic(sampler2D t,vec2 p){ // ampliación suave
  vec2 s=vec2(textureSize(t,0)),q=p*s-.5,f=fract(q); q-=f;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
  vec2 a=(q-.5)/s,b=(q+.5+w2/w12)/s,c=(q+2.5)/s;
  return (texture(t,vec2(b.x,a.y))*w12.x*w0.y+texture(t,vec2(a.x,b.y))*w0.x*w12.y+texture(t,b)*w12.x*w12.y+texture(t,vec2(c.x,b.y))*w3.x*w12.y+texture(t,vec2(b.x,c.y))*w12.x*w3.y)
    /(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y);
}
void main(){
  vec3 c=texture(uFoto,v).rgb; o=vec4(c,1); if(uFuerza<=0.) return;
  float M=texture(uMasc,v).r,m=smoothstep(.15,.98,M),q=smoothstep(.3,1.,M);
  vec3 F=texture(uF,v).rgb,B=texture(uB,v).rgb,r=c-m*F-(1.-m)*B,fg=max(F+q*r,0.),bg=max(B+(1.-m)*r,0.);
  vec4 P=texture(uPer,v),D=bic(uFon,v);
  float t=log2(luma(fg)+E)-uMl;
  vec3 d=P.rgb+uBrillo*P.a+uCurva*(t>0.?.12*min(t,1.5):.32*max(t,-3.));
  fg=max((fg+E)*exp2(d*uFuerza)-E,0.); bg=max((bg+E)*exp2(D.rgb*uFuerza)-E,0.);
  vec4 R=texture(uRel,v); bg=mix(bg,mix(texture(uIA,v).rgb,R.rgb,R.a)*exp2(uGan),clamp(D.a,0.,1.)*uFuerza);
  if(uSombra.z>0.){ // sombra del flash: la propia silueta, desplazada, un poco más blanda cuanto más lejos
    float s=0.; for(int i=0;i<16;i++){ float a=float(i)*2.39996,z=sqrt((float(i)+.5)/16.)*.0045; s+=texture(uMasc,v-uSombra.xy*vec2(1.,uAsp)+vec2(cos(a),sin(a)*uAsp)*z).r; }
    float a=0.; for(int i=0;i<12;i++){ float g=float(i)*.5236; a+=texture(uMasc,v+vec2(cos(g),sin(g)*uAsp)*.012).r; } // contacto
    bg*=1.-uSombra.z*uFuerza*max(smoothstep(.12,.88,s/16.),.35*smoothstep(.0,.8,a/12.)); }
  vec3 z=mix(bg,fg,m),zw=z*mix(vec3(1),uWb,uFuerza); zw*=(luma(z)+1e-4)/(luma(zw)+1e-4);
  o=vec4(mix(c,zw,smoothstep(0.,.12,uFuerza)),1);
}`;
const REDU = CAB + `uniform sampler2D uT; uniform float uUmbral;
void main(){ vec3 c=vec3(0); vec2 e=.25/vec2(textureSize(uT,0))*uUmbral; c=textureLod(uT,v,log2(max(1.,float(textureSize(uT,0).x)/float(${'${N}'})))).rgb; o=vec4(c,1); }`.replace('${N}', '448');
const DESEN = CAB + `uniform sampler2D uT; uniform vec2 uPaso; uniform float uUmbral;
vec3 g(vec2 p){ vec3 c=texture(uT,p).rgb; if(uUmbral>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uUmbral*.6,uUmbral*1.5,l); c=min(c,4.); } return c; }
void main(){ vec3 s=g(v)*.1964826; float w[6]=float[](.1748,.1210,.0656,.0278,.0092,.0024);
  s=g(v)*.1994; for(int i=1;i<=6;i++){ s+=(g(v+uPaso*float(i))+g(v-uPaso*float(i)))*w[i-1]; } o=vec4(s,1); }`;
const CAM = CAB + `
uniform sampler2D uEsc,uBase,uHalo,uBloom,uCurvas,uRuidoT,uDeco; uniform vec2 uTam; uniform vec4 uMarco; uniform float uCam,uHayDeco;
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
  float af=afilado*uCam+max(nitidez,0.)*.9;
  if(af>.001){ float e=max(1.,alto/1500.); vec2 d=px*e; vec3 b=(E(p+vec2(d.x,0))+E(p-vec2(d.x,0))+E(p+vec2(0,d.y))+E(p-vec2(0,d.y)))*.25;
    float g0=pow(max(luma(c),1e-5),.4545),g1=pow(max(luma(b),1e-5),.4545),q=clamp((g0-g1)*af*1.6,-.12,.12); q*=smoothstep(.004,.02,abs(g0-g1)); c*=pow(max(g0+q,1e-4)/max(g0,1e-4),2.2); }
  // --- ajustes de la persona
  vec3 ba=texture(uBase,p).rgb; float lb=log2(luma(ba)+.004),lp=log2(luma(c)+.004),lm=mix(lb,lp,.35);
  c*=exp2(brillo*1.4+sombras*1.3*smoothstep(-1.6,-5.,lm)*smoothstep(-8.5,-6.,lm)*1.2-luces*1.1*smoothstep(-2.4,-.1,lm));
  if(nitidez>0.) c*=exp2(clamp(lp-lb,-1.,1.)*nitidez*.22);
  c*=mix(vec3(1),calidez>0.?vec3(1.16,1.01,.76):vec3(.82,.98,1.2),abs(calidez));
  // --- halos de luz
  c+=max(texture(uHalo,p).rgb-luma(c)*.85,0.)*haloCol*halo*uCam*1.5+max(texture(uBloom,p).rgb-c*.6,0.)*bloom*uCam; // solo alrededor de las luces, no dentro
  // --- exposición y luz de flash de la cámara
  float vi=1.-vin*uCam*smoothstep(.08,1.25,r2); vi*=mix(1.,mix(1.12,.55,smoothstep(.0,.95,r2)),haz*uCam);
  c*=exp2(ev*uCam)*vi*mix(vec3(1),wb,uCam);
  c=max(mix(c,mat*c,uCam),0.);
  float bw=uBN*uCam; if(bw>0.) c=mix(c,vec3(dot(c,bn)),bw);
  // --- revelado
  vec3 h=max(c-.75,0.); c=min(c,.75)+.25*(1.-exp(-h/.25)); c=clamp(aG(c),0.,1.);
  vec3 z=vec3(texture(uCurvas,vec2(c.r*.99609+.00195,.5)).r,texture(uCurvas,vec2(c.g*.99609+.00195,.5)).g,texture(uCurvas,vec2(c.b*.99609+.00195,.5)).b);
  c=mix(c,z,uCam);
  vec3 S=c*c*(3.-2.*c); c=contraste>0.?mix(c,S,contraste*.8):mix(c,vec3(.48)+(c-.48)*.6,-contraste);
  if(bw<1.){
    vec3 H=hsv(c); float wr=cerca(H.x,.99,.09),wg=cerca(H.x,.30,.19),wb2=cerca(H.x,.60,.17),wp=cerca(H.x,.065,.07)*smoothstep(.08,.25,H.y);
    H.x=fract(H.x+uCam*(tonos.x*wr+tonos.y*wg+tonos.z*wb2+piel*wp*.03)); H.y*=mix(1.,1.+(sats.x-1.)*wr+(sats.y-1.)*wg+(sats.z-1.)*wb2,uCam);
    c=rgb(vec3(H.x,clamp(H.y,0.,1.),H.z));
    float y=dot(c,vec3(.3,.59,.11)),q=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); float vv=viveza>0.?1.+viveza*(1.-.7*q)*mix(.85,.45,wp):1.+viveza;
    c=mix(vec3(y),c,mix(1.,sat,uCam)*vv);
  }
  float y=clamp(dot(c,vec3(.3,.59,.11)),0.,1.); c+=uCam*(tinteS*(1.-y)*(1.-y)+tinteL*y*y);
  // --- grano de película y ruido de sensor
  if(grano*uCam>.001){ vec2 q=p*vec2(asp,1.)*(1150./granoT)/512.; vec3 n=texture(uRuidoT,q).rgb-.5; n=mix(vec3(n.r),n,granoC*(1.-bw)); c+=n*grano*uCam*(.30+.70*smoothstep(1.02,.45,y))*smoothstep(-.12,.22,y)*.55; }
  if(ruido*uCam>.001){ vec2 q=p*vec2(asp,1.)*1500./512.; float s=smoothstep(.85,.05,y); vec3 n=texture(uRuidoT,q+.37).rgb-.5,m=texture(uRuidoT,q*.23+.11).rgb-.5; c+=(vec3(n.g)*.22+(n-n.g)*.14+(m-dot(m,vec3(.333)))*.16*s)*ruido*uCam*(.35+.65*s)*smoothstep(-.05,.12,y+.03); }
  if(uHayDeco>0.){ vec4 d=texture(uDeco,p); c=mix(c,vec3(1),0.)*(1.-d.a)+d.rgb; }
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  o=vec4(clamp(c,0.,1.),1);
}`;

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
  const pLuz = programa(LUZ), pRedu = programa(REDU), pDes = programa(DESEN), pCam = programa(CAM);
  const T = {}; // texturas por nombre
  const nueva = (n, min = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) => { const t = T[n] ??= gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, x] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x); return t; };
  const datos = (n, w, h, d) => { nueva(n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, d); };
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
  let hayLuz = false, ml = 0, gan = 0, wb = [1, 1, 1], prop = 1, ultCurva; uno('ia', [0, 0, 0, 1]); uno('deco', [0, 0, 0, 0]); let hayDeco = 0;
  const m = {
    maximo: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 3072),
    foto(c) { nueva('foto', gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); prop = c.width / c.height; },
    masc(a) { nueva('masc'); if (a) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, a.W, a.H, 0, gl.RED, gl.UNSIGNED_BYTE, a.masc); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1)); },
    luz(l, img) { // resultado de pasarLuz + foto de la IA
      hayLuz = !!l; if (!l) { for (const n of ['per', 'fon', 'rel', 'F', 'B']) uno(n, [0, 0, 0, 0]); return; }
      for (const n of ['per', 'fon', 'rel', 'F', 'B']) datos(n, l.w, l.h, l[n]); ml = l.ml; gan = l.gan ?? 0; wb = l.wb ?? [1, 1, 1];
      nueva('ia', gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    },
    deco(c) { hayDeco = c ? 1 : 0; if (!c) return; nueva('deco'); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); },
    // e = { luz: {fuerza, brillo, curva}, camara, fuerza, ajustes }
    pintar(e, w, h) {
      const c = { ...CAMARA0, ...e.camara }, mk = e.camara?.marco && e.fuerza > 0 ? e.camara.marco : [0, 0, 0, 0], W = Math.round(w / (1 - mk[0] - mk[2])), H = Math.round(h / (1 - mk[1] - mk[3]));
      gl.disable(gl.BLEND);
      destino('esc', w, h, true); usar(pLuz, { uFuerza: hayLuz ? e.luz?.fuerza ?? 1 : 0, uBrillo: e.luz?.brillo ?? .5, uCurva: e.luz?.curva ?? 1, uMl: ml, uGan: gan, uAsp: w / h, uSombra: e.luz?.sombra ?? [0, 0, 0], uWb: wb }, { uFoto: 'foto', uMasc: 'masc', uPer: 'per', uFon: 'fon', uF: 'F', uB: 'B', uIA: 'ia', uRel: 'rel' }); tri();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.esc); gl.generateMipmap(gl.TEXTURE_2D);
      const s = 448 / Math.max(w, h), a = Math.max(8, Math.round(w * s)), b = Math.max(8, Math.round(h * s));
      destino('red', a, b); usar(pRedu, { uUmbral: 0 }, { uT: 'esc' }); tri();
      const des = (o, d, r, um) => { destino('tmp', a, b); usar(pDes, { uPaso: [r / a, 0], uUmbral: um }, { uT: o }); tri(); destino(d, a, b); usar(pDes, { uPaso: [0, r / b], uUmbral: 0 }, { uT: 'tmp' }); tri(); };
      des('red', 'base', 3.2, 0); des('red', 'halo', 1.1, .8); des('red', 'bl0', 2.2, .62); des('bl0', 'bloom', 6.5, 0);
      if (ultCurva !== c.curvas) { ultCurva = c.curvas; const R = [0, 1, 2].map(i => curva(c.curvas?.[i] ?? c.curvas?.[0] ?? [[0, 0], [1, 1]])), d = new Float32Array(1024); for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = R[k][i]; datos('curvas', 256, 1, d); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.viewport(0, 0, W, H);
      const { marco, curvas, bn, ...num } = c;
      usar(pCam, { ...AJUSTES0, ...e.ajustes, ...num, bn: bn ?? [0, 0, 0], uBN: bn ? 1 : 0, uCam: e.fuerza ?? 0, uTam: [W, H], uMarco: mk, uHayDeco: hayDeco && !e.sinDeco ? 1 : 0 }, { uEsc: 'esc', uBase: 'base', uHalo: 'halo', uBloom: 'bloom', uCurvas: 'curvas', uRuidoT: 'ruido', uDeco: 'deco' }); tri();
    },
  };
  m.masc(null); m.luz(null);
  return m;
}
