// Luga, o ovo rabugento: anda resmungando por uma cidade arborizada e responde o chat da live.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { montaTrecho, montaCeu, montaPassaros, montaCarros, TRECHO, CALCADA_X } from './cidade.js';
import { criarCorrida, FAIXAS } from './corrida.js';
import { criarFazenda, META, PEGA } from './fazenda.js';
import { preparaRetarget, converteClipe } from './retarget.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ---------------- configuração (link > o que ficou salvo)
const qs = new URLSearchParams(location.search);
let salvo = {}; try { salvo = JSON.parse(localStorage.getItem('luga') || '{}'); } catch { }
const CFG = { usuario: (qs.get('user') || salvo.usuario || '').replace(/^@/, ''), voz: qs.get('voz') || salvo.voz || '', auto: qs.get('auto') === '1' };
const GANHO = Math.max(.2, Math.min(5, parseFloat(qs.get('volume') || '2.2')));
const MODO = qs.get('modo') || 'ovos'; // ovos (granja + lago, padrão) · corrida · passeio
const JOGO = MODO === 'corrida';
const OVOS = MODO === 'ovos';

// ---------------- tela vertical 9:16
const palco = document.getElementById('palco');
let SW = 0, SH = 0;
function medePalco() {
  SH = innerHeight; SW = Math.round(SH * 9 / 16);
  if (SW > innerWidth) { SW = innerWidth; SH = Math.round(SW * 16 / 9); }
  palco.style.width = SW + 'px'; palco.style.height = SH + 'px'; palco.style.setProperty('--u', (SW / 100) + 'px');
}
medePalco();
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// &hd=1: desenha com mais pixels que a tela e reduz (bordas mais lisas na live); pesa mais na placa de vídeo
const HD = qs.get('hd') === '1';
renderer.setPixelRatio(HD ? Math.min(2.5, Math.max(devicePixelRatio, 1) * 2) : Math.min(devicePixelRatio, 1.5));
renderer.setSize(SW, SH);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('cena').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdff0ff, 45, 120);
const camera = new THREE.PerspectiveCamera(50, 9 / 16, .1, 500);
addEventListener('resize', () => { medePalco(); renderer.setSize(SW, SH); bw = 0; pw = 0; });

scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6c8a4f, 1.6));
const sol = new THREE.DirectionalLight(0xfff1d6, 2.4);
sol.castShadow = true; sol.shadow.mapSize.set(HD ? 2048 : 1024, HD ? 2048 : 1024);
Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 }); sol.shadow.bias = -.0005;
scene.add(sol, sol.target);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .35; pm.dispose(); }
const ceu = montaCeu(scene);
const passaros = montaPassaros(scene);
const carros = (JOGO || OVOS) ? { atualiza() { } } : montaCarros(scene); // no jogo a rua é a pista
const corrida = criarCorrida(scene);

// ---------------- rua infinita: trechos na frente são criados, os de trás são apagados
const trechos = new Map();
function atualizaRua(z) {
  if (OVOS) return;
  const atual = Math.floor(z / TRECHO);
  for (let i = atual - 2; i <= atual + 5; i++) if (!trechos.has(i)) { const g = montaTrecho(i); trechos.set(i, g); scene.add(g); }
  for (const [i, g] of trechos) if (i < atual - 2 || i > atual + 6) { scene.remove(g); g.traverse(o => o.geometry && o.geometry.dispose()); trechos.delete(i); }
}

