// Más calidad: ejecuta la red Real-ESRGAN (general x4 v3) en la tarjeta gráfica del móvil, a trozos.
// Después devuelve a la foto su textura auténtica, para que la piel y la ropa no queden de plástico.
const LADO = 192, MARGEN = 12, T = LADO + 2 * MARGEN;
const VS = `#version 300 es
void main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1); }`;

function f16(bytes) { // float16 → float32
  const u = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1), o = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) { const h = u[i], s = h & 32768 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; o[i] = e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -24 * m; }
  return o;
}
const conv = nt => `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; // convolución 3×3: nt capas de entrada, 4 de salida, y activación PReLU
${[0, 1, 2].map(b => `layout(std140) uniform P${b}{ mat4 m${b}[${3 * nt * 4}]; };`).join(' ')}
uniform sampler2DArray t; uniform vec4 sesgo[4],pend[4];
${[0, 1, 2, 3].map(q => `layout(location=${q}) out vec4 o${q};`).join(' ')}
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 r0=sesgo[0],r1=sesgo[1],r2=sesgo[2],r3=sesgo[3];
${[0, 1, 2].map(b => `for(int k=0;k<3;k++){ ivec2 q=p+ivec2(k-1,${b - 1}); if(q.x>=0&&q.y>=0&&q.x<${T}&&q.y<${T}) for(int j=0;j<${nt};j++){ vec4 a=texelFetch(t,ivec3(q,j),0); int i=(k*${nt}+j)*4; r0+=m${b}[i]*a; r1+=m${b}[i+1]*a; r2+=m${b}[i+2]*a; r3+=m${b}[i+3]*a; } }`).join('\n')}
${[0, 1, 2, 3].map(q => `o${q}=max(r${q},0.)+pend[${q}]*min(r${q},0.);`).join('')} }`;
const FIN = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DArray; uniform sampler2DArray t,uEnt; uniform sampler2D uOrig,uPeq; uniform vec2 uPos,uPeqTam; uniform float uMezcla,uTextura; out vec4 o;
float az(uvec2 p){ p=p*uvec2(1597334677u,3812015801u); uint h=(p.x^p.y)*1597334677u; h^=h>>15; return float(h)/4294967295.; }
void main(){
  ivec2 f=ivec2(gl_FragCoord.x,${LADO * 4}.-gl_FragCoord.y),p=f/4+${MARGEN},s=f-(f/4)*4; vec4 a,b,c;
  a=texelFetch(t,ivec3(p,s.y),0);b=texelFetch(t,ivec3(p,s.y+4),0);c=texelFetch(t,ivec3(p,s.y+8),0);
  vec3 n=clamp(texelFetch(uEnt,ivec3(p,0),0).rgb+vec3(a[s.x],b[s.x],c[s.x]),0.,1.);
  vec2 u=(uPos+(vec2(f)+.5)/4.)/uPeqTam; vec3 g=texture(uOrig,u).rgb,d=g-texture(uPeq,u).rgb; // detalle fino que ya tenía la foto
  d*=smoothstep(.004,.03,abs(dot(d,vec3(.3,.59,.11))));
  vec3 r=mix(g,n,uMezcla)+d*uTextura*uMezcla; float y=dot(r,vec3(.3,.59,.11));
  uvec2 e=uvec2(vec2(f)+uPos*4.); r+=(az(e)+az(e+977u)+az(e+3301u)-1.5)*.02*uTextura*smoothstep(0.,.3,y)*smoothstep(1.,.7,y);
  o=vec4(r,1);
}`;

export function crearNitidez(bytes) {
  const W = f16(bytes), cv = document.createElement('canvas'); cv.width = cv.height = LADO * 4;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('grafica');
  const prog = fs => { const P = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(P, x); } gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error('grafica: ' + (gl.getShaderInfoLog(gl.getAttachedShaders(P)[1]) || gl.getProgramInfoLog(P))); return P; };
  const u = (P, n) => gl.getUniformLocation(P, n);
  const pr = { 1: prog(conv(1)), 16: prog(conv(16)) }, pf = prog(FIN);
  for (const nt of [1, 16]) { gl.useProgram(pr[nt]); gl.uniform1i(u(pr[nt], 't'), 0); for (let b = 0; b < 3; b++) gl.uniformBlockBinding(pr[nt], gl.getUniformBlockIndex(pr[nt], 'P' + b), b); }
  gl.useProgram(pf); ['t', 'uEnt', 'uOrig', 'uPeq'].forEach((n, i) => gl.uniform1i(u(pf, n), i));
  gl.bindVertexArray(gl.createVertexArray());
  const capas = []; let k = 0;
  for (let l = 0; l < 34; l++) {
    const ne = l ? 64 : 3, ns = l < 33 ? 64 : 48, nt = l ? 16 : 1, w = W.subarray(k, k += ne * ns * 9), b = W.subarray(k, k += ns), p = l < 33 ? W.subarray(k, k += 64) : new Float32Array(48).fill(1), pasos = [];
    for (let g = 0; g < ns / 16; g++) {
      const bufs = [0, 1, 2].map(z => { const d = new Float32Array(3 * nt * 64); let i = 0;
        for (let y = 0; y < 3; y++) for (let j = 0; j < nt; j++) for (let q = 0; q < 4; q++) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) d[i++] = 4 * j + c < ne ? w[((g * 16 + q * 4 + r) * ne + 4 * j + c) * 9 + z * 3 + y] : 0;
        const B = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, B); gl.bufferData(gl.UNIFORM_BUFFER, d, gl.STATIC_DRAW); return B; });
      pasos.push({ bufs, sesgo: b.slice(g * 16, g * 16 + 16), pend: p.slice(g * 16, g * 16 + 16) });
    }
    capas.push({ nt, pasos });
  }
  const A2 = gl.TEXTURE_2D_ARRAY, tex = (min = gl.NEAREST, tipo = gl.TEXTURE_2D) => { const t = gl.createTexture(); gl.bindTexture(tipo, t); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, min]]) gl.texParameteri(tipo, a, b); return t; };
  gl.activeTexture(gl.TEXTURE0);
  const juegos = [0, 1].map(() => { const ts = tex(gl.NEAREST, A2); gl.texStorage3D(A2, 1, gl.RGBA16F, T, T, 16);
    const fs = [0, 1, 2, 3].map(g => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (let q = 0; q < 4; q++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + q, ts, 0, g * 4 + q); gl.drawBuffers([0, 1, 2, 3].map(q => gl.COLOR_ATTACHMENT0 + q)); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('grafica'); return f; });
    return { ts, fs }; });
  const tEnt = tex(gl.NEAREST, A2), tOrig = tex(gl.LINEAR), tPeq = tex(gl.LINEAR);
  const poner = (i, t, tipo = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(tipo, t); };
  const sube = (t, c) => { poner(5, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); };
  const entrada = c => { poner(5, tEnt, A2); gl.texImage3D(A2, 0, gl.RGBA8, T, T, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, c.getContext('2d').getImageData(0, 0, T, T)); };
  function red() { // pasa el trozo por las 34 capas
    let sal = 0; gl.viewport(0, 0, T, T);
    capas.forEach((c, l) => {
      const P = pr[c.nt]; gl.useProgram(P); poner(0, l ? juegos[1 - sal].ts : tEnt, A2);
      for (const [g, p] of c.pasos.entries()) { gl.bindFramebuffer(gl.FRAMEBUFFER, juegos[sal].fs[g]); p.bufs.forEach((b, i) => gl.bindBufferBase(gl.UNIFORM_BUFFER, i, b)); gl.uniform4fv(u(P, 'sesgo'), p.sesgo); gl.uniform4fv(u(P, 'pend'), p.pend); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      sal = 1 - sal; if (l % 6 === 5) gl.flush();
    });
    return juegos[1 - sal].ts;
  }
  return {
    // orig: lienzo con la foto; lado: detalle con el que se trabaja; tam: lado mayor del resultado
    async mejorar(orig, { lado = 1024, tam = 3072, mezcla = .78, textura = .6, avisar, seguir = () => true } = {}) {
      const L = Math.max(orig.width, orig.height), e = Math.min(1, lado / L), w = Math.round(orig.width * e), h = Math.round(orig.height * e), f = Math.min(4, tam / Math.max(w, h));
      const lienzo = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return [c, x]; };
      const [peq, xp] = lienzo(w, h), [out, xo] = lienzo(Math.round(w * f), Math.round(h * f)), [tr, xt] = lienzo(T, T); xp.drawImage(orig, 0, 0, w, h);
      sube(tOrig, orig); sube(tPeq, peq);
      const nx = Math.ceil(w / LADO), ny = Math.ceil(h / LADO), fx = out.width / w, fy = out.height / h; let n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (!seguir()) return null;
        const X = Math.max(0, Math.min(i * LADO, w - LADO)), Y = Math.max(0, Math.min(j * LADO, h - LADO));
        // los bordes de la foto se repiten para que no salga una línea
        xt.clearRect(0, 0, T, T); for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) xt.drawImage(peq, MARGEN - X + dx * MARGEN, MARGEN - Y + dy * MARGEN);
        entrada(tr); const ts = red();
        gl.useProgram(pf); poner(0, ts, A2); poner(1, tEnt, A2); poner(2, tOrig); poner(3, tPeq);
        gl.uniform2f(u(pf, 'uPos'), X, Y); gl.uniform2f(u(pf, 'uPeqTam'), w, h); gl.uniform1f(u(pf, 'uMezcla'), mezcla); gl.uniform1f(u(pf, 'uTextura'), textura);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, LADO * 4, LADO * 4); gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (gl.isContextLost()) throw new Error('grafica');
        xo.drawImage(cv, X * fx, Y * fy, LADO * fx, LADO * fy);
        avisar?.(++n / (nx * ny)); await new Promise(r => setTimeout(r, 8));
      }
      return out;
    },
    soltar() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
