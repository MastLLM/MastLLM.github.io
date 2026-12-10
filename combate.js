// Replay de um combate do simulador do PilotMast, em WebGL2 sem biblioteca. Eixos do simulador: x leste, y norte, z cima (m).
const LIMA = [.714, .89, .235], NEVOA = [.906, .941, .914], NOITE = [.027, .078, .055];
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], som = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const uni = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function girar([w, x, y, z], v) { const u = [x, y, z], t = cruz(u, v).map(k => 2 * k); return som(som(v, t, w), cruz(u, t)); }
function camera(olho, alvo, asp, fov) {
  const f = uni(sub(alvo, olho)), r = uni(cruz(f, [0, 0, 1])), c = cruz(r, f), s = 1 / Math.tan(fov / 2), n = 8, l = 30000;
  const V = [r[0], c[0], -f[0], 0, r[1], c[1], -f[1], 0, r[2], c[2], -f[2], 0, -dot(r, olho), -dot(c, olho), dot(f, olho), 1];
  const P = [s / asp, 0, 0, 0, 0, s, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0], M = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) M[j * 4 + i] += P[k * 4 + i] * V[j * 4 + k];
  return M;
}
// aviões em eixos do corpo (frente, direita, baixo), em metros; só a metade direita, a outra é espelho
const MODELO = [  // [asa, cauda] do PilotMast e do adversário
  [[[10, 0, 0], [1.6, 1.6, 0], [-5, 8.5, 0], [-4, 5, 0], [-6, 2, 0], [-9, .9, 0], [-9, 0, -.8], [2, 0, -1.3]], [[-5.5, 1, -.4], [-9.4, 1, -.4], [-10.6, 3.4, -3.4], [-9.4, 3.4, -3.4]]],
  [[[10, 0, 0], [2, 1.6, 0], [-4.5, 7.3, 0], [-6, 7.3, 0], [-6, 1.8, 0], [-9.6, 3.8, 0], [-9.6, 0, -.8], [4, 0, -1.5]], [[-5, 1.2, -.5], [-9, 1.2, -.5], [-9.8, 2, -3.7], [-8.4, 2, -3.7]]]];
function malha([asa, cauda]) {
  const v = [], tri = (a, b, c) => { const n = uni(cruz(sub(b, a), sub(c, a))); for (const p of [a, b, c]) v.push(...p, ...n); };
  for (const s of [1, -1]) for (const pol of [asa, cauda]) { const p = pol.map(q => [q[0], q[1] * s, q[2]]); for (let i = 1; i < p.length - 1; i++) tri(p[0], p[i], p[i + 1]); }
  for (const s of [1, -1]) { tri([10, 0, 0], [-9, s * .9, 0], [-4, 0, 1.2]); tri([-9, s * .9, 0], [-9, 0, -.8], [-9, 0, .5]); }
  return new Float32Array(v);
}

const VS = `#version 300 es
in vec3 p;in vec3 n;uniform mat4 M;uniform mat3 R;uniform vec3 o;uniform float e;out vec3 w;out vec3 k;
void main(){w=R*p*e+o;k=R*n;gl_Position=M*vec4(w,1.);}`;
const CHAO = `#version 300 es
precision highp float;in vec3 w;in vec3 k;uniform vec3 c;uniform vec3 cor;out vec4 s;
float fio(float v,float l){float f=fwidth(v);return 1.-smoothstep(l*f,(l+1.)*f,abs(fract(v-.5)-.5));}
void main(){vec3 a=normalize(cross(dFdx(w),dFdy(w)));float luz=.5+.5*abs(dot(a,normalize(vec3(.5,.3,.8))));
float g=max(fio(w.x/500.,.6),fio(w.y/500.,.6))*.42,q=fio(w.z/60.,.2)*.16*step(1.,w.z);
float d=distance(w.xy,c.xy),b=1.-smoothstep(3200.,6900.,d);vec3 base=vec3(.027,.078,.055),f=base+vec3(.03,.075,.05)*luz*(.4+w.z/700.);
s=vec4(mix(base,mix(f,cor,g+q),b),1.);}`;
const AVIAO = `#version 300 es
precision highp float;in vec3 w;in vec3 k;uniform vec3 c;uniform vec3 cor;out vec4 s;
void main(){s=vec4(cor*(.45+.55*abs(dot(normalize(k),normalize(vec3(.3,-.4,.85))))),1.);}`;
// n.x: instante (s); n.y: lado da fita (-1 a 1); n.z: brilho
const RASTRO = `#version 300 es
precision highp float;in vec3 w;in vec3 k;uniform vec3 c;uniform vec3 cor;out vec4 s;
void main(){float i=c.x-k.x;if(i<0.)discard;float a=mix(.95,.16,clamp(i/9.,0.,1.));s=vec4(cor,a*k.z*(abs(k.y)>.86||k.y==0.?1.:.34));}`;

