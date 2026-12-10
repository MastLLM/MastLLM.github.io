// Cena 3D comum ao visor de replay e ao jogo do PilotMast: terreno (o mesmo ruído de sim/terreno.py),
// borda da arena, jato do trailer v2 e conversão da atitude do simulador.
import * as THREE from 'three';
import { mundo, casca, cascaJato, arestas, planoUV, posCombustor, amaciar, bolaDeFogo, MACIA } from './grafico.js';

export const LIME = new THREE.Color('#B6E33C'), MIST = new THREE.Color('#E7F0E9'), VOID = new THREE.Color('#040906'), MUTE = new THREE.Color('#97AB9E'), CINZA = new THREE.Color('#9AA4AA');
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const mix = (a, b, x) => a + (b - a) * x;
// ENU (x leste, y norte, z cima) do simulador -> three (y para cima)
export const P3 = (x, y, z) => V3(x, z, -y);

// ---------- terreno: o mesmo ruído de sim/terreno.py (e do trailer) ----------
function hash2(i, j) { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf); return mix(mix(hash2(xi, zi), hash2(xi + 1, zi), u), mix(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v); }
function terrain(x, z) { let h = 0, a = 1, f = 1 / 300; for (let o = 0; o < 5; o++) { const n = vnoise(x * f + o * 17.3, z * f - o * 9.1); h += a * (o < 2 ? (1 - Math.abs(2 * n - 1)) : n); a *= .45; f *= 2.1; } return h * 85 - 40; }

// cânion garantido: a mesma conta de sim/terreno.py (escavar), com o perfil do piso que o Python mandou
function escavar(c, x, y, h) {
  const tx = Math.sin(c.rumo), ty = Math.cos(c.rumo), nx = ty, ny = -tx;
  const px = x - c.cx, py = y - c.cy, u = px * tx + py * ty, v = px * nx + py * ny;
  const k = 2 * Math.PI / c.lam, lat = c.A * Math.sin(k * u + c.fase);
  const d = Math.abs(v - lat) / Math.sqrt(1 + (c.A * k * Math.cos(k * u + c.fase)) ** 2);
  const fi = Math.min(c.perfil.length - 1.000001, Math.max(0, (u - c.u0) / 200)), i0 = Math.floor(fi);
  const f = mix(c.perfil[i0], c.perfil[i0 + 1], fi - i0), borda = f + c.D;
  if (d < c.w / 2 + c.L) {
    const t = Math.min(1, Math.max(0, (d - c.w / 2) / c.L)), sm = t * t * (3 - 2 * t);
    return Math.max(0, f + c.D * sm + Math.max(0, h - borda) * sm);
  }
  const b = Math.min(1, Math.max(0, 1 - (d - c.w / 2 - c.L) / 1500));
  return Math.max(0, h + b * Math.max(0, borda - h));
}

export function criarCena(TR, ARENA) {
const base = (x, y) => Math.max(0, terrain(x / TR.escala_h + TR.dx, y / TR.escala_h + TR.dy) * TR.escala_v - (TR.rebaixo || 0));
const altura = TR.canion ? (x, y) => escavar(TR.canion, x, y, base(x, y)) : base;
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });   // o antisserrilhado é o do alvo do brilho
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 5, 80000);
scene.add(new THREE.HemisphereLight(0xcfe3d6, 0x0b100d, 1.1));
const sol = new THREE.DirectionalLight(0xffffff, 1.6); sol.position.set(4000, 9000, 3000); scene.add(sol);

const desenhar = mundo({ renderer, scene, cam, altura, raio: ARENA.raio, teto: ARENA.teto });
{
  // borda da arena: anel no chão e no teto
  for (const y of [0, ARENA.teto]) {
    const anel = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([...Array(181)].map((_, k) => V3(Math.cos(k / 90 * Math.PI) * ARENA.raio, y, Math.sin(k / 90 * Math.PI) * ARENA.raio))),
      new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: .35 }));
    scene.add(anel);
  }
}

addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
return { renderer, scene, cam, altura, desenhar };   // desenhar(): o quadro com o brilho
}

