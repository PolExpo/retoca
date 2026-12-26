// Dibuja la foto con todos los ajustes a la vez (WebGL2).
export const NEUTRO = Object.freeze({ brillo: 0, flash: 0, sombra: 0, noche: 0, luces: 0, cielo: 0, borroso: 0, calidez: 0, viveza: 0, contraste: 0, grano: 0, byn: 0 });

const VS = `#version 300 es
out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v.x*2.-1.,1.-v.y*2.,0,1); }`;

const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uFoto,uMapa; uniform vec2 uTam;
uniform float brillo,flash,sombra,noche,luces,cielo,borroso,calidez,viveza,contraste,grano,byn,uGan,uLado,uMuro;
uniform vec3 uFocos[2];
in vec2 v; out vec4 o;
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
vec3 aGamma(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }

void main(){
  float asp=uTam.x/uTam.y;
  vec4 M=texture(uMapa,v);
  float m=smoothstep(.1,.9,M.b), q=clamp(mix(M.r,M.g,m),0.,1.4);
  vec3 c=texture(uFoto,v).rgb;

  // Fondo borroso: más cuanto más lejos.
  if(borroso>.001){
    float R=borroso*.03*(1.-m)*smoothstep(1.,.35,M.r);
    if(R*uTam.y>.7){
      vec3 s=c*(1.-m)*.2+1e-5; float w=(1.-m)*.2+1e-5; float lod=max(0.,log2(R*uTam.y/4.));
      for(int i=0;i<48;i++){
        float a=float(i)*2.39996, r=sqrt((float(i)+.5)/48.)*R;
        vec2 p=v+vec2(cos(a)/asp,sin(a))*r;
        float k=1.-smoothstep(.05,.5,texture(uMapa,p).b);
        vec3 t=textureLod(uFoto,p,lod).rgb; k*=1.+2.*luma(t);
        s+=t*k; w+=k;
      }
      c=mix(c,s/w,1.-m);
    }
  }

  float Y=luma(c);
  float lejos=smoothstep(.2,.05,M.r)*(1.-m);
  float esCielo=lejos*smoothstep(.3,.6,Y)*smoothstep(.8,.45,v.y);

  // Cielo azul (solo de día)
  if(cielo>.001){
    float k=esCielo*cielo*smoothstep(-.12,.06,c.b-c.r);
    vec3 az=mix(vec3(.16,.38,.80),vec3(.52,.72,.93),smoothstep(0.,.55,v.y));
    c=mix(c,az*(.55+.55*Y),k*.85);
  }

  // Luz: ambiente + flash que se apaga con la distancia + sombra dura detrás
  vec2 cen=(v-vec2(.5,.45))*vec2(asp,1.)/max(asp,1.);
  float haz=mix(1.,smoothstep(.95,.12,length(cen)),mix(.65,.2,m));
  float caida=mix(pow(clamp((M.r-.1)/.9,0.,1.05),2.6),pow(clamp(M.g,.8,1.12),1.6),m);
  float vol=mix(1.,mix(.72,1.06,smoothstep(.45,.98,M.a)),m);
  float som=0.;
  if(sombra>.001){
    float d=clamp(1.-M.r,0.03,.5);
    vec2 des=vec2(uLado*.2/asp,.07)*d;
    float a=0.; float e=.0012+.006*d;
    a+=texture(uMapa,v-des).b*2.; a+=texture(uMapa,v-des+vec2(e/asp,0)).b; a+=texture(uMapa,v-des-vec2(e/asp,0)).b;
    a+=texture(uMapa,v-des+vec2(0,e)).b; a+=texture(uMapa,v-des-vec2(0,e)).b;
    som=smoothstep(.35,.65,a/6.)*(1.-m)*sombra*uMuro*smoothstep(.12,.4,M.r);
  }
  float nivel=mix(1.,mix(.13,.014,flash),pow(noche,.6));
  float amb=nivel*mix(1.,.12,esCielo*noche);
  vec3 tinteAmb=mix(vec3(1),vec3(.80,.92,1.25),noche*.8);
  float fl=flash*mix(.45,uGan*1.32,noche)*caida*haz*vol*(1.-.97*som);
  vec3 E=amb*(1.-.45*som*(1.-noche))*tinteAmb+fl*vec3(1.03,1.,.95);
  // Farolas: iluminan la propia pared, no se pintan encima
  for(int i=0;i<2;i++){
    vec2 p=(v-uFocos[i].xy)*vec2(asp,1.); float r=dot(p,p);
    E+=luces*uFocos[i].z*(exp(-r/.035)*.55+exp(-r/.16)*.16)*(1.-m*.93)*mix(.7,1.,noche)*(1.-esCielo)*vec3(1.,.52,.17);
  }
  c*=E;

  c*=exp2(brillo*1.3);
  // Calidez
  c*=mix(vec3(1),calidez>0.?vec3(1.17,1.01,.76):vec3(.80,.98,1.22),abs(calidez));

  // Altas luces suaves y paso a pantalla
  vec3 h=max(c-.7,0.); c=min(c,.7)+.3*(1.-exp(-h/.3));
  c=aGamma(c);
  // Contraste
  float k=contraste+.35*flash*noche;
  vec3 S=c*c*(3.-2.*c);
  c=k>0.?mix(c,S,min(k,1.)*.85):mix(c,vec3(.5)+(c-.5)*.6+.04,-k);
  // Viveza: sube más los colores apagados
  float g=dot(c,vec3(.3,.59,.11)), sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  float vv=viveza+.12*flash*noche;
  c=mix(vec3(g),c,vv>0.?1.+vv*(1.-.6*sat)*.9:1.+vv);
  c=mix(c,vec3(dot(c,vec3(.36,.54,.10))),byn);
  // Grano
  if(grano>.001){
    vec2 p=v*vec2(asp,1.)*760.;
    float r=(ruido(p)+ruido(p*1.9+7.)*.7)/1.7-.5;
    float l=dot(c,vec3(.33)); c+=r*grano*.30*(.35+.65*(1.-abs(l*2.-1.)));
  }
  c+=(hash(gl_FragCoord.xy)-.5)/255.;
  o=vec4(clamp(c,0.,1.),1);
}`;

export function crearMotor(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const P = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(P, o);
  }
  gl.linkProgram(P);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
  gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray());
  const U = n => gl.getUniformLocation(P, n), u = {};
  for (const n of [...Object.keys(NEUTRO), 'uGan', 'uLado', 'uMuro', 'uTam', 'uFocos', 'uFoto', 'uMapa']) u[n] = U(n);
  gl.uniform1i(u.uFoto, 0); gl.uniform1i(u.uMapa, 1);
  const tex = (i, min) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  };
  tex(0, gl.LINEAR_MIPMAP_LINEAR); tex(1, gl.LINEAR);

  const m = {
    maximo: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 3072),
    foto(c) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    mapa(a) { // sin análisis: todo a la misma distancia y sin persona
      a ??= { datos: new Float32Array([1, 1, 0, 0]), W: 1, H: 1, ganancia: 1, focos: [[0, 0, 0], [0, 0, 0]], lado: 1, muro: 0 };
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, a.W, a.H, 0, gl.RGBA, gl.FLOAT, a.datos);
      gl.uniform1f(u.uGan, a.ganancia); gl.uniform1f(u.uLado, a.lado); gl.uniform1f(u.uMuro, a.muro); gl.uniform3fv(u.uFocos, a.focos.flat());
    },
    pintar(p, w, h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); gl.uniform2f(u.uTam, w, h);
      for (const k in NEUTRO) gl.uniform1f(u[k], p[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  m.mapa(null);
  return m;
}