// ---------------- o Luga
const ESCALA = 1.9;
const luga = { obj: null, mixer: null, acoes: {}, atual: null, z: 0, modo: 'andar', ate: 0, falando: false, prox: 20 };
function toca(nome, fade = .35) {
  const a = luga.acoes[nome]; if (!a || a === luga.atual) return;
  a.reset(); a.setEffectiveWeight(1); a.fadeIn(fade); a.play();
  if (luga.atual) luga.atual.fadeOut(fade);
  luga.atual = a;
}
const carregador = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// apelidos: os nomes antigos das animações apontam para as do pacote do Mixamo
const APELIDO = { andar: 'andando', falar: 'conversando', bravo: 'gesto_bravo', feliz: 'comemorando', dancar: 'danca_da_galinha', parado: 'parado' };
if (OVOS) (async () => {
  try {
    const [g, ga] = await Promise.all([carregador.loadAsync('models/luga_mx.glb'), carregador.loadAsync('models/luga_anims.glb')]);
    const m = g.scene; const b = new THREE.Box3().setFromObject(m); m.scale.setScalar(fazenda.ALT_LUGA / (b.max.y - b.min.y)); m.updateMatrixWorld(true);
    const rt = preparaRetarget(m);
    luga.obj = new THREE.Group(); luga.pivo = new THREE.Group(); luga.obj.add(luga.pivo); luga.pivo.add(m); m.position.y = -new THREE.Box3().setFromObject(m).min.y; luga.y0 = m.position.y; luga.modelo = m;
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    scene.add(luga.obj);
    luga.mixer = new THREE.AnimationMixer(m);
    for (const c of ga.animations) {
      const a = luga.mixer.clipAction(converteClipe(c, rt));
      if (['comemorando', 'gesto_bravo', 'reacao_pequena_de_frente', 'pulo'].includes(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      luga.acoes[c.name] = a;
    }
    for (const [ap, nome] of Object.entries(APELIDO)) if (!luga.acoes[ap]) luga.acoes[ap] = luga.acoes[nome];
    fazenda.ligaLuga(luga);
    toca('parado', 0);
    document.getElementById('carregando').style.display = 'none';
  } catch (e) { document.getElementById('carregando').textContent = 'Não consegui carregar o Luga.'; relata('modelo: ' + e.message); }
})();
if (!OVOS) new GLTFLoader().load('models/luga.glb', (g) => {
  luga.obj = g.scene; luga.obj.scale.setScalar(ESCALA);
  luga.obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  scene.add(luga.obj);
  luga.mixer = new THREE.AnimationMixer(luga.obj);
  luga.obj.traverse(o => { if (o.isBone && o.name === 'queixo') luga.queixo = o; });
  for (const c of g.animations) {
    const a = luga.mixer.clipAction(c);
    if (c.name === 'feliz') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    luga.acoes[c.name] = a;
  }
  toca('andar', 0);
  document.getElementById('carregando').style.display = 'none';
}, undefined, (e) => { document.getElementById('carregando').textContent = 'Não consegui carregar o Luga.'; relata('modelo: ' + e.message); });

// ---------------- câmera: segue o Luga e troca de ângulo de vez em quando
// sempre DE FRENTE: a câmera vai andando de costas na frente dele; só muda a distância e a altura, devagar
const ANGULOS = [
  { dx: -.8, dy: 1.6, dz: 6.4, ly: 1.15 },
  { dx: -.6, dy: 1.25, dz: 5.4, ly: 1.25 },
  { dx: -1.0, dy: 2.1, dz: 7.3, ly: 1.05 },
];
const FALA_CAM = { dx: -.7, dy: 1.45, dz: 4.4, ly: 1.3 };
let angulo = 0, trocaAngulo = 10;
const camPos = new THREE.Vector3(), camAlvo = new THREE.Vector3(), tmp = new THREE.Vector3();
let camIni = false;
function atualizaCameraJogo(dt, t) {
  // alta e de frente: o Luga corre na direção da câmera e os obstáculos vêm de baixo da tela até ele
  const x = corrida.estado.x;
  tmp.set(x * .4, 5.0, luga.z + 9.6);
  if (!camIni) { camPos.copy(tmp); camIni = true; }
  camPos.lerp(tmp, 1 - Math.exp(-dt * 5));
  camAlvo.set(x * .35, .8, luga.z + 3.6);
  camera.position.copy(camPos); camera.lookAt(camAlvo);
  if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }
}
function atualizaCamera(dt, t) {
  if (JOGO) return atualizaCameraJogo(dt, t);
  if (OVOS) return atualizaCameraOvos(dt, t);
  if (t > trocaAngulo) { angulo = (angulo + 1 + Math.floor(Math.random() * (ANGULOS.length - 1))) % ANGULOS.length; trocaAngulo = t + 9 + Math.random() * 6; }
  const a = luga.falando || luga.modo === 'feliz' ? FALA_CAM : ANGULOS[angulo];
  const balanço = Math.sin(t * .23) * .15;
  tmp.set(CALCADA_X + a.dx + balanço, a.dy, luga.z + a.dz);
  if (!camIni) { camPos.copy(tmp); camIni = true; }
  camPos.lerp(tmp, 1 - Math.exp(-dt * (luga.falando ? 2.2 : 1.1)));
  camAlvo.set(CALCADA_X, a.ly, luga.z + .3);
  camera.position.copy(camPos); camera.lookAt(camAlvo);
}

// ---------------- comportamento: anda, para de vez em quando, fala, comemora
// ---------------- jogo dos ovos (granja) e das conchas (lago)
window.__luga = luga; 
const fazenda = criarFazenda({ scene, loader: carregador, relata: (t) => relata(t), aoEvento: (ev) => eventoFazenda(ev) });
window.__fz = fazenda;
if (OVOS) { scene.fog = new THREE.Fog(0xdff0ff, 40, 110); fazenda.montaGranja(); }
let ociosoDesde = 0, gestoAte = 0, gesto = '';
const LAGO = { rolo: Math.PI, sinal: -1, h: .35, yNada: -.12, yParado: -.72, parado: ['conversando', 'discutindo', 'conversando_2', 'nao_irritado'] };
// ---- gestos de conversa guiados pela voz
const GESTOS = ['conversando', 'conversando_2', 'discutindo', 'nao_irritado', 'conversando'];
let ultimaVoz = -10, gestoFala = 'conversando', nivelSuave = 0;
function nivelVoz(t) {
  let alvo = 0;
  if (luga.falando && !audioEl.paused && analisador) {
    analisador.getByteTimeDomainData(ondas); let e = 0;
    for (let i = 0; i < ondas.length; i += 2) { const v = (ondas[i] - 128) / 128; e += v * v; }
    alvo = Math.min(1.2, Math.max(0, (Math.sqrt(e / (ondas.length / 2)) - .02) * 6));
  } else if (luga.falando && (!audioEl.paused || window.speechSynthesis?.speaking)) alvo = .5 + .4 * Math.sin(t * 5.3);
  nivelSuave += (alvo - nivelSuave) * .3;
  return nivelSuave;
}
function atualizaLugaOvos(dt, t) {
  const st = fazenda.st;
  fazenda.atualiza(dt, t);
  const lago = st.fase === 'lago' && st.naAgua; // na lagoa, só nada quando está na água (na areia anda)
  // vindo na direção da câmera, nada "de pé" (cabeça e peito pra fora); para os lados e para o fundo, nada de costas
  const deFrente = lago && st.andando && Math.cos(st.dir) > .3;
  const nado = deFrente ? 'boiando_na_agua' : 'nadando';
  const V = fazenda.veiculo, R = st.raposa;
  let quer;
  const ag = luga.acoes.agachando;
  if (st.montado && ag) {
    // montado no jumento: "sentado" (agachado parado) e balançando com o galope
    if (luga.atual !== ag) { toca('agachando', .15); ag.paused = true; }
    ag.time = 1.75; quer = null;
  } else if (st.caindo) {
    quer = st.caindo.t < 2.5 ? 'reacao_pequena_de_frente' : 'parado';
  } else if (st.pegando && ag) {
    // agachar: a animação é guiada pelo tempo da pegada (desce, segura, sobe)
    const p = st.pegando.t, A = .95, B = 2.35;
    const k = p < PEGA.desce ? p / PEGA.desce : p < PEGA.solta ? 1 : Math.max(0, 1 - (p - PEGA.solta) / (PEGA.fim - PEGA.solta));
    if (luga.atual !== ag) { toca('agachando', .12); ag.paused = true; }
    ag.time = A + (B - A) * (k * k * (3 - 2 * k));
    quer = null;
  } else if (gestoAte > t) quer = gesto;
  else if (st.evento === 'veiculo' && st.andando) quer = lago ? nado : 'andando';
  else if (st.andando && st.correndo && !lago) quer = 'correndo';
  else if (V && V.fase === 'enchendo') quer = lago ? LAGO.parado[0] : 'parado';
  else if (R && R.fase === 'come') quer = Math.floor(t * .7) % 2 ? 'discutindo' : 'gesto_bravo';
  else if (luga.modo === 'feliz' || st.evento === 'veiculo') quer = lago ? 'conversando' : (luga.modo === 'feliz' ? 'danca_da_galinha' : 'comemorando');
  else if (st.andando) { quer = lago ? nado : 'andando'; ociosoDesde = t; }
  else {
    // parado: só gesticula ENQUANTO está falando de verdade (segue o volume da voz); calado, fica quieto
    const nv = nivelVoz(t);
    if (nv > .1) { if (t - ultimaVoz > .6) gestoFala = GESTOS[Math.floor(Math.random() * GESTOS.length)]; ultimaVoz = t; }
    const falandoAgora = luga.falando && t - ultimaVoz < .55;
    if (falandoAgora) { quer = gestoFala; const a = luga.acoes[quer]; if (a) a.timeScale += ((.75 + Math.min(1, nv) * .7) - a.timeScale) * Math.min(1, dt * 6); }
    else if (lago) quer = 'boiando_na_agua';
    else { const parado = t - ociosoDesde; quer = parado > 25 && Math.floor(parado / 9) % 3 === 2 ? 'entediado' : 'parado'; }
  }
  if (quer && quer === 'comemorando' && luga.atual === luga.acoes.comemorando && !luga.atual.isRunning()) quer = 'danca_da_galinha';
  if (quer && luga.acoes[quer] && luga.atual !== luga.acoes[quer]) { if (luga.atual === ag) ag.paused = false; toca(quer, .2); }
  if (luga.acoes.andando) luga.acoes.andando.timeScale = 1.25;
  // vira para onde anda; parado ou falando, vira de frente para a câmera
  let viraPra = (st.andando || st.pegando || st.evento === 'veiculo' || st.montado || st.caindo) ? st.dir : 0;

  if (R && !st.andando && !st.pegando) viraPra = Math.atan2(R.m.position.x - st.x, R.m.position.z - st.z) * .7; // olha para a raposa (meio de frente)
  let dd = viraPra - luga.obj.rotation.y; while (dd > Math.PI) dd -= 6.283; while (dd < -Math.PI) dd += 6.283;
  luga.obj.rotation.y += dd * Math.min(1, dt * (st.andando ? 10 : 3));
  const LC = window.__lagoCfg || LAGO;
  // nadando de costas: gira o corpo no eixo da direção (barriga pra cima)
  // + inclina a barriga um pouco para a câmera quando nada de lado, para o chat ver o rosto
  const rolo = lago && st.andando && !deFrente ? LC.rolo + LC.sinal * Math.atan2(-Math.sin(luga.obj.rotation.y) * .9, 1) : 0;
  luga.pivo.position.y = LC.h; luga.modelo.position.y = luga.y0 - LC.h;
  luga.pivo.rotation.z += (rolo - luga.pivo.rotation.z) * Math.min(1, dt * 9);
  const yAgua = lago ? (st.andando && !deFrente ? LC.yNada : LC.yParado + (deFrente ? .1 : 0)) : 0;
  luga.yAgua = (luga.yAgua ?? yAgua) + (yAgua - (luga.yAgua ?? yAgua)) * Math.min(1, dt * 4);
  const J = fazenda.jumento;
  const sela = st.montado ? (st.montaria === 'porco' ? .42 : .72) + Math.abs(Math.sin(t * (st.andando ? 14 : 2))) * (st.andando ? .12 : .02) + (st.coice > 0 ? Math.sin(st.coice * 30) * .15 : 0) : 0;
  luga.obj.position.set(st.x, st.y + luga.yAgua + .02 + sela, st.z); luga.z = st.z;
  // derrubado: cai de costas e depois levanta
  luga.obj.rotation.x = st.caindo ? -st.caindo.rot * 1.45 : 0;
  sol.position.set(st.x - 6, 14, st.z + 6); sol.target.position.set(st.x, 0, st.z);
  atualizaPlacarOvos();
}
function atualizaCameraOvos(dt, t) {
  // alta e de frente: dá para ver o Luga, os ovos em volta e o que vem chegando
  const st = fazenda.st;
  const perto = luga.falando || luga.modo === 'feliz';
  if (fazenda.veiculo) { // caminhão/barco chegando: câmera atrás do Luga, olhando a porteira
    const cv = fazenda.camVeiculo();
    tmp.set(...cv.pos); camPos.lerp(tmp, 1 - Math.exp(-dt * 1.5));
    camAlvo.lerp(tmp.set(...cv.alvo), 1 - Math.exp(-dt * 2));
    camera.position.copy(camPos); camera.lookAt(camAlvo); return;
  }
  tmp.set(st.x * .85, perto ? 3.6 : 4.6, st.z + (perto ? 6.6 : 8));
  if (!camIni) { camPos.copy(tmp); camIni = true; }
  camPos.lerp(tmp, 1 - Math.exp(-dt * 2.5));
  camAlvo.lerp(tmp.set(st.x * .95, 1.1, st.z - .4), 1 - Math.exp(-dt * 4));
  camera.position.copy(camPos); camera.lookAt(camAlvo);
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
}
function eventoFazenda(ev) {
  if (ev.tipo === 'ovo') { somOvo(); return; }
  if (ev.tipo === 'magico') { somMagico(ev.seq); return; }
  if (ev.tipo === 'uivo') { if (ev.bicho === 'caranguejo') somCaranguejo(); else somUivo(); }
  if (ev.tipo === 'nhac') { if (ev.bicho === 'caranguejo') somTec(); else somNhac(); return; }
  if (ev.tipo === 're') { somRe(); return; }
  if (ev.tipo === 'porta') { somPorta(); return; }
  if (ev.tipo === 'mangueira') { somMangueira(ev.liga); return; }
  if (ev.tipo === 'pneu') { somPneu(); return; }
  if (ev.tipo === 'buzina') { somBuzina(); return; }
  if (ev.tipo === 'zurro') { somZurro(); return; }
  if (ev.tipo === 'oinc') { somOinc(ev.baixo); return; }
  if (ev.tipo === 'baque') { somBaque(); return; }
  if (ev.tipo === 'tombo') { gesto = ''; return; }
  if (ev.tipo === 'plimSuave') { somOvo(true); return; }
  if (ev.tipo === 'cocorico') { cocorico(); return; }
  if (ev.tipo === 'fadeIn') { const f = document.getElementById('fade'); f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 1600); return; }
  if (ev.tipo === 'roubado') { gesto = 'gesto_bravo'; gestoAte = performance.now() / 1000 + 2.5; }
  if (ev.tipo === 'carregando') confete();
  if (sock && somDaFala) sock.emit('evento', ev);
}
const placarOvos = document.getElementById('placar');
let placarOvosTxt = '';
// legenda dos agrados no canto esquerdo (tecla L mostra/esconde)
const legenda = document.getElementById('legenda');
let legendaFase = '', legendaVisivel = qs.get('legenda') !== '0';
addEventListener('keydown', (e) => { if (OVOS && !e.repeat && e.key.toLowerCase() === 'l' && e.target.tagName !== 'INPUT') { legendaVisivel = !legendaVisivel; legendaFase = ''; } });
function atualizaLegenda(lago) {
  const chave = (lago ? 'l' : 'g') + legendaVisivel;
  if (chave === legendaFase) return; legendaFase = chave;
  legenda.style.display = legendaVisivel ? '' : 'none';
  const coisa = lago ? '🐚' : '🥚', ladrao = lago ? '🦀' : '🦊';
  legenda.innerHTML = [
    ['<img class="ic" src="img/rosa.webp" alt="">', `<span class="bom">+30 ${coisa}</span>`],
    ['<img class="ic" src="img/capivara.webp" alt="">', `<span class="bom">+500 ${coisa}</span>`],
    ['<img class="ic" src="img/gg.webp" alt="">', `<span class="mau">${ladrao} −10</span>`],
    ['<img class="ic" src="img/rosquinha.webp" alt="">', `<span class="mau">${ladrao} −500</span>`],
  ].map(([i, t]) => `<div class="lg">${i}${t}</div>`).join('');
}
function atualizaPlacarOvos() {
  const st = fazenda.st; const lago = st.fase === 'lago';
  atualizaLegenda(lago);
  const n = Math.floor(st.contador), pct = Math.min(100, n / st.meta * 100);
  const txt = `${lago ? '🐚' : '🥚'} ${n.toLocaleString('pt-BR')} / ${st.meta.toLocaleString('pt-BR')}|${pct.toFixed(1)}|Dia ${st.dia} · ${lago ? 'Lagoa' : 'Granja'}${st.piloto ? ' · 🤖' : ''}|${lago ? 'O barco vem com 10 mil conchas' : 'O caminhão vem com 10 mil ovos'}`;
  if (txt === placarOvosTxt) return; placarOvosTxt = txt;
  const [a, b, c, d] = txt.split('|');
  placarOvos.innerHTML = '<div class="pl-n"></div><div class="pl-barra"><i></i></div><div class="pl-fase"></div><div class="pl-obs"></div>';
  placarOvos.querySelector('.pl-obs').textContent = d;
  placarOvos.querySelector('.pl-n').textContent = a; placarOvos.querySelector('i').style.width = b + '%'; placarOvos.querySelector('.pl-fase').textContent = c;
  placarOvos.style.display = '';
}
// número subindo na tela com a foto de quem ajudou ou atrapalhou
function etiquetaAgrado(p, ef) {
  const d = document.createElement('div'); d.className = 'etq ' + (ef.tipo === 'ajuda' ? 'bom' : 'mau');
  if (p.foto) { const im = document.createElement('img'); im.src = p.foto; d.appendChild(im); }
  const s = document.createElement('span'); s.textContent = (ef.tipo === 'ajuda' ? '+' : '−') + ef.qtd + (fazenda.st.fase === 'lago' ? ' 🐚 ' : ' 🥚 ') + (p.arroba ? '@' + p.arroba : p.nome); d.appendChild(s);
  d.style.left = (30 + Math.random() * 40) + '%'; palco.appendChild(d); setTimeout(() => d.remove(), 3200);
}
function emCorrida() { return JOGO && corrida.estado.fase === 'correndo'; }
function atualizaLugaJogo(dt, t) {
  const st = corrida.estado;
  corrida.atualiza(dt, t);
  if (st.fase === 'correndo') {
    if (luga.atual !== luga.acoes.andar) toca('andar', .15);
    luga.acoes.andar.timeScale = 1.7 + (st.vel - 4.2) * .2;
    luga.z = st.z;
    luga.obj.position.set(st.x, .16 + st.y, st.z);
    luga.obj.rotation.x = st.y > 0 ? -.15 : 0;
  } else {
    if (luga.acoes.andar) luga.acoes.andar.timeScale = 1;
    luga.obj.rotation.x = 0;
    if (!luga.falando && luga.modo !== 'feliz' && luga.modo !== 'fechaCara') {
      if (st.fase === 'caiu' && performance.now() - st.caiuEm < 3000) { if (luga.atual !== luga.acoes.bravo) toca('bravo', .2); }
      else { // esperando o jogador: anda devagar pelo meio da rua resmungando
        if (luga.atual !== luga.acoes.andar) toca('andar');
        luga.z += dt * .78;
      }
    } else if (luga.modo === 'fechaCara' && t > luga.ate) luga.modo = 'andar';
    st.x += (0 - st.x) * Math.min(1, dt * 2); st.z = luga.z;
    luga.obj.position.set(st.x, .16, luga.z);
  }
  luga.obj.rotation.y += (0 - luga.obj.rotation.y) * Math.min(1, dt * 6);
  sol.position.set(st.x - 6, 14, luga.z + 4); sol.target.position.set(st.x, 0, luga.z);
  // eventos do jogo: som da moeda, placar e falas do Luga
  while (st.eventos.length) {
    const ev = st.eventos.shift();
    if (ev.tipo === 'moeda') { somMoeda(ev.valor > 1); continue; }
    if (ev.tipo === 'bateu') { somBatida(); confeteOff(); }
    if (sock && somDaFala) sock.emit('evento', ev);
  }
  atualizaPlacar();
}
function atualizaLuga(dt, t) {
  if (!luga.obj) return;
  luga.mixer.update(dt);
  if (JOGO) return atualizaLugaJogo(dt, t);
  if (OVOS) return atualizaLugaOvos(dt, t);
  if (luga.modo === 'andar' && !luga.falando) {
    luga.z += dt * .78;
    if (t > luga.prox) { luga.modo = Math.random() < .5 ? 'parado' : 'bravo'; luga.ate = t + 3.5 + Math.random() * 2; toca(luga.modo); }
  } else if ((luga.modo === 'parado' || luga.modo === 'bravo') && !luga.falando && t > luga.ate) {
    luga.modo = 'andar'; luga.prox = t + 18 + Math.random() * 18; toca('andar');
  } else if (luga.modo === 'fechaCara' && t > luga.ate) {
    luga.modo = 'andar'; luga.prox = t + 15 + Math.random() * 15; toca('andar');
  }
  luga.obj.position.set(CALCADA_X, .16, luga.z);
  // vira um pouco para a câmera quando fala
  const alvoRot = luga.falando || luga.modo === 'feliz' ? -.15 : 0;
  luga.obj.rotation.y += (alvoRot - luga.obj.rotation.y) * Math.min(1, dt * 4);
  sol.position.set(CALCADA_X - 6, 14, luga.z + 4); sol.target.position.set(CALCADA_X, 0, luga.z);
}

