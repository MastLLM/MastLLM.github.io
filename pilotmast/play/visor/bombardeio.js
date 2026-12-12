// O que se vê numa missão de bombardeio (fase 3), no visor e no jogo: base, balas do canhão AA, bombas,
// explosões, ponto de saída e a câmera da bomba. Nada aqui muda a simulação: só desenha o que ela diz.
import * as THREE from 'three';
import { V3, P3 } from './cena.js';
import { bloco, canhaoAA, amaciar, bolaDeFogo, halo } from './grafico.js';

const BALAS = 14, V_BALA = 1000, VIDA_EXP = 60, RASTRO = 120;

export function criarBombardeio(scene, base, altura, meu = false) {
  const g = new THREE.Group(); scene.add(g);
  const cor = meu ? 0xB6E33C : 0xe3573c, alvo = P3(...base.alvo);
  // prédio do alvo e quatro tanques; os escombros ficam no lugar deles depois do acerto
  const predio = new THREE.Group(), escombros = new THREE.Group(); g.add(predio, escombros);
  predio.add(bloco(new THREE.BoxGeometry(130, 55, 90), cor, alvo.clone().add(V3(0, 27, 0))));
  predio.add(bloco(new THREE.BoxGeometry(30, 95, 30), cor, alvo.clone().add(V3(85, 47, 0))));
  for (const [x, z] of [[-110, -50], [-110, 50], [-165, -50], [-165, 50]])
    predio.add(bloco(new THREE.CylinderGeometry(20, 20, 30, 12), cor, alvo.clone().add(V3(x, 15, z))));
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4, r = 20 + 9 * k, m = bloco(new THREE.BoxGeometry(30, 12, 22), 0x6a4a3a, alvo.clone().add(V3(r * Math.cos(a), 4, r * Math.sin(a))));
    m.rotation.set(Math.sin(k) * .5, a, Math.cos(k * 3) * .5); escombros.add(m);
  }
  const canos = base.aaa.map(q => {
    const p = P3(...q); g.add(canhaoAA(p, meu ? 0xB6E33C : 0xe3a23c));
    return p.add(V3(0, 30, 0));
  });
  // saída: coluna de luz, só depois do alvo destruído
  const saida = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 9000, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x3cc8e3, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }));
  saida.position.copy(P3(base.saida[0], base.saida[1], 4000)); saida.visible = false; g.add(saida);

  // balas: um traço por bala, do cano ao avião
  const geoB = new THREE.BufferGeometry();
  geoB.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(Math.max(canos.length * BALAS, 256) * 6), 3));
  const balas = new THREE.LineSegments(geoB, new THREE.LineBasicMaterial({ color: 0xffc14d, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }));
  balas.frustumCulled = false; g.add(balas);
  const bocas = canos.map(p => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a })); m.position.copy(p); m.visible = false; g.add(m); return m;
  });

  // bombas (até 2 no ar): corpo, aletas, ponto que se vê de longe e fumaça
  const bombas = [0, 1].map(() => {
    const m = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xd8dccf, emissive: 0x443300 });
    const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 6, 4, 10), mat); corpo.rotation.x = Math.PI / 2; m.add(corpo);
    for (const r of [0, Math.PI / 2]) { const al = new THREE.Mesh(new THREE.BoxGeometry(5, .25, 2), mat); al.position.z = -3.5; al.rotation.z = r; m.add(al); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3), 3));
    const ponto = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe14d, size: 8, sizeAttenuation: false })); m.add(ponto);
    m.visible = false; g.add(m);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(RASTRO * 3), 3));
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe14d, transparent: true, opacity: .7 }));
    l.frustumCulled = false; l.visible = false; g.add(l); halo(l, 14);
    return { m, l };
  });

  // explosões: bola de fogo, anel no chão e coluna de fumaça
  const explosoes = [0, 1, 2].map(() => {
    const aditivo = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const bola = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), aditivo(0xff9a3c)), anel = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48), aditivo(0xffd9a0));
    anel.rotation.x = -Math.PI / 2;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(90 * 3), 3));
    const fum = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x6a6660, size: 70, transparent: true, opacity: .5, depthWrite: false }));
    fum.frustumCulled = false; amaciar(fum.material); bolaDeFogo(bola, 24);
    const o = { bola, anel, fum }; Object.values(o).forEach(x => { x.visible = false; g.add(x); }); return o;
  });
  function explodir(o, ev, idade) {
    const ativa = ev && idade >= 0 && idade < VIDA_EXP;
    o.bola.visible = ativa && idade < 2.5; o.anel.visible = ativa && idade < 2; o.fum.visible = ativa;
    if (!ativa) return;
    const R = ev.acertou ? 190 : 60;
    o.bola.position.copy(ev.p); o.bola.scale.setScalar(R * (1 - Math.exp(-idade * 4)) + 1); o.bola.material.opacity = Math.max(0, 1 - idade / 2.5);
    o.anel.position.copy(ev.p).add(V3(0, 6, 0)); o.anel.scale.setScalar(1 + idade * R * 1.6); o.anel.material.opacity = Math.max(0, .8 * (1 - idade / 2));
    const pf = o.fum.geometry.attributes.position, n = ev.acertou ? 90 : 25;
    for (let k = 0; k < n; k++) {
      const f = k / n, s = Math.min(idade, 2 + 24 * f), a = k * 2.399, r = R * .25 + s * (3 + 5 * f);
      pf.setXYZ(k, ev.p.x + r * Math.cos(a) + s * 2, ev.p.y + (ev.acertou ? 34 : 14) * s * f, ev.p.z + r * Math.sin(a));
    }
    pf.needsUpdate = true; o.fum.geometry.setDrawRange(0, n);
    o.fum.material.opacity = .5 * Math.max(0, 1 - idade / VIDA_EXP);
  }

  let camBomba = null;   // { p, alvo } para a câmera da bomba, ou null
  /* t: s da missão; aviao: Vector3; no_ar: [{p, rastro: [Vector3]}]; atirando: índices dos canhões;
     destruido: bool; eventos: [{t, p, acertou}] (impactos, em ordem) */
  function atualizar({ t, aviao, no_ar, atirando, destruido, eventos, granadas }) {   // granadas: [{p, d}] no ar (de 11/12 em diante); sem elas, o traço inventado de antes
    predio.visible = !destruido; escombros.visible = destruido; saida.visible = destruido;
    const pb = balas.geometry.attributes.position; let n = 0;
    bocas.forEach((b, k) => { b.visible = atirando.includes(k) && Math.floor(t * 20 + k) % 2 === 0; });
    for (const { p, d } of (granadas || []).slice(0, 256)) { const q = p.clone().addScaledVector(d, -45); pb.setXYZ(n++, q.x, q.y, q.z); pb.setXYZ(n++, p.x, p.y, p.z); }
    if (!granadas) for (const k of atirando) {
      const c = canos[k]; if (!c) continue;
      const D = c.distanceTo(aviao), cicl = D / V_BALA;
      for (let j = 0; j < BALAS; j++) {
        const fase = ((t / cicl) + j / BALAS) % 1, sem = Math.floor(t / cicl + j / BALAS) * 7 + j * 13 + k;
        const erro = V3(Math.sin(sem * 1.7), Math.sin(sem * 2.9), Math.sin(sem * 4.3)).multiplyScalar(D * .012);
        const fim = aviao.clone().add(erro), p = c.clone().lerp(fim, fase), q = c.clone().lerp(fim, Math.max(0, fase - 45 / D));
        pb.setXYZ(n++, q.x, q.y, q.z); pb.setXYZ(n++, p.x, p.y, p.z);
      }
    }
    balas.geometry.setDrawRange(0, n); pb.needsUpdate = true;
    bombas.forEach((b, k) => {
      const x = no_ar[k]; b.m.visible = !!x; b.l.visible = !!x && x.rastro.length > 1;
      if (!x) return;
      b.m.position.copy(x.p);
      const r = x.rastro.slice(-RASTRO), ant = r.length > 2 ? r[r.length - 3] : null;
      if (ant && ant.distanceToSquared(x.p) > 1) b.m.lookAt(x.p.clone().multiplyScalar(2).sub(ant));
      const pl = b.l.geometry.attributes.position; r.forEach((p, i) => pl.setXYZ(i, p.x, p.y, p.z));
      b.l.geometry.setDrawRange(0, r.length); pl.needsUpdate = true;
    });
    const ev = eventos.filter(e => e.t <= t);
    explosoes.forEach((o, k) => explodir(o, ev[k], ev[k] ? t - ev[k].t : -1));
    // câmera da bomba: atrás dela em voo; depois do impacto, olha o estrago por 6 s
    const ult = ev[ev.length - 1];
    if (no_ar.length) {
      const x = no_ar[no_ar.length - 1], d = x.p.clone().sub(alvo); d.y = 0; d.normalize();
      camBomba = { p: x.p.clone().addScaledVector(d, 60).add(V3(0, 30, 0)), alvo: x.p.clone().lerp(alvo, .3) };
    } else if (ult && t - ult.t < 6) camBomba = { p: ult.p.clone().add(V3(520, 260, 520)), alvo: ult.p.clone().add(V3(0, 60, 0)) };
    else camBomba = null;
    if (camBomba) camBomba.p.y = Math.max(camBomba.p.y, altura(camBomba.p.x, -camBomba.p.z) + 25);
  }
  // quadro pequeno no canto: segue a bomba e mostra o impacto (o avião fica a quilômetros do alvo)
  const cam2 = new THREE.PerspectiveCamera(45, 16 / 9, 1, 60000);
  function inset(renderer, el) {
    el.style.display = camBomba ? 'block' : 'none';
    if (!camBomba) return;
    const W = innerWidth, H = innerHeight, r = el.getBoundingClientRect();
    cam2.aspect = r.width / r.height; cam2.updateProjectionMatrix(); cam2.position.copy(camBomba.p); cam2.lookAt(camBomba.alvo);
    renderer.setScissorTest(true);
    renderer.setViewport(r.left, H - r.bottom, r.width, r.height); renderer.setScissor(r.left, H - r.bottom, r.width, r.height);
    renderer.render(scene, cam2);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
  }
  return { atualizar, inset, remover: () => scene.remove(g) };
}