// ---------- jato do trailer v2 (sem os efeitos de pós-combustor e vapor) ----------
const FUS = [[9.9, 0, 0, 0, -.05, 2], [9.3, .22, .2, .17, -.05, 2.2], [8.2, .5, .42, .36, 0, 2.5], [6.6, .78, .62, .55, .05, 2.8], [5.0, .98, .72, .68, .08, 3.0],
  [3.2, 1.25, .78, .78, .08, 3.4], [1.4, 1.75, .8, .85, .02, 4.0], [-1.5, 1.9, .82, .85, 0, 4.0], [-4.5, 1.75, .8, .82, 0, 3.6], [-7.0, 1.35, .78, .78, 0, 3.0],
  [-8.6, 1.02, .74, .74, 0, 2.4], [-9.3, .9, .7, .7, 0, 2.1]];
const secPt = ([z, a, bt, bb, yc, n], th) => { const c = Math.cos(th), s = Math.sin(th), e = 2 / n; return V3(a * Math.sign(c) * Math.pow(Math.abs(c), e), yc + (s > 0 ? bt : bb) * Math.sign(s) * Math.pow(Math.abs(s), e), z); };
function loft(secs, M = 32) {
  const pos = [], idx = [];
  secs.forEach((sec, k) => {
    for (let j = 0; j <= M; j++) { const p = secPt(sec, j / M * Math.PI * 2); pos.push(p.x, p.y, p.z); }
    if (k) for (let j = 0; j < M; j++) { const p = (k - 1) * (M + 1) + j, q = p + M + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const shapeXZ = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
const slab = (pts, t, bev = .04) => new THREE.ExtrudeGeometry(shapeXZ(pts), { depth: t, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, t / 2, 0);
const WING = [[.9, 4.4], [1.55, 2.0], [7.3, -4.5], [7.3, -5.9], [6.7, -5.9], [6.7, -5.25], [2.7, -5.25], [2.7, -5.9], [1.3, -5.9]];
const STAB = [[0, .9], [3.0, -.9], [3.0, -1.6], [0, -1.75]];
const FIN = [[-4.9, 0], [-9.0, 0], [-9.6, 3.2], [-8.3, 3.2]];
// drone da IA, desenho próprio inspirado nos loyal wingman (Fury, X-BAT, Ghost Bat): sem cabine, fuselagem com quina,
// asa em W, entrada de ar no queixo e cauda em V. n < 2 na seção dá a quina.
const FUS_IA = [[9.9, 0, 0, 0, -.1, 1.5], [9.0, .46, .16, .13, -.1, 1.4], [7.2, 1.02, .4, .28, -.05, 1.4], [5.0, 1.42, .7, .42, .02, 1.45], [2.6, 1.68, .95, .55, .08, 1.6],
  [0, 1.78, 1.0, .66, .08, 1.8], [-2.8, 1.7, .92, .72, .05, 2.1], [-5.4, 1.45, .82, .74, .02, 2.3], [-7.8, 1.1, .74, .72, 0, 2.2], [-9.3, .86, .7, .7, 0, 2.1]];
const QUEIXO = [[5.3, .7, .06, .5, -.35, 4], [4.2, .84, .06, .62, -.4, 4], [1.5, .8, .06, .55, -.4, 3.5], [-2.4, .4, .06, .2, -.45, 2.5]];
const WING_IA = [[1.3, 4.6], [2.1, 1.5], [8.3, -4.5], [8.3, -5.5], [5.1, -3.9], [2.2, -5.6], [1.2, -5.6]];
const FIN_IA = [[1.7, 0], [-1.2, 0], [-2.6, 3.7], [-1.5, 3.7]];
// drone adversário: asa voadora stealth sem cauda (X-47B, RQ-180, nEUROn): corpo baixo em losango, asa com joelho,
// tomada de ar no dorso e bocal chato. Elevons no bordo de fuga fazem o papel de flap, aileron e estabilizador.
const FUS_ST = [[9.2, 0, 0, 0, -.05, 1.3], [7.6, 1.15, .26, .16, -.05, 1.25], [5, 2.5, .62, .32, 0, 1.25], [1.6, 3.55, .95, .42, 0, 1.3], [-2, 3.5, .92, .44, 0, 1.35],
  [-5, 2.35, .66, .38, 0, 1.4], [-7.6, 1.15, .4, .28, 0, 1.6], [-8.8, .85, .3, .22, 0, 2]];
const DORSO = [[3.2, .85, .42, .05, .72, 2.6], [1.8, .95, .46, .05, .74, 2.4], [-1.5, .8, .3, .05, .74, 2.2], [-4.5, .4, .04, .05, .62, 2]];
const WING_ST = [[2.4, 2.8], [9.1, -4.3], [9.5, -5.3], [8.6, -6.1], [3.2, -4.6], [2.2, -5.4]];
// verde: a IA (drone); cinza: o adversário dela no treino (drone stealth); qualquer outro: o humano (caça com cabine)
export function jato(scene, cor) {
  const ia = cor === LIME, st = cor === CINZA;
  const mat = cascaJato(cor), solta = casca(cor), luz = new THREE.MeshBasicMaterial({ color: cor }), ace = (m, a, o = .85) => arestas(m, cor, a, o);
  const g = new THREE.Group(), sup = { carga: 0, rolagem: 0 };
  g.userData.sup = sup; g.userData.cor = cor;
  // o que não vira destroço
  const extra = (geo, m, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.userData.extra = true; g.add(k); return k; };
  // peça lisa não tem aresta viva: anéis nas seções ks e longarinas nos ângulos ths fazem o contorno
  const contorno = (secs, ks, ths, opacity) => {
    const pts = [], N = 32;
    for (const k of ks) for (let j = 0; j < N; j++) pts.push(secPt(secs[k], j / N * 2 * Math.PI), secPt(secs[k], (j + 1) / N * 2 * Math.PI));
    for (const th of ths) for (let k = 1; k < secs.length; k++) pts.push(secPt(secs[k - 1], th * Math.PI), secPt(secs[k], th * Math.PI));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: cor, transparent: true, opacity })));
  };
  const aba = (pts, t = .12) => ace(new THREE.Mesh(slab(pts, t, .02), solta));
  const deriva = pts => ace(new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: .14, bevelEnabled: false }).rotateY(-Math.PI / 2), solta));
  g.add(new THREE.Mesh(planoUV(loft(st ? FUS_ST : ia ? FUS_IA : FUS)), mat));
  const boca = sec => new THREE.ShapeGeometry(new THREE.Shape([...Array(32)].map((_, k) => { const q = secPt(sec, k / 16 * Math.PI); return new THREE.Vector2(q.x, q.y); })));
  const preto = new THREE.MeshBasicMaterial({ color: 0x010302, side: THREE.DoubleSide });
  if (!st) extra(new THREE.TorusGeometry(.72, .09, 8, 28), luz, 0, 0, -9.35);
  if (st) {
    contorno(FUS_ST, [2, 4, 6], [.5], .35); contorno(FUS_ST, [], [0, 1], 1);
    g.add(new THREE.Mesh(loft(DORSO), solta)); contorno(DORSO, [0], [0, 1], .7); extra(boca(DORSO[0]), preto, 0, 0, DORSO[0][0]);
    ace(extra(new THREE.BoxGeometry(1.7, .34, .5), solta, 0, .03, -8.9), 25, 1); extra(new THREE.BoxGeometry(1.5, .2, .02), luz, 0, .03, -9.17);   // bocal chato
    extra(new THREE.SphereGeometry(.16, 14, 10), luz, 0, -.2, 7.2);
  } else if (ia) {
    contorno(FUS_IA, [4, 6, 9], [.5, 1.5], .45); contorno(FUS_IA, [], [0, 1], 1);   // a quina é o traço mais forte
    g.add(new THREE.Mesh(loft(QUEIXO), solta)); contorno(QUEIXO, [0, 2], [0, 1], .6);
    extra(boca(QUEIXO[0]), preto, 0, 0, QUEIXO[0][0]);
    // no lugar da cabine: visor de sensores em V no nariz, bola ótica embaixo e antena no dorso
    const v = [[1, 6.9, .16], [.55, 8.0, .13], [0, 8.5, .1]], faixa = [];
    for (const l of [1, -1]) for (let k = 1; k < 3; k++) { const [a, b] = [v[k - 1], v[k]].map(([x, z, y]) => V3(l * x * .62, y + .16, z)); faixa.push(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, .045, 6), luz)); }
    for (const f of faixa) { f.userData.extra = true; g.add(f); }
    extra(new THREE.SphereGeometry(.2, 14, 10), luz, 0, -.36, 7.5);
    ace(extra(new THREE.CylinderGeometry(.34, .42, .12, 6), solta, 0, 1.08, 1.6), 25, 1);
  } else {
    contorno(FUS, [1, 3, 5, 6, 8, 11], [0, .5, 1, 1.5], .55);
    for (const s of [1, -1]) ace(extra(new THREE.BoxGeometry(.75, .85, 2.6), solta, s * 1.55, -.15, 2.2), 25, .7).rotation.y = s * .16;
    // cabine: ressalto baixo, do mesmo material do corpo, com dois arcos e a soleira acesos
    const Y = .62, Z = 4.4, H = .58;
    extra(planoUV(new THREE.SphereGeometry(1, 28, 12, 0, 2 * Math.PI, 0, Math.PI / 2).scale(.66, H, 2.3).translate(0, Y, Z)), mat);
    const linha = new THREE.LineBasicMaterial({ color: cor, transparent: true, opacity: .55 }), curva = f => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...Array(33)].map((_, k) => f(k / 32 * Math.PI))), linha); g.add(l); };
    for (const z of [.36, -.42]) { const r = Math.sqrt(1 - z * z); curva(a => V3(.66 * r * Math.cos(a), Y + H * r * Math.sin(a), Z + 2.3 * z)); }
    for (const s of [1, -1]) curva(a => V3(s * .66 * Math.sin(a), Y + .02, Z + 2.3 * Math.cos(a)));   // soleira
  }
  for (const s of [1, -1]) {
    const E = s > 0 ? 'E' : 'D', lado = new THREE.Group(); lado.scale.x = s; g.add(lado);   // um lado só, espelhado
    const asa = ace(new THREE.Mesh(planoUV(slab(st ? WING_ST : ia ? WING_IA : WING, .2)), mat)); asa.position.y = -.08; lado.add(asa);
    if (ia || st) {
      // superfícies articuladas no bordo de fuga, que anda em diagonal; no drone verde a cauda em V faz o papel do estabilizador
      for (const [nome, x, z, dx, dz, l0, l1] of st ? [['flap', 3.2, -4.6, 5.4, -1.5, .2, 2.5], ['aileron', 3.2, -4.6, 5.4, -1.5, 2.7, 5.3], ['estab', .95, -8.2, 1.25, 2.8, .2, 2.6]] : [['flap', 2.2, -5.6, 2.9, 1.7, .25, 2.9], ['aileron', 5.1, -3.9, 3.2, -1.6, .25, 3.3]]) {
        const base = new THREE.Group(), piv = new THREE.Group(); base.position.set(x, -.08, z); base.rotation.y = -Math.atan2(dz, dx);
        piv.add(aba([[l0, 0], [l1, 0], [l1, -.55], [l0, -.55]])); base.add(piv); lado.add(base); sup[nome + E] = piv;
      }
      if (ia) { const cauda = new THREE.Group(); cauda.position.set(.85, .4, -6.9); cauda.rotation.z = -.82; cauda.add(deriva(FIN_IA)); lado.add(cauda); sup['estab' + E] = cauda; }
    } else {
      const st = aba(STAB); st.position.set(1.3, -.12, -8.0); lado.add(st); sup['estab' + E] = st;   // estabilizador todo móvel: profundor + rolagem diferencial
      // flap (interno) e aileron (externo) no recorte do bordo de fuga da asa, articulados em z = -5,25
      for (const [nome, x0, x1] of [['flap', 2.75, 4.6], ['aileron', 4.7, 6.65]]) {
        const piv = new THREE.Group(); piv.position.set(0, -.08, -5.25); piv.add(aba([[x0, 0], [x1, 0], [x1, -.63], [x0, -.63]])); lado.add(piv); sup[nome + E] = piv;
      }
      const fin = deriva(FIN); fin.position.set(1.2, .55, 0); fin.rotation.z = -.35; lado.add(fin);
    }
  }
  const chama = new THREE.Mesh(new THREE.ConeGeometry(.7, 5, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -12.3),
    new THREE.MeshBasicMaterial({ color: MIST, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(chama); g.userData.chama = chama; posCombustor(chama, cor);
  if (st) chama.scale.set(1.2, .4, 1);
  // compartimento de bombas: vão escuro com a borda acesa, duas bombas e duas portas; animar() abre
  const [yb, zb, L] = st ? [-.5, .6, 4.4] : ia ? [-.82, -4.6, 4.2] : [-.93, -1.4, 4.8], baia = new THREE.Group(); baia.position.set(0, yb, zb); g.add(baia);
  const vao = extra(new THREE.PlaneGeometry(1.4, L).rotateX(Math.PI / 2), preto), borda = arestas(vao, cor, 25, .9), bombas = [], portas = [];
  baia.add(borda);
  for (const s of [1, -1]) {
    const b = ace(extra(new THREE.CapsuleGeometry(.25, 2.4, 4, 10).rotateX(Math.PI / 2), solta), 40, .8); b.position.set(s * .34, 0, 0); baia.add(b); bombas.push(b);
    const p = ace(extra(new THREE.BoxGeometry(.7, .05, L).translate(-s * .35, 0, 0), solta), 25, .55); p.position.set(s * .7, -.04, 0); baia.add(p); portas.push(p);
  }
  // clarão do canhão no nariz e vapor sobre as asas em muito G
  const sprite = (c, x, y, z, ...e) => { const k = new THREE.Sprite(new THREE.SpriteMaterial({ map: MACIA, color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); k.position.set(x, y, z); k.scale.set(...e); g.add(k); return k; };
  Object.assign(g.userData, { baia: { vao, bombas, portas, aberta: 0 }, pos: 0, vap: 0, fogo: sprite(0xffd890, st ? 1.4 : .9, .1, 8.4, 2.2, 2.2, 1),
    vapor: [1, -1].map(s => sprite(0xcfe0d8, s * 3.6, .5, -2.2, 6, 2.6, 1)) });
  scene.add(g); return g;
}
// superfícies de comando a partir dos comandos do simulador (carga e rolagem em [-1, 1]).
// rotation.x > 0 sobe o bordo de fuga. Rolagem à direita: aileron direito sobe, esquerdo desce.
// Atuador de ~0,1 s para não tremer com o passo de 10 Hz da rede. Não há leme: o simulador não comanda guinada.
const GRAU = Math.PI / 180;
// tudo o que mexe no avião em um quadro. n: G; baia: 0 ou 1 (portas do compartimento); bombas: quantas restam nele;
// t e dt em s de relógio, para a animação terminar mesmo com o replay em pausa.
const perto = (v, alvo, tau, dt) => v + (alvo - v) * (1 - Math.exp(-dt / tau));
export function animar(j, { carga, rolagem, manete, n = 1, tiro = false, baia = 0, bombas = 0 }, t, dt) {
  superficies(j, carga, rolagem, dt);
  const u = j.userData, B = u.baia;
  u.pos = perto(u.pos, Math.min(1, Math.max(0, (manete - .75) / .15)), .25, dt);   // o pós-combustor acende e apaga aos poucos
  const z = .35 + .6 * u.pos + .05 * Math.sin(t * 53) + .03 * Math.sin(t * 91);
  u.chama.material.opacity = u.pos * (.6 + .06 * Math.sin(t * 71)); u.chama.scale.z = z; u.chama.position.z = 9.4 * (z - 1);
  u.vap = perto(u.vap, Math.min(1, Math.max(0, (n - 5.5) / 3)), .15, dt);
  for (const v of u.vapor) v.material.opacity = u.vap * (.2 + .05 * Math.sin(t * 37 + v.position.x));
  u.fogo.material.opacity = tiro && Math.floor(t * 40) % 2 ? .95 : 0;
  B.aberta += Math.max(-dt / .45, Math.min(dt / .45, baia - B.aberta));
  const a = B.aberta, s = a * a * (3 - 2 * a);
  B.vao.visible = a > .02;
  B.portas.forEach((p, k) => { p.rotation.z = (k ? -1 : 1) * s * 100 * GRAU; });
  B.bombas.forEach((b, k) => { b.visible = a > .02 && k < bombas; b.position.y = -.1 - .3 * s; });
}
// corpos dos mísseis no ar: atualizar([{ p, d }]) (posição e direção do voo)
export function corposMisseis(scene, n = 24) {
  const ms = [...Array(n)].map(() => {
    const g = new THREE.Group(), mat = casca(MIST);
    g.add(arestas(new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, 5, 8).rotateX(Math.PI / 2), mat), MIST, 25, .8), new THREE.Mesh(new THREE.ConeGeometry(.32, 1.1, 8).rotateX(Math.PI / 2).translate(0, 0, 3.05), mat));
    for (const r of [0, Math.PI / 2]) { const a = new THREE.Mesh(new THREE.BoxGeometry(2, .06, .9), mat); a.position.z = -2; a.rotation.z = r; g.add(a); }
    g.visible = false; scene.add(g); return g;
  });
  const v = V3();
  return lista => ms.forEach((m, k) => {
    const x = lista[k]; m.visible = !!x; if (!x) return;
    m.position.copy(x.p); if (x.d.lengthSq() > 1e-4) m.lookAt(v.copy(x.p).add(x.d));
  });
}
// balas do canhão no ar: atualizar([{ p, v }]) desenha cada uma como um traço de 0,02 s de voo
export function tracantes(scene, max = 128) {
  const g = new THREE.BufferGeometry(), pos = new THREE.Float32BufferAttribute(new Float32Array(max * 6), 3); g.setAttribute('position', pos);
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
  l.frustumCulled = false; scene.add(l);
  return bs => {
    const n = Math.min(bs.length, max);
    for (let k = 0; k < n; k++) {
      const { p, v } = bs[k];
      pos.setXYZ(2 * k, p.x, p.y, p.z); pos.setXYZ(2 * k + 1, p.x - .02 * v.x, p.y - .02 * v.y, p.z - .02 * v.z);
    }
    g.setDrawRange(0, 2 * n); pos.needsUpdate = true;
  };
}
export function superficies(j, carga, rolagem, dt) {
  const s = j.userData.sup, k = 1 - Math.exp(-dt / 0.1);
  s.carga += (Math.max(-1, Math.min(1, carga)) - s.carga) * k;
  s.rolagem += (Math.max(-1, Math.min(1, rolagem)) - s.rolagem) * k;
  for (const [lado, sinal] of [['E', 1], ['D', -1]]) {
    s['aileron' + lado].rotation.x = -sinal * s.rolagem * 22 * GRAU;
    s['flap' + lado].rotation.x = -sinal * s.rolagem * 8 * GRAU - Math.max(0, s.carga) * 6 * GRAU;
    s['estab' + lado].rotation.x = s.carga * 14 * GRAU - sinal * s.rolagem * 7 * GRAU;
  }
}
// quaternion do simulador (corpo FRD -> ENU) para a orientação do modelo (x esquerda, y cima, z frente) no three
const _m = new THREE.Matrix4();
// eixos do avião em three a partir do quaternion do simulador (w, x, y, z): frente, direita, cima
export function eixos(w, x, y, z) {
  const f = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
  const r = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
  const d = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
  return { F: P3(...f), Rt: P3(...r), U: P3(-d[0], -d[1], -d[2]) };
}

export function orientar(j, qs) {
  const { F, Rt, U } = eixos(qs.w, qs.x, qs.y, qs.z);
  _m.makeBasis(Rt.clone().negate(), U, F); j.quaternion.setFromRotationMatrix(_m);
}

// rastro de luz (estilo Tron): fita na cor do avião, de pé no plano das asas para cima, que gira com a rolagem,
// com um núcleo claro; some com a idade (mistura aditiva: cor escura = transparente). larg em metros, na escala do avião.
export function rastroTron(scene, cor, n, larg) {
  const faixa = (h, c) => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), col = new Float32Array(n * 6), idx = [];
    for (let i = 0; i < n - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; scene.add(m); return { m, h, c, r: h / larg };
  };
  const fora = faixa(larg, cor.clone().multiplyScalar(.4)), nucleo = faixa(larg * .25, cor.clone().lerp(new THREE.Color(1, 1, 1), .4).multiplyScalar(.6));
  const _v = new THREE.Vector3();
  return {
    largura(l) { fora.h = l * fora.r; nucleo.h = l * nucleo.r; },   // muda junto com a escala do avião
    // pts: [{ p, u }] do mais velho ao mais novo (u: cima do avião, unitário)
    atualizar(pts) {
      const k = Math.min(pts.length, n);
      for (const f of [fora, nucleo]) {
        const P = f.m.geometry.attributes.position, C = f.m.geometry.attributes.color;
        for (let i = 0; i < k; i++) {
          const { p, u } = pts[pts.length - k + i], a = Math.pow(i / Math.max(1, k - 1), 1.6);
          _v.copy(u).multiplyScalar(f.h / 2);
          P.setXYZ(2 * i, p.x + _v.x, p.y + _v.y, p.z + _v.z); P.setXYZ(2 * i + 1, p.x - _v.x, p.y - _v.y, p.z - _v.z);
          C.setXYZ(2 * i, f.c.r * a, f.c.g * a, f.c.b * a); C.setXYZ(2 * i + 1, f.c.r * a, f.c.g * a, f.c.b * a);
        }
        P.needsUpdate = C.needsUpdate = true;
        f.m.geometry.setDrawRange(0, Math.max(0, k - 1) * 6);
      }
    },
  };
}


// ---------- destroços: o jato abatido se parte em peças (as mesmas do modelo) que giram, queimam e caem ----------
// Tudo é função do tempo desde o abate (s), então o visor pode voltar e avançar o replay. Como no trailer:
// clarão, bola de fogo, faíscas, cada peça com fogo e fumaça até o chão, e poeira onde cai.
// p0: posição (three), v0: velocidade (three, m/s), q0: atitude do jato (Quaternion three), altura(x, y) do simulador.
const _rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function destrocos(scene, modelo, altura) {
  const pecas = [];
  modelo.updateMatrixWorld(true);
  modelo.traverse(o => {
    if (!o.isMesh || o.userData.extra) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().copy(modelo.matrixWorld).invert().multiply(o.matrixWorld));
    g.computeBoundingBox(); const c = g.boundingBox.getCenter(V3()); g.translate(-c.x, -c.y, -c.z);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: o.material.color, metalness: .5, roughness: .6, emissive: 0xff6a20, emissiveIntensity: 0 }));
    arestas(m, modelo.userData.cor, 25, .7); m.visible = false; scene.add(m); pecas.push({ m, c });
  });
  const nuvem = (cor, n, tam, aditivo) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: cor, size: tam, transparent: true, opacity: aditivo ? .9 : .5, depthWrite: false,
      blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending }));
    amaciar(p.material); p.frustumCulled = false; p.visible = false; scene.add(p); return p;
  };
  const FAI = 90, FUM = 100;
  const fogo = nuvem(0xffa040, pecas.length * 3 + 40, 9, true), faiscas = nuvem(0xffe0a0, FAI, 2.5, true);
  const fumaca = nuvem(0x5a5a58, pecas.length * FUM, 14, false), poeira = nuvem(0x8a7f6a, pecas.length * 10, 22, false);
  const clarao = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd090, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  clarao.visible = false; scene.add(clarao); bolaDeFogo(clarao);
  let ev = null;
  const KH = .35, VT = 70, G = 9.81;   // arrasto horizontal 1/s; velocidade terminal de queda m/s
  const pos = (d, s) => {
    const kh = (1 - Math.exp(-KH * s)) / KH, e = Math.exp(-G * s / VT);
    return V3(d.p0.x + d.vh.x * kh, d.p0.y - VT * s + (d.vy + VT) * (VT / G) * (1 - e), d.p0.z + d.vh.z * kh);
  };
  const chao = p => altura(p.x, -p.z);
  function iniciar(p0, v0, q0, semente = 1) {
    const R = _rng(semente * 7919 + 13);
    ev = { p0: p0.clone(), v0: v0.clone(), q0: q0.clone(), R: _rng(semente * 31 + 5), sp: [] };
    for (const pc of pecas) {
      const off = pc.c.clone().applyQuaternion(q0), out = off.lengthSq() > .01 ? off.clone().normalize() : V3(R() - .5, R() - .5, R() - .5).normalize();
      const v = v0.clone().multiplyScalar(.7 + .2 * R()).addScaledVector(out, 15 + 35 * R()).add(V3(R() - .5, R() - .5, R() - .5).multiplyScalar(30));
      const d = { pc, p0: p0.clone().add(off), vh: V3(v.x, 0, v.z), vy: v.y, w: 1 + 5 * R(), eixo: V3(R() - .5, R() - .5, R() - .5).normalize(), tg: 90 };
      for (let s = .1; s < 90; s += .1) if (pos(d, s).y <= chao(pos(d, s))) { d.tg = s; break; }   // quando toca o chão
      d.pouso = pos(d, d.tg); d.pouso.y = chao(d.pouso); ev.sp.push(d);
    }
    ev.fai = [...Array(FAI)].map(() => ({ dir: V3(R() - .5, R() - .5, R() - .5).normalize(), v: 40 + 90 * R(), vida: .6 + .9 * R() }));
  }
  function esconder() { pecas.forEach(p => p.m.visible = false); [fogo, faiscas, fumaca, poeira, clarao].forEach(o => o.visible = false); }
  // s: segundos desde o abate (< 0 ou sem evento: nada aparece); esc: escala do jato no visor
  function atualizar(s, esc = 1) {
    if (!ev || s < 0) return esconder();
    const PF = fogo.geometry.attributes.position, PS = fumaca.geometry.attributes.position, PD = poeira.geometry.attributes.position;
    let nf = 0, ns = 0, nd = 0;
    // clarão e bola de fogo que segue com a velocidade do jato
    const centro = ev.p0.clone().addScaledVector(ev.v0, (1 - Math.exp(-1.5 * s)) / 1.5 * .7);
    clarao.visible = s < .6; clarao.scale.setScalar((6 + 30 * Math.min(1, s / .08)) * esc); clarao.position.copy(centro); clarao.material.opacity = Math.max(0, 1 - s / .6);
    if (s < 2.5) for (let i = 0; i < 40; i++) {
      const a = i * 2.399, b = Math.sin(i * 12.9898), q = Math.sqrt(1 - b * b), r = (4 + 22 * Math.min(1, s / .8)) * esc * (.4 + .6 * ((i * 37 % 10) / 10));
      if ((i % 40) / 40 > 1 - s / 2.5) continue;   // a bola de fogo some aos poucos
      PF.setXYZ(nf++, centro.x + r * Math.cos(a) * q, centro.y + r * b, centro.z + r * Math.sin(a) * q);
    }
    const PK = faiscas.geometry.attributes.position; let nk = 0;
    ev.fai.forEach(f => { if (s < f.vida) { const p = ev.p0.clone().addScaledVector(ev.v0, s * .75).addScaledVector(f.dir, f.v * s); p.y -= .5 * G * s * s; PK.setXYZ(nk++, p.x, p.y, p.z); } });
    faiscas.visible = nk > 0; faiscas.geometry.setDrawRange(0, nk); PK.needsUpdate = true;
    ev.sp.forEach((d, i) => {
      const m = d.pc.m, si = Math.min(s, d.tg), p = pos(d, si);
      m.visible = true; m.scale.setScalar(esc); m.position.copy(s < d.tg ? p : d.pouso);
      m.quaternion.copy(ev.q0).multiply(new THREE.Quaternion().setFromAxisAngle(d.eixo, d.w * si));
      m.material.emissiveIntensity = s < d.tg ? .8 * Math.max(.3, 1 - s / 8) : Math.max(0, .3 - (s - d.tg) / 6);
      if (s < d.tg) {   // fogo na peça e fumaça pelo caminho que ela fez
        for (let k = 0; k < 3; k++) { const j = V3(Math.sin(s * 23 + i + k), Math.cos(s * 19 + k), Math.sin(s * 17 + i * k)).multiplyScalar(2 * esc); PF.setXYZ(nf++, p.x + j.x, p.y + j.y, p.z + j.z); }
      }
      for (let k = 0; k < FUM; k++) {
        const ss = si - k * .12; if (ss < 0) break;
        if (s - ss > 12) continue;   // a fumaça se desfaz em ~12 s
        const q = pos(d, ss); PS.setXYZ(ns++, q.x, q.y + (s - ss) * 2, q.z);
      }
      const a = s - d.tg;   // poeira onde a peça cai
      if (a > 0 && a < 6) for (let k = 0; k < 10; k++) {
        const an = (i * 10 + k) * 2.399, r = (5 + 25 * Math.min(1, a / 2)) * esc;
        PD.setXYZ(nd++, d.pouso.x + r * Math.cos(an), d.pouso.y + 2 + a * (3 + k % 4), d.pouso.z + r * Math.sin(an));
      }
    });
    fogo.visible = nf > 0; fogo.geometry.setDrawRange(0, nf); PF.needsUpdate = true;
    fumaca.visible = ns > 0; fumaca.geometry.setDrawRange(0, ns); PS.needsUpdate = true;
    poeira.visible = nd > 0; poeira.geometry.setDrawRange(0, nd); PD.needsUpdate = true;
  }
  return { iniciar, atualizar, ativo: () => !!ev, limpar() { ev = null; esconder(); } };
}