// queixo acompanha a voz (a boca não abre: só o queixo sobe e desce)
const QX = new THREE.Vector3(1, 0, 0), qDelta = new THREE.Quaternion();
let abre = 0;
function mexeQueixo(dt, t) {
  if (!luga.queixo) return;
  let alvo = 0;
  if (luga.falando && !audioEl.paused && analisador) {
    analisador.getByteTimeDomainData(ondas); let e = 0;
    for (let i = 0; i < ondas.length; i += 2) { const v = (ondas[i] - 128) / 128; e += v * v; }
    alvo = Math.min(1, Math.max(0, (Math.sqrt(e / (ondas.length / 2)) - .03) * 7));
  } else if (luga.falando && (!audioEl.paused || speechSynthesis?.speaking || qs.get('testeQueixo'))) alvo = qs.get('testeQueixo') === '2' ? 1 : .5 + .5 * Math.sin(t * 17) * Math.sin(t * 5.3);
  abre += (alvo - abre) * Math.min(1, dt * 22);
  qDelta.setFromAxisAngle(QX, abre * THREE.MathUtils.degToRad(16));
  luga.queixo.quaternion.multiply(qDelta);
}

// ---------------- pessoas andando pela cidade (o pessoal do bairro, sem nenhum personagem conhecido)
const TURMA_RIGS = ['rig_CharRoot', 'rig_CharRoot003', 'rig_CharRoot004', 'rig_CharRoot001', 'rig_CharRoot006', 'rig_CharRoot002', 'rig_CharRoot007', 'rig_CharRoot005'];
const TURMA_ALT = [1.68, 1.78, 1.8, 1.7, 1.25, 1.82, 1.72, 1.66];
const pedestres = [];
let cobrador = null;
function clonaPessoa(rig, clip, alt) {
  const m = cloneSkinned(rig);
  rig.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.position.set(0, 0, 0);
  const inner = new THREE.Group(); inner.add(m);
  const mats = [];
  m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material = o.material.clone(); o.material.metalness = 0; o.material.roughness = .85; o.material.transparent = true; mats.push(o.material); } });
  const mixer = new THREE.AnimationMixer(m); const a = mixer.clipAction(clip); a.play(); a.time = Math.random() * clip.duration; mixer.update(0);
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner, true); m.scale.multiplyScalar(alt / (box.max.y - box.min.y));
  inner.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(inner, true);
  m.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
  return { inner, mixer, mats };
}
if (!OVOS) new GLTFLoader().load('models/turma.glb', (g) => {
  g.scene.updateMatrixWorld(true);
  const kits = TURMA_RIGS.map((nm, k) => {
    const rig = g.scene.getObjectByName(nm); const clip = g.animations.find(a => a.name === 'c' + k + '_andar');
    return rig && clip && TURMA_ALT[k] >= 1.4 ? { rig, clip, alt: TURMA_ALT[k] } : null;
  }).filter(Boolean);
  if (JOGO && kits[1]) {
    const pe = clonaPessoa(kits[1].rig, kits[1].clip, 1.78);
    const h = new THREE.Group(); h.add(pe.inner); scene.add(h);
    // prancheta de cobrança na mão
    const pr = new THREE.Mesh(new THREE.BoxGeometry(.32, .42, .03), new THREE.MeshStandardMaterial({ color: 0xf5f0e0 })); pr.position.set(.32, 1.05, .25); h.add(pr);
    const tx = new THREE.Mesh(new THREE.BoxGeometry(.24, .05, .035), new THREE.MeshStandardMaterial({ color: 0xd62828 })); tx.position.set(.32, 1.18, .25); h.add(tx);
    cobrador = { obj: h, mixer: pe.mixer, z: luga.z - 6 };
  }
  kits.forEach((kit, k) => {
    const pe = clonaPessoa(kit.rig, kit.clip, kit.alt);
    const holder = new THREE.Group(); holder.add(pe.inner); scene.add(holder);
    // metade anda do outro lado da rua; a outra metade na calçada do Luga, lá atrás dele
    const ladoLuga = k % 2 === 0;
    const p = { obj: holder, mixer: pe.mixer, mats: pe.mats, vel: 1.05 + Math.random() * .2, dir: k % 3 ? -1 : 1, ladoLuga, x: ladoLuga ? 5.45 : -(4.1 + (k % 3) * .45), aparece: 1 };
    p.z = luga.z - 8 - k * 6;
    pedestres.push(p);
  });
}, undefined, (e) => relata('pedestres: ' + e.message));
function atualizaCobrador(dt) {
  if (!cobrador) return;
  const st = corrida.estado;
  let alvoZ = luga.z - 5.5, vel = 1;
  if (st.fase === 'correndo') { alvoZ = luga.z - 4.2 - Math.sin(performance.now() / 1300) * .8; vel = 1.6; }
  else if (st.fase === 'caiu') { alvoZ = luga.z - 1.1; vel = .8; } // alcançou o Luga
  cobrador.z += (alvoZ - cobrador.z) * Math.min(1, dt * 2.5);
  cobrador.mixer.timeScale = vel; cobrador.mixer.update(dt);
  cobrador.obj.position.set(st.x * .6, .02, cobrador.z);
}
function atualizaPedestres(dt) {
  atualizaCobrador(dt);
  for (const p of pedestres) {
    p.mixer.update(dt);
    p.z += p.dir * p.vel * dt;
    // a câmera olha para trás do Luga: as pessoas andam lá no fundo e somem/aparecem devagar
    const perto = luga.z - p.z; // distância atrás do Luga
    if (perto > 60 || (p.dir > 0 && perto < (p.ladoLuga ? 3 : -4))) {
      p.dir = Math.random() < .55 ? -1 : 1;
      p.z = p.dir < 0 ? luga.z - (p.ladoLuga ? 3.5 : 2) - Math.random() * 6 : luga.z - 45 - Math.random() * 12;
      p.aparece = 0;
    }
    p.aparece = Math.min(1, p.aparece + dt / 1.2);
    let op = p.aparece;
    if (p.dir > 0) op = Math.min(op, Math.max(0, (perto - (p.ladoLuga ? 3 : -4)) / 3)); // quem vem na direção dele some antes de chegar
    for (const m of p.mats) m.opacity = op; p.obj.visible = op > .01;
    p.obj.position.set(p.x, .14, p.z); p.obj.rotation.y = p.dir > 0 ? 0 : Math.PI;
  }
}

