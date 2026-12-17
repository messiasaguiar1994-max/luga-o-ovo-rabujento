// Jogo "Luga na Granja": o Luga anda pela natureza (WASD) catando ovos das galinhas e guardando na cesta.
// A cada 1000 ovos o caminhão vem buscar e ele muda de fase (fase 2: nadando e pegando conchas no lago).
// Agrados do chat ajudam (ovos caindo do céu) ou atrapalham (a raposa rouba ovos da cesta).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// tempos (segundos) do agachar para pegar o ovo
export const PEGA = { desce: .45, mao: .42, solta: .72, fim: 1.05 };
export const META = 1000;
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
  const bau = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 4), M('#f4f1e8')); bau.position.set(0, 1.6, -.6); g.add(bau);
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
  x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, 512, 160); x.fillStyle = '#b5352c'; x.font = '900 60px Arial Black, Arial'; x.textAlign = 'center'; x.fillText(texto, 256, 100);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), new THREE.MeshBasicMaterial({ map: tx })); p.position.set(s * 1.21, 1.8, -.6); p.rotation.y = s * Math.PI / 2; g.add(p); }
  for (const [sx, sz] of [[-1, 2.4], [1, 2.4], [-1, -1.6], [1, -1.6]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .35, 14), M('#222')); r.rotation.z = Math.PI / 2; r.position.set(sx * 1.15, .5, sz); g.add(r); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
export function barco() {
  const g = new THREE.Group();
  const casco = new THREE.Mesh(new THREE.CylinderGeometry(1.4, .9, 1, 8, 1, false, 0, Math.PI), M('#c0392b')); casco.rotation.set(Math.PI / 2, 0, Math.PI / 2); casco.scale.set(1, 3, 1); casco.position.y = .3; g.add(casco);
  const conves = new THREE.Mesh(new THREE.BoxGeometry(2.2, .12, 5), M('#a0703d')); conves.position.y = .35; g.add(conves);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 1.6), M('#f4f1e8')); cab.position.set(0, 1.05, -.8); g.add(cab);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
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
  const alca = new THREE.Mesh(new THREE.TorusGeometry(.18, .015, 6, 16, Math.PI), M('#8a5a2a')); alca.position.y = .08; g.add(alca);
  const ovos = [];
  for (let i = 0; i < 9; i++) { const o = new THREE.Mesh(geoOvo, matOvo[i % 3 === 0 ? 1 : 0]); o.scale.setScalar(.75); const a = i * 2.4; o.position.set(Math.cos(a) * (i < 6 ? .09 : .03), -.03 + Math.floor(i / 6) * .07, Math.sin(a) * (i < 6 ? .09 : .03)); o.visible = false; g.add(o); ovos.push(o); }
  g.userData.ovos = ovos;
  return g;
}

