// Visual Tron do visor e do jogo: chão escuro com grade de luz e curvas de nível, céu em cúpula, arestas acesas e
// brilho (bloom). Um modo só. As texturas são geradas aqui (nenhum arquivo de fora) e nada disto muda a simulação.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VOID = new THREE.Color('#040906'), HOR = new THREE.Color('#12301c'), LIME = new THREE.Color('#B6E33C'), GRADE = new THREE.Color('#4f9a68');
const ADIT = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function tela(w, h, desenha) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// bolinha macia: brilho, fogo e fumaça
export const MACIA = tela(64, 64, g => {
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, '#fff'); d.addColorStop(.35, '#ffffff90'); d.addColorStop(1, '#ffffff00'); g.fillStyle = d; g.fillRect(0, 0, 64, 64);
});
// linhas de painel e circuito do jato, visto de cima (uv = x e z do modelo): só o que é claro acende
const CIRCUITO = tela(1024, 1024, (g, W) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W); g.lineWidth = 2; g.strokeStyle = '#8a8a8a';
  const risco = pts => { for (const s of [1, -1]) { g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](W / 2 + s * x * W / 20, W / 2 + z * W / 22)); g.stroke(); } };
  for (const z of [7.4, 5.8, 2.6, -.4, -3, -6, -7.8]) risco([[0, z], [1.9, z]]);
  risco([[.45, 8.6], [.45, 2.2], [.9, 1.2], [.9, -8.4]]);
  for (const x of [3, 4.5, 6]) risco([[x, 1], [x, -5.2]]);
  risco([[1.9, -1.2], [2.6, -2.2], [5.4, -3.8], [7.2, -4.9]]); risco([[1.9, -3.4], [4.2, -4.6], [6.4, -4.9]]);
  g.fillStyle = '#fff'; for (const [x, z] of [[2.6, -2.2], [5.4, -3.8], [4.2, -4.6], [.9, 1.2]]) for (const s of [1, -1]) g.fillRect(W / 2 + s * x * W / 20 - 4, W / 2 + z * W / 22 - 4, 8, 8);
});
export const planoUV = geo => {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i) / 20 + .5; uv[2 * i + 1] = .5 - p.getZ(i) / 22; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
};
// painéis acesos das construções
const PAINEL = tela(128, 128, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  for (let k = 16; k < 128; k += 16) { g.globalAlpha = k % 32 ? .25 : .6; g.beginPath(); g.moveTo(0, k); g.lineTo(128, k); g.moveTo(k, 0); g.lineTo(k, 128); g.stroke(); } });

// casca escura com contorno aceso na borda (fresnel); mapa: textura do que acende
export function casca(cor, mapa = null, forca = .3) {
  const c = new THREE.Color(cor), mat = new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(.17), metalness: .55, roughness: .4, side: THREE.DoubleSide });
  if (mapa) { mat.emissiveMap = mapa; mat.emissive = c.clone(); mat.emissiveIntensity = .5; }
  mat.onBeforeCompile = s => {
    s.uniforms.uCor = { value: c }; s.uniforms.uForca = { value: forca };
    s.fragmentShader = 'uniform vec3 uCor; uniform float uForca;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uCor * uForca * pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.5);');
  };
  return mat;
}
export const cascaJato = cor => casca(cor, CIRCUITO);
// arestas acesas de uma malha (andam junto com ela)
export function arestas(malha, cor, angulo = 25, opacity = 1) {
  malha.add(new THREE.LineSegments(new THREE.EdgesGeometry(malha.geometry, angulo), new THREE.LineBasicMaterial({ color: cor, transparent: opacity < 1, opacity })));
  return malha;
}
const peca = (g, geo, cor, x, y, z, mapa) => { const m = arestas(new THREE.Mesh(geo, casca(cor, mapa)), cor); m.position.set(x, y, z); g.add(m); return m; };
export const bloco = (geo, cor, p) => { const g = new THREE.Group(); peca(g, geo, cor, 0, 0, 0, PAINEL); g.position.copy(p); return g; };