// ---------------- balão com foto, @ e comentário
const balao = document.getElementById('balao'), bFoto = document.getElementById('b-foto'), bNome = document.getElementById('b-nome'), bPerg = document.getElementById('b-perg');
let bw = 0, bh = 0;
function mostraBalao(f) {
  const presente = f.tipo === 'presente';
  if (!(f.tipo === 'comentario' || presente || f.tipo === 'chegada')) { escondeBalao(); return; }
  balao.className = presente ? 'vip' : '';
  const lista = document.getElementById('b-lista'); lista.textContent = '';
  if (presente && f.pessoas && f.pessoas.length > 1) {
    // várias pessoas agradecidas de uma vez: uma linha para cada (foto, @ e o que mandou)
    balao.className = 'vip grupo';
    for (const p of f.pessoas) {
      const l = document.createElement('div'); l.className = 'b-linha';
      if (p.foto) { const im = document.createElement('img'); im.className = 'f'; im.src = p.foto; l.appendChild(im); }
      const nm = document.createElement('span'); nm.textContent = p.arroba ? '@' + p.arroba : p.nome; l.appendChild(nm);
      if (p.presenteImg) { const g = document.createElement('img'); g.className = 'p'; g.src = p.presenteImg; l.appendChild(g); }
      if (p.qtd > 1) { const q = document.createElement('b'); q.textContent = 'x' + p.qtd; l.appendChild(q); }
      lista.appendChild(l);
    }
    balao.style.display = 'block'; balao.classList.add('entra'); bw = 0; return;
  }
  bFoto.style.display = f.foto ? '' : 'none'; if (f.foto) bFoto.src = f.foto;
  bNome.textContent = f.arroba ? '@' + f.arroba : (f.nome || '');
  bPerg.textContent = '';
  if (presente) {
    if (f.presenteImg) { const im = document.createElement('img'); im.className = 'presente-img'; im.src = f.presenteImg; bPerg.appendChild(im); }
    if (f.qtd > 1) { const q = document.createElement('span'); q.className = 'presente-qtd'; q.textContent = 'x' + f.qtd; bPerg.appendChild(q); }
    if (!f.presenteImg && f.qtd <= 1) bPerg.textContent = '🎉';
  } else bPerg.textContent = f.pergunta || '';
  balao.style.display = 'block'; balao.classList.add('entra'); bw = 0;
}
function escondeBalao() { balao.style.display = 'none'; }
const v3 = new THREE.Vector3();
const placa = document.getElementById('placa-luga');
let pw = 0, ph = 0;
function posicionaBalao() {
  if (!luga.obj) return;
  // placa "Luga, o ovo arrogante" bem no alto da tela, acompanhando o Luga para os lados
  v3.set(luga.obj.position.x, luga.obj.position.y + 1.8, luga.z).project(camera);
  const lx = (v3.x * .5 + .5) * SW, cabeca = (-v3.y * .5 + .5) * SH;
  if (!pw) { pw = placa.offsetWidth; ph = placa.offsetHeight; }
  const px = Math.max(pw / 2 + 6, Math.min(SW - pw / 2 - 6, lx)), pTopo = SH * .05;
  placa.style.transform = `translate(${Math.round(px - pw / 2)}px, ${Math.round(pTopo)}px)`;
  if (balao.style.display === 'none') return;
  // balão do comentário fica ABAIXO da placa, logo acima da cabeça
  if (!bw) { bw = balao.offsetWidth; bh = balao.offsetHeight; }
  let x = Math.max(bw / 2 + 8, Math.min(SW - bw / 2 - 8, lx));
  let y = cabeca - 14;                                   // ponta do balão em cima da cabeça
  y = Math.max(pTopo + ph + SW * .05 + bh, Math.min(SH * .6, y)); // nunca sobe por cima da placa
  balao.style.transform = `translate(${Math.round(x - bw / 2)}px, ${Math.round(y - bh)}px)`;
}
// confete na comemoração
function confete() {
  const cores = ['#ff5d8f', '#ffd23f', '#5ad1ff', '#7be04a', '#c77dff', '#ff8c42'];
  for (let k = 0; k < 40; k++) {
    const c = document.createElement('div'); c.className = 'confete';
    c.style.left = (10 + Math.random() * 80) + '%'; c.style.top = (8 + Math.random() * 20) + '%';
    c.style.background = cores[k % cores.length];
    c.style.setProperty('--dx', ((Math.random() - .5) * 30) + 'vh'); c.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
    c.style.animationDelay = (Math.random() * .5) + 's';
    palco.appendChild(c); setTimeout(() => c.remove(), 2800);
  }
}