async function montar(caixa) {
  const tela = caixa.querySelector("canvas"), gl = tela.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) { caixa.querySelector(".painel").hidden = true; return; }   // fica a foto de fundo
  const d = await (await fetch("/midia/combate.json")).json();
  const prog = fs => { const p = gl.createProgram(); for (const [t, c] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, c); gl.compileShader(s); gl.attachShader(p, s); } gl.bindAttribLocation(p, 0, "p"); gl.bindAttribLocation(p, 1, "n"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (const k of ["M", "R", "o", "e", "c", "cor"]) u[k] = gl.getUniformLocation(p, k); return { p, u }; };
  const vao = (dados, idx) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); } return { a, n: idx ? idx.length : dados.length / 6 }; };
  const pChao = prog(CHAO), pAviao = prog(AVIAO), pRastro = prog(RASTRO);

  const { n, x0, y0, lado, h } = d.chao, passo = lado / (n - 1), vs = new Float32Array(n * n * 6), ix = [];
  const alt = (x, y) => h[Math.max(0, Math.min(n - 1, Math.round((y - y0) / passo))) * n + Math.max(0, Math.min(n - 1, Math.round((x - x0) / passo)))];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { vs.set([x0 + i * passo, y0 + j * passo, h[j * n + i]], (j * n + i) * 6); if (i && j) { const a = j * n + i; ix.push(a - n - 1, a - n, a, a - n - 1, a, a - 1); } }
  const chao = vao(vs, new Uint16Array(ix)), meio = [x0 + lado / 2, y0 + lado / 2, 0];

  const N = d.av[0].length, dur = (N - 1) / d.hz;
  const pos = (s, k) => d.av[s][k].slice(0, 3), quat = (s, k) => d.av[s][k].slice(3, 7);
  const fitas = [0, 1].map(s => { const v = []; for (let k = 0; k < N; k++) { const r = uni(girar(uni4(quat(s, k)), [0, 1, 0])), p = pos(s, k); for (const l of [-1, 1]) v.push(...som(p, r, l * 22), k / d.hz, l, 1); } return vao(new Float32Array(v)); });
  const prumos = [0, 1].map(s => { const v = []; for (let k = 0; k < N; k += d.hz) { const p = pos(s, k); v.push(...p, k / d.hz, 0, .2, p[0], p[1], alt(p[0], p[1]), k / d.hz, 0, .05); } return vao(new Float32Array(v)); });
  const misseis = d.misseis.map(m => vao(new Float32Array(m.flatMap(([k, ...p]) => [...p, k / d.hz, 0, 1]))));
  const jatos = MODELO.map(m => vao(malha(m)));
  function uni4(q) { const l = Math.hypot(...q) || 1; return q.map(v => v / l); }
  function estado(s, t) {
    const x = Math.min(N - 1.001, Math.max(0, t * d.hz)), k = Math.floor(x), f = x - k; let a = quat(s, k), b = quat(s, k + 1);
    if (a.reduce((q, v, i) => q + v * b[i], 0) < 0) b = b.map(v => -v);
    const v = sub(pos(s, k + 1), pos(s, k));
    return { p: mix(pos(s, k), pos(s, k + 1), f), q: uni4(mix(a, b, f)), v: Math.hypot(...v) * d.hz, dir: uni(v), g: d.av[s][k][7] / 10 };
  }

  let t = 12, toca = !calmo, visivel = false, modo = "dois", guina = 2.6, arf = .52, foco = null, dist = 1800, ultimo = 0, hud = 0, cam0 = null;
  const botao = caixa.querySelector(".tocar"), barra = caixa.querySelector("input"), dd = Object.fromEntries([...caixa.querySelectorAll("[data-v]")].map(e => [e.dataset.v, e]));
  const rot = [caixa.querySelector(".pm"), caixa.querySelector(".ad")];
  const nf = (v, c = 0) => v.toLocaleString(document.documentElement.lang, { maximumFractionDigits: c, minimumFractionDigits: c });
  const texto = () => botao.textContent = toca ? botao.dataset.pausar : botao.dataset.tocar; texto();

  function desenhar(agora) {
    const dt = Math.min(.05, (agora - ultimo) / 1000 || 0); ultimo = agora;
    if (toca) { t += dt; if (t > dur + 2.5) { t = 0; foco = null; } if (modo === "dois") guina += dt * .045; }
    const A = estado(0, t), B = estado(1, t), sep = Math.hypot(...sub(A.p, B.p)), asp = caixa.clientWidth / caixa.clientHeight, k = foco ? 1 - Math.exp(-dt * 2.5) : 1;
    let alvo = mix(A.p, B.p, modo === "cauda" ? .12 : .5), longe = modo === "mapa" ? 4600 : Math.min(4200, Math.max(1000, sep * 2)) * (asp < 1 ? 1.5 : 1), ar = modo === "mapa" ? 1.25 : arf;
    foco = foco ? mix(foco, alvo, k) : alvo; dist += (longe - dist) * k;
    let olho;
    if (modo === "cauda") { const q = som(som(A.p, A.dir, -260), [0, 0, 1], 80); cam0 = cam0 ? mix(cam0, q, 1 - Math.exp(-dt * 6)) : q; olho = cam0; foco = som(A.p, A.dir, 400); }
    else { cam0 = null; olho = som(foco, [Math.cos(guina) * Math.cos(ar), Math.sin(guina) * Math.cos(ar), Math.sin(ar)], dist); }
    const desvio = modo === "cauda" ? foco : som(foco, [0, 0, 1], dist * (asp < 1 ? -.02 : .03));
    const dpr = Math.min(devicePixelRatio || 1, 1.75), W = Math.round(caixa.clientWidth * dpr), H = Math.round(caixa.clientHeight * dpr);
    if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; }
    const M = camera(olho, desvio, W / H, asp < 1 ? 1.05 : .8);
    if (asp > 1.2 && modo !== "cauda") for (let c = 0; c < 4; c++) M[c * 4] += .2 * M[c * 4 + 3];   // a cena cede a esquerda ao texto
    gl.viewport(0, 0, W, H); gl.clearColor(...NOITE, 1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const usar = (p, cor, c, R = I, o = [0, 0, 0], e = 1) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.M, false, M); gl.uniformMatrix3fv(p.u.R, false, R); gl.uniform3fv(p.u.o, o); gl.uniform1f(p.u.e, e); gl.uniform3fv(p.u.c, c); gl.uniform3fv(p.u.cor, cor); };
    usar(pChao, LIMA, meio); gl.bindVertexArray(chao.a); gl.drawElements(gl.TRIANGLES, chao.n, gl.UNSIGNED_SHORT, 0);
    [A, B].forEach((e, s) => { const q = e.q; usar(pAviao, s ? NEVOA : LIMA, meio, [...girar(q, [1, 0, 0]), ...girar(q, [0, 1, 0]), ...girar(q, [0, 0, 1])], e.p, Math.max(3.2, dist / 300)); gl.bindVertexArray(jatos[s].a); gl.drawArrays(gl.TRIANGLES, 0, jatos[s].n); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const s of [0, 1]) {
      usar(pRastro, s ? NEVOA : LIMA, [t, 0, 0]);
      gl.bindVertexArray(fitas[s].a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, fitas[s].n);
      gl.bindVertexArray(prumos[s].a); gl.drawArrays(gl.LINES, 0, prumos[s].n);
    }
    usar(pRastro, [1, 1, 1], [t, 0, 0]); for (const m of misseis) { gl.bindVertexArray(m.a); gl.drawArrays(gl.LINE_STRIP, 0, m.n); }
    [A, B].forEach((e, s) => {
      const [x, y, z] = e.p, w = M[3] * x + M[7] * y + M[11] * z + M[15], X = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, Y = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w;
      rot[s].hidden = w < 0 || Math.abs(X) > .9 || Math.abs(Y) > .9; rot[s].style.transform = `translate(${(X * .5 + .5) * caixa.clientWidth + 18}px,${(.5 - Y * .5) * caixa.clientHeight - 30}px)`;
    });
    if (agora - hud > 120) {
      hud = agora; dd.alt.textContent = nf(A.p[2]) + " m"; dd.vel.textContent = nf(A.v * 3.6) + " km/h"; dd.g.textContent = nf(A.g, 1) + " G"; dd.dist.textContent = nf(sep) + " m";
      barra.value = Math.min(1000, t / dur * 1000); barra.setAttribute("aria-valuetext", nf(Math.min(t, dur), 0) + " s");
    }
  }
  let pedido = 0;
  const quadro = a => { pedido = 0; if (!visivel) return; desenhar(a); if (toca) pedir(); };
  const pedir = () => { if (!pedido && visivel) pedido = requestAnimationFrame(quadro); };
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; pedir(); }).observe(caixa);
  new ResizeObserver(pedir).observe(caixa);
  botao.onclick = () => { toca = !toca; texto(); pedir(); };
  barra.oninput = () => { t = barra.value / 1000 * dur; hud = 0; foco = null; pedir(); };
  caixa.querySelector("select").onchange = e => { modo = e.target.value; foco = cam0 = null; hud = 0; pedir(); };
  let pego = null;
  tela.onpointerdown = e => { pego = [e.clientX, e.clientY]; tela.setPointerCapture(e.pointerId); };
  tela.onpointermove = e => { if (!pego) return; guina -= (e.clientX - pego[0]) * .006; arf = Math.max(.04, Math.min(1.35, arf + (e.clientY - pego[1]) * .005)); pego = [e.clientX, e.clientY]; pedir(); };
  tela.onpointerup = tela.onpointercancel = () => pego = null;
  tela.onkeydown = e => { const k = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (!k) return; e.preventDefault(); guina += k[0]; arf = Math.max(.04, Math.min(1.35, arf + k[1])); pedir(); };
  tela.addEventListener("webglcontextlost", () => { visivel = false; caixa.classList.remove("viva"); });
  caixa.classList.add("viva");
}
document.querySelectorAll("[data-combate]").forEach(c => new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); montar(c).catch(e => { console.error(e); c.querySelector(".painel").hidden = true; }); } }, { rootMargin: "600px 0px" }).observe(c));
