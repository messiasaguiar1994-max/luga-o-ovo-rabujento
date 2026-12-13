// Cidade bonita e arborizada, feita em pedaços (trechos de rua) que vão sendo criados na frente do Luga
// e apagados atrás dele: a rua nunca acaba. Tudo com cores nos vértices e geometrias mescladas (leve no celular).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TRECHO = 24;         // comprimento de cada trecho de rua (em z)
export const CALCADA_X = 4.55;     // onde o Luga anda (calçada da direita da tela)

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: 0, flatShading: true, side: THREE.DoubleSide });
const matVidro = new THREE.MeshStandardMaterial({ color: 0x9fc6e0, roughness: .15, metalness: .3, emissive: 0x1d3446, emissiveIntensity: .35 });

// gerador de números "aleatórios" que sempre dá o mesmo resultado para o mesmo trecho
function rng(seed) { let s = (seed * 9301 + 49297) % 233280 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const cor = new THREE.Color();
function pinta(g, hex, varia = 0, r = Math.random) {
  cor.set(hex); if (varia) cor.offsetHSL(0, 0, (r() - .5) * varia);
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = cor.r; c[i * 3 + 1] = cor.g; c[i * 3 + 2] = cor.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (g.index) return g.toNonIndexed(); return g;
}
function limpa(g) { // deixa só posição, normal e cor (para mesclar)
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
function caixa(L, w, h, d, x, y, z, hex, varia = 0, r, rotY = 0) {
  let g = new THREE.BoxGeometry(w, h, d); g = pinta(g, hex, varia, r);
  if (rotY) g.rotateY(rotY); g.translate(x, y, z); L.push(limpa(g));
}
function forma(L, g, x, y, z, hex, varia = 0, r, s = 1) {
  g = pinta(g, hex, varia, r); if (s !== 1) g.scale(s, s, s); g.translate(x, y, z); L.push(limpa(g));
}
// telhado de duas águas (prisma), cumeeira ao longo de z
function telhado(L, w, d, h, x, y, z, hex, r) {
  const hw = w / 2, hd = d / 2;
  const v = [
    -hw, 0, -hd, hw, 0, -hd, 0, h, -hd, // frente
    hw, 0, hd, -hw, 0, hd, 0, h, hd,    // trás
    -hw, 0, hd, -hw, 0, -hd, 0, h, -hd, -hw, 0, hd, 0, h, -hd, 0, h, hd, // lado esq
    hw, 0, -hd, hw, 0, hd, 0, h, hd, hw, 0, -hd, 0, h, hd, 0, h, -hd,    // lado dir
  ];
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  g = pinta(g, hex, .06, r); g.translate(x, y, z); L.push(limpa(g));
}

const PAREDES = ['#f6d8a8', '#f3b9a3', '#bfe0d2', '#cfd9f2', '#f7e7b5', '#e8c7e6', '#fbe2c4', '#d4ecb8', '#ffffff', '#f2c4c4'];
const TELHAS = ['#b5523b', '#a4442f', '#8b5a3c', '#5b6c8f', '#7a8c5a', '#c46a4a'];
const FLORES = ['#ff5d8f', '#ffd23f', '#ff8c42', '#c77dff', '#ffffff', '#ff4f4f', '#6ec6ff', '#ffb3c6'];
const PORTAS = ['#7b4a2e', '#2f6d8a', '#a8433a', '#3d7a4f', '#6b4c8a'];

function flor(L, x, y, z, r, base = 0) {
  caixa(L, .03, y, .03, x, base + y / 2, z, '#3f8f3a');
  forma(L, new THREE.IcosahedronGeometry(.075, 0), x, base + y + .03, z, FLORES[Math.floor(r() * FLORES.length)], .1, r);
}
function canteiro(L, x0, x1, z0, z1, n, r, alt = .22) {
  caixa(L, Math.abs(x1 - x0), .06, Math.abs(z1 - z0), (x0 + x1) / 2, .03, (z0 + z1) / 2, '#5a3a25', 0, r);
  for (let i = 0; i < n; i++) flor(L, x0 + (x1 - x0) * r(), alt * (.7 + r() * .6), z0 + (z1 - z0) * r(), r);
}
function arbusto(L, x, z, s, r) { forma(L, new THREE.IcosahedronGeometry(.45, 0), x, .38 * s, z, '#4f9a45', .15, r, s); }
function arvore(L, x, z, r) {
  const h = 2.2 + r() * 1.2;
  caixa(L, .22, h, .22, x, h / 2, z, '#7a5235', .1, r);
  const tipo = r();
  const verde = ['#3f8f3a', '#4fa64a', '#2f7d3a', '#6bb04f'][Math.floor(r() * 4)];
  if (tipo < .75) {
    for (let k = 0; k < 4; k++) forma(L, new THREE.IcosahedronGeometry(1, 0), x + (r() - .5) * 1.2, h + .3 + r() * .9, z + (r() - .5) * 1.2, verde, .12, r, .85 + r() * .5);
  } else { // ipê florido (rosa ou amarelo)
    const c = r() < .5 ? '#ff7fb5' : '#ffd23f';
    for (let k = 0; k < 4; k++) forma(L, new THREE.IcosahedronGeometry(1, 0), x + (r() - .5) * 1.2, h + .3 + r() * .9, z + (r() - .5) * 1.2, c, .1, r, .8 + r() * .5);
  }
  // canteiro redondo com flores em volta do tronco
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + r(); flor(L, x + Math.cos(a) * .42, .18, z + Math.sin(a) * .42, r); }
}
function poste(L, x, z, lado, r) {
  caixa(L, .1, 3.6, .1, x, 1.8, z, '#2f3a40');
  caixa(L, .7, .08, .08, x - .3 * lado, 3.55, z, '#2f3a40');
  forma(L, new THREE.SphereGeometry(.16, 8, 6), x - .62 * lado, 3.45, z, '#fff6cf', 0, r);
}
function cerca(L, x, z0, z1, r) {
  const n = Math.floor(Math.abs(z1 - z0) / .3);
  for (let i = 0; i <= n; i++) caixa(L, .05, .55, .08, x, .28, z0 + (z1 - z0) * i / n, '#ffffff');
  caixa(L, .04, .06, Math.abs(z1 - z0), x, .42, (z0 + z1) / 2, '#ffffff'); caixa(L, .04, .06, Math.abs(z1 - z0), x, .18, (z0 + z1) / 2, '#ffffff');
}
// casa voltada para a rua; lado = +1 (direita, x positivo) ou -1 (esquerda)
function casa(L, V, lado, zc, larg, r) {
  const fundo = 7, x0 = 10.5 * lado, xc = x0 + lado * fundo / 2; // x0 = fachada
  const andares = r() < .45 ? 2 : 1, h = andares * 2.9;
  const parede = PAREDES[Math.floor(r() * PAREDES.length)];
  caixa(L, fundo, h, larg, xc, h / 2, zc, parede, .04, r);
  caixa(L, fundo + .1, .25, larg + .1, xc, .12, zc, '#9c8f80');                      // rodapé
  telhado(L, fundo + .8, larg + .8, 1.6 + r() * .6, xc, h, zc, TELHAS[Math.floor(r() * TELHAS.length)], r); // cumeeira paralela à rua
  if (r() < .5) caixa(L, .6, 1.4, .6, xc + lado * 1.2, h + 1.2, zc + larg * .25, '#8a6a5a', .1, r); // chaminé
  // porta e varandinha
  const zp = zc + (r() - .5) * (larg * .4);
  const fx = x0 - lado * .02;
  caixa(L, .08, 2.1, 1.0, fx, 1.05, zp, PORTAS[Math.floor(r() * PORTAS.length)], .05, r);
  caixa(L, .1, .1, .12, fx - lado * .06, 1.05, zp + .32, '#e8c04a');
  caixa(L, 1.4, .12, 2.0, x0 - lado * .7, 2.5, zp, '#ffffff');                       // telhadinho da porta
  caixa(L, .08, 2.45, .08, x0 - lado * 1.35, 1.25, zp - .9, '#ffffff'); caixa(L, .08, 2.45, .08, x0 - lado * 1.35, 1.25, zp + .9, '#ffffff');
  caixa(L, 1.6, .15, 2.2, x0 - lado * .8, .07, zp, '#c9b8a3');                       // degrau
  // janelas (vidro separado) com moldura e floreira
  const jan = (y, z) => {
    caixa(V, .04, 1.0, .9, fx - lado * .01, y, z, '#9fc6e0');
    caixa(L, .1, 1.16, .08, fx - lado * .03, y, z - .49, '#ffffff'); caixa(L, .1, 1.16, .08, fx - lado * .03, y, z + .49, '#ffffff');
    caixa(L, .1, .08, 1.06, fx - lado * .03, y + .54, z, '#ffffff'); caixa(L, .1, .08, 1.06, fx - lado * .03, y, z, '#ffffff');
    caixa(L, .1, .08, .9, fx - lado * .03, y, z, '#ffffff');
    if (r() < .75) { caixa(L, .3, .2, 1.0, fx - lado * .17, y - .62, z, '#8b5a3c'); for (let k = 0; k < 6; k++) flor(L, fx - lado * (.1 + r() * .14), .14, z - .4 + k * .16, r, y - .52); }
    if (r() < .5) { caixa(L, .06, 1.1, .32, fx - lado * .04, y, z - .66, PORTAS[Math.floor(r() * PORTAS.length)], .05, r); caixa(L, .06, 1.1, .32, fx - lado * .04, y, z + .66, PORTAS[Math.floor(r() * PORTAS.length)], .05, r); }
  };
  for (const s of [-1, 1]) { const zj = zc + s * larg * .3; if (Math.abs(zj - zp) > 1.3) jan(1.5, zj); }
  if (andares === 2) for (const s of [-1, 0, 1]) jan(4.3, zc + s * larg * .3);
  // quintal: grama, cerca branca, caminho até a porta, flores e arbustos
  caixa(L, 4.0, .06, larg + 1.6, 8.5 * lado, .03, zc, '#7cc35b', .05, r);
  cerca(L, 6.5 * lado, zc - larg / 2 - .8, zp - .7, r); cerca(L, 6.5 * lado, zp + .7, zc + larg / 2 + .8, r);
  caixa(L, 4.3, .07, 1.1, 8.3 * lado, .04, zp, '#d9c7a8');
  canteiro(L, 6.8 * lado, 7.7 * lado, zc - larg / 2, zp - .8, 22, r);
  canteiro(L, 6.8 * lado, 7.7 * lado, zp + .8, zc + larg / 2, 22, r);
  for (let k = 0; k < 3; k++) arbusto(L, (9.6 + r() * .5) * lado, zc + (r() - .5) * larg, .7 + r() * .4, r);
}

// monta um trecho de rua (z de zi*TRECHO até zi*TRECHO+TRECHO)
export function montaTrecho(zi) {
  const r = rng(zi * 7 + 1984);
  const z0 = zi * TRECHO, zc = z0 + TRECHO / 2;
  const L = [], V = [];
  caixa(L, 7, .02, TRECHO, 0, 0, zc, '#4a4d52');                                      // asfalto
  for (let k = 0; k < TRECHO / 4; k++) caixa(L, .14, .03, 1.8, 0, .012, z0 + k * 4 + 1, '#f5f0d0'); // faixa do meio
  for (const s of [-1, 1]) {
    caixa(L, .2, .18, TRECHO, 3.6 * s, .09, zc, '#c8c3b8');                           // meio-fio
    caixa(L, 2.4, .14, TRECHO, 4.9 * s, .07, zc, '#e4dccd');                          // calçada
    for (let k = 0; k < TRECHO / 1.2; k++) caixa(L, 2.4, .005, .04, 4.9 * s, .142, z0 + k * 1.2, '#cfc6b5'); // juntas do piso
    for (let k = 0; k < 3; k++) arvore(L, 5.85 * s, z0 + 4 + k * 8 + (r() - .5), r);
    poste(L, 5.9 * s, z0 + .5, -s, r);
    let z = z0 + .4;
    while (z < z0 + TRECHO - 4) { const larg = 7 + r() * 2.5; if (z + larg > z0 + TRECHO - .4) break; casa(L, V, s, z + larg / 2, larg, r); z += larg + .8 + r() * .8; }
    caixa(L, 22, .05, TRECHO, 17.1 * s, .02, zc, '#7cc35b', .04, r);                   // grama dos quintais até o fundo
    for (let k = 0; k < 4; k++) arvore(L, (19 + r() * 6) * s, z0 + r() * TRECHO, r);  // árvores no fundo
  }
  const grupo = new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(L, false), mat); m.receiveShadow = true; grupo.add(m);
  if (V.length) grupo.add(new THREE.Mesh(mergeGeometries(V, false), matVidro));
  return grupo;
}