// ---------------- placar, sons do jogo e comandos (teclado, toque na tela e celular)
const placar = document.getElementById('placar');
let placarTxt = '';
function atualizaPlacar() {
  if (!JOGO) return;
  const st = corrida.estado;
  const t = st.fase === 'esperando' ? '' : `🪙 ${st.moedas}` + (st.recorde ? `  ·  Recorde ${st.recorde}` : '');
  if (t !== placarTxt) { placarTxt = t; placar.textContent = t; placar.style.display = t ? '' : 'none'; }
}
function confeteOff() { }
function bip(freq, dur, tipo = 'sine', vol = .25) {
  if (!somDaFala || !actx || actx.state !== 'running') return;
  try { const t0 = actx.currentTime, o = actx.createOscillator(), g = actx.createGain(); o.type = tipo; o.frequency.setValueAtTime(freq, t0); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + .02); return { o, t0 }; } catch { }
}
// plim mágico: notas subindo numa escala alegre a cada ovo que aparece (limitado para não embolar)
let ultMagico = 0;
const NOTAS_MAGICAS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
function somMagico(seq) {
  const agora = performance.now(); if (agora - ultMagico < 55) return; ultMagico = agora;
  const f = 880 * Math.pow(2, NOTAS_MAGICAS[seq % NOTAS_MAGICAS.length] / 12);
  const a = bip(f, .22, 'sine', .09); if (a) a.o.frequency.exponentialRampToValueAtTime(f * 1.5, a.t0 + .05);
  const b = bip(f * 2, .12, 'triangle', .03);
}
// ---- sons da raposa e do caminhão (feitos na hora, sem arquivo)
function ruido(dur, vol, freq, q = 1, tipo = 'bandpass') {
  if (!somDaFala || !actx || actx.state !== 'running') return null;
  const n = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = tipo; f.frequency.value = freq; f.Q.value = q;
  const g = actx.createGain(), t0 = actx.currentTime; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0); return { src, f, g, t0 };
}
function somUivo() {
  if (!somDaFala || !actx || actx.state !== 'running') return;
  const t0 = actx.currentTime, o = actx.createOscillator(), o2 = actx.createOscillator(), lfo = actx.createOscillator(), lg = actx.createGain(), g = actx.createGain();
  o.type = 'sawtooth'; o2.type = 'sine'; lfo.frequency.value = 6; lg.gain.value = 14;
  for (const [f, k] of [[o, 1], [o2, 2]]) { f.frequency.setValueAtTime(420 * k, t0); f.frequency.linearRampToValueAtTime(880 * k, t0 + .5); f.frequency.linearRampToValueAtTime(760 * k, t0 + 1.3); f.frequency.linearRampToValueAtTime(520 * k, t0 + 1.8); lfo.connect(lg); lg.connect(f.frequency); }
  const filtro = actx.createBiquadFilter(); filtro.type = 'lowpass'; filtro.frequency.value = 1800;
  g.gain.setValueAtTime(.001, t0); g.gain.linearRampToValueAtTime(.12, t0 + .25); g.gain.setValueAtTime(.12, t0 + 1.3); g.gain.exponentialRampToValueAtTime(.001, t0 + 1.9);
  o.connect(filtro); o2.connect(filtro); filtro.connect(g); g.connect(actx.destination);
  for (const x of [o, o2, lfo]) { x.start(t0); x.stop(t0 + 2); }
}
function somTec() { ruido(.04, .4, 3200, 3); setTimeout(() => ruido(.04, .35, 3600, 3), 70); }
function somCaranguejo() { // tchibum + garras batendo
  const r = ruido(.6, .3, 600, .7, 'lowpass'); if (r) r.f.frequency.exponentialRampToValueAtTime(200, r.t0 + .6);
  for (let k = 0; k < 6; k++) setTimeout(somTec, 300 + k * 140);
}
function somNhac() { ruido(.09, .35, 1400, 1.5); setTimeout(() => ruido(.06, .25, 2200, 2), 50); }
function somRe() { let k = 0; const iv = setInterval(() => { bip(1050, .22, 'square', .05); if (++k >= 6) clearInterval(iv); }, 520); }
function somPorta() { ruido(.25, .4, 300, .8, 'lowpass'); bip(140, .2, 'square', .06); }
let mangueiraSom = null;
function somMangueira(liga) {
  if (mangueiraSom) { try { mangueiraSom.g.gain.cancelScheduledValues(actx.currentTime); mangueiraSom.g.gain.setTargetAtTime(.0001, actx.currentTime, .1); mangueiraSom.src.stop(actx.currentTime + .4); } catch { } mangueiraSom = null; }
  if (liga) { const r = ruido(6, .18, 2600, .7, 'highpass'); if (r) { r.g.gain.cancelScheduledValues(r.t0); r.g.gain.setValueAtTime(.12, r.t0); r.g.gain.setValueAtTime(.12, r.t0 + 5.6); r.g.gain.exponentialRampToValueAtTime(.001, r.t0 + 6); mangueiraSom = r; } }
}
function somPneu() {
  const r = ruido(1.4, .35, 1800, 9); if (r) { r.f.frequency.setValueAtTime(1500, r.t0); r.f.frequency.linearRampToValueAtTime(2300, r.t0 + .5); r.f.frequency.linearRampToValueAtTime(1700, r.t0 + 1.4); }
  const a = bip(90, 1.6, 'sawtooth', .07); if (a) a.o.frequency.exponentialRampToValueAtTime(260, a.t0 + 1.5); // motor acelerando
}
function somZurro() { // i-ó, i-ó
  [0, .55, 1.1, 1.65].forEach((d, k) => setTimeout(() => { const a = bip(k % 2 ? 260 : 620, .45, 'sawtooth', .07); if (a) a.o.frequency.linearRampToValueAtTime(k % 2 ? 200 : 760, a.t0 + .4); }, d * 1000));
}
function somOinc(baixo) { const a = bip(baixo ? 300 : 420, .18, 'sawtooth', baixo ? .03 : .08); if (a) { a.o.frequency.linearRampToValueAtTime(baixo ? 380 : 650, a.t0 + .08); a.o.frequency.linearRampToValueAtTime(baixo ? 250 : 380, a.t0 + .18); } if (!baixo) setTimeout(() => somOinc(true), 180); }
function somBaque() { ruido(.35, .6, 160, .7, 'lowpass'); bip(70, .3, 'sine', .15); }
function somBuzina() { bip(330, .5, 'square', .06); setTimeout(() => bip(330, .7, 'square', .06), 600); }
// plim de cada ovo catado: notas de uma escala alegre, sorteadas, bem curtinhas (ASMR)
let ultOvo = 0, notaOvo = 0;
const NOTAS_OVO = [0, 2, 4, 7, 9, 12, 14, 16];
function somOvo(suave) {
  const agora = performance.now(); if (agora - ultOvo < 35) return; ultOvo = agora;
  notaOvo = (notaOvo + 1 + Math.floor(Math.random() * 3)) % NOTAS_OVO.length;
  const f = 1046 * Math.pow(2, NOTAS_OVO[notaOvo] / 12);
  const a = bip(f, .09, 'sine', suave ? .05 : .1); if (a) a.o.frequency.exponentialRampToValueAtTime(f * 1.25, a.t0 + .04);
  bip(f * 3, .03, 'triangle', .02);
}
function somOvoAntigo(suave) { const a = bip(suave ? 1500 : 1180, .12, 'sine', suave ? .07 : .14); if (a) a.o.frequency.exponentialRampToValueAtTime(suave ? 2000 : 1760, a.t0 + .1); }
function cocorico() { if (Math.random() < .5) return; const a = bip(620, .25, 'triangle', .05); if (a) { a.o.frequency.setValueAtTime(820, a.t0 + .08); a.o.frequency.setValueAtTime(560, a.t0 + .16); } }
function somMoeda(nota) { const a = bip(nota ? 1320 : 990, .09, 'square', .12); if (a) a.o.frequency.setValueAtTime(nota ? 1760 : 1480, a.t0 + .06); }
function somBatida() { const a = bip(180, .5, 'sawtooth', .3); if (a) a.o.frequency.exponentialRampToValueAtTime(50, a.t0 + .45); }
function comandoJogo(acao) { if (JOGO) { amplifica(); corrida.comando(acao, luga.z); } }
addEventListener('keydown', (e) => { if (!OVOS) return; const k = e.key.toLowerCase(); if (k === 'p' && !e.repeat) { fazenda.st.piloto ? fazenda.desligaPiloto('jogador') : fazenda.ligaPiloto(); e.preventDefault(); return; } if (fazenda.tecla(k, true)) { e.preventDefault(); amplifica(); } });
addEventListener('keyup', (e) => { if (!OVOS) return; if (fazenda.tecla(e.key.toLowerCase(), false)) e.preventDefault(); });
addEventListener('blur', () => { for (const k of ['w', 'a', 's', 'd']) fazenda.tecla(k, false); });
addEventListener('keydown', (e) => {
  if (OVOS) return;
  const k = e.key.toLowerCase();
  if (['arrowleft', 'a'].includes(k)) comandoJogo('esq');
  else if (['arrowright', 'd'].includes(k)) comandoJogo('dir');
  else if (['arrowup', 'w', ' ', 'enter'].includes(k)) comandoJogo('pular');
  else return;
  e.preventDefault();
});
let toque0 = null;
palco.addEventListener('touchstart', (e) => { toque0 = e.touches[0]; }, { passive: true });
palco.addEventListener('touchend', (e) => {
  if (!toque0) return; const t = e.changedTouches[0], dx = t.clientX - toque0.clientX, dy = t.clientY - toque0.clientY; toque0 = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) comandoJogo(dx < 0 ? 'esq' : 'dir'); else comandoJogo('pular');
}, { passive: true });