// ---------- mundo: chão, céu, parede da arena e brilho ----------
const LINHA = `
  float linha2(vec2 p, float w){ vec2 d = fwidth(p), a = abs(fract(p - .5) - .5) / max(d, vec2(1e-6)); float m = max(d.x, d.y);
    return (1. - smoothstep(w - .5, w + .5, min(a.x, a.y))) * (1. - smoothstep(.12, .45, m)); }
  float linha1(float p, float w){ float d = fwidth(p), a = abs(fract(p - .5) - .5) / max(d, 1e-6); return (1. - smoothstep(w - .5, w + .5, a)) * (1. - smoothstep(.12, .45, d)); }`;
// o chão é preto puro e só as linhas acendem, como uma simulação dentro de um computador: sem luz, sombra nem névoa
function chao(scene, altura, raio) {
  const mat = new THREE.ShaderMaterial({ uniforms: { uLime: { value: LIME }, uGrade: { value: GRADE } },
    vertexShader: 'varying vec3 vMundo; void main(){ vMundo = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uLime, uGrade; varying vec3 vMundo; ${LINHA}
      void main(){
        float plano = 1. - smoothstep(0., 25., vMundo.y), alto = smoothstep(250., 1200., vMundo.y), longe = distance(vMundo, cameraPosition);
        // grade de 100 m (some ao longe), grade de 1 km, curvas de nível de 50 e 250 m, mais verde-limão quanto mais alto
        vec3 c = uGrade * linha2(vMundo.xz / 100., .5) * mix(.16, .24, plano) * (1. - smoothstep(2500., 8000., longe));
        c += mix(uGrade, uLime, .35) * linha2(vMundo.xz / 1000., .8) * .55;
        c += mix(uGrade, uLime, alto) * (1. - plano) * (linha1(vMundo.y / 50., .5) * .1 + linha1(vMundo.y / 250., .7) * .4);
        gl_FragColor = vec4(c * (1. - smoothstep(6000., 36000., longe)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const malha = (lado, n, y, cx = 0, cz = 0) => {
    const g = new THREE.PlaneGeometry(lado, lado, n, n).rotateX(-Math.PI / 2).translate(cx, 0, cz), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, y(pos.getX(i), pos.getZ(i)));
    scene.add(new THREE.Mesh(g, mat));
  };
  const A = raio + 1000;
  // em ladrilhos: o que está fora da câmera não é desenhado. A posição é a do mundo (o shader usa position).
  const ladrilhos = (lado, T, n, y) => {
    const L = lado / T;
    for (let i = 0; i < T; i++) for (let k = 0; k < T; k++) malha(L, n, y, -lado / 2 + L * (i + .5), -lado / 2 + L * (k + .5));
  };
  ladrilhos(2 * A, 8, Math.round(2 * A / 100 / 8), (x, z) => altura(x, -z));
  // o relevo segue até o horizonte em malha grossa; debaixo da arena ele afunda para não brigar com a fina
  ladrilhos(96000, 4, 40, (x, z) => Math.max(Math.abs(x), Math.abs(z)) < A - 300 ? -500 : altura(x, -z));
}
function ceu(scene) {
  const vs = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); }';
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uVoid: { value: VOID }, uHor: { value: HOR }, uGrade: { value: GRADE } }, vertexShader: vs,
    fragmentShader: `uniform vec3 uVoid, uHor, uGrade; varying vec3 d; ${LINHA}
      void main(){ vec3 v = normalize(d); float h = max(v.y, 0.), el = asin(clamp(v.y, -1., 1.)) * 57.2958, az = atan(v.z, v.x) * 57.2958;
        vec3 c = mix(uVoid, uHor, exp(-h * 6.));
        // cúpula: paralelos a cada 15° e meridianos a cada 30°, bem fracos (também servem de referência de atitude)
        float l = linha1(el / 15., .5) + (abs(az) < 179. ? linha1(az / 30., .5) * (1. - smoothstep(60., 80., el)) : 0.);
        c += uGrade * l * .1 * step(1., el);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  const N = 1100, p = new Float32Array(N * 3), b = new Float32Array(N); let semente = 7; const r = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < N; k++) { const a = r() * 6.2832, y = .04 + .96 * r(), q = Math.sqrt(1 - y * y); p.set([q * Math.cos(a), y, q * Math.sin(a)], 3 * k); b[k] = Math.pow(r(), 3) * Math.min(1, y * 5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('b', new THREE.BufferAttribute(b, 1));
  const estrelas = new THREE.Points(g, new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float b; varying float vB; void main(){ vB = b; gl_PointSize = 1. + 1.3 * b; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); }',
    fragmentShader: 'varying float vB; void main(){ gl_FragColor = vec4(vec3(.75, 1., .85) * (.08 + .5 * vB), 1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  m.renderOrder = -10; estrelas.renderOrder = -9;
  for (const o of [m, estrelas]) { o.frustumCulled = false; scene.add(o); }
}
// parede da arena: invisível de longe, uma grade de luz que acende quando o avião chega perto
function parede(scene, raio, teto) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, teto, 180, 1, true).translate(0, teto / 2, 0), new THREE.ShaderMaterial({ ...ADIT, side: THREE.DoubleSide,
    uniforms: { uLime: { value: LIME }, uRaio: { value: raio } }, vertexShader: 'varying vec3 m; void main(){ m = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uLime; uniform float uRaio; varying vec3 m; ${LINHA}
      void main(){ float perto = 1. - smoothstep(400., 4000., distance(m, cameraPosition)); if (perto <= 0.) discard;
        vec2 p = vec2(atan(m.z, m.x) * uRaio, m.y) / 250.;
        gl_FragColor = vec4(uLime * (linha2(p, .7) * .5 + .02) * perto * perto, 1.); }` }));
  m.frustumCulled = false; scene.add(m);
}
// devolve a função que desenha o quadro com o brilho
export function mundo({ renderer, scene, cam, altura, raio, teto }) {
  scene.background = HOR.clone(); scene.fog = new THREE.Fog(VOID, 5000, 36000);
  chao(scene, altura, raio); ceu(scene); parede(scene, raio, teto);
  const alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const comp = new EffectComposer(renderer, alvo), bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .28, .35, .7);
  const tam = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => tam(w / 2, h / 2);   // o brilho é borrado: metade da resolução não se nota
  comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
  comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(innerWidth, innerHeight);
  addEventListener('resize', () => comp.setSize(innerWidth, innerHeight));
  // placa ocupada (o treino divide a GPU): se a média passar de 24 ms por quadro, baixa a resolução um degrau;
  // se não adiantar (quem segura os quadros é o navegador, não a placa), volta ao que era e não mexe mais
  let ult = 0, media = 16, quadros = 0, antes = null;   // antes: { r, media } do degrau de cima
  const resolucao = r => { renderer.setPixelRatio(r); comp.setPixelRatio(r); quadros = 0; };
  return () => {
    const agora = performance.now(), dt = agora - ult; ult = agora;
    if (dt < 200) { media += (dt - media) * .03; quadros++; }
    const r = renderer.getPixelRatio();
    if (quadros > 120 && antes && media > .85 * antes.media) { resolucao(antes.r); quadros = -Infinity; }
    else if (quadros > 120 && media > 24 && r > .7) { antes = { r, media }; resolucao(Math.max(.7, r * .8)); }
    comp.render();
  };
}