// céu com degradê, sol e nuvens
export function montaCeu(scene) {
  const g = new THREE.SphereGeometry(400, 24, 12);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color('#6fb7ff') }, b: { value: new THREE.Color('#e9f6ff') } },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 p; void main(){ float t = clamp(p.y*1.6,0.,1.); gl_FragColor = vec4(mix(b,a,t),1.); }' });
  const ceu = new THREE.Mesh(g, m); scene.add(ceu);
  const nuvens = new THREE.Group();
  const nm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, emissive: 0xffffff, emissiveIntensity: .25 });
  const r = rng(77);
  for (let k = 0; k < 9; k++) {
    const n = new THREE.Group();
    for (let j = 0; j < 4; j++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + r() * 2, 1), nm); b.position.set(j * 3.2, r() * 1.5, r() * 2); b.scale.y = .6; n.add(b); }
    n.position.set((r() - .5) * 160, 38 + r() * 18, (r() - .2) * 200); nuvens.add(n);
  }
  scene.add(nuvens);
  return { ceu, nuvens };
}

// passarinhos voando em bando (corpo + duas asas batendo)
export function montaPassaros(scene) {
  const corpoG = new THREE.ConeGeometry(.09, .4, 5); corpoG.rotateX(Math.PI / 2);
  const asaG = new THREE.BufferGeometry(); asaG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.1, .45, 0, 0, 0, 0, .12], 3)); asaG.computeVertexNormals();
  const cores = [0x2e3a59, 0xd9483b, 0xf2b134, 0x3b7dd8];
  const lista = [];
  for (let k = 0; k < 14; k++) {
    const mt = new THREE.MeshStandardMaterial({ color: cores[k % cores.length], side: THREE.DoubleSide, flatShading: true });
    const p = new THREE.Group(); p.add(new THREE.Mesh(corpoG, mt));
    const aE = new THREE.Mesh(asaG, mt), aD = new THREE.Mesh(asaG, mt); aD.scale.x = -1; p.add(aE, aD);
    p.userData = { aE, aD, fase: Math.random() * 6, raio: 4 + Math.random() * 9, alt: 3.2 + Math.random() * 5, vel: .3 + Math.random() * .25, cx: 4 + (Math.random() - .5) * 10, dz: -(7 + Math.random() * 24) }; p.scale.setScalar(1.3);
    scene.add(p); lista.push(p);
  }
  return {
    atualiza(t, zRef) {
      for (const p of lista) {
        const u = p.userData, a = t * u.vel + u.fase;
        p.position.set(u.cx + Math.cos(a) * u.raio, u.alt + Math.sin(a * 2.3) * .8, zRef + u.dz + Math.sin(a) * u.raio);
        p.rotation.y = -a; // vira na direção do voo
        const bate = Math.sin(t * 14 + u.fase) * .9; u.aE.rotation.z = bate; u.aD.rotation.z = -bate;
      }
    },
  };
}