// ---------------- som
const audioEl = new Audio(); audioEl.crossOrigin = 'anonymous';
let actx = null, amplificado = false, somDaFala = true, analisador = null; const ondas = new Uint8Array(512);
async function amplifica() {
  if (amplificado) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') { try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 300))]); } catch { } }
    if (actx.state !== 'running') return;
    amplificado = true;
    const src = actx.createMediaElementSource(audioEl);
    analisador = actx.createAnalyser(); analisador.fftSize = 512; src.connect(analisador);
    const g = actx.createGain(); g.gain.value = GANHO;
    const comp = actx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .2;
    src.connect(g); g.connect(comp); comp.connect(actx.destination);
  } catch (e) { relata('amplificador: ' + e.message); }
}
// música de fundo em loop (abaixa enquanto ele fala) — ?musica=0.3 muda o volume
const VOL_MUSICA = Math.max(0, Math.min(1, parseFloat(qs.get('musica') || '0.32')));
const musica = new Audio('sons/musica.mp3'); musica.loop = true; musica.volume = 0; musica.preload = 'auto';
let musicaAlvo = VOL_MUSICA;
function ligaMusica() { if (!somDaFala || !VOL_MUSICA) return; musica.play().catch(() => { }); }
setInterval(() => { const alvo = somDaFala ? (luga.falando ? musicaAlvo * .35 : musicaAlvo) : 0; musica.volume += (alvo - musica.volume) * .25; }, 100);
// passos: batidinha de sapato feita na hora (não precisa de arquivo)
function passo(forte) {
  if (!somDaFala || !actx || actx.state !== 'running') return;
  try {
    const t0 = actx.currentTime, n = actx.createBuffer(1, Math.floor(actx.sampleRate * .09), actx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const src = actx.createBufferSource(); src.buffer = n;
    const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 500; f.Q.value = 1.2;
    const g = actx.createGain(); g.gain.value = (forte ? .55 : .4) * (.85 + Math.random() * .3);
    src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t0);
    const o = actx.createOscillator(); o.frequency.setValueAtTime(150, t0); o.frequency.exponentialRampToValueAtTime(60, t0 + .08);
    const go = actx.createGain(); go.gain.setValueAtTime(.35, t0); go.gain.exponentialRampToValueAtTime(.001, t0 + .1);
    o.connect(go); go.connect(actx.destination); o.start(t0); o.stop(t0 + .12);
  } catch { }
}
let faseAnt = 0, pe = 0;
function somDosPassos() {
  const a = luga.acoes.andar;
  if (!a || luga.atual !== a || luga.falando || luga.modo !== 'andar') return;
  const fase = (a.time % 1) / 1; // ciclo de 1 s: um pé em 0.25 e o outro em 0.75
  for (const m of [.25, .75]) if ((faseAnt < m && fase >= m) || (faseAnt > fase && m < fase)) passo(pe++ % 2);
  faseAnt = fase;
}
// corta a fala atual (quando chega um agradecimento, ele fala na hora)
let cortaFala = null;
async function tocarAudio(texto, url) {
  let dur = Math.max(2.5, texto.length / 14);
  let tocou = false, fim; const acabou = new Promise(r => fim = r);
  cortaFala = () => { try { audioEl.pause(); } catch { } try { speechSynthesis.cancel(); } catch { } fim('cortada'); };
  if (url && somDaFala) {
    try {
      audioEl.src = url; await amplifica(); await audioEl.play(); tocou = true;
      audioEl.onended = () => fim(); audioEl.onerror = () => fim();
      await new Promise(r => { if (isFinite(audioEl.duration)) r(); else audioEl.onloadedmetadata = r; setTimeout(r, 800); });
      if (isFinite(audioEl.duration)) dur = audioEl.duration;
    } catch (e) { relata('áudio não tocou: ' + (e && e.name) + ' (clique na tela uma vez)'); }
  }
  if (!tocou && !url && somDaFala && 'speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(texto); u.lang = 'pt-BR'; u.pitch = .7; u.onend = () => fim(); u.onerror = () => fim(); speechSynthesis.speak(u); tocou = true;
  }
  if (!tocou) setTimeout(() => fim(), dur * 1000);
  const r = await Promise.race([acabou, new Promise(r => setTimeout(r, (dur + 6) * 1000))]);
  cortaFala = null;
  return r;
}