// ------------------------------------------------------------------ o jogo
export function criarFazenda({ scene, loader, relata, aoEvento }) {
  const raiz = new THREE.Group(); scene.add(raiz);
  const st = { fase: 'granja', dia: 1, total: 0, contador: 0, meta: META, x: 0, z: 4, y: 0, vy: 0, dir: 0, andando: false, piloto: false, pilotoAte: 0, evento: null, eventoAte: 0, marcos: new Set(), teclas: {}, aparecer: 0, pressa: 1 };
  const colisores = []; // [x, z, raio]
  let ovos = [], galinhas = [], bichos = [], alvos = null, veiculo = null, agua = null;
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
      out.push([x, z]);
    }
    return out;
  }

  // ---------------- fase 1: granja
  async function montaGranja() {
    limpaFase();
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
      espalha('caminho_pedra_redonda_larga', [[-10, -7.5, 0, 1], [-8, -5.5, .5, 1], [-6, -3.5, 1, 1]], [1, 1]),
    ]);
    // galinhas
    for (let k = 0; k < 9; k++) { const gl = galinha(); gl.position.set(rnd(-12, 4), 0, rnd(-12, 4)); gl.userData.alvo.copy(gl.position); faseGrupo.add(gl); galinhas.push(gl); }
    // bichos do pacote pastando no pasto de fora
    bichos = [];
    for (const [nome, x, z, tam] of [['vaca', 23, -4, 1.6], ['vaca', 26, 4, 1.5], ['jumento', -24, 2, 1.4], ['alpaca', -22, -8, 1.5]]) {
      const g = await carregaModelo(nome); if (!g) continue;
      const m = cloneSkinned(g.scene); faseGrupo.add(m);
      const b = new THREE.Box3().setFromObject(m, true); const sc = tam / (b.max.y - b.min.y || 1); m.scale.setScalar(sc);
      m.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(m, true); m.position.set(x, -b2.min.y, z); m.rotation.y = Math.random() * 6;
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const mixer = new THREE.AnimationMixer(m); const clip = g.animations.find(a => a.name === 'comendo') || g.animations[0]; if (clip) { const a = mixer.clipAction(clip); a.play(); a.time = Math.random() * clip.duration; }
      bichos.push({ m, mixer, g, x, z });
    }
    for (let k = 0; k < 14; k++) poeOvo();
    st.fase = 'granja';
  }

  // ---------------- fase 2: lago (nadando e pegando conchas)
  async function montaLago() {
    limpaFase();
    const areia = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), M('#ecd9a8')); areia.rotation.x = -Math.PI / 2; areia.position.y = -.4; areia.receiveShadow = true; faseGrupo.add(areia);
    const fundo = new THREE.Mesh(new THREE.CircleGeometry(LIM + 4, 48), M('#3f8fb3')); fundo.rotation.x = -Math.PI / 2; fundo.position.y = -.9; faseGrupo.add(fundo);
    const geoAgua = new THREE.PlaneGeometry(2 * (LIM + 5), 2 * (LIM + 5), 60, 60);
    agua = new THREE.Mesh(geoAgua, new THREE.MeshStandardMaterial({ color: '#4fb6d6', roughness: .15, metalness: .1, transparent: true, opacity: .82 }));
    agua.rotation.x = -Math.PI / 2; agua.position.y = 0; faseGrupo.add(agua);
    const borda = new THREE.Mesh(new THREE.RingGeometry(LIM + 4, LIM + 9, 48), M('#f1e2b8')); borda.rotation.x = -Math.PI / 2; borda.position.y = .05; borda.receiveShadow = true; faseGrupo.add(borda);
    const anel = (n, r1, r2) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.28 + Math.random() * .3, r = rnd(r1, r2); return [Math.cos(a) * r, Math.sin(a) * r]; });
    await Promise.all([
      espalha('coqueiro_2', anel(12, LIM + 6, LIM + 10), [1, 1.3]),
      espalha('coqueiro_4', anel(10, LIM + 9, LIM + 16), [1, 1.4]),
      espalha('pedra_media_1', anel(8, LIM + 5, LIM + 8), [.4, .7]),
      espalha('arbusto_1', anel(16, LIM + 8, LIM + 18), [.8, 1.2]),
      espalha('grama_alta_volume', anel(40, LIM + 6, LIM + 20), [1, 1.5]),
    ]);
    for (let k = 0; k < 16; k++) poeOvo();
    st.fase = 'lago';
  }

  function limpaFase() {
    raiz.remove(faseGrupo); faseGrupo.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    faseGrupo = new THREE.Group(); raiz.add(faseGrupo);
    ovos = []; galinhas = []; bichos = []; colisores.length = 0; agua = null;
  }

  // ---------------- ovos (ou conchas, no lago)
  function poeOvo(x, z) {
    if (x === undefined) { for (let k = 0; k < 30; k++) { x = rnd(-LIM + 1, LIM - 1); z = rnd(-LIM + 1, LIM - 1); if (livre(x, z, .6) && Math.hypot(x - st.x, z - st.z) > 2.5) break; } }
    const m = st.fase === 'lago' || st.indoPraLago ? concha() : new THREE.Mesh(geoOvo, matOvo[Math.random() < .35 ? 1 : 0]);
    m.position.set(x, st.fase === 'lago' ? .05 : .14, z); m.rotation.y = Math.random() * 6; m.castShadow = true;
    faseGrupo.add(m); ovos.push({ m, fase: Math.random() * 6 });
  }
  const geoBrilho = new THREE.RingGeometry(.05, .16, 16), matBrilho = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false });
  function maxNoChao() { return st.fase === 'lago' ? 18 : 16; }

  // ---------------- Luga
  let luga = null, cestaObj = null, maoEsq = null, maoDir = null;
  function ligaLuga(l) {
    luga = l;
    cestaObj = cesta();
    l.obj.traverse(o => { if (o.isBone && /LeftHand$/.test(o.name)) maoEsq = o; if (o.isBone && /RightHand$/.test(o.name)) maoDir = o; });
    if (maoEsq) { maoEsq.add(cestaObj); const s = 1 / maoEsq.getWorldScale(new THREE.Vector3()).x; cestaObj.scale.setScalar(s); cestaObj.position.set(0, .14 * s, .05 * s); }
  }
  function atualizaCesta() {
    if (!cestaObj) return;
    const n = Math.min(9, Math.ceil(st.contador / (st.meta / 9)));
    cestaObj.userData.ovos.forEach((o, i) => { o.visible = i < n; });
    cestaObj.visible = st.fase !== 'lago';
  }

  // ---------------- controles
  function tecla(cod, apertada) {
    const k = { w: 'cima', arrowup: 'cima', s: 'baixo', arrowdown: 'baixo', a: 'esq', arrowleft: 'esq', d: 'dir', arrowright: 'dir', ' ': 'pulo' }[cod];
    if (!k) return false;
    if (k === 'pulo') { if (apertada && st.y <= .001) st.vy = 4.2; return true; }
    st.teclas[k] = apertada;
    if (apertada && st.piloto) desligaPiloto('jogador voltou');
    return true;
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
    const tira = Math.min(qtd, st.contador);
    if (ladrao) { st.contador = Math.max(0, st.contador - tira); st.total = Math.max(0, st.total - tira); return; }
    const g = await carregaModelo('raposa'); if (!g) { st.contador = Math.max(0, st.contador - tira); return; }
    const m = cloneSkinned(g.scene); m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const b = new THREE.Box3().setFromObject(m, true); m.scale.setScalar(.9 / (b.max.y - b.min.y || 1)); m.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(m, true); const y0 = -b2.min.y;
    const mixer = new THREE.AnimationMixer(m); const clip = g.animations.find(a => a.name === 'galopando') || g.animations[0]; mixer.clipAction(clip).play();
    const a = Math.random() * 6.28; m.position.set(st.x + Math.cos(a) * 14, y0, st.z + Math.sin(a) * 14);
    faseGrupo.add(m);
    ladrao = { m, mixer, y0, fase: 'vem', tira, t: 0, saco: [] };
  }
  function aplicaAgrado(ef) { // { tipo:'ajuda'|'atrapalha', qtd }
    if (ef.tipo === 'ajuda') st.aparecer += ef.qtd; else roubo(ef.qtd);
  }
  // ovos de agrado: surgem por mágica, um a um, espalhados perto do Luga, para ele catar
  const MAX_MAGICOS = 260;
  let proxMagico = 0, seqMagico = 0;
  function surgeOvo() {
    let x, z;
    for (let k = 0; k < 25; k++) {
      const a = Math.random() * 6.283, r = rnd(1.2, 7.5);
      x = Math.max(-LIM + .8, Math.min(LIM - .8, st.x + Math.sin(a) * r)); z = Math.max(-LIM + .8, Math.min(LIM - .8, st.z - 1.5 + Math.cos(a) * r * 1.2));
      if (livre(x, z, .5)) break;
    }
    poeOvo(x, z);
    const o = ovos[ovos.length - 1]; o.presente = true; o.surge = 0; o.m.scale.setScalar(.01);
    // brilho em volta
    const b = new THREE.Mesh(geoBrilho, matBrilho.clone()); b.position.set(x, .25, z); b.rotation.x = -Math.PI / 2; faseGrupo.add(b);
    efeitos.push({ tipo: 'brilho', m: b, t: 0 });
    aoEvento({ tipo: 'magico', seq: seqMagico++ });
  }

  // ---------------- caminhão (ou barco) a cada 1000
  function chamaVeiculo() {
    st.evento = 'veiculo';
    const lago = st.fase === 'lago';
    veiculo = { obj: lago ? barco() : caminhao(), t: 0, fase: 'chegando' };
    if (lago) veiculo.obj.position.set(0, .1, LIM + 25); else veiculo.obj.position.set(1.2, 0, LIM + 40);
    veiculo.obj.rotation.y = Math.PI;
    faseGrupo.add(veiculo.obj);
    aoEvento({ tipo: 'veiculo', fase: st.fase });
  }
  async function trocaFase() {
    if (st.pegando) { faseGrupo.remove(st.pegando.m); st.pegando = null; }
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
      while (proxMagico <= 0 && st.aparecer > 0 && ovos.length < MAX_MAGICOS) { surgeOvo(); st.aparecer--; proxMagico += 1 / Math.min(30, 7 + st.aparecer / 6); }
    } else { proxMagico = 0; if (!st.aparecer) seqMagico = 0; }
    for (const o of ovos) if (o.surge !== undefined && o.surge < 1) { o.surge = Math.min(1, o.surge + dt * 4); const k = o.surge; o.m.scale.setScalar(k < .7 ? k / .7 * 1.25 : 1.25 - (k - .7) / .3 * .25); }
    // muitos ovos no chão: o Luga cata mais rápido
    st.pressa = 1 + Math.min(2, Math.max(0, ovos.length - 6) / 20);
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
      if (u.botaEm <= 0) { u.botaEm = rnd(6, 16); if (ovos.length < maxNoChao() && st.evento !== 'veiculo') { poeOvo(gl.position.x - Math.sin(gl.rotation.y) * .3, gl.position.z - Math.cos(gl.rotation.y) * .3); aoEvento({ tipo: 'cocorico' }); } }
    }
    // no lago e sem galinhas: aparecem conchas sozinhas
    if (st.fase === 'lago' && t > proxOvo && ovos.length < maxNoChao()) { proxOvo = t + rnd(1.2, 2.5); poeOvo(); }
    if (st.fase === 'granja' && galinhas.length && t > proxOvo && ovos.length < 6) { proxOvo = t + 2; poeOvo(); }
    for (const b of bichos) b.mixer.update(dt);
    for (const o of ovos) { o.fase += dt; if (st.fase === 'lago') { o.m.position.y = .05 + Math.sin(o.fase * 2) * .04; o.m.rotation.y += dt * .5; } }

    // movimento do Luga
    let mx = 0, mz = 0;
    if (st.pegando) { /* agachado pegando o ovo: fica parado */ } else if (st.evento === 'veiculo') { // vai até a porteira entregar
      mx = 0 - st.x; mz = (LIM - 2.5) - st.z; if (Math.hypot(mx, mz) < .4) { mx = 0; mz = 0; }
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
    const vel = (st.fase === 'lago' ? 2.1 : 2.6) * (1 + (st.pressa - 1) * .45);
    st.andando = len > .01;
    if (st.andando) {
      mx /= len; mz /= len;
      let nx = st.x + mx * vel * dt, nz = st.z + mz * vel * dt;
      nx = Math.max(-LIM + .5, Math.min(LIM - .5, nx)); nz = Math.max(-LIM + .5, Math.min(LIM - .5, nz));
      for (const [cx, cz, cr] of colisores) { const d = Math.hypot(nx - cx, nz - cz); if (d < cr + .45) { const k = (cr + .45) / (d || 1); nx = cx + (nx - cx) * k; nz = cz + (nz - cz) * k; } }
      st.x = nx; st.z = nz;
      const alvo = Math.atan2(mx, mz); let dd = alvo - st.dir; while (dd > Math.PI) dd -= 6.283; while (dd < -Math.PI) dd += 6.283; st.dir += dd * Math.min(1, dt * 10);
    }
    if (st.vy || st.y > 0) { st.vy -= 12 * dt; st.y = Math.max(0, st.y + st.vy * dt); if (st.y === 0) st.vy = 0; }

    // pega ovo
    for (let i = ovos.length - 1; i >= 0; i--) {
      const o = ovos[i];
      if (Math.hypot(o.m.position.x - st.x, o.m.position.z - st.z) < .75 && st.y < .6) {
        if (st.fase === 'granja' && maoDir) {
          // na granja ele se agacha, pega com a mão e põe na cesta (um ovo por vez)
          if (st.pegando || st.evento === 'veiculo') continue;
          ovos.splice(i, 1); st.pegando = { m: o.m, t: 0, de: o.m.position.clone() };
          // vira para o ovo
          st.dir = Math.atan2(o.m.position.x - st.x, o.m.position.z - st.z);
          continue;
        }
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
        e.t += dt * 3; const k = Math.min(1, e.t);
        e.m.position.lerpVectors(e.de, cestaW, k); e.m.position.y += Math.sin(k * Math.PI) * .8; e.m.scale.setScalar(1 - k * .5);
        if (k >= 1) { faseGrupo.remove(e.m); efeitos.splice(i, 1); }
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
      const L = ladrao; L.mixer.update(dt); L.t += dt;
      const alvoL = L.fase === 'vem' ? v.set(st.x + .9, 0, st.z + .9) : v.set(st.x + Math.cos(L.ang) * 40, 0, st.z + Math.sin(L.ang) * 40);
      const dx = alvoL.x - L.m.position.x, dz = alvoL.z - L.m.position.z, d = Math.hypot(dx, dz);
      L.m.position.x += dx / (d || 1) * dt * 7; L.m.position.z += dz / (d || 1) * dt * 7; L.m.rotation.y = Math.atan2(dx, dz);
      if (L.fase === 'vem' && d < .6) {
        L.fase = 'foge'; L.ang = Math.random() * 6.28;
        st.contador = Math.max(0, st.contador - L.tira); st.total = Math.max(0, st.total - L.tira);
        aoEvento({ tipo: 'roubado', qtd: L.tira });
        for (let k = 0; k < Math.min(10, L.tira); k++) { const m = st.fase === 'lago' ? concha() : new THREE.Mesh(geoOvo, matOvo[0]); m.position.copy(cestaW); faseGrupo.add(m); efeitos.push({ tipo: 'rouba', m, t: -k * .08, de: cestaW.clone() }); }
      }
      if (L.fase === 'foge' && L.t > 6) { faseGrupo.remove(L.m); ladrao = null; }
    }

    // veículo chegando, carregando e indo embora
    if (veiculo) {
      const V = veiculo; V.t += dt;
      const lago = st.fase === 'lago';
      const parada = lago ? LIM - 2 : LIM + 3;
      if (V.fase === 'chegando') { V.obj.position.z -= dt * 7; if (V.obj.position.z <= parada) { V.obj.position.z = parada; V.fase = 'carregando'; V.t = 0; aoEvento({ tipo: 'carregando' }); } }
      else if (V.fase === 'carregando') { if (V.t > 6) { V.fase = 'indo'; V.obj.rotation.y = 0; } }
      else if (V.fase === 'indo') { V.obj.position.z += dt * 9; if (V.obj.position.z > LIM + 45) { faseGrupo.remove(V.obj); veiculo = null; trocaFase(); } }
      if (lago) V.obj.position.y = .1 + Math.sin(t * 2) * .06;
    }
    // reposição de ovos no chão
    while (ovos.length < 4 && st.evento !== 'veiculo') poeOvo();
    atualizaCesta();
  }
  function ganha(n, doCeu) {
    if (st.evento === 'veiculo') return;
    st.contador += n; st.total += n;
    if (!doCeu) aoEvento({ tipo: 'ovo' });
    for (const m of [100, 250, 500, 750]) if (st.contador >= m && !st.marcos.has(m)) { st.marcos.add(m); aoEvento({ tipo: 'marco', valor: m, fase: st.fase }); }
    if (st.contador >= st.meta && !st.evento) { st.contador = st.meta; chamaVeiculo(); }
  }

  // avançar de fase (teste): completa a meta e chama o caminhão/barco
  function completa() { if (st.evento) return; st.contador = st.meta - 1; ganha(1); }
  return { completa, trocaFase, PEGA, get veiculo() { return veiculo; }, st, montaGranja, montaLago, atualiza, ligaLuga, tecla, ligaPiloto, desligaPiloto, aplicaAgrado, LIM, ALT_LUGA, raiz };
}

// clone de personagem com esqueleto (sem precisar importar o SkeletonUtils aqui)
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