// ---------- efeitos ----------
// rastro de míssil ou bomba: a linha ganha um halo macio que some do mais novo ao mais velho
export function halo(linha, tam = 22) {
  const mat = new THREE.PointsMaterial({ color: linha.material.color, size: tam, map: MACIA, opacity: .16, ...ADIT }), uN = { value: 1 };
  mat.color = linha.material.color;   // a mesma cor da linha, que muda com o dono do míssil
  mat.onBeforeCompile = s => {
    s.uniforms.uN = uN;
    s.vertexShader = 'uniform float uN; varying float vNovo;\n' + s.vertexShader.replace('gl_PointSize = size;', 'vNovo = float(gl_VertexID) / max(uN, 1.); gl_PointSize = size;');
    s.fragmentShader = 'varying float vNovo;\n' + s.fragmentShader.replace('#include <map_particle_fragment>', '#include <map_particle_fragment>\ndiffuseColor.a *= vNovo * vNovo;');
  };
  const p = new THREE.Points(linha.geometry, mat); p.frustumCulled = false; linha.add(p);
  p.onBeforeRender = () => { uN.value = Math.min(linha.geometry.drawRange.count, 1e6); };
}
// brilho em volta de pontos (flares, mísseis)
export function brilho(pontos, cor, tam) {
  const p = new THREE.Points(pontos.geometry, new THREE.PointsMaterial({ color: cor, size: tam, map: MACIA, ...ADIT })); p.frustumCulled = false; pontos.add(p);
}
export function amaciar(mat) { mat.map = MACIA; mat.size *= 2; }
// bola de fogo: labaredas macias dentro de uma casca de arame; tamanho e opacidade são os da esfera
export function bolaDeFogo(esfera, n = 14) {
  let s = 17; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mats = [0xffd9a0, 0xff9a3c, 0xd8481c].map(c => new THREE.SpriteMaterial({ map: MACIA, color: c, ...ADIT }));
  const arame = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.15, 2)), new THREE.LineBasicMaterial({ color: 0xff9a3c, ...ADIT }));
  arame.onBeforeRender = () => { arame.material.opacity = esfera.material.opacity * .5; }; esfera.add(arame);
  for (let k = 0; k < n; k++) {
    const m = mats[k % 3], x = new THREE.Sprite(m), R = .7 * Math.cbrt(r()), a = r() * 6.283, b = 2 * r() - 1, q = Math.sqrt(1 - b * b);
    x.position.set(R * Math.cos(a) * q, R * Math.abs(b), R * Math.sin(a) * q); x.scale.setScalar(.7 + .6 * r());
    x.onBeforeRender = () => { m.opacity = esfera.material.opacity * .45; }; esfera.add(x);
  }
  esfera.material.visible = false;
}
// pós-combustor na cor do avião com miolo branco; segue a opacidade que o visor e o jogo põem na chama
export function posCombustor(chama, cor) {
  const some = (o, f) => { o.onBeforeRender = () => { o.material.opacity = chama.material.opacity * f; }; o.userData.extra = true; chama.add(o); };
  for (const [r, l, c, f] of [[.66, 9, cor, .8], [.38, 5, new THREE.Color(1, 1, 1), 1.2]]) {
    const geo = new THREE.ConeGeometry(r, l, 20, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -9.4 - l / 2), p = geo.attributes.position, cs = [];
    for (let i = 0; i < p.count; i++) { const k = Math.max(0, 1 - (-9.4 - p.getZ(i)) / l) ** 1.5; cs.push(c.r * k, c.g * k, c.b * k); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
    some(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...ADIT })), f);
  }
  const luz = new THREE.Sprite(new THREE.SpriteMaterial({ map: MACIA, color: cor, ...ADIT })); luz.position.z = -9.8; luz.scale.setScalar(3); some(luz, .8);
  chama.material.visible = false; chama.userData.extra = true;
}
// marcador holográfico (a pirâmide de antes) por cima do equipamento, para se ver de longe
const holograma = (g, geo, cor, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cor, wireframe: true, transparent: true, opacity: .55 })); m.position.y = y; g.add(m); };
export function sitioSAM(p, cor) {
  const g = new THREE.Group(); g.position.copy(p);
  holograma(g, new THREE.ConeGeometry(70, 140, 4), cor, 70);
  peca(g, new THREE.CylinderGeometry(46, 54, 40, 8), cor, 0, -18, 0);
  for (const x of [-26, 26]) { peca(g, new THREE.BoxGeometry(16, 8, 40), cor, x, 7, 0); peca(g, new THREE.BoxGeometry(14, 14, 36), cor, x, 22, -4).rotation.x = -.6; }
  peca(g, new THREE.CylinderGeometry(3, 5, 30, 8), cor, 0, 15, -30); peca(g, new THREE.BoxGeometry(32, 20, 2), cor, 0, 38, -30, PAINEL).rotation.x = -.3;
  return g;
}
export function canhaoAA(p, cor) {
  const g = new THREE.Group(); g.position.copy(p);
  holograma(g, new THREE.ConeGeometry(40, 50, 6), cor, 25);
  peca(g, new THREE.CylinderGeometry(17, 20, 8, 8), cor, 0, 2, 0); peca(g, new THREE.BoxGeometry(14, 12, 16), cor, 0, 12, 0);
  for (const x of [-5, 5]) peca(g, new THREE.CylinderGeometry(.9, 1.3, 34, 6), cor, x, 26, 10).rotation.x = .7;
  return g;
}
