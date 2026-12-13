// Luga, o ovo rabugento: anda resmungando por uma cidade arborizada e responde o chat da live.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { montaTrecho, montaCeu, montaPassaros, montaCarros, TRECHO, CALCADA_X } from './cidade.js';

// ---------------- configuração (link > o que ficou salvo)
const qs = new URLSearchParams(location.search);
let salvo = {}; try { salvo = JSON.parse(localStorage.getItem('luga') || '{}'); } catch { }
const CFG = { usuario: (qs.get('user') || salvo.usuario || '').replace(/^@/, ''), voz: qs.get('voz') || salvo.voz || '', auto: qs.get('auto') === '1' };
const GANHO = Math.max(.2, Math.min(5, parseFloat(qs.get('volume') || '2.2')));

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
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
sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024);
Object.assign(sol.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 }); sol.shadow.bias = -.0005;
scene.add(sol, sol.target);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .35; pm.dispose(); }
const ceu = montaCeu(scene);
const passaros = montaPassaros(scene);
const carros = montaCarros(scene);

// ---------------- rua infinita: trechos na frente são criados, os de trás são apagados
const trechos = new Map();
function atualizaRua(z) {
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
new GLTFLoader().load('models/luga.glb', (g) => {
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
function atualizaCamera(dt, t) {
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
function atualizaLuga(dt, t) {
  if (!luga.obj) return;
  luga.mixer.update(dt);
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

// ---------------- pessoas andando na calçada do outro lado da rua
const ROUPAS = [0xd63a2f, 0x7f9a3a, 0x9c6b3e, 0xa8a8a8, 0x6aa0e0, 0xb03060, 0xe0b040, 0x3a3a3a, 0x3fa39b, 0xe8dcc0, 0xb070c0, 0xe07a2a];
const PELES = [[1, 1, 1], [1.25, 1.18, 1.1], [1.55, 1.42, 1.3], [1.8, 1.62, 1.45], [.85, .85, .85]];
function recolorTex(img, roupa, pele) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  const rc = new THREE.Color(roupa); const R = rc.r * 255, G = rc.g * 255, B = rc.b * 255;
  let soma = 0, cont = 0;
  for (let i = 0; i < p.length; i += 16) { const r = p[i], gg = p[i + 1], b = p[i + 2]; if (b > r + 12 && b > gg) { soma += (r + gg + b) / 3; cont++; } }
  const media = cont ? soma / cont : 60;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], gg = p[i + 1], b = p[i + 2];
    if (b > r + 12 && b > gg) { const L = Math.min(1.6, (r + gg + b) / 3 / media) * 1.15; p[i] = Math.min(255, R * L); p[i + 1] = Math.min(255, G * L); p[i + 2] = Math.min(255, B * L); }
    else if (r > b + 18 && r >= gg) { p[i] = Math.min(255, r * pele[0]); p[i + 1] = Math.min(255, gg * pele[1]); p[i + 2] = Math.min(255, b * pele[2]); }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t;
}
const pedestres = [];
const N_PEDESTRES = 7;
new GLTFLoader().load('models/npc.glb', (g) => {
  const base = g.scene; base.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(base, true), h0 = box.max.y - box.min.y;
  let armScale = 1; base.traverse(o => { if (o.name === 'Armature') armScale = o.scale.x; });
  const clip = g.animations[0]; let passo = 1.5;
  // tira o deslocamento da animação (quem move a pessoa é o jogo) e mede a velocidade certa dos passos
  for (const tr of clip.tracks) if (/Hips\.position$/.test(tr.name)) { const v = tr.values, n = v.length; passo = Math.abs(v[n - 2] - v[1]) * armScale / h0 / clip.duration; for (let k = 0; k < n; k += 3) { v[k] = v[0]; v[k + 1] = v[1]; } }
  let srcMat = null; base.traverse(o => { if (o.isMesh) srcMat = o.material; });
  for (let k = 0; k < N_PEDESTRES; k++) {
    const m = cloneSkinned(base);
    const altura = 1.6 + Math.random() * .3, sc = altura / h0;
    const mat = srcMat.clone(); if (srcMat.map) mat.map = recolorTex(srcMat.map.image, ROUPAS[(k * 5) % ROUPAS.length], PELES[k % PELES.length]); mat.metalness = 0; mat.roughness = .9; mat.transparent = true;
    m.traverse(o => { if (o.isMesh) { o.material = mat; o.frustumCulled = false; o.castShadow = false; } });
    m.scale.setScalar(sc); m.position.y = -box.min.y * sc;
    const holder = new THREE.Group(); holder.add(m); scene.add(holder);
    const mixer = new THREE.AnimationMixer(m); const a = mixer.clipAction(clip); a.play(); a.time = Math.random() * clip.duration;
    // metade anda do outro lado da rua; a outra metade na calçada do Luga, lá atrás dele
    const ladoLuga = k % 2 === 0;
    const p = { obj: holder, mixer, mat, vel: passo * altura * (.9 + Math.random() * .15), dir: k % 3 ? -1 : 1, ladoLuga, x: ladoLuga ? 5.45 : -(4.1 + (k % 3) * .45), aparece: 1 };
    p.z = luga.z - 8 - k * 6;
    pedestres.push(p);
  }
}, undefined, (e) => relata('pedestres: ' + e.message));
function atualizaPedestres(dt) {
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
    p.mat.opacity = op; p.obj.visible = op > .01;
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
  v3.set(CALCADA_X, 1.95, luga.z).project(camera);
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
async function tocarAudio(texto, url) {
  let dur = Math.max(2.5, texto.length / 14);
  let tocou = false, fim; const acabou = new Promise(r => fim = r);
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
  await Promise.race([acabou, new Promise(r => setTimeout(r, (dur + 6) * 1000))]);
}

// ---------------- fila de falas (o servidor manda; esta tela toca e avisa quando terminou)
const fila = []; let tocando = false; const vistas = new Set();
function recebeFala(f) { if (vistas.has(f.id)) return; vistas.add(f.id); if (vistas.size > 300) vistas.clear(); if (f.tipo === 'presente') { const i = fila.findIndex(x => x.tipo !== 'presente'); if (i >= 0) fila.splice(i, 0, f); else fila.push(f); } else fila.push(f); proxima(); }
async function proxima() {
  if (tocando || !fila.length || !luga.obj) { if (!luga.obj && fila.length) setTimeout(proxima, 500); return; }
  tocando = true;
  const f = fila.shift();
  const presente = f.tipo === 'presente';
  mostraBalao(f);
  if (presente) {
    // muda o semblante: pulinho de alegria, confete e dança enquanto fala
    luga.modo = 'feliz'; luga.falando = true; toca('feliz', .2); confete();
    setTimeout(() => { if (luga.modo === 'feliz') toca('dancar', .3); }, 1100);
    await new Promise(r => setTimeout(r, 700));
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => setTimeout(r, 5000))]);
    if (f.tamanho === 'grande' || f.tamanho === 'enorme') { confete(); await new Promise(r => setTimeout(r, 1500)); }
    // e na mesma hora já fecha a cara e volta a andar
    luga.falando = false; luga.modo = 'fechaCara'; luga.ate = tTot + 1.6; toca('bravo', .25);
  } else {
    luga.falando = true; toca(f.tipo === 'monologo' ? (Math.random() < .5 ? 'falar' : 'bravo') : 'falar', .3);
    await Promise.all([tocarAudio(f.resposta, f.audio), new Promise(r => setTimeout(r, Math.max(2500, (f.pergunta || '').length * 70)))]);
    luga.falando = false; luga.modo = 'andar'; luga.prox = tTot + 12 + Math.random() * 14; toca('andar', .4);
  }
  balao.classList.remove('entra'); balao.classList.add('sai');
  setTimeout(() => { balao.classList.remove('sai'); if (!tocando) escondeBalao(); }, 300);
  if (f.onDone) f.onDone();
  await new Promise(r => setTimeout(r, 450));
  tocando = false; proxima();
}

// ---------------- conexão com o servidor
const statusEl = document.getElementById('status');
function status(t, ok) { statusEl.textContent = t; statusEl.className = ok ? 'ok' : ''; statusEl.style.opacity = 1; clearTimeout(status.tm); status.tm = setTimeout(() => statusEl.style.opacity = 0, 9000); }
let sock = null;
function relata(t) { console.warn(t); try { sock && sock.emit('log', t); } catch { } }
function iniciar(teste) {
  const usuario = document.getElementById('in-user').value.trim().replace(/^@/, '');
  const voz = document.getElementById('in-voz').value.trim();
  if (!teste && !usuario) { document.getElementById('in-user').focus(); return; }
  try { localStorage.setItem('luga', JSON.stringify({ usuario, voz })); } catch { }
  document.getElementById('inicio').style.display = 'none';
  amplifica(); ligaMusica();
  if (!window.io) { status('Sem servidor: abrindo só o cenário'); return; }
  sock = window.io();
  sock.on('connect', () => sock.emit('iniciar', { usuario, voz, teste }));
  sock.on('status', (s) => status(s.texto, s.ok));
  sock.on('papel', (p) => { somDaFala = !!p.voz; if (somDaFala) ligaMusica(); else musica.pause(); });
  sock.on('fala', (f) => { f.onDone = () => sock.emit('tocou', f.id); recebeFala(f); });
  if (teste) {
    const b = document.getElementById('testes'); b.style.display = 'flex';
    b.querySelector('[data-t=c]').onclick = () => sock.emit('testeComentario');
    b.querySelector('[data-t=p]').onclick = () => sock.emit('testePresente', 1);
    b.querySelector('[data-t=g]').onclick = () => sock.emit('testePresente', 50);
  }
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