// ---------------- fila de falas (o servidor manda; esta tela toca e avisa quando terminou)
const fila = []; let tocando = false; const vistas = new Set();
let falaAtual = null, inicioFala = 0, pulaEspera = null;
function recebeFala(f) { if (vistas.has(f.id)) return; vistas.add(f.id); if (vistas.size > 300) vistas.clear();
  if (f.urgente) {
    // agradecimento: passa na frente de tudo e interrompe o que ele estiver falando (a fala cortada repete depois, se estava no começo)
    fila.unshift(f);
    if (tocando && falaAtual && !falaAtual.urgente) {
      const metade = (performance.now() - inicioFala) / 1000 > Math.max(2.5, (falaAtual.resposta || '').length / 14) * .6;
      if (!metade) { const c = { ...falaAtual }; fila.splice(1, 0, c); falaAtual.repetir = true; }
      if (cortaFala) cortaFala(); if (pulaEspera) pulaEspera();
    } else proxima();
    return;
  }
  if (f.tipo === 'jogo') { for (let i = fila.length - 1; i >= 0; i--) if (fila[i].tipo === 'jogo') { const m = fila.splice(i, 1)[0]; if (m.onDone) m.onDone(); } fila.unshift(f); proxima(); return; }
  if (f.tipo !== 'monologo') for (let i = fila.length - 1; i >= 0; i--) if (fila[i].tipo === 'monologo') { const m = fila.splice(i, 1)[0]; if (m.onDone) m.onDone(); } /* quem comentou passa na frente do resmungo */
  fila.push(f); proxima(); } // a ordem (3 agrados, 2 comentários) já vem certa do servidor
async function proxima() {
  if (tocando || !fila.length || !luga.obj) { if (!luga.obj && fila.length) setTimeout(proxima, 500); return; }
  tocando = true;
  const f = fila.shift(); falaAtual = f; inicioFala = performance.now();
  const presente = f.tipo === 'presente';
  mostraBalao(f);
  if (OVOS) {
    if (presente) { luga.modo = f.efeito === 'atrapalha' ? 'andar' : 'feliz'; if (f.efeito !== 'atrapalha') confete(); else { gesto = 'gesto_bravo'; gestoAte = performance.now() / 1000 + 2.5; } }
    luga.falando = f.tipo !== 'monologo' || !fazenda.st.andando;
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => { pulaEspera = r; setTimeout(r, presente ? 3000 : Math.max(1800, (f.pergunta || '').length * 70)); })]);
    pulaEspera = null; luga.falando = false; if (!(fila[0] && fila[0].urgente)) luga.modo = 'andar';
  } else if (presente && emCorrida()) {
    // correndo: comemora sem parar de correr
    confete(); luga.falando = true;
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => setTimeout(r, 4000))]);
    luga.falando = false;
  } else if (presente) {
    // muda o semblante: pulinho de alegria, confete e dança enquanto fala
    luga.modo = 'feliz'; luga.falando = true; toca('feliz', .2); confete();
    setTimeout(() => { if (luga.modo === 'feliz') toca('dancar', .3); }, 1100);
    await new Promise(r => setTimeout(r, 700));
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => setTimeout(r, 5000))]);
    if (f.tamanho === 'grande' || f.tamanho === 'enorme') { confete(); await new Promise(r => setTimeout(r, 1500)); }
    // e na mesma hora já fecha a cara e volta a andar
    luga.falando = false; luga.modo = 'fechaCara'; luga.ate = tTot + 1.6; toca('bravo', .25);
  } else if (emCorrida() || (JOGO && f.tipo === 'jogo')) {
    // correndo (ou comentando o próprio jogo): fala sem parar
    luga.falando = !emCorrida();
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => setTimeout(r, Math.max(1800, (f.pergunta || '').length * 70)))]);
    luga.falando = false;
  } else {
    luga.falando = true; toca(f.tipo === 'monologo' ? (Math.random() < .5 ? 'falar' : 'bravo') : 'falar', .3);
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => setTimeout(r, Math.max(2500, (f.pergunta || '').length * 70)))]);
    luga.falando = false; luga.modo = 'andar'; luga.prox = tTot + 12 + Math.random() * 14; toca('andar', .4);
  }
  balao.classList.remove('entra'); balao.classList.add('sai');
  setTimeout(() => { balao.classList.remove('sai'); if (!tocando) escondeBalao(); }, 300);
  if (f.onDone && !f.repetir) f.onDone();
  await new Promise(r => setTimeout(r, fila[0] && fila[0].urgente ? 60 : 450));
  tocando = false; proxima();
}

