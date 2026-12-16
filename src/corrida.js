// Modo jogo: "Luga atrás do dinheiro". O Luga corre pela rua na direção da câmera, troca de faixa,
// pula, pega moedas e desvia de buracos, poças, cachorros... com o cobrador de boleto atrás dele.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FAIXAS = [-2.1, 0, 2.1];
const ALTO = 'alto', BAIXO = 'baixo'; // alto: precisa desviar · baixo: dá para pular

// ---------- peças feitas com formas simples (leve no celular)
const M = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, flatShading: true, ...extra });
function malha(partes) { // [[geometria, cor, x, y, z, rx?, ry?, rz?]]
  const g = new THREE.Group();
  for (const [geo, cor, x, y, z, rx = 0, ry = 0, rz = 0] of partes) { const m = new THREE.Mesh(geo, M(cor)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); }
  return g;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (r1, r2, h, s = 12) => new THREE.CylinderGeometry(r1, r2, h, s);
const TIPOS = {
  buraco: { tipo: BAIXO, faz: () => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CircleGeometry(.75, 20), M('#1c1a18')); m.rotation.x = -Math.PI / 2; m.position.y = .03; m.scale.set(1.2, .8, 1); g.add(m); const b = new THREE.Mesh(new THREE.RingGeometry(.75, .9, 20), M('#6b6257')); b.rotation.x = -Math.PI / 2; b.position.y = .035; b.scale.set(1.2, .8, 1); g.add(b); return g; } },
  poca: { tipo: BAIXO, faz: () => { const m = new THREE.Mesh(new THREE.CircleGeometry(.85, 20), M('#5aa9e6', { roughness: .1, metalness: .2, emissive: '#1d4f7a', emissiveIntensity: .3 })); m.rotation.x = -Math.PI / 2; m.position.y = .03; m.scale.set(1.1, .7, 1); const g = new THREE.Group(); g.add(m); return g; } },
  cone: { tipo: BAIXO, faz: () => malha([[C(.04, .26, .6), '#ff7a1a', 0, .32, 0], [C(.17, .2, .1), '#ffffff', 0, .3, 0], [B(.6, .05, .6), '#ff7a1a', 0, .025, 0]]) },
  tabua: { tipo: BAIXO, faz: () => malha([[B(1.5, .12, .25), '#a0703d', 0, .45, 0], [B(.08, .45, .08), '#6b4a2a', -.6, .22, 0], [B(.08, .45, .08), '#6b4a2a', .6, .22, 0], [B(1.5, .04, .26), '#f2c230', 0, .49, 0]]) },
  lixeira: { tipo: ALTO, faz: () => malha([[C(.38, .32, 1.0), '#3f8f3a', 0, .5, 0], [C(.42, .42, .1), '#2f6d2a', 0, 1.05, 0]]) },
  cachorro: { tipo: ALTO, faz: () => malha([[B(.45, .4, .9), '#c58b4a', 0, .55, 0], [B(.35, .35, .38), '#c58b4a', 0, .85, .52], [B(.12, .2, .1), '#7a4f2a', -.12, 1.05, .45], [B(.12, .2, .1), '#7a4f2a', .12, 1.05, .45], [B(.12, .1, .14), '#1b1b1b', 0, .85, .74], [B(.1, .35, .1), '#c58b4a', -.15, .18, .3], [B(.1, .35, .1), '#c58b4a', .15, .18, .3], [B(.1, .35, .1), '#c58b4a', -.15, .18, -.3], [B(.1, .35, .1), '#c58b4a', .15, .18, -.3], [B(.08, .08, .35), '#c58b4a', 0, .75, -.55, .6]]) },
  carrinho: { tipo: ALTO, faz: () => malha([[B(.9, .45, 1.2), '#9aa3ad', 0, .75, 0], [C(.25, .25, .12), '#222222', 0, .25, .5, 0, 0, Math.PI / 2], [B(.06, .06, .8), '#6b4a2a', -.35, .7, -.9], [B(.06, .06, .8), '#6b4a2a', .35, .7, -.9], [B(.7, .3, .5), '#7a5235', 0, 1.05, 0]]) },
  placa: { tipo: ALTO, faz: () => malha([[B(1.3, .8, .08), '#f2c230', 0, 1.2, 0], [B(1.1, .12, .09), '#1b1b1b', 0, 1.35, 0], [B(1.1, .12, .09), '#1b1b1b', 0, 1.05, 0], [B(.08, .9, .08), '#55595e', -.5, .45, 0], [B(.08, .9, .08), '#55595e', .5, .45, 0]]) },
};
const NOMES = Object.keys(TIPOS);

// moeda (dourada) e nota de dinheiro (verde, vale 5)
const geoMoeda = C(.28, .28, .07, 18); geoMoeda.rotateX(Math.PI / 2);
const matMoeda = M('#ffc928', { metalness: .6, roughness: .3, emissive: '#7a5200', emissiveIntensity: .35 });
const geoNota = B(.6, .32, .03);
const matNota = M('#5cc46a', { emissive: '#1f5a2a', emissiveIntensity: .3 });