// carrinhos passando pela rua (dois sentidos)
const CORES_CARRO = ['#d93b3b', '#2f6fd6', '#f2c230', '#3fae6a', '#ffffff', '#ff8a3d', '#8a5cd6', '#25b6c9'];
function carro(r) {
  const L = [], V = [];
  const c = CORES_CARRO[Math.floor(r() * CORES_CARRO.length)];
  const comp = 3.6 + r() * .8, larg = 1.7;
  caixa(L, larg, .55, comp, 0, .55, 0, c, .04, r);                    // corpo
  caixa(L, larg - .12, .5, comp * .5, 0, 1.05, -comp * .05, c, .04, r); // cabine
  caixa(V, larg - .08, .38, comp * .48 + .04, 0, 1.06, -comp * .05, '#9fc6e0'); // vidros
  caixa(L, larg + .02, .14, .12, 0, .45, comp / 2, '#d9d9d9');          // para-choques
  caixa(L, larg + .02, .14, .12, 0, .45, -comp / 2, '#d9d9d9');
  for (const sx of [-1, 1]) {
    caixa(L, .2, .12, .05, sx * .55, .62, comp / 2 + .03, '#fff6c8');   // faróis
    caixa(L, .2, .1, .05, sx * .55, .62, -comp / 2 - .03, '#d62828');   // lanternas
    for (const sz of [-1, 1]) { let g = new THREE.CylinderGeometry(.33, .33, .26, 12); g.rotateZ(Math.PI / 2); forma(L, g, sx * (larg / 2 - .05), .33, sz * comp * .32, '#222222', 0, r); }
  }
  const grupo = new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(L, false), mat); m.castShadow = true; grupo.add(m);
  grupo.add(new THREE.Mesh(mergeGeometries(V, false), matVidro));
  return grupo;
}
export function montaCarros(scene) {
  const r = rng(4242), lista = [];
  for (let k = 0; k < 5; k++) {
    const g = carro(r); scene.add(g);
    const dir = k % 2 ? 1 : -1;
    lista.push({ g, dir, x: dir > 0 ? 1.75 : -1.75, z: (dir > 0 ? -30 : 70) + k * 25, vel: 6 + r() * 4 });
  }
  return {
    atualiza(dt, zRef) {
      for (const c of lista) {
        c.z += c.dir * c.vel * dt;
        if (c.dir > 0 && c.z > zRef + 90) { c.z = zRef - 40 - Math.random() * 40; c.vel = 6 + Math.random() * 4; }
        if (c.dir < 0 && c.z < zRef - 40) { c.z = zRef + 90 + Math.random() * 40; c.vel = 6 + Math.random() * 4; }
        c.g.position.set(c.x, .02, c.z); c.g.rotation.y = c.dir > 0 ? 0 : Math.PI;
      }
    },
  };
}
