// Jogo "Luga na Granja": o Luga anda pela natureza (WASD) catando ovos das galinhas e guardando na cesta.
// A cada 1000 ovos o caminhão vem buscar e ele muda de fase (fase 2: nadando e pegando conchas no lago).
// Agrados do chat ajudam (ovos caindo do céu) ou atrapalham (a raposa rouba ovos da cesta).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// tempos (segundos) do agachar para pegar o ovo
export const PEGA = { desce: .45, mao: .42, solta: .72, fim: 1.05 };
export const META = 10000; // ovos (ou conchas) para o caminhão/barco vir e passar de fase
const LIM = 17;          // metade do tamanho da área de jogo (dentro da cerca)
const ALT_LUGA = 1.45;   // altura do Luga em metros
const rnd = (a, b) => a + Math.random() * (b - a);
const M = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, flatShading: true, ...extra });

// ------------------------------------------------------------------ peças feitas à mão
function celeiro() {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 5), M('#b5352c')); corpo.position.y = 2; g.add(corpo);
  const tri = new THREE.Shape([new THREE.Vector2(-3.7, 0), new THREE.Vector2(3.7, 0), new THREE.Vector2(0, 2.4)]);
  const tel = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 5.4, bevelEnabled: false }), M('#5b3a2a')); tel.position.set(0, 4, -2.7); g.add(tel);
  for (const x of [-1.1, 1.1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, .1), M('#f2efe6')); p.position.set(x, 1.4, 2.53); g.add(p); const t = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.5, .12), M('#9c2a22')); t.position.set(x, 1.4, 2.55); g.add(t); }
  const jan = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, .12), M('#f2efe6')); jan.position.set(0, 4.7, 2.6); g.add(jan);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function galinheiro() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 2.2), M('#e8c27a')); c.position.y = 1.1; g.add(c);
  const tel = new THREE.Mesh(new THREE.BoxGeometry(3.4, .15, 2.6), M('#8a4b2a')); tel.position.y = 2; tel.rotation.x = .12; g.add(tel);
  for (const [x, z] of [[-1.3, -.9], [1.3, -.9], [-1.3, .9], [1.3, .9]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.15, .5, .15), M('#6b4a2a')); p.position.set(x, .25, z); g.add(p); }
  const porta = new THREE.Mesh(new THREE.BoxGeometry(.7, .8, .05), M('#5b3a2a')); porta.position.set(0, 1, 1.12); g.add(porta);
  const rampa = new THREE.Mesh(new THREE.BoxGeometry(.6, .06, 1.4), M('#a0703d')); rampa.position.set(0, .45, 1.7); rampa.rotation.x = .6; g.add(rampa);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function cerca(lado) {
  const L = [];
  const n = Math.round(lado * 2 / 2.2);
  const add = (geo, x, y, z, ry = 0) => { const g = geo.clone(); g.rotateY(ry); g.translate(x, y, z); L.push(g); };
  const poste = new THREE.BoxGeometry(.16, 1.1, .16), tabua = new THREE.BoxGeometry(2.2, .12, .06);
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i <= n; i++) {
      const u = -lado + i * 2.2; if (u > lado + .01) break;
      const [x, z, ry] = s === 0 ? [u, -lado, 0] : s === 1 ? [u, lado, 0] : s === 2 ? [-lado, u, Math.PI / 2] : [lado, u, Math.PI / 2];
      if (s === 1 && Math.abs(u) < 2.5) continue; // porteira na frente (por onde o caminhão chega)
      add(poste, x, .55, z);
      if (i < n) { const c = u + 1.1; const [tx, tz] = s === 0 ? [c, -lado] : s === 1 ? [c, lado] : s === 2 ? [-lado, c] : [lado, c]; if (!(s === 1 && Math.abs(c) < 2.5)) { add(tabua, tx, .8, tz, ry); add(tabua, tx, .45, tz, ry); } }
    }
  }
  const m = new THREE.Mesh(mergeGeometries(L.map(g => g.toNonIndexed())), M('#9a6b3f')); m.castShadow = true; m.receiveShadow = true;
  return m;
}
export function caminhao(texto = 'OVOS DO LUGA') {
  const g = new THREE.Group();
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 1.8), M('#2f6fd6')); cab.position.set(0, 1.3, 2.4); g.add(cab);
  const vid = new THREE.Mesh(new THREE.BoxGeometry(1.9, .7, .05), M('#9fc6e0', { roughness: .2 })); vid.position.set(0, 1.65, 3.31); g.add(vid);
  for (const sx of [-.75, .75]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.35, .2, .05), M('#fff7c2', { emissive: '#fff2a0', emissiveIntensity: .4 })); f.position.set(sx, .75, 3.31); g.add(f); }
  // baú: paredes separadas, aberto atrás (z = -2.6), por dentro escuro
  const BW = 2.4, BH = 2.2, BL = 4, BZ = -.6, BY = 1.6;
  const branco = M('#f4f1e8'), dentro = M('#6b5a48', { side: THREE.DoubleSide });
  const parede = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
  parede(.08, BH, BL, -BW / 2, BY, BZ, branco); parede(.08, BH, BL, BW / 2, BY, BZ, branco);
  parede(BW, .08, BL, 0, BY + BH / 2, BZ, branco); parede(BW, .08, BL, 0, BY - BH / 2, BZ, dentro); parede(BW, BH, .08, 0, BY, BZ + BL / 2, branco);
  // forro escuro por dentro
  const forro = M('#6b5a48', { side: THREE.DoubleSide });
  const lado = (w, h, x, y, z, rx, ry) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), forro); f.position.set(x, y, z); f.rotation.set(rx, ry, 0); g.add(f); };
  lado(BL - .1, BH - .1, -BW / 2 + .06, BY, BZ, 0, Math.PI / 2); lado(BL - .1, BH - .1, BW / 2 - .06, BY, BZ, 0, Math.PI / 2);
  lado(BW - .1, BL - .1, 0, BY + BH / 2 - .06, BZ, Math.PI / 2, 0); lado(BW - .1, BH - .1, 0, BY, BZ + BL / 2 - .06, 0, 0);
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
  x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, 512, 160); x.fillStyle = '#b5352c'; x.font = '900 60px Arial Black, Arial'; x.textAlign = 'center'; x.fillText(texto, 256, 100);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), new THREE.MeshBasicMaterial({ map: tx })); p.position.set(sx * 1.25, 1.8, BZ); p.rotation.y = sx * Math.PI / 2; g.add(p); }
  // portas de trás (abrem para os lados)
  const portas = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * BW / 2, BY, BZ - BL / 2 - .05); g.add(piv);
    const d = new THREE.Mesh(new THREE.BoxGeometry(BW / 2, BH, .06), branco); d.position.x = -sx * BW / 4; piv.add(d);
    const fx = new THREE.Mesh(new THREE.BoxGeometry(.05, .5, .08), M('#555')); fx.position.set(-sx * (BW / 2 - .12), 0, -.04); piv.add(fx);
    portas.push({ piv, sx });
  }
  // carga: ovos que vão enchendo o baú de baixo para cima
  const N = 220, carga = new THREE.InstancedMesh(geoOvo, matOvo[0], N); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let k = 0;
  for (let camada = 0; camada < 6 && k < N; camada++) for (let zi = 0; zi < 9 && k < N; zi++) for (let xi = 0; xi < 5 && k < N; xi++) {
    e.set(rnd(-.6, .6), rnd(0, 6), rnd(-.6, .6)); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(-.95 + xi * .47 + rnd(-.06, .06), BY - BH / 2 + .14 + camada * .2, BZ + BL / 2 - .3 - zi * .42 + rnd(-.06, .06)), q, new THREE.Vector3(1.4, 1.4, 1.4));
    carga.setMatrixAt(k++, m4);
  }
  carga.count = 0; carga.frustumCulled = false; g.add(carga);
  const rodas = [];
  for (const [sx, sz] of [[-1, 2.4], [1, 2.4], [-1, -1.6], [1, -1.6]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .35, 14), M('#222')); r.rotation.z = Math.PI / 2; r.position.set(sx * 1.15, .5, sz); g.add(r); rodas.push(r); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { portas, carga, N, rodas, boca: new THREE.Vector3(0, BY - .2, BZ - BL / 2 + .4) };
  return g;
}
export function barco() {
  const g = new THREE.Group();
  // casco: perfil de lado (z, y) com a proa para +z, esticado na largura
  const perfil = new THREE.Shape([new THREE.Vector2(-2.4, .75), new THREE.Vector2(2.2, .75), new THREE.Vector2(3, 1), new THREE.Vector2(2.3, -.3), new THREE.Vector2(-2.2, -.3), new THREE.Vector2(-2.5, .75)]);
  const geo = new THREE.ExtrudeGeometry(perfil, { depth: 2.1, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 2 });
  geo.translate(0, 0, -1.05); geo.rotateY(-Math.PI / 2); // extrusão vira a largura (x); perfil fica em z
  const casco = new THREE.Mesh(geo, M('#c0392b')); g.add(casco);
  const faixa = new THREE.Mesh(new THREE.BoxGeometry(2.4, .14, 4.9), M('#f4f1e8')); faixa.position.set(0, .62, .1); g.add(faixa);
  const conves = new THREE.Mesh(new THREE.BoxGeometry(2.05, .08, 4.5), M('#a0703d')); conves.position.set(0, .8, 0); g.add(conves);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.4), M('#f4f1e8')); cab.position.set(0, 1.4, -1.2); g.add(cab);
  const teto = new THREE.Mesh(new THREE.BoxGeometry(1.7, .1, 1.6), M('#2f6fd6')); teto.position.set(0, 2, -1.2); g.add(teto);
  const jan = new THREE.Mesh(new THREE.BoxGeometry(1.2, .4, .05), M('#9fc6e0', { roughness: .2 })); jan.position.set(0, 1.55, -.48); g.add(jan);
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(1.4, .5, 1.3), M('#8a5a2a')); caixa.position.set(0, 1.1, 1.1); g.add(caixa);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { boca: new THREE.Vector3(0, 1.4, 1.1) };
  return g;
}
// porco (foge do Luga; dá pra correr atrás e pegar)
function porco() {
  const g = new THREE.Group(), corpo = new THREE.Group(); g.add(corpo);
  const rosa = M('#f4a7b9'), escuro = M('#e48aa0');
  const barriga = new THREE.Mesh(new THREE.SphereGeometry(.38, 14, 10), rosa); barriga.scale.set(.85, .8, 1.15); barriga.position.y = .45; corpo.add(barriga);
  const cab = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 10), rosa); cab.position.set(0, .55, .42); corpo.add(cab);
  const foc = new THREE.Mesh(new THREE.CylinderGeometry(.11, .12, .1, 12), escuro); foc.rotation.x = Math.PI / 2; foc.position.set(0, .5, .64); corpo.add(foc);
  for (const sx of [-1, 1]) {
    const nar = new THREE.Mesh(new THREE.SphereGeometry(.022, 6, 5), M('#7a3a4a')); nar.position.set(sx * .04, .5, .695); corpo.add(nar);
    const olho = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), M('#111', { flatShading: false })); olho.position.set(sx * .1, .63, .6); corpo.add(olho);
    const ore = new THREE.Mesh(new THREE.ConeGeometry(.08, .15, 4), escuro); ore.position.set(sx * .14, .76, .38); ore.rotation.set(-.3, 0, sx * -.5); corpo.add(ore);
  }
  const rabo = new THREE.Mesh(new THREE.TorusGeometry(.06, .015, 5, 10, 5), escuro); rabo.position.set(0, .55, -.45); rabo.rotation.y = Math.PI / 2; corpo.add(rabo);
  const pernas = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const piv = new THREE.Group(); piv.position.set(sx * .17, .28, sz * .25); corpo.add(piv);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .05, .28, 6), escuro); p.position.y = -.14; piv.add(p);
    pernas.push({ piv, f: (sx * sz > 0 ? 0 : Math.PI) });
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { corpo, pernas, alvo: new THREE.Vector3(), vel: 0, fase: Math.random() * 6, pego: 0 };
  return g;
}
// caranguejo (ladrão de conchas da lagoa): anda de lado, belisca com as garras
function caranguejo() {
  const g = new THREE.Group(), corpo = new THREE.Group(); g.add(corpo);
  const verm = M('#e0452b'), claro = M('#f07a4a');
  const casco = new THREE.Mesh(new THREE.SphereGeometry(.32, 14, 10), verm); casco.scale.set(1.25, .55, 1); casco.position.y = .32; corpo.add(casco);
  const barriga = new THREE.Mesh(new THREE.SphereGeometry(.3, 12, 8), claro); barriga.scale.set(1.15, .3, .9); barriga.position.y = .26; corpo.add(barriga);
  const olhos = [];
  for (const sx of [-1, 1]) {
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .2, 6), verm); haste.position.set(sx * .1, .5, .2); corpo.add(haste);
    const olho = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), M('#ffffff', { flatShading: false })); olho.position.set(sx * .1, .62, .22); corpo.add(olho);
    const pupila = new THREE.Mesh(new THREE.SphereGeometry(.032, 8, 6), M('#111', { flatShading: false })); pupila.position.set(sx * .1, .63, .275); corpo.add(pupila); olhos.push(olho);
  }
  // garras (pinças) na frente
  const garras = [];
  for (const sx of [-1, 1]) {
    const braco = new THREE.Group(); braco.position.set(sx * .3, .32, .22); corpo.add(braco);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .25, 6), verm); b1.rotation.x = Math.PI / 2; b1.position.z = .12; braco.add(b1);
    const mao = new THREE.Group(); mao.position.z = .28; braco.add(mao);
    const palma = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), verm); palma.scale.set(1, .8, 1.3); mao.add(palma);
    const dedoA = new THREE.Mesh(new THREE.ConeGeometry(.05, .2, 6), verm); dedoA.rotation.x = Math.PI / 2; dedoA.position.set(0, .04, .15); mao.add(dedoA);
    const dedoPiv = new THREE.Group(); dedoPiv.position.set(0, -.02, .06); mao.add(dedoPiv);
    const dedoB = new THREE.Mesh(new THREE.ConeGeometry(.04, .17, 6), claro); dedoB.rotation.x = Math.PI / 2; dedoB.position.z = .09; dedoPiv.add(dedoB);
    garras.push({ braco, dedoPiv, sx, mao });
  }
  // perninhas (3 de cada lado)
  const pernas = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
    const piv = new THREE.Group(); piv.position.set(sx * .3, .28, .08 - i * .14); corpo.add(piv);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.02, .015, .32, 5), verm); p.position.set(sx * .12, -.12, 0); p.rotation.z = sx * .9; piv.add(p);
    pernas.push({ piv, sx, fase: i * 2.1 + (sx > 0 ? 1 : 0) });
  }
  const pilha = new THREE.Group(); pilha.position.y = .45; corpo.add(pilha); // conchas roubadas em cima do casco
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { corpo, garras, pernas, pilha };
  return g;
}
function animaCaranguejo(g, t, andando, beliscando) {
  const u = g.userData;
  for (const p of u.pernas) p.piv.rotation.x = andando ? Math.sin(t * 22 + p.fase) * .5 : Math.sin(t * 3 + p.fase) * .05;
  u.corpo.position.y = andando ? Math.abs(Math.sin(t * 22)) * .03 : 0;
  for (const gr of u.garras) {
    const k = beliscando ? Math.sin(t * 14 + (gr.sx > 0 ? 1.6 : 0)) : Math.sin(t * 2 + gr.sx);
    gr.dedoPiv.rotation.x = .1 + Math.max(0, k) * .5;
    gr.braco.rotation.x = beliscando ? -.25 + Math.max(0, k) * .25 : -.1;
    gr.braco.rotation.y = gr.sx * (beliscando ? .15 : .3);
  }
}
function galinha() {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), M(Math.random() < .3 ? '#b5651d' : '#fbfaf5')); corpo.scale.set(1, .9, 1.25); corpo.position.y = .3; g.add(corpo);
  const cab = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), corpo.material); cab.position.set(0, .52, .2); g.add(cab);
  const crista = new THREE.Mesh(new THREE.BoxGeometry(.04, .09, .14), M('#d62828')); crista.position.set(0, .66, .2); g.add(crista);
  const bico = new THREE.Mesh(new THREE.ConeGeometry(.04, .1, 5), M('#f2a51a')); bico.rotation.x = Math.PI / 2; bico.position.set(0, .5, .34); g.add(bico);
  const rabo = new THREE.Mesh(new THREE.ConeGeometry(.1, .22, 5), corpo.material); rabo.rotation.x = -2.2; rabo.position.set(0, .42, -.27); g.add(rabo);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .16, 4), M('#f2a51a')); p.position.set(s * .07, .08, 0); g.add(p); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData = { corpo, cab, alvo: new THREE.Vector3(), fase: Math.random() * 6, botaEm: rnd(3, 10) };
  return g;
}
const geoOvo = new THREE.SphereGeometry(.11, 12, 10); geoOvo.scale(1, 1.3, 1);
const matOvo = [M('#fbf6ea', { roughness: .5, flatShading: false }), M('#d9a46a', { roughness: .5, flatShading: false })];
function concha() {
  const tipo = Math.random();
  const cor = ['#ffb4a2', '#fde2c4', '#f7a1c4', '#ffd166', '#bde0fe'][Math.floor(Math.random() * 5)];
  if (tipo < .65) { const m = new THREE.Mesh(new THREE.ConeGeometry(.22, .12, 10, 1, true), M(cor, { side: THREE.DoubleSide })); m.scale.set(1, 1, .8); return m; }
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? .09 : .22; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }), M('#ff8a3d')); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); return g;
}
function cesta() {
  const g = new THREE.Group();
  const corpo = new THREE.Mesh(new THREE.CylinderGeometry(.2, .15, .17, 12, 1, true), M('#b07a3c', { side: THREE.DoubleSide })); g.add(corpo);
  const fundo = new THREE.Mesh(new THREE.CircleGeometry(.15, 12), M('#8a5a2a')); fundo.rotation.x = -Math.PI / 2; fundo.position.y = -.08; g.add(fundo);
  const aro = new THREE.Mesh(new THREE.TorusGeometry(.2, .012, 5, 20), M('#8a5a2a')); aro.rotation.x = Math.PI / 2; aro.position.y = .085; g.add(aro);
  const alca = new THREE.Mesh(new THREE.TorusGeometry(.19, .016, 6, 16, Math.PI), M('#8a5a2a')); alca.position.y = .085; g.add(alca);
  // 18 lugares de ovo: enche de baixo para cima e forma um montinho
  const ovos = [], lugares = [];
  lugares.push([0, -.04]); for (let i = 0; i < 6; i++) lugares.push([i / 6 * 6.283, -.04, .1]);
  lugares.push([0, .03]); for (let i = 0; i < 6; i++) lugares.push([i / 6 * 6.283 + .5, .03, .11]);
  for (let i = 0; i < 4; i++) lugares.push([i / 4 * 6.283 + .3, .1, .06]);
  for (const [a, y, r] of lugares) {
    const o = new THREE.Mesh(geoOvo, matOvo[ovos.length % 4 === 1 ? 1 : 0]); o.scale.setScalar(.72);
    o.position.set(r ? Math.cos(a) * r : 0, y, r ? Math.sin(a) * r : 0); o.rotation.set(rnd(-.4, .4), rnd(0, 6), rnd(-.4, .4)); o.visible = false; g.add(o); ovos.push(o);
  }
  g.userData.ovos = ovos;
  return g;
}