export function criarCorrida(scene) {
  const obst = [], moedas = [];
  let proxZ = 0;
  const estado = { fase: 'esperando', faixa: 1, x: 0, y: 0, vy: 0, z: 0, vel: 0, moedas: 0, recorde: 0, tempo: 0, caiuEm: 0, marcos: new Set(), eventos: [] };

  function limpa() { for (const o of obst) scene.remove(o.obj); obst.length = 0; for (const m of moedas) scene.remove(m.obj); moedas.length = 0; }
  function poeObstaculo(z, faixa, nome) {
    const t = TIPOS[nome], obj = t.faz(); obj.position.set(FAIXAS[faixa], 0, z);
    if (nome === 'cachorro' || nome === 'carrinho') obj.rotation.y = Math.random() < .5 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(obj); obst.push({ obj, z, faixa, tipo: t.tipo, nome });
  }
  function poeMoedas(z, faixa, n, arco = false) {
    for (let k = 0; k < n; k++) {
      const nota = !arco && Math.random() < .08;
      const obj = new THREE.Mesh(nota ? geoNota : geoMoeda, nota ? matNota : matMoeda);
      const zz = z + k * 1.6, yy = arco ? .7 + Math.sin(k / (n - 1) * Math.PI) * 1.3 : .7;
      obj.position.set(FAIXAS[faixa], yy, zz); scene.add(obj);
      moedas.push({ obj, z: zz, faixa, y: yy, valor: nota ? 5 : 1 });
    }
  }
  // cria o trecho à frente: fileiras de obstáculos sempre com pelo menos uma faixa livre
  function gera(ateZ) {
    while (proxZ < ateZ) {
      const z = proxZ, dif = Math.min(1, estado.tempo / 90);
      const livre = Math.floor(Math.random() * 3);
      const ocupa = [0, 1, 2].filter(f => f !== livre && Math.random() < .35 + dif * .3);
      for (const f of ocupa) {
        const nome = NOMES[Math.floor(Math.random() * NOMES.length)];
        poeObstaculo(z, f, nome);
        if (TIPOS[nome].tipo === BAIXO && Math.random() < .5) poeMoedas(z - 3.2, f, 5, true); // moedas em arco por cima do que dá para pular
      }
      if (Math.random() < .8) poeMoedas(z + 2.5, livre, 4 + Math.floor(Math.random() * 3));
      proxZ += 9 - dif * 2.5 + Math.random() * 3;
    }
  }

  function comecar(zLuga) {
    limpa();
    Object.assign(estado, { fase: 'correndo', faixa: 1, x: 0, y: 0, vy: 0, z: zLuga, vel: 4.2, moedas: 0, tempo: 0, marcos: new Set() });
    proxZ = zLuga + 22;
    estado.eventos.push({ tipo: 'comecou' });
  }
  function comando(acao, zLuga) {
    if (estado.fase !== 'correndo') { if (estado.fase === 'esperando' || (estado.fase === 'caiu' && performance.now() - estado.caiuEm > 2500)) comecar(zLuga); return; }
    if (acao === 'esq') estado.faixa = Math.max(0, estado.faixa - 1); // câmera olha para -z: esquerda da tela = -x
    if (acao === 'dir') estado.faixa = Math.min(2, estado.faixa + 1);
    if (acao === 'pular' && estado.y <= .001) estado.vy = 6.2;
  }

  function atualiza(dt, t) {
    for (const m of moedas) m.obj.rotation.y = t * 3 + m.z;
    if (estado.fase !== 'correndo') return;
    estado.tempo += dt;
    estado.vel = Math.min(6.8, 4.2 + estado.tempo * .03);
    estado.z += estado.vel * dt;
    estado.x += (FAIXAS[estado.faixa] - estado.x) * Math.min(1, dt * 12);
    if (estado.vy || estado.y > 0) { estado.vy -= 16 * dt; estado.y = Math.max(0, estado.y + estado.vy * dt); if (estado.y === 0) estado.vy = 0; }
    gera(estado.z + 45);
    // moedas pegas
    for (let i = moedas.length - 1; i >= 0; i--) {
      const m = moedas[i];
      if (m.z < estado.z - 6) { scene.remove(m.obj); moedas.splice(i, 1); continue; }
      if (Math.abs(m.z - estado.z) < .6 && Math.abs(m.obj.position.x - estado.x) < .8 && Math.abs(m.y - (estado.y + .8)) < 1.0) {
        scene.remove(m.obj); moedas.splice(i, 1); estado.moedas += m.valor; estado.eventos.push({ tipo: 'moeda', valor: m.valor });
        for (const marco of [50, 100, 200, 300, 500, 1000]) if (estado.moedas >= marco && !estado.marcos.has(marco)) { estado.marcos.add(marco); estado.eventos.push({ tipo: 'marco', valor: marco }); }
      }
    }
    // batidas
    for (let i = obst.length - 1; i >= 0; i--) {
      const o = obst[i];
      if (o.z < estado.z - 6) { scene.remove(o.obj); obst.splice(i, 1); continue; }
      if (Math.abs(o.z - estado.z) < .55 && Math.abs(FAIXAS[o.faixa] - estado.x) < .9) {
        const passouPorCima = o.tipo === BAIXO && estado.y > .35;
        if (!passouPorCima) {
          estado.fase = 'caiu'; estado.caiuEm = performance.now();
          const novo = estado.moedas > estado.recorde; if (novo) estado.recorde = estado.moedas;
          estado.eventos.push({ tipo: 'bateu', nome: o.nome, moedas: estado.moedas, recorde: novo });
          return;
        }
      }
    }
  }
  return { estado, comando, atualiza, limpa };
}