// ---------------- conexão com o servidor
const statusEl = document.getElementById('status');
let modoTeste = false;
function status(t, ok) { if (!modoTeste) { console.log('status:', t); return; } statusEl.textContent = t; statusEl.className = ok ? 'ok' : ''; statusEl.style.opacity = 1; clearTimeout(status.tm); status.tm = setTimeout(() => statusEl.style.opacity = 0, 9000); }
let sock = null;
function relata(t) { console.warn(t); try { sock && sock.emit('log', t); } catch { } }
function iniciar(teste) {
  const usuario = document.getElementById('in-user').value.trim().replace(/^@/, '');
  const voz = document.getElementById('in-voz').value.trim();
  if (!teste && !usuario) { document.getElementById('in-user').focus(); return; }
  try { localStorage.setItem('luga', JSON.stringify({ usuario, voz })); } catch { }
  modoTeste = !!teste;
  document.getElementById('inicio').style.display = 'none';
  amplifica(); ligaMusica();
  if (!window.io) { status('Sem servidor: abrindo só o cenário'); return; }
  sock = window.io();
  sock.on('connect', () => sock.emit('iniciar', { usuario, voz, teste, modo: MODO }));
  sock.on('status', (s) => status(s.texto, s.ok));
  sock.on('papel', (p) => { somDaFala = !!p.voz; if (somDaFala) ligaMusica(); else musica.pause(); });
  sock.on('controle', (acao) => {
    if (!OVOS) return comandoJogo(acao);
    const [k, estado] = String(acao).split(':');
    if (k === 'piloto') { fazenda.st.piloto ? fazenda.desligaPiloto('jogador') : fazenda.ligaPiloto(); return; }
    if (k === 'monta') { fazenda.tecla('e', true); fazenda.tecla('e', false); return; }
    const tecla = { cima: 'w', baixo: 's', esq: 'a', dir: 'd', pulo: ' ', pular: ' ', correr: 'shift' }[k]; if (tecla) fazenda.tecla(tecla, estado !== 'solta');
  });
  // agrado chegou: efeito na hora (ovos do céu ou raposa)
  sock.on('presente', (p) => { if (!OVOS || !p.efeito) return; fazenda.aplicaAgrado(p.efeito); etiquetaAgrado(p, p.efeito); });
  sock.on('fala', (f) => { f.onDone = () => sock.emit('tocou', f.id); recebeFala(f); });
  if (OVOS) montaPainelTeste(teste);
  else if (teste) {
    const b = document.getElementById('testes'); b.style.display = 'flex';
    b.querySelector('[data-t=c]').onclick = () => sock.emit('testeComentario');
    b.querySelector('[data-t=p]').onclick = () => sock.emit('testePresente', 1);
    b.querySelector('[data-t=g]').onclick = () => sock.emit('testePresente', 50);
    for (const a of ['esq', 'pular', 'dir']) b.querySelector(`[data-t=${a}]`).onclick = () => comandoJogo(a);
  }
}
// ---------------- painel de teste do jogo dos ovos (tecla T mostra/esconde; teclas 1 a 7 funcionam sempre)
function simulaAgrado(qual) {
  const ef = { rosa: { tipo: 'ajuda', qtd: 30 }, capivara: { tipo: 'ajuda', qtd: 500 }, gg: { tipo: 'atrapalha', qtd: 10 }, rosquinha: { tipo: 'atrapalha', qtd: 500 } }[qual];
  fazenda.aplicaAgrado(ef); etiquetaAgrado({ nome: 'teste' }, ef);
  if (ef.tipo === 'atrapalha') { gesto = 'gesto_bravo'; gestoAte = performance.now() / 1000 + 2.5; } else { luga.modo = 'feliz'; confete(); setTimeout(() => { if (luga.modo === 'feliz') luga.modo = 'andar'; }, 3500); }
  // a fala de agradecimento só acontece no MODO TESTE (na live de verdade ele não agradece um agrado de mentira)
  if (sock && modoTeste) sock.emit('testePresente', ef.qtd, qual);
}
const ACOES_TESTE = [
  ['1', '🌹 Rosa +30', () => simulaAgrado('rosa')],
  ['2', '🦫 Capivara +500', () => simulaAgrado('capivara')],
  ['3', 'GG −10', () => simulaAgrado('gg')],
  ['4', '🍩 Rosquinha −500', () => simulaAgrado('rosquinha')],
  ['5', '⏭ Próxima fase', () => fazenda.completa()],
  ['6', '💬 Comentário', () => sock && sock.emit('testeComentario')],
  ['7', '🤖 Piloto', () => (fazenda.st.piloto ? fazenda.desligaPiloto('jogador') : fazenda.ligaPiloto())],
];
function montaPainelTeste(visivel) {
  const b = document.getElementById('testes'); b.innerHTML = '';
  for (const [k, txt, fn] of ACOES_TESTE) { const bt = document.createElement('button'); bt.textContent = k + ' · ' + txt; bt.onclick = (e) => { fn(); e.currentTarget.blur(); }; b.appendChild(bt); }
  b.style.display = visivel ? 'flex' : 'none';
  addEventListener('keydown', (e) => {
    if (e.repeat || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 't') { b.style.display = b.style.display === 'none' ? 'flex' : 'none'; return; }
    const a = ACOES_TESTE.find(x => x[0] === k); if (a) a[2]();
  });
}
document.getElementById('in-user').value = CFG.usuario;
document.getElementById('in-voz').value = CFG.voz;
document.getElementById('btn-live').onclick = () => iniciar(false);
document.getElementById('btn-teste').onclick = () => iniciar(true);
addEventListener('pointerdown', () => { amplifica(); ligaMusica(); if (actx && actx.state !== 'running') actx.resume().catch(() => { }); });
if (CFG.auto && CFG.usuario) iniciar(false);

// ---------------- laço principal
let tAnt = performance.now(), tTot = 0;
renderer.setAnimationLoop(() => {
  const agora = performance.now(), dt = Math.min(.05, (agora - tAnt) / 1000); tAnt = agora; tTot += dt; const t = tTot;
  atualizaLuga(dt, t);
  somDosPassos();
  atualizaRua(luga.z);
  atualizaCamera(dt, t);
  ceu.ceu.position.set(camera.position.x, 0, camera.position.z);
  ceu.nuvens.position.z = luga.z * .6; ceu.nuvens.position.x = Math.sin(t * .01) * 10;
  passaros.atualiza(t, luga.z);
  carros.atualiza(dt, luga.z);
  atualizaPedestres(dt);
  renderer.render(scene, camera);
  posicionaBalao();
});