// ------------------------------------------------------------------ o jogo
export function criarFazenda({ scene, loader, relata, aoEvento }) {
  const raiz = new THREE.Group(); scene.add(raiz);
  const st = { fase: 'granja', dia: 1, total: 0, contador: 0, meta: META, x: 0, z: 4, y: 0, vy: 0, dir: 0, andando: false, piloto: false, pilotoAte: 0, evento: null, eventoAte: 0, marcos: new Set(), teclas: {}, aparecer: 0, pressa: 1 };
  const colisores = []; // [x, z, raio]
  let ovos = [], galinhas = [], bichos = [], alvos = null, veiculo = null, agua = null, porcos = [], jumento = null;
  const prontos = {};
  const carregaModelo = (nome) => prontos[nome] || (prontos[nome] = loader.loadAsync('models/nat/' + nome + '.glb').then(g => g).catch(e => { relata('modelo ' + nome + ': ' + e.message); return null; }));

  // espalha cópias (InstancedMesh: muitas árvores e flores pesam pouco)
  async function espalha(nome, posicoes, escala = [1, 1]) {
    const g = await carregaModelo(nome); if (!g || !posicoes.length) return;
    g.scene.updateMatrixWorld(true);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const inst = new THREE.InstancedMesh(o.geometry, o.material, posicoes.length);
      posicoes.forEach(([x, z, ry, sc], i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry ?? Math.random() * 6.28); const e = sc ?? rnd(escala[0], escala[1]); s.set(e, e, e); p.set(x, 0, z);
        m4.compose(p, q, s).multiply(o.matrixWorld); inst.setMatrixAt(i, m4);
      });
      inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false; faseGrupo.add(inst);
    });
  }
  let faseGrupo = new THREE.Group(); raiz.add(faseGrupo);
  const livre = (x, z, r = 1.2) => !colisores.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r);
  function pontosAleatorios(n, dentro, longe = 0) {
    const out = [];
    for (let k = 0; k < n * 20 && out.length < n; k++) {
      let x, z;
      if (dentro) { x = rnd(-LIM + 1, LIM - 1); z = rnd(-LIM + 1, LIM - 1); }
      else { const a = Math.random() * 6.28, r = rnd(LIM + 2.5, LIM + 22); x = Math.cos(a) * r; z = Math.sin(a) * r * .9 - 6; }
      if (Math.hypot(x, z - 4) < longe) continue;
      if (!dentro && st.fase !== 'lago' && Math.max(Math.abs(x), Math.abs(z)) < LIM + 2.2) continue; // fora da cerca de verdade
      if (!dentro && st.fase !== 'lago' && x > -5 && x < 10.5 && z > LIM - 1) continue; // caminho e manobra do caminhão
      out.push([x, z]);
    }
    return out;
  }

  // ---------------- fase 1: granja
  async function montaGranja() {
    limpaFase(); st.fase = 'granja';
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 80, 80), M('#7cbf55'));
    { const pos = chao.geometry.attributes.position, c = new Float32Array(pos.count * 3), cor = new THREE.Color();
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); cor.set('#7cbf55').offsetHSL((Math.sin(x * .3) + Math.cos(y * .37)) * .012, 0, (Math.sin(x * .9 + y * .7) * .5 + Math.random() * .5 - .5) * .05); c.set([cor.r, cor.g, cor.b], i * 3); }
      chao.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); chao.material.vertexColors = true; chao.material.color.set('#ffffff'); }
    chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; faseGrupo.add(chao);
    // estradinha de terra que chega na porteira
    const estrada = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 60), M('#c9a36b')); estrada.rotation.x = -Math.PI / 2; estrada.position.set(0, .01, LIM + 30); faseGrupo.add(estrada);
    faseGrupo.add(cerca(LIM + .5));
    const cel = celeiro(); cel.position.set(-9, 0, -LIM - 5); faseGrupo.add(cel);
    const gal = galinheiro(); gal.position.set(-10, 0, -10); faseGrupo.add(gal); colisores.push([-10, -10, 2]);
    // natureza do pacote: dentro (pouca coisa, para não atrapalhar) e fora da cerca (bastante)
    const arvoresDentro = [[11, -11], [-13, 6], [12, 9], [3, -13]];
    for (const [x, z] of arvoresDentro) colisores.push([x, z, .7]);
    await Promise.all([
      espalha('arvore_5', arvoresDentro.slice(0, 2).map(([x, z]) => [x, z]), [1.1, 1.3]),
      espalha('bordo_4', arvoresDentro.slice(2).map(([x, z]) => [x, z]), [1.1, 1.3]),
      espalha('arvore_10', pontosAleatorios(10, false), [.9, 1.3]),
      espalha('betula_4', pontosAleatorios(10, false), [1, 1.4]),
      espalha('pinheiro_7', pontosAleatorios(8, false).filter(([x, z]) => z < 0), [.8, 1.1]),
      espalha('arbusto_florido_1', pontosAleatorios(14, true, 3), [.7, 1]),
      espalha('arbusto_pequeno_florido', pontosAleatorios(14, false), [.8, 1.2]),
      espalha('arbusto_1', pontosAleatorios(12, false), [.8, 1.2]),
      espalha('tufo_de_flores_2', pontosAleatorios(60, true, 2), [.8, 1.4]),
      espalha('flor_1', pontosAleatorios(45, true, 2), [.9, 1.5]),
      espalha('flor_2', pontosAleatorios(45, true, 2), [.9, 1.5]),
      espalha('grama_alta_1', pontosAleatorios(120, true, 1.5), [.7, 1.2]),
      espalha('grama_baixa_1', pontosAleatorios(160, true, 1), [.8, 1.3]),
      espalha('grama_alta_volume', pontosAleatorios(80, false), [1, 1.6]),
      espalha('pedra_1', pontosAleatorios(6, true, 4), [.6, .9]),
      espalha('pedra_media_1', pontosAleatorios(6, false), [.5, .8]),
      espalha('cogumelo', pontosAleatorios(10, true, 3), [.8, 1.2]),
      // árvores e flores dos dois lados da estrada (longe da manobra do caminhão)
      espalha('arvore_10', [[-7.5, LIM + 7], [-8, LIM + 16], [13, LIM + 6], [13.5, LIM + 15]], [1, 1.2]),
      espalha('arbusto_pequeno_florido', [[-6, LIM + 4], [-6.5, LIM + 11], [-6, LIM + 20], [12, LIM + 3], [12.5, LIM + 10], [12, LIM + 19]], [1, 1.3]),
      espalha('caminho_pedra_redonda_larga', [[-10, -7.5, 0, 1], [-8, -5.5, .5, 1], [-6, -3.5, 1, 1]], [1, 1]),
    ]);
    // galinhas
    for (let k = 0; k < 9; k++) { const gl = galinha(); gl.position.set(rnd(-12, 4), 0, rnd(-12, 4)); gl.userData.alvo.copy(gl.position); faseGrupo.add(gl); galinhas.push(gl); }
    // bichos do pacote pastando no pasto de fora
    bichos = [];
    for (const [nome, x, z, tam] of [['vaca', 23, -4, 1.6], ['vaca', 26, 4, 1.5], ['jumento', -11, 8, 1.45], ['alpaca', -22, -8, 1.5]]) {
      const g = await carregaModelo(nome); if (!g) continue;
      const m = cloneSkinned(g.scene); faseGrupo.add(m);
      const b = new THREE.Box3().setFromObject(m, true); const sc = tam / (b.max.y - b.min.y || 1); m.scale.setScalar(sc);
      m.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(m, true); m.position.set(x, -b2.min.y, z); m.rotation.y = Math.random() * 6;
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const mixer = new THREE.AnimationMixer(m); const clip = g.animations.find(a => a.name === 'comendo') || g.animations[0]; if (clip) { const a = mixer.clipAction(clip); a.play(); a.time = Math.random() * clip.duration; }
      const bi = { m, mixer, g, x, z, nome, y0: m.position.y };
      if (nome === 'jumento') { bi.acoes = {}; for (const c of g.animations) bi.acoes[c.name] = mixer.clipAction(c); bi.atual = mixer._actions[0]; jumento = bi; colisores.push([x, z, .9]); bi.colisor = colisores[colisores.length - 1]; }
      bichos.push(bi);
    }
    porcos = [];
    for (let k = 0; k < 3; k++) { const pg = porco(); pg.position.set(rnd(-6, 12), 0, rnd(-8, 12)); pg.userData.alvo.copy(pg.position); faseGrupo.add(pg); porcos.push(pg); }
    for (let k = 0; k < 14; k++) poeOvo();
    st.fase = 'granja';
  }

  // ---------------- fase 2: lago (nadando e pegando conchas)
  // água da lagoa: um círculo + um canal que vai até o fundo (por onde chega o barco)
  const LAGOA = { cx: 0, cz: -1, r: 11.5, canal: 4.5 };
  function naAgua(x, z, margem = 0) {
    return Math.hypot(x - LAGOA.cx, z - LAGOA.cz) < LAGOA.r - margem || (Math.abs(x) < LAGOA.canal - margem && z < LAGOA.cz);
  }
  function contornoAgua(n = 96) {
    // contorno da água (anti-horário): arco da lagoa + as duas margens do canal
    const pts = [], R = LAGOA.r, c = LAGOA.canal, a0 = Math.asin(c / R);
    const ini = Math.PI / 2 + a0, fim = Math.PI / 2 + 2 * Math.PI - a0; // em coordenadas (x, -z) do Shape; a abertura fica para o canal
    for (let i = 0; i <= n; i++) { const a = ini + (fim - ini) * i / n; pts.push(new THREE.Vector2(LAGOA.cx + Math.cos(a) * R, -LAGOA.cz + Math.sin(a) * R)); }
    pts.push(new THREE.Vector2(-c, 90)); pts.push(new THREE.Vector2(c, 90));
    return pts;
  }
  async function montaLago() {
    limpaFase(); st.fase = 'lago';
    const fundo = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), M('#2f7fa3')); fundo.rotation.x = -Math.PI / 2; fundo.position.y = -1.4; faseGrupo.add(fundo);
    const geoAgua = new THREE.PlaneGeometry(2 * (LIM + 6), 120, 50, 90); geoAgua.translate(0, 40, 0);
    agua = new THREE.Mesh(geoAgua, new THREE.MeshStandardMaterial({ color: '#4fb6d6', roughness: .15, metalness: .1, transparent: true, opacity: .8 }));
    agua.rotation.x = -Math.PI / 2; agua.position.y = -.12; faseGrupo.add(agua);
    // areia com um buraco no formato da água
    const forma = new THREE.Shape([new THREE.Vector2(-100, -100), new THREE.Vector2(100, -100), new THREE.Vector2(100, 100), new THREE.Vector2(-100, 100)]);
    forma.holes.push(new THREE.Path(contornoAgua()));
    const areia = new THREE.Mesh(new THREE.ShapeGeometry(forma, 64), M('#ecd9a8')); areia.rotation.x = -Math.PI / 2; areia.position.y = 0; areia.receiveShadow = true; faseGrupo.add(areia);
    // coqueiros e plantas: na areia (fora da água); alguns dentro da área de jogo, com colisão
    const naAreia = (n, r1, r2, colide, alto) => { const out = []; for (let k = 0; k < n * 30 && out.length < n; k++) { const a = Math.random() * 6.28, r = rnd(r1, r2); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (naAgua(x, z, -1.5)) continue; if (alto && z > 2) continue; /* coisa alta não fica entre a câmera e o Luga */ if (Math.hypot(x, z - 4) < 3) continue; out.push([x, z]); if (colide) colisores.push([x, z, .5]); } return out; };
    await Promise.all([
      espalha('coqueiro_2', naAreia(5, 13.5, 17, true, true), [1, 1.2]),
      espalha('coqueiro_2', naAreia(10, LIM + 4, LIM + 10, false, true), [1, 1.3]),
      espalha('coqueiro_4', naAreia(10, LIM + 8, LIM + 18, false, true), [1, 1.4]),
      espalha('pedra_media_1', naAreia(5, 13, 17, true, true), [.4, .6]),
      espalha('arbusto_1', naAreia(16, LIM + 6, LIM + 18), [.8, 1.2]),
      espalha('grama_alta_volume', naAreia(30, 14, LIM + 20), [1, 1.5]),
    ]);
    for (let k = 0; k < 16; k++) poeOvo();
    st.x = 0; st.z = 6; // começa dentro da água
  }

  function limpaFase() {
    raiz.remove(faseGrupo); faseGrupo.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    faseGrupo = new THREE.Group(); raiz.add(faseGrupo);
    ovos = []; galinhas = []; bichos = []; porcos = []; jumento = null; st.montado = false; st.montaria = null; porcoMontado = null; st.caindo = null; colisores.length = 0; agua = null;
  }

  // ---------------- ovos (ou conchas, no lago)
  function poeOvo(x, z) {
    if (x === undefined) { for (let k = 0; k < 40; k++) { x = rnd(-LIM + 1, LIM - 1); z = rnd(-LIM + 1, LIM - 1); if (livre(x, z, .6) && Math.hypot(x - st.x, z - st.z) > 2.5 && (st.fase !== 'lago' || naAgua(x, z, 1))) break; } }
    const m = st.fase === 'lago' || st.indoPraLago ? concha() : new THREE.Mesh(geoOvo, matOvo[Math.random() < .35 ? 1 : 0]);
    m.position.set(x, st.fase === 'lago' ? .05 : .14, z); m.rotation.y = Math.random() * 6; m.castShadow = false;
    faseGrupo.add(m); ovos.push({ m, fase: Math.random() * 6 });
  }
  const geoBrilho = new THREE.RingGeometry(.05, .16, 16), matBrilho = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false });
  function maxNoChao() { return st.fase === 'lago' ? 70 : 160; }

  // ---------------- Luga
  let luga = null, cestaObj = null, maoEsq = null, maoDir = null;
  function ligaLuga(l) {
    luga = l;
    cestaObj = cesta();
    l.obj.traverse(o => { if (o.isBone && /LeftHand$/.test(o.name)) maoEsq = o; if (o.isBone && /RightHand$/.test(o.name)) maoDir = o; });
    // a cesta fica pendurada pela alça na mão esquerda, sempre em pé (posicionada a cada quadro)
    cestaObj.scale.setScalar(1.25); raiz.add(cestaObj);
  }
  const vMao = new THREE.Vector3();
  function atualizaCesta() {
    if (!cestaObj) return;
    cestaObj.visible = st.fase !== 'lago' && !!maoEsq;
    if (!cestaObj.visible) return;
    maoEsq.getWorldPosition(vMao);
    cestaObj.position.set(vMao.x, Math.max(.13, vMao.y - .3), vMao.z);
    cestaObj.rotation.set(0, (luga ? luga.obj.rotation.y : 0) + Math.PI / 2, 0);
    // enche rápido no começo e vai completando até o caminhão (raiz quadrada)
    const L = cestaObj.userData.ovos.length;
    let n = st.contador <= 0 ? 0 : Math.min(L, Math.max(1, Math.round(L * Math.sqrt(st.contador / st.meta))));
    if (st.descarga !== undefined) n = Math.round(L * st.descarga);
    cestaObj.userData.ovos.forEach((o, i) => { o.visible = i < n; });
  }

  // ---------------- controles
  function tecla(cod, apertada) {
    const k = { w: 'cima', arrowup: 'cima', s: 'baixo', arrowdown: 'baixo', a: 'esq', arrowleft: 'esq', d: 'dir', arrowright: 'dir', ' ': 'pulo', shift: 'correr', e: 'monta' }[cod];
    if (!k) return false;
    if (k === 'monta') { if (apertada && !st.teclas.monta) alternaMontaria(); st.teclas.monta = apertada; return true; }
    if (k === 'pulo') { if (apertada && st.y <= .001 && !st.montado && !st.caindo) st.vy = 4.2; return true; }
    st.teclas[k] = apertada;
    if (apertada && st.piloto) desligaPiloto('jogador voltou');
    return true;
  }
  // ---------------- jumento: monta (E), anda um pouco e ele derruba o Luga com um coice
  let porcoMontado = null;
  function alternaMontaria() {
    if (st.fase !== 'granja' || st.caindo || st.evento === 'veiculo') return;
    if (st.montado) { desmonta(); return; }
    // o mais perto: jumento ou um dos porcos
    let alvo = null, melhor = 1e9;
    if (jumento) { const d = Math.hypot(jumento.m.position.x - st.x, jumento.m.position.z - st.z); if (d < 2.6) { alvo = 'jumento'; melhor = d; } }
    for (const p of porcos) { const d = Math.hypot(p.position.x - st.x, p.position.z - st.z); if (d < 1.9 && d < melhor && !(p.userData.pego > 0)) { alvo = p; melhor = d; } }
    if (!alvo) return;
    st.montado = true; st.montaT = 0; st.coice = 0;
    if (st.piloto) desligaPiloto('montou');
    if (alvo === 'jumento') {
      st.montaria = 'jumento'; porcoMontado = null; st.derrubaEm = rnd(4, 8);
      st.x = jumento.m.position.x; st.z = jumento.m.position.z; st.dir = jumento.m.rotation.y;
      aoEvento({ tipo: 'jumento', fase: 'monta' }); aoEvento({ tipo: 'zurro' });
    } else {
      st.montaria = 'porco'; porcoMontado = alvo; st.derrubaEm = rnd(8, 14);
      st.x = alvo.position.x; st.z = alvo.position.z; st.dir = alvo.rotation.y; alvo.userData.v.set(0, 0);
      aoEvento({ tipo: 'porco', fase: 'monta' }); aoEvento({ tipo: 'oinc' });
    }
  }
  function desmonta() { st.montado = false; if (porcoMontado) { porcoMontado.userData.medo = 2; porcoMontado.userData.livreAte = performance.now() / 1000 + 3; } porcoMontado = null; st.montaria = null; }
  function animaJumento(nome) { const a = jumento.acoes[nome]; if (!a || jumento.atual === a) return; if (jumento.atual) jumento.atual.fadeOut(.15); a.reset().fadeIn(.15).play(); if (nome === 'ataque_coice') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } jumento.atual = a; }
  function atualizaMontaria(dt) {
    if (st.montado && st.montaria === 'porco' && porcoMontado) {
      const P = porcoMontado, u = P.userData; st.montaT += dt;
      P.position.x = st.x; P.position.z = st.z; P.rotation.y = st.dir; u.fase += dt;
      if (st.evento === 'veiculo') { desmonta(); return; }
      for (const pe of u.pernas) pe.piv.rotation.x = st.andando ? Math.sin(u.fase * 20 + pe.f) * .8 : 0;
      u.corpo.position.y = st.andando ? Math.abs(Math.sin(u.fase * 20)) * .07 : 0;
      if (st.andando && Math.random() < dt * .6) aoEvento({ tipo: 'oinc', baixo: true });
      // o porco também se cansa e joga o Luga longe
      if (st.coice === 0 && st.montaT > st.derrubaEm) { st.coice = .01; aoEvento({ tipo: 'oinc' }); }
      if (st.coice > 0) {
        st.coice += dt; u.corpo.rotation.x = -Math.sin(Math.min(1, st.coice / .45) * Math.PI) * .7;
        if (st.coice > .45) { u.corpo.rotation.x = 0; const a = st.dir; desmonta(); st.coice = 0; st.caindo = { t: 0, vx: Math.sin(a) * 3.5, vz: Math.cos(a) * 3.5, vy: 5.5, rot: 0, porco: true }; aoEvento({ tipo: 'tombo' }); }
      }
    }
    if (!jumento) { atualizaQueda(dt); return; }
    const J = jumento;
    if (st.montado && st.montaria === 'jumento') {
      st.montaT += dt;
      J.m.position.x = st.x; J.m.position.z = st.z; J.m.rotation.y = st.dir; if (J.colisor) { J.colisor[0] = st.x; J.colisor[1] = st.z; }
      if (st.evento === 'veiculo') { desmonta(); return; }
      if (st.coice === 0 && st.montaT > st.derrubaEm) { st.coice = .01; animaJumento('ataque_coice'); aoEvento({ tipo: 'zurro' }); }
      if (st.coice > 0) {
        st.coice += dt;
        if (st.coice > .45) { // voa longe
          desmonta(); st.coice = 0;
          const a = st.dir; st.caindo = { t: 0, vx: Math.sin(a) * 4.5, vz: Math.cos(a) * 4.5, vy: 6, rot: 0 };
          aoEvento({ tipo: 'tombo' });
        }
      } else animaJumento(st.andando ? 'galopando' : 'parado');
    } else if (J.atual !== J.acoes.comendo && J.atual !== J.acoes.ataque_coice) animaJumento('comendo');
    else if (J.atual === J.acoes.ataque_coice && !st.caindo && !J.atual.isRunning()) animaJumento('comendo');
    atualizaQueda(dt);
  }
  function atualizaQueda(dt) {
    if (st.caindo) {
      const C = st.caindo; C.t += dt;
      if (C.t < 2.5) {
        let nx = st.x + C.vx * dt, nz = st.z + C.vz * dt; nx = Math.max(-LIM + .5, Math.min(LIM - .5, nx)); nz = Math.max(-LIM + .5, Math.min(LIM - .5, nz)); st.x = nx; st.z = nz;
        C.vy -= 14 * dt; st.y = Math.max(0, st.y + C.vy * dt);
        if (st.y === 0) { if (!C.chao) { C.chao = true; aoEvento({ tipo: 'baque' }); aoEvento(C.porco ? { tipo: 'porco', fase: 'caiu' } : { tipo: 'jumento', fase: 'caiu' }); } C.vx *= .85; C.vz *= .85; }
        C.rot = Math.min(1, C.rot + dt * 2.5);
      } else { C.rot = Math.max(0, C.rot - dt * 2); if (C.rot === 0) st.caindo = null; }
    }
  }
  // porcos: passeiam; com o Luga perto, fogem; correndo dá pra pegar
  let ultimoPorco = 0;
  function atualizaPorcos(dt, t) {
    for (const p of porcos) {
      if (p === porcoMontado) continue;
      const u = p.userData; u.fase += dt;
      if (!u.v) { u.v = new THREE.Vector2(); u.medo = 0; u.lado = Math.random() < .5 ? -1 : 1; }
      const dx = p.position.x - st.x, dz = p.position.z - st.z, d = Math.hypot(dx, dz);
      if (u.pego > 0) {
        u.pego -= dt; u.corpo.rotation.z = Math.sin(u.pego * 20) * .5; u.corpo.position.y = Math.abs(Math.sin(u.pego * 8)) * .4; u.v.set(0, 0);
        if (u.pego <= 0) { u.corpo.rotation.z = 0; u.corpo.position.y = 0; u.medo = 2.5; u.livreAte = t + 2.5; }
        continue;
      }
      // fica com medo quando o Luga chega perto andando (ou encosta); o medo passa devagar
      if (!st.montado && !st.caindo && t > (u.livreAte || 0) - 1 && (d < 3.6 && st.andando || d < 1.6)) u.medo = 1.6; else u.medo = Math.max(0, u.medo - dt);
      let qx = 0, qz = 0, rapido = 0;
      if (u.medo > 0) {
        qx = dx / (d || 1); qz = dz / (d || 1); rapido = 3.4;
        // encostado na cerca: escorrega pelo lado da cerca em vez de ficar empurrando
        const borda = LIM - 1.6;
        if (Math.abs(p.position.x) > borda && Math.sign(qx) === Math.sign(p.position.x)) { qx = 0; qz = (Math.abs(qz) > .2 ? Math.sign(qz) : u.lado); }
        if (Math.abs(p.position.z) > borda && Math.sign(qz) === Math.sign(p.position.z)) { qz = 0; qx = (Math.abs(qx) > .2 ? Math.sign(qx) : u.lado); }
      } else {
        const ax = u.alvo.x - p.position.x, az = u.alvo.z - p.position.z, da = Math.hypot(ax, az);
        if (da < .4 || Math.random() < dt * .08) u.alvo.set(Math.max(-LIM + 2.5, Math.min(LIM - 2.5, p.position.x + rnd(-5, 5))), 0, Math.max(-LIM + 2.5, Math.min(LIM - 2.5, p.position.z + rnd(-5, 5))));
        else if (u.pausa > 0) u.pausa -= dt;
        else { qx = ax / da; qz = az / da; rapido = .8; if (Math.random() < dt * .15) u.pausa = rnd(1, 3); }
      }
      // velocidade suavizada (nada de virar de um lado pro outro a cada quadro)
      u.v.x += (qx * rapido - u.v.x) * Math.min(1, dt * 5); u.v.y += (qz * rapido - u.v.y) * Math.min(1, dt * 5);
      const vel = u.v.length();
      if (vel > .05) {
        let nx = p.position.x + u.v.x * dt, nz = p.position.z + u.v.y * dt;
        nx = Math.max(-LIM + .8, Math.min(LIM - .8, nx)); nz = Math.max(-LIM + .8, Math.min(LIM - .8, nz));
        for (const c of colisores) { const [cx, cz, cr] = c; const dd = Math.hypot(nx - cx, nz - cz); if (dd < cr + .5) { const k = (cr + .5) / (dd || 1); nx = cx + (nx - cx) * k; nz = cz + (nz - cz) * k; } }
        p.position.x = nx; p.position.z = nz;
        if (vel > .3) { const alvo = Math.atan2(u.v.x, u.v.y); let dd = alvo - p.rotation.y; while (dd > Math.PI) dd -= 6.283; while (dd < -Math.PI) dd += 6.283; p.rotation.y += dd * Math.min(1, dt * 6); }
      }
      const ritmo = vel > 1.5 ? 16 : 7;
      for (const pe of u.pernas) pe.piv.rotation.x = vel > .1 ? Math.sin(u.fase * ritmo + pe.f) * Math.min(.7, vel * .25) : pe.piv.rotation.x * .8;
      u.corpo.position.y = vel > 1.5 ? Math.abs(Math.sin(u.fase * ritmo)) * .05 : 0;
      // pegou!
      if (d < .85 && t > (u.livreAte || 0) && !st.montado && !st.caindo && st.y < .5) {
        u.pego = 1.6; aoEvento({ tipo: 'oinc' });
        if (t - ultimoPorco > 12) { ultimoPorco = t; aoEvento({ tipo: 'porco' }); }
      } else if (vel > 2 && Math.random() < dt * .25) aoEvento({ tipo: 'oinc', baixo: true });
    }
  }
  function ligaPiloto() { st.piloto = true; st.pilotoAte = performance.now() + 10 * 60e3; aoEvento({ tipo: 'piloto', ligado: true }); }
  function desligaPiloto(motivo) { if (!st.piloto) return; st.piloto = false; aoEvento({ tipo: 'piloto', ligado: false, motivo }); }

  // ---------------- agrados: ovos do céu ou a raposa
  const efeitos = [];
  function chuva(qtd, nome) {
    const n = Math.min(qtd, 25), base = Math.floor(qtd / n); let sobra = qtd - base * n;
    for (let k = 0; k < n; k++) {
      const m = st.fase === 'lago' ? concha() : new THREE.Mesh(geoOvo, matOvo[k % 3 ? 0 : 1]);
      const a = Math.random() * 6.28, r = rnd(.2, 1.4);
      m.position.set(st.x + Math.cos(a) * r, rnd(5, 9), st.z + Math.sin(a) * r); faseGrupo.add(m);
      efeitos.push({ tipo: 'cai', m, vy: 0, valor: base + (sobra-- > 0 ? 1 : 0), t: k * .06 });
    }
  }
  let ladrao = null;
  async function roubo(qtd) {
    const tira = Math.min(qtd, Math.floor(st.contador));
    if (ladrao) { ladrao.tira += tira; return; }
    if (tira <= 0) { aoEvento({ tipo: 'uivo' }); return; }
    if (st.fase === 'lago') {
      const m = caranguejo(); m.scale.setScalar(1.3);
      const lado = Math.random() < .5 ? -1 : 1; m.position.set(st.x + lado * 11, 0, st.z + rnd(-2, 2));
      faseGrupo.add(m);
      ladrao = { m, mixer: null, caranguejo: true, y0: 0, fase: 'vem', tira, comidos: 0, t: 0, prox: 0 };
      st.raposa = ladrao; aoEvento({ tipo: 'uivo', bicho: 'caranguejo' });
      return;
    }
    const g = await carregaModelo('raposa'); if (!g) { st.contador = Math.max(0, st.contador - tira); return; }
    const m = cloneSkinned(g.scene); m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const b = new THREE.Box3().setFromObject(m, true); m.scale.setScalar(.9 / (b.max.y - b.min.y || 1)); m.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(m, true); const y0 = -b2.min.y;
    const mixer = new THREE.AnimationMixer(m);
    const ac = (n) => { const c = g.animations.find(a => a.name === n); return c ? mixer.clipAction(c) : null; };
    const correr = ac('galopando'), comer = ac('comendo'); if (correr) correr.play();
    // entra pelo lado, onde a câmera vê
    const lado = Math.random() < .5 ? -1 : 1; m.position.set(st.x + lado * 12, y0, st.z + rnd(-2, 3));
    faseGrupo.add(m);
    ladrao = { m, mixer, y0, fase: 'vem', tira, comidos: 0, t: 0, correr, comer, prox: 0 };
    st.raposa = ladrao;
    aoEvento({ tipo: 'uivo' });
  }
  function aplicaAgrado(ef) { // { tipo:'ajuda'|'atrapalha', qtd }
    if (ef.tipo === 'ajuda') st.aparecer += ef.qtd; else roubo(ef.qtd);
  }
  // ovos de agrado: surgem por mágica, um a um, espalhados perto do Luga, para ele catar
  const MAX_MAGICOS = 350;
  let proxMagico = 0, seqMagico = 0;
  function surgeOvo() {
    let x, z;
    for (let k = 0; k < 25; k++) {
      const a = Math.random() * 6.283, r = rnd(1.2, 7.5);
      x = Math.max(-LIM + .8, Math.min(LIM - .8, st.x + Math.sin(a) * r)); z = Math.max(-LIM + .8, Math.min(LIM - .8, st.z - 1.5 + Math.cos(a) * r * 1.2));
      if (livre(x, z, .5) && (st.fase !== 'lago' || naAgua(x, z, 1))) break;
    }
    poeOvo(x, z);
    const o = ovos[ovos.length - 1]; o.presente = true; o.surge = 0; o.m.scale.setScalar(.01);
    // brilho em volta
    const b = new THREE.Mesh(geoBrilho, matBrilho.clone()); b.position.set(x, .25, z); b.rotation.x = -Math.PI / 2; faseGrupo.add(b);
    efeitos.push({ tipo: 'brilho', m: b, t: 0 });
    aoEvento({ tipo: 'magico', seq: seqMagico++ });
  }

  // ---------------- caminhão (ou barco) a cada 1000
  // rota: { c: curva, re: de ré?, vel }. O caminhão vem pela estrada, faz a manobra e encosta de ré na porteira.
  const V3 = (x, z) => new THREE.Vector3(x, 0, z);
  const ROTA_CAMINHAO = [
    { c: new THREE.LineCurve3(V3(1.2, LIM + 46), V3(1.2, LIM + 15)), vel: 9 },
    { c: new THREE.QuadraticBezierCurve3(V3(1.2, LIM + 15), V3(1.2, LIM + 10.5), V3(6, LIM + 10.5)), vel: 4 },
    { c: new THREE.QuadraticBezierCurve3(V3(6, LIM + 10.5), V3(0, LIM + 10.5), V3(0, LIM + 3.3)), vel: 2.6, re: true },
  ];
  const ROTA_BARCO = [{ c: new THREE.LineCurve3(V3(0, -60), V3(0, -1)), vel: 7 }];
  const vTan = new THREE.Vector3();
  function posicionaNaRota(V) {
    const S = V.rota[Math.min(V.seg, V.rota.length - 1)]; const u = Math.min(1, V.u);
    S.c.getPoint(u, V.obj.position); S.c.getTangent(u, vTan); if (S.re) vTan.negate();
    V.obj.rotation.y = Math.atan2(vTan.x, vTan.z); V.obj.position.y = V.lago ? .1 : 0;
  }
  // mangueira na mão do Luga e ovos voando para dentro do baú
  let mangueira = null;
  function poeMangueira() {
    if (mangueira || !maoDir) return;
    const g = new THREE.Group();
    const bico = new THREE.Mesh(new THREE.CylinderGeometry(.03, .045, .3, 8), M('#2e7d32')); bico.rotation.x = Math.PI / 2; bico.position.z = .12; g.add(bico);
    const ponta = new THREE.Mesh(new THREE.CylinderGeometry(.045, .03, .08, 8), M('#ffd166')); ponta.rotation.x = Math.PI / 2; ponta.position.z = .3; g.add(ponta);
    raiz.add(g);
    // a mangueira vem do chão, de trás do Luga
    const tuboMat = M('#2e7d32');
    mangueira = { g, tubo: null, tuboMat };
  }
  function tiraMangueira() { if (!mangueira) return; raiz.remove(mangueira.g); if (mangueira.tubo) { raiz.remove(mangueira.tubo); mangueira.tubo.geometry.dispose(); } mangueira = null; }
  const vBico = new THREE.Vector3(), vAlvo = new THREE.Vector3();
  function atualizaMangueira(V, dt) {
    if (!mangueira) return;
    maoDir.getWorldPosition(vBico);
    const g = mangueira.g; g.position.copy(vBico);
    V.obj.localToWorld(vAlvo.copy(V.obj.userData.boca));
    g.lookAt(vAlvo.x, vAlvo.y + 1.2, vAlvo.z);
    // tubo do chão até a mão (refeito poucas vezes por segundo)
    mangueira.tt = (mangueira.tt || 0) - dt;
    if (mangueira.tt <= 0) {
      mangueira.tt = .12;
      const a = st.dir + Math.PI;
      const pts = [new THREE.Vector3(st.x + Math.sin(a) * 2.5 - 2, .04, st.z + Math.cos(a) * 2.5), new THREE.Vector3(st.x + Math.sin(a) * .6, .05, st.z + Math.cos(a) * .6), new THREE.Vector3(vBico.x, vBico.y - .45, vBico.z), vBico.clone()];
      if (mangueira.tubo) { raiz.remove(mangueira.tubo); mangueira.tubo.geometry.dispose(); }
      mangueira.tubo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, .035, 6), mangueira.tuboMat); raiz.add(mangueira.tubo);
    }
  }
  const fumacas = [];
  function fumaca(x, z) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#d9d4cc', transparent: true, opacity: .7, depthWrite: false }));
    m.position.set(x + rnd(-.2, .2), .4, z + rnd(-.2, .2)); faseGrupo.add(m); fumacas.push({ m, t: 0 });
  }
  function chamaVeiculo() {
    st.evento = 'veiculo';
    const lago = st.fase === 'lago';
    veiculo = { obj: lago ? barco() : caminhao(), t: 0, fase: 'chegando', seg: 0, u: 0, lago };
    veiculo.rota = lago ? ROTA_BARCO : ROTA_CAMINHAO;
    posicionaNaRota(veiculo);
    faseGrupo.add(veiculo.obj);
    aoEvento({ tipo: 'veiculo', fase: st.fase });
  }
  async function trocaFase() {
    if (st.pegando) { faseGrupo.remove(st.pegando.m); st.pegando = null; }
    if (veiculo) { faseGrupo.remove(veiculo.obj); veiculo = null; } tiraMangueira(); st.descarga = undefined;
    if (ladrao) { faseGrupo.remove(ladrao.m); ladrao = null; st.raposa = null; }
    st.aparecer += ovos.filter(o => o.presente).length; // ovos de agrado que sobraram no chão reaparecem na próxima fase
    const proxima = st.fase === 'granja' ? 'lago' : 'granja';
    aoEvento({ tipo: 'fadeIn' });
    await new Promise(r => setTimeout(r, 900));
    if (proxima === 'lago') await montaLago(); else { st.dia++; await montaGranja(); }
    st.contador = 0; st.marcos = new Set(); st.x = 0; st.z = 4; st.evento = null;
    aoEvento({ tipo: 'fase', fase: st.fase, dia: st.dia });
  }

  // ---------------- laço
  const v = new THREE.Vector3();
  let proxOvo = 0, mixVel = 0;
  function atualiza(dt, t) {
    // ovos mágicos aparecendo (quanto mais na fila, mais rápido aparecem)
    if (st.aparecer > 0 && st.evento !== 'veiculo' && !st.trocando && ovos.length < MAX_MAGICOS) {
      proxMagico -= dt;
      while (proxMagico <= 0 && st.aparecer > 0 && ovos.length < MAX_MAGICOS) { surgeOvo(); st.aparecer--; proxMagico += 1 / Math.min(45, 10 + st.aparecer / 5); }
    } else { proxMagico = 0; if (!st.aparecer) seqMagico = 0; }
    for (const o of ovos) if (o.surge !== undefined && o.surge < 1) { o.surge = Math.min(1, o.surge + dt * 4); const k = o.surge; o.m.scale.setScalar(k < .7 ? k / .7 * 1.25 : 1.25 - (k - .7) / .3 * .25); }
    // muitos ovos no chão: o Luga cata mais rápido
    st.pressa = 1 + Math.min(1.5, Math.max(0, ovos.length - 70) / 80); // granja lotada de agrado: cata ainda mais rápido
    // água ondulando
    if (agua) { const p = agua.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * .6 + t * 1.4) * .05 + Math.cos(y * .5 + t * 1.1) * .05); } p.needsUpdate = true; agua.geometry.computeVertexNormals(); }
    // galinhas ciscando e botando ovo
    for (const gl of galinhas) {
      const u = gl.userData; u.fase += dt;
      if (gl.position.distanceTo(u.alvo) < .2 || Math.random() < dt * .05) u.alvo.set(rnd(-LIM + 1, LIM - 1), 0, rnd(-LIM + 1, LIM - 1));
      const fugindo = Math.hypot(gl.position.x - st.x, gl.position.z - st.z) < 1.6;
      if (fugindo) u.alvo.set(gl.position.x + (gl.position.x - st.x) * 3, 0, gl.position.z + (gl.position.z - st.z) * 3).clampScalar(-LIM + 1, LIM - 1);
      v.subVectors(u.alvo, gl.position); v.y = 0; const d = v.length();
      if (d > .05) { v.normalize(); gl.position.addScaledVector(v, dt * (fugindo ? 2.4 : .7)); gl.rotation.y = Math.atan2(v.x, v.z); }
      u.cab.position.y = .52 + Math.abs(Math.sin(u.fase * 6)) * .04 - (Math.sin(u.fase * 1.3) > .7 ? .12 : 0); // cisca
      u.botaEm -= dt;
      if (u.botaEm <= 0) { u.botaEm = rnd(2, 5); if (ovos.length < maxNoChao() && st.evento !== 'veiculo') { poeOvo(gl.position.x - Math.sin(gl.rotation.y) * .3, gl.position.z - Math.cos(gl.rotation.y) * .3); aoEvento({ tipo: 'cocorico' }); } }
    }
    // no lago e sem galinhas: aparecem conchas sozinhas
    if (st.fase === 'lago' && t > proxOvo && ovos.length < maxNoChao()) { proxOvo = t + rnd(1.2, 2.5); poeOvo(); }
    if (st.fase === 'granja' && galinhas.length && t > proxOvo && ovos.length < 6) { proxOvo = t + 2; poeOvo(); }
    for (const b of bichos) b.mixer.update(dt);
    for (const o of ovos) { o.fase += dt; if (st.fase === 'lago') { o.m.position.y = -.08 + Math.sin(o.fase * 2) * .04; o.m.rotation.y += dt * .5; } }

    // movimento do Luga
    let mx = 0, mz = 0;
    st.correndo = !!st.teclas.correr && !st.piloto;
    if (st.caindo) { /* derrubado: não anda */ } else if (st.pegando) { /* agachado pegando o ovo: fica parado */ } else if (st.evento === 'veiculo') { // vai até a porteira entregar
      const [vx, vz] = st.fase === 'lago' ? [0, 4.2] : [0, LIM - 2.3];
      mx = vx - st.x; mz = vz - st.z; if (Math.hypot(mx, mz) < .4) { mx = 0; mz = 0; st.dir = st.fase === 'lago' ? Math.PI : 0; }
    } else {
      if (st.piloto) {
        if (performance.now() > st.pilotoAte) desligaPiloto('10 minutos');
        if (!alvos || !ovos.includes(alvos) || Math.random() < dt * .2) { let best = null, bd = 1e9; for (const o of ovos) { const d = Math.hypot(o.m.position.x - st.x, o.m.position.z - st.z); if (d < bd) { bd = d; best = o; } } alvos = best; }
        if (alvos) { mx = alvos.m.position.x - st.x; mz = alvos.m.position.z - st.z; const d = Math.hypot(mx, mz); if (d < .3) { mx = 0; mz = 0; } }
      } else {
        mx = (st.teclas.dir ? 1 : 0) - (st.teclas.esq ? 1 : 0);
        mz = (st.teclas.baixo ? 1 : 0) - (st.teclas.cima ? 1 : 0);
      }
    }
    const len = Math.hypot(mx, mz);
    st.naAgua = st.fase === 'lago' && naAgua(st.x, st.z);
    const vel = st.montado ? (st.montaria === 'porco' ? 5.2 : 4.6) : (st.naAgua ? 2.1 : 2.6) * (1 + (st.pressa - 1) * .45) * (st.correndo ? (st.naAgua ? 1.4 : 1.9) : 1);
    if (st.montado && st.coice > 0) { mx = 0; mz = 0; }
    st.andando = len > .01 && !(st.montado && st.coice > 0);
    if (st.andando) {
      mx /= len; mz /= len;
      let nx = st.x + mx * vel * dt, nz = st.z + mz * vel * dt;
      nx = Math.max(-LIM + .5, Math.min(LIM - .5, nx)); nz = Math.max(-LIM + .5, Math.min(LIM - .5, nz));
      for (const c of colisores) { if (st.montaria === 'jumento' && jumento && c === jumento.colisor) continue; const [cx, cz, cr] = c; const d = Math.hypot(nx - cx, nz - cz); if (d < cr + .45) { const k = (cr + .45) / (d || 1); nx = cx + (nx - cx) * k; nz = cz + (nz - cz) * k; } }
      st.x = nx; st.z = nz;
      const alvo = Math.atan2(mx, mz); let dd = alvo - st.dir; while (dd > Math.PI) dd -= 6.283; while (dd < -Math.PI) dd += 6.283; st.dir += dd * Math.min(1, dt * 10);
    }
    if (!st.caindo && (st.vy || st.y > 0)) { st.vy -= 12 * dt; st.y = Math.max(0, st.y + st.vy * dt); if (st.y === 0) st.vy = 0; }
    atualizaMontaria(dt);
    atualizaPorcos(dt, t);

    // pega ovo
    for (let i = ovos.length - 1; i >= 0; i--) {
      const o = ovos[i];
      if (Math.hypot(o.m.position.x - st.x, o.m.position.z - st.z) < (st.montado ? 1.25 : 1) && st.y < .8) {
        if (st.caindo || st.evento === 'veiculo' || (o.surge !== undefined && o.surge < .6)) continue;
        // colheita rápida: o ovo pula direto pra cesta (com plim), sem agachar
        ovos.splice(i, 1);
        efeitos.push({ tipo: 'voa', m: o.m, t: 0, de: o.m.position.clone() });
        ganha(1);
      }
    }
    // efeitos (ovo voando para a cesta, chuva de ovos, raposa)
    const cestaW = new THREE.Vector3(); if (cestaObj && cestaObj.visible) cestaObj.getWorldPosition(cestaW); else cestaW.set(st.x, 1, st.z);
    if (st.pegando) {
      const P = st.pegando; P.t += dt * st.pressa;
      if (P.t > PEGA.mao && P.t < PEGA.solta) maoDir.getWorldPosition(P.m.position);
      else if (P.t >= PEGA.solta) { const k = Math.min(1, (P.t - PEGA.solta) / (PEGA.fim - PEGA.solta)); if (!P.ini) P.ini = P.m.position.clone(); P.m.position.lerpVectors(P.ini, cestaW, k); P.m.position.y += Math.sin(k * Math.PI) * .25; }
      if (P.t >= PEGA.fim) { faseGrupo.remove(P.m); st.pegando = null; ganha(1); }
    }
    for (let i = efeitos.length - 1; i >= 0; i--) {
      const e = efeitos[i];
      if (e.tipo === 'brilho') {
        e.t += dt * 2.2; const k = Math.min(1, e.t); e.m.scale.setScalar(1 + k * 4); e.m.material.opacity = .9 * (1 - k);
        if (k >= 1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); }
      } else if (e.tipo === 'voa') {
        e.t += dt * 4.5; const k = Math.min(1, e.t);
        e.m.position.lerpVectors(e.de, cestaW, k); e.m.position.y += Math.sin(k * Math.PI) * .6; e.m.scale.setScalar(1 - k * .5);
        if (k >= 1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); }
      } else if (e.tipo === 'jato') {
        e.t += dt * 1.8; const k = Math.min(1, e.t);
        e.m.position.lerpVectors(e.de, e.para, k); e.m.position.y += Math.sin(k * Math.PI) * 1.3; e.m.rotation.x += dt * 8;
        if (k >= 1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); const ud = e.V.obj.userData; if (ud.carga) ud.carga.count = Math.min(ud.N, ud.carga.count + 2); }
      } else if (e.tipo === 'comido') {
        e.t += dt * 3.2;
        if (e.t < 1) { e.m.position.lerpVectors(e.de, e.boca, e.t); e.m.position.y += Math.sin(e.t * Math.PI) * .7; }
        else if (e.caranguejo) { // concha vai para a pilha nas costas do caranguejo
          const u = e.caranguejo.userData; faseGrupo.remove(e.m); const n = u.pilha.children.length; e.m.position.set(rnd(-.15, .15), n * .045, rnd(-.12, .12)); e.m.rotation.y = rnd(0, 6); e.m.scale.setScalar(.8); u.pilha.add(e.m); efeitos.splice(i, 1); aoEvento({ tipo: 'nhac', bicho: 'caranguejo' });
        }
        else { e.m.position.copy(e.boca); const k = (e.t - 1) / .5; e.m.scale.set(1 + k * .6, 1 - k, 1 + k * .6); if (!e.nhac) { e.nhac = true; aoEvento({ tipo: 'nhac' }); } if (k >= 1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); } }
      } else if (e.tipo === 'rouba') {
        e.t += dt * 2.5; if (e.t < 0) continue; const k = Math.min(1, e.t);
        const alvo = ladrao ? ladrao.m.position : e.de;
        e.m.position.lerpVectors(e.de, alvo, k); e.m.position.y += Math.sin(k * Math.PI) * 1.2;
        if (k >= 1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); }
      } else if (e.tipo === 'cai') {
        if (e.t > 0) { e.t -= dt; continue; }
        e.vy -= 14 * dt; e.m.position.y += e.vy * dt; e.m.rotation.x += dt * 5;
        if (e.m.position.y < 1.1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); ganha(e.valor, true); aoEvento({ tipo: 'plimSuave' }); }
      }
    }
    if (ladrao) {
      const L = ladrao; if (L.mixer) L.mixer.update(dt); L.t += dt;
      if (L.caranguejo) { animaCaranguejo(L.m, t, L.fase !== 'come', L.fase === 'come'); L.m.position.y = naAgua(L.m.position.x, L.m.position.z) ? -.18 + Math.sin(t * 3) * .03 : 0; }
      // a raposa para do lado do Luga, de frente pra ele, um pouco para a câmera
      const lado = L.m.position.x < st.x ? -1 : 1;
      const px = st.x + lado * 1.7, pz = st.z + .9;
      if (L.fase === 'vem' || L.fase === 'foge') {
        const ax = L.fase === 'vem' ? px : L.m.position.x + L.fx, az = L.fase === 'vem' ? pz : L.m.position.z + L.fz;
        const dx = ax - L.m.position.x, dz = az - L.m.position.z, d = Math.hypot(dx, dz);
        const vel = L.caranguejo ? 5.5 : 7.5;
        if (d > .01) { L.m.position.x += dx / d * dt * vel; L.m.position.z += dz / d * dt * vel; L.m.rotation.y = Math.atan2(dx, dz) + (L.caranguejo ? Math.PI / 2 : 0); }
        if (L.fase === 'vem' && d < .25) { L.fase = 'come'; L.t = 0; if (L.correr) L.correr.fadeOut(.15); if (L.comer) { L.comer.reset().fadeIn(.15).play(); L.comer.timeScale = 2.2; } }
        if (L.fase === 'foge' && L.t > 4) { faseGrupo.remove(L.m); ladrao = null; st.raposa = null; }
      } else if (L.fase === 'come') {
        L.m.position.x += (px - L.m.position.x) * Math.min(1, dt * 5); L.m.position.z += (pz - L.m.position.z) * Math.min(1, dt * 5);
        L.m.rotation.y = Math.atan2(st.x - L.m.position.x, st.z - L.m.position.z) + lado * .6;
        // pula um ovo da cesta pro chão na frente dela e ela come (até 10 na tela; o resto some junto)
        const mostrar = Math.min(10, L.tira);
        L.prox -= dt;
        if (L.comidos < mostrar && L.prox <= 0) {
          L.prox = .28;
          const boca = L.caranguejo ? new THREE.Vector3(Math.sin(L.m.rotation.y) * .7, .5, Math.cos(L.m.rotation.y) * .7).add(L.m.position) : new THREE.Vector3(Math.sin(L.m.rotation.y) * .42, .06, Math.cos(L.m.rotation.y) * .42).add(L.m.position);
          const mm = st.fase === 'lago' ? concha() : new THREE.Mesh(geoOvo, matOvo[L.comidos % 3 ? 0 : 1]); mm.position.copy(cestaW); faseGrupo.add(mm);
          efeitos.push({ tipo: 'comido', m: mm, t: 0, de: L.caranguejo ? new THREE.Vector3(st.x, .3, st.z) : cestaW.clone(), boca, caranguejo: L.caranguejo ? L.m : null });
          const parte = Math.floor(L.tira / mostrar) + (L.comidos < L.tira % mostrar ? 1 : 0);
          st.contador = Math.max(0, st.contador - parte); st.total = Math.max(0, st.total - parte);
          L.comidos++;
        }
        if (L.comidos >= mostrar && L.prox <= -.6) {
          aoEvento({ tipo: 'roubado', qtd: L.tira });
          L.fase = 'foge'; L.t = 0; const a = Math.atan2(L.m.position.x - st.x, L.m.position.z - st.z); L.fx = Math.sin(a) * 50; L.fz = Math.cos(a) * 50 - 20;
          if (L.comer) L.comer.fadeOut(.15); if (L.correr) L.correr.reset().fadeIn(.15).play();
          if (L.caranguejo) { L.fx *= .6; L.fz = Math.abs(L.fz) * -1; }
        }
      }
    }

    // veículo chegando, manobrando de ré, abrindo, enchendo, fechando e indo embora cantando pneu
    if (veiculo) {
      const V = veiculo, o = V.obj, ud = o.userData; V.t += dt;
      if (V.fase === 'chegando') {
        const S = V.rota[V.seg];
        V.u += dt * S.vel / S.c.getLength();
        if (S.re && !V.bipou) { V.bipou = true; aoEvento({ tipo: 're' }); }
        if (V.u >= 1) { V.seg++; V.u = 0; if (V.seg >= V.rota.length) { V.seg = V.rota.length - 1; V.u = 1; V.fase = V.lago ? 'enchendo' : 'abrindo'; V.t = 0; aoEvento({ tipo: 'carregando' }); } }
        posicionaNaRota(V);
        if (ud.rodas) for (const r of ud.rodas) r.rotation.x += dt * S.vel * (S.re ? -2 : 2);
      } else if (V.fase === 'abrindo') {
        const k = Math.min(1, V.t / .9); for (const p of ud.portas) p.piv.rotation.y = p.sx * k * 1.9;
        if (!V.abriu) { V.abriu = true; aoEvento({ tipo: 'porta' }); }
        if (k >= 1) { V.fase = 'enchendo'; V.t = 0; V.jato = 0; poeMangueira(); aoEvento({ tipo: 'mangueira', liga: true }); }
      } else if (V.fase === 'enchendo') {
        const DUR = 5.5; st.descarga = Math.max(0, 1 - V.t / DUR);
        if (!V.lago) {
          atualizaMangueira(V, dt);
          V.jato -= dt;
          while (V.jato <= 0 && V.t < DUR - .6) {
            V.jato += .045;
            const mm = new THREE.Mesh(geoOvo, matOvo[Math.random() < .3 ? 1 : 0]); mm.position.copy(mangueira ? mangueira.g.position : vBico); faseGrupo.add(mm);
            o.localToWorld(vAlvo.copy(ud.boca)); vAlvo.x += rnd(-.6, .6); vAlvo.z += rnd(-.2, .6);
            efeitos.push({ tipo: 'jato', m: mm, t: 0, de: mm.position.clone(), para: vAlvo.clone(), V });
          }
        } else {
          V.jato = (V.jato || 0) - dt;
          if (V.jato <= 0 && V.t < DUR - .6) { V.jato = .12; const mm = concha(); mm.position.set(st.x, .4, st.z); faseGrupo.add(mm); o.localToWorld(vAlvo.copy(o.userData.boca)); efeitos.push({ tipo: 'jato', m: mm, t: 0, de: mm.position.clone(), para: vAlvo.clone().add(new THREE.Vector3(rnd(-.5, .5), 0, rnd(-.4, .4))), V }); }
        }
        if (V.t > DUR) { tiraMangueira(); aoEvento({ tipo: 'mangueira', liga: false }); V.fase = V.lago ? 'indo' : 'fechando'; V.t = 0; if (V.lago) aoEvento({ tipo: 'buzina' }); }
      } else if (V.fase === 'fechando') {
        const k = 1 - Math.min(1, V.t / .7); for (const p of ud.portas) p.piv.rotation.y = p.sx * k * 1.9;
        if (V.t >= .7 && !V.fechou) { V.fechou = true; aoEvento({ tipo: 'porta' }); }
        if (V.t > 1.3) { V.fase = 'indo'; V.t = 0; V.vel = 0; aoEvento({ tipo: 'pneu' }); }
      } else if (V.fase === 'indo') {
        if (V.lago) { o.rotation.y = Math.PI; o.position.z -= dt * 10; if (o.position.z < -70) { faseGrupo.remove(o); veiculo = null; st.descarga = undefined; trocaFase(); } }
        else {
          // patina um pouco (fumaça e tremida) e sai em disparada
          const patinando = V.t < .8;
          V.vel = patinando ? 1.5 : Math.min(30, V.vel + dt * 22);
          o.position.z += dt * V.vel; o.position.x += Math.sin(V.t * 30) * (patinando ? .02 : 0);
          o.rotation.y = patinando ? Math.sin(V.t * 25) * .03 : 0;
          if (ud.rodas) for (const r of ud.rodas) r.rotation.x += dt * (patinando ? 40 : V.vel * 2);
          if (V.t < 1.6 && Math.random() < dt * 25) { const w = new THREE.Vector3(rnd(-1.2, 1.2), 0, -1.6); o.localToWorld(w); fumaca(w.x, w.z); }
          if (o.position.z > LIM + 60) { faseGrupo.remove(o); veiculo = null; st.descarga = undefined; trocaFase(); }
        }
      }
      if (V.lago) o.position.y = .1 + Math.sin(t * 2) * .06;
    }
    for (let i = fumacas.length - 1; i >= 0; i--) { const f = fumacas[i]; f.t += dt; f.m.scale.setScalar(1 + f.t * 3); f.m.position.y += dt * .8; f.m.material.opacity = Math.max(0, .7 - f.t * .5); if (f.t > 1.4) { faseGrupo.remove(f.m); fumacas.splice(i, 1); } }
    // reposição de ovos no chão
    // o chão está sempre cheio de ovo: vão brotando aos pouquinhos onde não tem
    if (st.evento !== 'veiculo' && ovos.length < maxNoChao() * .65) { st.brota = (st.brota || 0) - dt; if (st.brota <= 0) {
      st.brota = .05;
      // brota na área que a câmera vê, em volta do Luga, para a tela ficar cheia de ovo
      let x, z, ok = false;
      for (let k = 0; k < 12 && !ok; k++) { x = Math.max(-LIM + .8, Math.min(LIM - .8, st.x + rnd(-7, 7))); z = Math.max(-LIM + .8, Math.min(LIM - .8, st.z + rnd(-10, 5))); ok = livre(x, z, .5) && Math.hypot(x - st.x, z - st.z) > 1.8 && (st.fase !== 'lago' || naAgua(x, z, 1)); }
      if (ok) { poeOvo(x, z); const o = ovos[ovos.length - 1]; o.surge = 0; o.m.scale.setScalar(.01); }
    } }
    atualizaCesta();
  }
  function ganha(n, doCeu) {
    if (st.evento === 'veiculo') return;
    st.contador += n; st.total += n;
    if (!doCeu) aoEvento({ tipo: 'ovo' });
    for (const m of [1000, 2500, 5000, 7500, 9000]) if (st.contador >= m && !st.marcos.has(m)) { st.marcos.add(m); aoEvento({ tipo: 'marco', valor: m, fase: st.fase }); }
    if (st.contador >= st.meta && !st.evento) { st.contador = st.meta; chamaVeiculo(); }
  }

  // avançar de fase (teste): completa a meta e chama o caminhão/barco
  function completa() { if (st.evento) return; st.contador = st.meta - 1; ganha(1); }
  // câmera enquanto o caminhão/barco está aqui: atrás do Luga, olhando o veículo
  function camVeiculo() { return st.fase === 'lago' ? { pos: [3.5, 6, 13], alvo: [0, .5, -1] } : { pos: [2.2, 6.5, LIM - 10.5], alvo: [.6, 1.2, LIM + 3] }; }
  return { get jumento() { return jumento; }, alternaMontaria, completa, camVeiculo, trocaFase, PEGA, get veiculo() { return veiculo; }, st, montaGranja, montaLago, atualiza, ligaLuga, tecla, ligaPiloto, desligaPiloto, aplicaAgrado, LIM, ALT_LUGA, raiz };
}

// clone de personagem com esqueleto (sem precisar importar o SkeletonUtils aqui)
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
