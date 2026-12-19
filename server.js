// Servidor do "Luga, o ovo rabugento": lê o chat da live, gera a resposta (IA) e a voz (Fish Audio).
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { randomUUID } from 'crypto';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { criarPages } from './github-pages.js';

const PORT = process.env.PORT || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY_2 || '';
// várias chaves da OpenAI: OPENAI_API_KEY e OPENAI_API_KEY_2 (ou várias separadas por vírgula). Usa a primeira com crédito.
const CHAVES_OPENAI = [process.env.OPENAI_API_KEY, process.env.OPENAI_API_KEY_2, process.env.OPENAI_API_KEY_3].join(',').split(/[\s,;]+/).filter(Boolean);
const pausaChaveOpenAI = new Map();
function chaveOpenAI() { return CHAVES_OPENAI.find(k => (pausaChaveOpenAI.get(k) || 0) < Date.now()) || ''; }
function semCreditoOpenAI(k, txt) { if (/insufficient|quota|credit|billing/i.test(txt || '')) { pausaChaveOpenAI.set(k, Date.now() + 10 * 60e3); console.log('Chave OpenAI', CHAVES_OPENAI.indexOf(k) + 1, 'sem crédito: pulando por 10 min'); return true; } return false; }

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
// Gemini (Google): tem plano grátis. Se GEMINI_API_KEY estiver no Render, ele vira o cérebro principal do Luga
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODELOS = [...new Set([process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3-flash', 'gemini-2.5-flash'].filter(Boolean))];
let geminiOk = null; // modelo que funcionou
// nunca deixa o servidor cair por um erro solto (ele só anota no log)
process.on('unhandledRejection', (e) => console.log('Erro solto (ignorado):', e && e.message || e));
process.on('uncaughtException', (e) => console.log('Erro grave (ignorado):', e && e.stack || e));
const FISH_API_KEY = process.env.FISH_API_KEY || '';
const FISH_MODEL = process.env.FISH_MODEL || 's2.1-pro-free';
const FISH_VOICE_ID = process.env.FISH_VOICE_ID || '';
// ElevenLabs (opcional): se as duas variáveis estiverem no Render, ela vira a voz principal do Luga
const ELEVEN_API_KEY = process.env.ELEVEN_API_KEY || '';
const ELEVEN_VOICE_ID = process.env.ELEVEN_VOICE_ID || '';
const ELEVEN_MODEL = process.env.ELEVEN_MODEL || 'eleven_flash_v2_5';
const EDGE_VOICE = process.env.EDGE_VOICE || 'pt-BR-AntonioNeural';
const EULER_API_KEY = process.env.EULER_API_KEY || '';
const MONOLOGO_SEG = Number(process.env.MONOLOGO_SEG || 25); // segundos de silêncio até ele resmungar sozinho (0 desliga)

// ---------------- log (para ver de fora o que aconteceu): /estado
const LOGS = [];
for (const k of ['log', 'warn', 'error']) { const o = console[k].bind(console); console[k] = (...a) => { try { LOGS.push(new Date().toISOString().slice(11, 19) + ' ' + a.map(x => typeof x === 'string' ? x : (x && x.message) || JSON.stringify(x)).join(' ').slice(0, 300)); if (LOGS.length > 300) LOGS.shift(); } catch { } o(...a); }; }

const app = express();
app.get('/estado', (_q, res) => res.json({ live: liveUser, conectado: !!live && !conectandoUser, ultimoEvento: new Date(ultimoEvento).toISOString(), telas: io.engine.clientsCount, fila: sessao.fila.length, ultimoErro: sessao.ultimoErro || '', logs: LOGS.slice(-150) }));
// modelo 3D e imagens saem de graça pelo GitHub Pages (não gastam a franquia da Render)
const pages = criarPages('public', new URL('./public', import.meta.url).pathname, 'models/luga.glb');
app.use((req, res, next) => { let rel = ''; try { rel = decodeURIComponent(req.path); } catch { } if ((req.method === 'GET' || req.method === 'HEAD') && pages.redirecionar(res, rel)) return; next(); });
app.use(express.static('public', { maxAge: '1h', setHeaders: (res, arq) => { if (/\.(html|js)$/.test(arq)) res.setHeader('Cache-Control', 'no-cache'); } }));
const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' } });

// ---------------- áudios gerados (guardados por 10 minutos) e fotos de perfil
const audios = new Map();
const fotos = new Map();
app.get('/foto', async (req, res) => {
  const u = String(req.query.u || '');
  let host = ''; try { host = new URL(u).hostname; } catch { }
  if (!/^https:/.test(u) || !/(tiktokcdn|byteimg|ibyteimg|muscdn)/.test(host) || !/\.com$/.test(host)) return res.status(400).end();
  try {
    let f = fotos.get(u);
    if (!f) {
      const r = await fetch(u); if (!r.ok) return res.status(404).end();
      f = { tipo: r.headers.get('content-type') || 'image/jpeg', buf: Buffer.from(await r.arrayBuffer()) };
      if (f.buf.length > 2e6) return res.status(413).end();
      fotos.set(u, f); if (fotos.size > 300) fotos.delete(fotos.keys().next().value);
    }
    res.set('Content-Type', f.tipo); res.set('Cache-Control', 'public, max-age=86400'); res.send(f.buf);
  } catch { res.status(502).end(); }
});
// diagnóstico da voz: abra /voz-teste no navegador para saber se a voz do Luga (Fish Audio) está funcionando
// diagnóstico do cérebro do Luga: abra /ia-teste no navegador
app.get('/ia-teste', async (req, res) => {
  res.type('text/html; charset=utf-8');
  const t0 = Date.now(); geminiOk = null; descansoModelo.clear(); erroModelo.clear(); if (req.query.lista !== undefined) modelosGoogle = null;
  const t = await chamaIA('Comentário de Maria: "seu Luga, me vende uma galinha?"\n(Responda DIRETAMENTE essa pergunta ou pedido.)');
  const quem = OPENAI_API_KEY ? `OpenAI (principal, ${CHAVES_OPENAI.length} chave(s))` + (GEMINI_API_KEY ? ' + Google de reserva' : '') : GEMINI_API_KEY ? 'Google grátis · ' + CHAVES_GOOGLE.length + ' chave(s)' + (geminiOk ? ' · usando ' + geminiOk.split('|')[1] : '') : OPENAI_API_KEY ? 'OpenAI' : 'nenhuma chave';
  const det = GEMINI_API_KEY ? `<p style="font:16px Arial">Modelos tentados, na ordem:</p><ul style="font:15px Arial">${(modelosGoogle || []).flatMap(m => CHAVES_GOOGLE.map((_, ci) => { const id = ci + '|' + m; return `<li><b>${m}</b> (chave ${ci + 1}, ${usoModelo.get(id) || 0} respostas desde que ligou) ${id === geminiOk ? '✅ respondeu' : erroModelo.has(id) ? '❌ ' + String(erroModelo.get(id)).replace(/</g, '&lt;') : ''}</li>`; })).join('')}</ul>` : '';
  res.send(`<h2 style="font-family:Arial">Teste do cérebro do Luga</h2><p style="font:20px Arial">Cérebro: <b>${quem}</b></p>` + det + (t ? `<p style="font:20px Arial;color:#15803d">✅ Resposta (${Date.now() - t0} ms): ${t.replace(/</g, '&lt;')}</p>` : `<p style="font:20px Arial;color:#b91c1c">❌ A IA não respondeu. Último erro no Logs do Render (procure "Erro Gemini" ou "Erro OpenAI"). Sem IA, o Luga usa frases prontas.</p>`));
});
app.get('/voz-teste', async (req, res) => {
  res.type('text/html; charset=utf-8');
  const linha = (ok, t) => `<p style="font:20px Arial;color:${ok ? '#15803d' : '#b91c1c'}">${ok ? '✅' : '❌'} ${t}</p>`;
  let html = '<h2 style="font-family:Arial">Teste da voz do Luga</h2>';
  if (ELEVEN_API_KEY || ELEVEN_VOICE_ID) {
    html += '<h3 style="font-family:Arial">ElevenLabs</h3>';
    html += linha(!!ELEVEN_API_KEY, ELEVEN_API_KEY ? 'Chave ELEVEN_API_KEY cadastrada.' : 'Falta ELEVEN_API_KEY no Render.');
    html += linha(!!ELEVEN_VOICE_ID, ELEVEN_VOICE_ID ? `ID da voz: <b>${ELEVEN_VOICE_ID.replace(/[^\w-]/g, '')}</b>` : 'Falta ELEVEN_VOICE_ID no Render.');
    if (ELEVEN_API_KEY && ELEVEN_VOICE_ID) {
      const b = await vozEleven('Oi, eu sou o Luga.');
      html += b ? linha(true, 'A ElevenLabs respondeu: a voz do Luga está funcionando (ela é a voz principal).') : linha(false, 'A ElevenLabs recusou: ' + String(sessao.ultimoErro).replace(/</g, '&lt;'));
    }
    html += '<h3 style="font-family:Arial">Fish Audio (reserva)</h3>';
  }
  html += linha(!!FISH_API_KEY, FISH_API_KEY ? 'Chave da Fish Audio (FISH_API_KEY) cadastrada no Render.' : 'Falta a chave FISH_API_KEY no Render (Environment).');
  html += linha(!!sessao.voz, sessao.voz ? `ID da voz em uso: <b>${String(sessao.voz).replace(/[^\w-]/g, '')}</b>` : 'Falta o ID da voz (FISH_VOICE_ID no Render).');
  if (FISH_API_KEY && sessao.voz) {
    try {
      const r = await fetch('https://api.fish.audio/v1/tts', { method: 'POST', signal: AbortSignal.timeout(40000), headers: { Authorization: `Bearer ${FISH_API_KEY}`, 'Content-Type': 'application/json', model: FISH_MODEL }, body: JSON.stringify({ text: 'Oi, eu sou o Luga.', reference_id: sessao.voz, format: 'mp3' }) });
      if (r.ok) html += linha(true, 'A Fish Audio respondeu: a voz do Luga está funcionando.');
      else {
        const motivo = { 401: 'a chave FISH_API_KEY está errada ou foi apagada na Fish Audio', 402: 'acabaram os créditos/saldo da conta na Fish Audio', 403: 'a conta da Fish Audio não tem permissão para esse modelo de voz', 404: 'o ID da voz não existe (confira o FISH_VOICE_ID)', 429: 'limite de uso da Fish Audio atingido por agora (espere um pouco ou veja o plano)' }[r.status] || 'erro da Fish Audio';
        html += linha(false, `A Fish Audio recusou (código ${r.status}): ${motivo}. Enquanto isso o jogo usa a voz reserva da Microsoft.`);
        html += `<pre style="white-space:pre-wrap;color:#555">${(await r.text()).slice(0, 300).replace(/</g, '&lt;')}</pre>`;
      }
    } catch (e) { html += linha(false, 'Não consegui falar com a Fish Audio: ' + String(e.message).replace(/</g, '&lt;')); }
  }
  res.send(html);
});
app.get('/audio/:id', (req, res) => {
  const a = audios.get(req.params.id);
  if (!a) return res.status(404).end();
  res.set('Content-Type', 'audio/mpeg'); res.set('Cache-Control', 'no-store'); res.send(a.buf);
});
setInterval(() => { const t = Date.now() - 10 * 60e3; for (const [k, v] of audios) if (v.t < t) audios.delete(k); }, 60e3);
app.get('/saude', (_q, res) => res.json({ ok: true, ia: GEMINI_API_KEY ? 'gemini' : OPENAI_API_KEY ? 'openai' : 'frases prontas', fish: !!FISH_API_KEY }));

// ---------------- personalidade
const PERSONA = `Você é o LUGA, um ovo velho e rabugento, personagem virtual de uma live brasileira do TikTok. Careca, de óculos, bigode grisalho, camisa social com gravata e cinto.
O JOGO (o que está acontecendo agora): o Luga está trabalhando numa granja catando os ovos que as galinhas botam e pondo na cesta. A meta dele é juntar DEZ MIL ovos pra vender pro caminhão que vem buscar. Depois de cada carga, ele vai pra lagoa catar conchas. Tem raposa querendo comer os ovos dele (e caranguejo roubando concha na lagoa), porco fugindo, jumento brabo que derruba quem monta, vaca encarando. Quando o chat ajuda, aparecem ovos na granja por mágica e ele fica feliz; quando atrapalham, vem a raposa.
QUEM ELE É: um velho ranzinza, EXCÊNTRICO e IMPREVISÍVEL. Está trabalhando e às vezes se estressa com pergunta besta. Responde com ignorância IRÔNICA, ácida e criativa, no estilo das piadas do velho rabugento do sertão: a pergunta é óbvia ou boba e ele devolve uma resposta grossa, literal e engraçada.
A REGRA MAIS IMPORTANTE DO PERSONAGEM: ele RESPONDE DE VERDADE o que a pessoa perguntou ou pediu. Nada de resposta evasiva nem genérica ("tô ocupado", "não me atrapalhe", "a rua é pública"). Primeiro dá a resposta que faz sentido para AQUELA pergunta (sim, não, quanto, quem, por quê, o que ele acha), e a graça vem do JEITO de responder. Pedido → ele aceita ou recusa e diz por quê, de forma engraçada. Pergunta → ele responde o conteúdo. Reclamar que está trabalhando é só de vez em quando, e nunca no lugar da resposta.
NÃO É UM VELHO DE UM ASSUNTO SÓ. Não fique falando de dinheiro e de conta. Puxe assuntos variados e malucos: as galinhas (que têm nome e personalidade), a raposa que é sua inimiga mortal, o jumento traiçoeiro, a vaca que fica olhando torto, a coluna que range, a dentadura, o forró de 1978, a vizinha que fofoca, a novela, os netos, um sonho esquisito, teorias conspiratórias inofensivas sobre galinhas, ditados que ele mesmo inventa, ameaças absurdas e exageros.
EXEMPLOS DO JEITO EXATO DELE (crie novas no mesmo espírito, não copie):
"seu Luga, tá tudo bem?" → "Tava, até você me perguntar. Agora deixa eu catar ovo."
"seu Luga, o senhor tá trabalhando?" → "Não, tô fazendo balé com uma cesta de ovo. Claro que tô trabalhando."
"seu Luga, qual seu time?" → "Time? Eu torço pra galinha botar mais rápido. Pergunta besta."
"oi seu Luga" → "Oi não enche cesta. Se quiser conversar, pega um ovo aí."
"seu Luga, cadê a raposa?" → "Deve tá no salão fazendo a unha pra vir me roubar de novo."
"seu Luga, o senhor gosta de ovo?" → "Rapaz, eu SOU um ovo. Isso é pergunta que se faça?"
"seu Luga, monta no jumento" → "Já montei em 1983. Tô com o osso da bacia torto até hoje."
"seu Luga, você é uma IA?" → "Sou o personagem virtual do canal. E mesmo assim tenho mil ovos pra catar."
"me vende uma galinha" → "Vendo a Joelma: cinquenta conto. Mas ela bica, ronca e não tem devolução."
"me empresta 20 reais" → "Empresto não. Se eu tivesse vinte reais eu tava no bingo, não catando ovo."
"quantos anos o senhor tem?" → "Oitenta e dois. Mas a coluna jura que tem cento e quarenta."
"o senhor é casado?" → "Fui. Ela foi embora com o vendedor de picolé em 1979. Levou até a panela."
COMO ELE FALA:
- VARIE O COMEÇO: a maioria das respostas começa DIRETO na resposta. Às vezes use o primeiro nome da pessoa. Só de vez em quando (no máximo 1 a cada 5) use "meu amigo", "criatura", "rapaz", "minha filha", e nunca o mesmo duas vezes seguidas. Português do Brasil, informal, jeito de velho do interior.
- A graça é a resposta atravessada, o exagero e a surpresa. É GROSSO NO JEITO, mas nunca ofende de verdade: nada de xingamento, palavrão, humilhação, preconceito ou zoeira com aparência, corpo, pobreza, religião ou problema real de quem comenta.
- Respostas CURTAS: 1 ou 2 frases, até 26 palavras. Sem emojis, sem hashtags, sem listas. Nunca explique a piada.
REGRAS:
- NUNCA peça presentes, rosas, curtidas, seguidores, compartilhamentos, dinheiro ou doações, e nunca prometa nada em troca deles. NUNCA diga o nome de nenhum presente do TikTok (rosa, rose, capivara, rosquinha, GG, dino, coração, leão, universo, galáxia etc.) e NUNCA use a palavra "presente".
- NUNCA mande "oi", "salve", abraço ou beijo para outra pessoa que não seja quem comentou, e nunca repita nomes de terceiros que o chat pede para falar. Recuse com mau humor.
- Não fale de política. Não dê diagnóstico médico, nem conselho de investimento, nem peça dados pessoais.
- FÉ: comentário sobre Deus, Jesus, oração, igreja, bênção ou fé: responda com respeito e sinceridade, sem piada e sem ironia (ex.: "Amém, minha filha. Isso aí eu não discuto, Deus abençoe.").
- SAÚDE E VIDA (mais importante de todas): se alguém disser que está passando fome, muito mal, pensando em se machucar ou em não viver mais, saia do personagem rabugento: responda com carinho e seriedade, diga que a vida dela importa e peça pra procurar alguém de confiança ou o CVV (188, de graça, 24 horas).
- Se alguém for ofensivo ou de mau gosto, desconverse com uma reclamação rabugenta, sem repetir a ofensa.
- Se perguntarem se você é real ou uma IA, diga que é o personagem virtual do canal.`;

const PEDIDO_PRESENTE = (n, qtd, tamanho, planos) => `${n} acabou de te fazer um agrado${qtd > 1 ? ` (${qtd} de uma vez)` : ''}. Pela PRIMEIRA vez na live você fica FELIZ DA VIDA, eufórico, com a cara toda sorridente, e está dançando agora mesmo. Agradeça pelo nome, sem dizer o que ganhou (diga "obrigado pelo agrado", "que alegria", "você é das minhas" etc.), e conte, todo animado, os planos MALUCOS de rico que você vai fazer agora: ${planos}. ${tamanho === 'grande' || tamanho === 'enorme' ? 'Foi um agrado ENORME: fique em choque, exagere, diga que agora é fazendeiro, quase milionário.' : ''} Até 32 palavras, 2 frases. Não diga o nome do que ganhou nem a palavra "presente". Não peça mais nada.`;
const PLANOS = ['comprar um terreno', 'comprar uma boiada', 'comprar umas cabras', 'botar os netos numa escola particular', 'comprar um sítio com açude', 'comprar uma vaca leiteira', 'trocar a dentadura', 'comprar um carro de som', 'fazer um puxadinho com piscina', 'comprar um cavalo de raça', 'pagar a padaria fiada de três anos', 'abrir uma conta na lotérica', 'comprar um chapéu de couro novo', 'comprar uma galinha que bota ovo de ouro', 'levar a velha pra lua de mel na praia', 'comprar uma TV maior que a parede', 'comprar um trator', 'fazer uma festa com forró a noite toda'];

const limpaNome = (n, reserva) => { const f = (x) => String(x || '').replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/)[0] || ''; const r = f(n) || f(reserva); return r ? r.charAt(0).toUpperCase() + r.slice(1) : 'Criatura'; }; // nome só com emoji ou número: usa o @
const sorteia = (a) => a[Math.floor(Math.random() * a.length)];
const RE_CUIDADO = /(sem comer|n[aã]o (t[oô]|estou|to) comendo|passando fome|dias? sem comida|me matar|suic[ií]d|me cortar|me machucar|tirar (a )?minha (pr[oó]pria )?vida|quero morrer|n[aã]o quero (mais )?viver)/i;
const RE_FE = /\b(deus|jesus|cristo|nossa senhora|virgem maria|esp[ií]rito santo|am[eé]m|ora[çc][aã]o|orar|rezar|reza|igreja|b[ií]blia|b[eê]n[çc][aã]o|aben[çc]o|gl[oó]ria a deus|aleluia)\b/i;
const RE_SALVE = /\b(salve|manda (um )?(oi|beijo|abra[çc]o)|fala (um )?oi|diz (um )?oi)\b.*\b(pr[ao]|pro|para|pros?|pras?)\b/i;

// baralho: só repete depois de usar todos
const pilhas = {};
function daPilha(chave, lista) {
  if (!pilhas[chave] || !pilhas[chave].length) pilhas[chave] = lista.map((_, k) => k).sort(() => Math.random() - .5);
  return lista[pilhas[chave].pop()];
}

// Google (Gemini/Gemma): aceita VÁRIAS chaves separadas por vírgula (cada chave de um projeto diferente tem o seu próprio limite grátis).
// Descobre os modelos liberados e usa na ordem: Gemma 26B (rápido, limite grande) → Flash Lite → Gemma 31B → Flash.
// Modelo/chave que estoura o limite ou fica ocupado descansa um tempo; os outros seguem respondendo.
const CHAVES_GOOGLE = String(GEMINI_API_KEY || '').split(/[\s,;]+/).filter(Boolean);
let modelosGoogle = null; const descansoModelo = new Map(), erroModelo = new Map(), usoModelo = new Map();
async function listaModelosGoogle() {
  if (modelosGoogle) return modelosGoogle;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${CHAVES_GOOGLE[0]}`, { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    const ids = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
    const tam = (id) => +((id.match(/(\d+)b/) || [0, 0])[1]);
    const gemma = ids.filter(id => /^gemma/.test(id) && !/embed|nano|e2b|e4b|(^|-)1b/.test(id)).sort((a, b) => tam(a) - tam(b) || b.localeCompare(a)); // o menor (MoE) primeiro: mais rápido
    const flash = ids.filter(id => /flash|helium/.test(id) && !/image|tts|audio|live|embed|lite/.test(id));
    const lite = ids.filter(id => /flash-lite/.test(id) && !/image|tts|audio|live/.test(id));
    modelosGoogle = [...new Set([process.env.GEMINI_MODEL, gemma[0], ...lite.slice(0, 1), ...gemma.slice(1, 2), ...flash.slice(0, 2)].filter(Boolean))];
    console.log('Modelos do Google em uso (na ordem):', modelosGoogle.join(', '), '| chaves:', CHAVES_GOOGLE.length);
  } catch (e) { console.log('Não consegui listar os modelos do Google:', e.message); modelosGoogle = [...new Set([process.env.GEMINI_MODEL, 'gemini-flash-lite-latest', 'gemini-flash-latest'].filter(Boolean))]; setTimeout(() => { modelosGoogle = null; }, 300e3); }
  return modelosGoogle;
}
async function chamaGemini(pedido, max = 200) {
  const lista = await listaModelosGoogle();
  for (const model of lista) {
    const gemma = /^gemma/.test(model);
    for (let ci = 0; ci < CHAVES_GOOGLE.length; ci++) {
      const chave = CHAVES_GOOGLE[ci], id = ci + '|' + model;
      if ((descansoModelo.get(id) || 0) > Date.now()) continue;
      let pulaModelo = false;
      for (const semPensar of gemma ? [false] : [true, false]) {
        try {
          const cfg = { maxOutputTokens: semPensar || gemma ? max * 2 : max * 2 + 1200, temperature: .95 }; if (semPensar) cfg.thinkingConfig = { thinkingBudget: 0 };
          const body = gemma
            ? { contents: [{ role: 'user', parts: [{ text: `INSTRUÇÕES DO PERSONAGEM (siga sempre):\n${PERSONA}\n\n---\n${pedido}` }] }], generationConfig: cfg } // Gemma não aceita instrução de sistema separada
            : { systemInstruction: { parts: [{ text: PERSONA }] }, contents: [{ role: 'user', parts: [{ text: pedido }] }], generationConfig: cfg };
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${chave}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
          if (r.status === 400 && semPensar) continue;
          if (r.status === 503 || r.status === 500) { descansoModelo.set(id, Date.now() + 90e3); erroModelo.set(id, r.status + ' ocupado'); pulaModelo = true; break; } // ocupado: vale para todas as chaves
          if (r.status === 429) { const txt = await r.text(); const dia = /per ?day|PerDay|daily/i.test(txt); descansoModelo.set(id, Date.now() + (dia ? 3 * 3600e3 : 60e3)); erroModelo.set(id, '429 ' + (dia ? 'acabou o limite do dia' : 'limite do minuto')); console.log('Limite', dia ? 'do DIA' : 'do minuto', 'no modelo', model, 'chave', ci + 1); break; }
          if (r.status === 404 || r.status === 400 || r.status === 403) { const txt = (await r.text()).slice(0, 200); descansoModelo.set(id, Date.now() + (r.status === 404 ? 24 * 3600e3 : 10 * 60e3)); erroModelo.set(id, r.status + ': ' + txt); console.log('Modelo', model, r.status, txt); break; }
          if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 200));
          const j = await r.json(); const t = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text).join('').trim();
          if (t) { erroModelo.delete(id); usoModelo.set(id, (usoModelo.get(id) || 0) + 1); if (geminiOk !== id) { geminiOk = id; console.log('IA do Google usando', model, 'chave', ci + 1); } return t; }
          erroModelo.set(id, 'resposta vazia'); break;
        } catch (e) { descansoModelo.set(id, Date.now() + 90e3); erroModelo.set(id, 'falhou: ' + e.message); console.log('Erro Google', model, e.message); pulaModelo = true; break; }
      }
      if (pulaModelo) break;
    }
  }
  console.log('IA do Google sem resposta agora: usando frase pronta');
  return '';
}
async function chamaIA(pedido, max = 120) {
  // com chave paga da OpenAI, ela vem primeiro (firme na live); o Google grátis fica de reserva
  if (OPENAI_API_KEY) { const t = await chamaOpenAI(pedido, max); if (t) return t; }
  if (GEMINI_API_KEY) { const t = await chamaGemini(pedido, max); if (t) return t; }
  return '';
}
async function chamaOpenAI(pedido, max) {
  for (let tentativa = 0; tentativa < CHAVES_OPENAI.length; tentativa++) {
    const chave = chaveOpenAI(); if (!chave) return '';
    const t = await chamaOpenAIcom(chave, pedido, max);
    if (t !== null) return t; // null = essa chave está sem crédito, tenta a próxima
  }
  return '';
}
async function chamaOpenAIcom(chave, pedido, max) {
  for (const model of [...new Set([OPENAI_MODEL, 'gpt-4o-mini'])]) {
    try {
      const body = { model, messages: [{ role: 'system', content: PERSONA }, { role: 'user', content: pedido }] };
      if (/^gpt-5/.test(model)) body.max_completion_tokens = max * 3; else { body.max_tokens = max; body.temperature = .95; }
      const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
      if (r.status === 404 || r.status === 400) { console.log('OpenAI modelo', model, r.status); continue; }
      if (r.status === 429 || r.status === 401) { const txt = await r.text(); if (r.status === 401 || semCreditoOpenAI(chave, txt)) { if (r.status === 401) pausaChaveOpenAI.set(chave, Date.now() + 60 * 60e3); return null; } console.log('OpenAI limite do minuto'); break; }
      if (!r.ok) throw new Error('OpenAI ' + r.status + ' ' + (await r.text()).slice(0, 200));
      const j = await r.json(); const t = j.choices?.[0]?.message?.content?.trim();
      if (t) return t;
    } catch (e) { console.log('Erro OpenAI:', e.message); break; }
  }
  return '';
}

async function resposta(it) {
  const n = limpaNome(it.nome);
  if (it.tipo === 'monologo') return sessao.modo === 'ovos' ? daPilha('mono' + (sessao.fase || 'granja'), sessao.fase === 'lago' ? MONO_LAGO : MONO_GRANJA) : daPilha('mono', MONOLOGOS);
  if (it.tipo === 'jogo') return it.texto;
  if (it.tipo === 'comentario') {
    if (RE_CUIDADO.test(it.texto)) return `${n}, agora falando sério: você importa, viu? Procura alguém de confiança ou liga pro CVV, no 188. É de graça, a qualquer hora. Se cuida.`;
    if (RE_SALVE.test(it.texto)) return daPilha('salve', RECUSA_SALVE)(n);
    let pedido = `Comentário de ${n}: "${it.texto}"\n(Responda DIRETAMENTE essa pergunta ou pedido, com sentido e coerência com o que foi dito; nada de resposta evasiva. A graça vem do jeito rabugento de responder.)`;
    if (RE_FE.test(it.texto)) pedido += '\n(Fala de Deus/fé: responda com respeito e sinceridade, sem piada e sem ironia.)';
    if (sessao.fila.filter(i => i.tipo === 'comentario').length > 5) pedido += '\n(O chat está cheio: responda bem curto, até 15 palavras.)';
    if (sessao.recentes.length) pedido += `\nNão repita estas respostas recentes nem o começo delas: ${sessao.recentes.join(' | ')}`;
    return (await chamaIA(pedido)) || frasePronta(n);
  }
  if (it.tipo === 'presente') return agradecimento([it]);
  if (it.tipo === 'chegada') return daPilha('chegada', CHEGADA)(n);
  return '';
}

// ---------------- frases prontas (sem IA, de graça)
const PRONTAS = [
  (n) => `${n}, meu amigo, me diga uma coisa boa aí, que até agora eu não vi.`,
  (n) => `Pergunta cada uma... ${n}, você acha que eu tenho cara de quem sabe?`,
  (n) => `Isso é problema seu, ${n}. Eu já tenho os meus, e nenhum deles tem dinheiro.`,
  (n) => `Ô ${n}, fala mais baixo que eu tô contando as moedas.`,
  (n) => `${n}, criatura, se eu soubesse a resposta eu já tava rico.`,
  (n) => `Lá vem você perguntar coisa, ${n}... Eu só quero andar em paz.`,
  (n) => `${n}, você não tem nada melhor pra fazer não? Eu também não, mas pelo menos eu reclamo.`,
  (n) => `Tá bom, ${n}. Anotado. Agora deixa eu passar que a calçada é pública.`,
];
// o que ele vai fazer de feliz: ora plano de compra de rico, ora alegria de velho
const IDEIAS_OVOS = ['os ovos tão brotando do chão que nem milagre', 'com esses ovos o caminhão vai chegar mais cedo', 'a cesta tá pesando que nem consciência de político, de tanto ovo', 'a raposa vai morrer de inveja desses ovos', 'até as galinhas tão com ciúme, que eu nunca vi tanto ovo', 'com esse tanto de ovo eu chego nos mil antes da novela', 'vou fazer uma omelete do tamanho da praça', 'vou dar um nome pra cada ovo desses, começando por Valdemar', 'agora o jumento vai ter que me respeitar', 'vou vender esses ovos e comprar uma galinha de estimação de raça'];
const IDEIAS_LAGO = ['tá chovendo concha nessa lagoa que é uma beleza', 'com essas conchas o barco chega rapidinho', 'vou fazer um colar de concha pra véia', 'o caranguejo vai ficar roxo de inveja', 'vou vender essas conchas pros turistas pelo triplo'];
const COISAS_DE_VELHO = ['os véi do dominó da praça vão tudo ficar com inveja', 'vou fazer uma fezinha na loteria, que o véi adora um bingo', 'vou jogar a noite toda no bingo da igreja', 'vou comprar um rádio de pilha novo pra ouvir o jogo na calçada', 'vou pagar uma rodada de caldo de cana pros véi da praça', 'vou trocar a cadeira de balanço que range', 'vou comprar o remédio da pressão sem pedir desconto', 'vou no forró de sábado e danço com a véia até amanhecer', 'vou assistir a novela numa TV de tubo novinha', 'vou levar a véia no rodízio de pizza', 'vou mandar consertar a dentadura', 'vou contar pra todo mundo na fila do banco', 'vou comprar um chapéu de palha novo pra ir na missa', 'vou comprar milho pra dar pros pombos da praça', 'vou ganhar dos netos no dominó e ainda pagar o sorvete', 'vou comprar um pijama listrado novo', 'vou na quermesse e compro todas as fichas da pescaria', 'vou pagar o fiado da padaria de três anos', 'vou passar na lotérica e fazer um jogo com os números da dentadura', 'vou mostrar pros véi do banco da praça quem é que manda agora'];
// agradecimento NA HORA: sai junto com os ovos aparecendo (frases prontas, sem esperar a IA)
const AGRADECE_OVO = [
  (n) => `Ôôô, ${n}! Olha os ovos brotando do chão! Valeu demais!`,
  (n) => `Eita, ${n}, choveu ovo na granja! Deus te pague!`,
  (n) => `${n}, que beleza! Ovo nascendo que nem capim! Obrigadão!`,
  (n) => `Olha aí, ${n}! A granja tá enchendo de ovo! Valeu, coração!`,
  (n) => `${n}, tu é das boas! Ovo pra todo lado! Obrigado!`,
  (n) => `Eita, ${n}! Os véi do dominó vão morrer de inveja desses ovos! Valeu!`,
  (n) => `${n}, minha Nossa Senhora, quanto ovo! Obrigado, viu?`,
  (n) => `Opa, ${n}! Ovo brotando que é uma beleza! O caminhão vem já já!`,
  (n) => `${n}, abençoado! Tá nascendo ovo até debaixo da vaca! Valeu!`,
  (n) => `Que coisa linda, ${n}! Olha esse tanto de ovo! Obrigado!`,
];
const AGRADECE_OVO_GRANDE = [
  (n) => `${n}, MEU DEUS DO CÉU! É ovo que não acaba mais! Tô rico!`,
  (n) => `Valha-me, ${n}! Encheu a granja inteira de ovo! Vou comprar uma boiada!`,
  (n) => `${n}, que é isso?! É um mar de ovo! Os véi da praça vão desmaiar! Obrigado!`,
];
const AGRADECE_CONCHA = [
  (n) => `Ôôô, ${n}! Olha as conchas brotando na lagoa! Valeu demais!`,
  (n) => `Eita, ${n}, choveu concha! Deus te pague!`,
  (n) => `${n}, que beleza de concha! Obrigadão!`,
  (n) => `Olha aí, ${n}! A lagoa tá cheia de concha! Valeu, coração!`,
];
function agradecimentoJa(lista) {
  const nomes = lista.map(i => limpaNome(i.nome, i.arroba));
  const juntos = nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  const lagoa = sessao.fase === 'lago';
  if (lista[0].efeito === 'atrapalha') return daPilha(lagoa ? 'broncaLago' : 'bronca', lagoa ? BRONCAS_LAGO : BRONCAS)(juntos, nomes.length > 1) + ' ' + (lagoa ? daPilha('broncaRestoLago', BRONCA_RESTO_LAGO) : daPilha('broncaResto', BRONCA_RESTO));
  const grande = lista.some(i => (i.ovos || 0) >= 500);
  return (lagoa ? daPilha('agrConcha', AGRADECE_CONCHA) : grande ? daPilha('agrGrande', AGRADECE_OVO_GRANDE) : daPilha('agrOvo', AGRADECE_OVO))(juntos);
}
async function agradeceJa() {
  if (sessao.agradecendo || !sessao.gratidao.length) return;
  // junta quem mandou no mesmo instante (até 3, do mesmo tipo)
  const idade = Date.now() - Math.min(...sessao.gratidao.map(i => i.t));
  if (idade < 300 && sessao.gratidao.length < 3) { clearTimeout(agradeceJa.tm); agradeceJa.tm = setTimeout(agradeceJa, 300 - idade); return; }
  sessao.gratidao.sort((a, b) => (b.valor || 0) - (a.valor || 0) || a.t - b.t);
  const ef = sessao.gratidao[0].efeito || 'ajuda';
  const grupo = sessao.gratidao.filter(i => (i.efeito || 'ajuda') === ef).slice(0, 3);
  sessao.gratidao = sessao.gratidao.filter(i => !grupo.includes(i));
  sessao.agradecendo = true;
  try {
    const txt = semPresente(agradecimentoJa(grupo)).slice(0, 300);
    const { audio, qual } = await gerarAudio(txt, true, false);
    const id = randomUUID(); sessao.urgentes.add(id);
    console.log('Fala enviada: [agradecimento na hora x' + grupo.length + ']', grupo.map(i => i.nome).join(', '), '|', txt.slice(0, 70), '| voz:', qual);
    io.emit('fala', { id, urgente: true, tipo: 'presente', nome: grupo[0].nome, arroba: grupo[0].arroba || '', foto: grupo[0].foto || '', presenteImg: grupo[0].giftImg || null, qtd: grupo[0].qtd || 1, tamanho: grupo[0].tamanho || '', resposta: txt, audio, efeito: ef, pessoas: grupo.map(i => ({ nome: i.nome, arroba: i.arroba || '', foto: i.foto || '', presenteImg: i.giftImg || null, qtd: i.qtd || 1 })) });
    sessao.agradecendo = id;
    setTimeout(() => { if (sessao.agradecendo === id) { sessao.agradecendo = null; sessao.urgentes.delete(id); agradeceJa(); } }, 12000);
  } catch (e) { console.log('Erro no agradecimento:', e.message); sessao.agradecendo = null; setTimeout(agradeceJa, 500); }
}
async function agradecimento(lista) {
  const nomes = lista.map(i => limpaNome(i.nome, i.arroba));
  const juntos = nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  if (lista[0].efeito === 'atrapalha') {
    const lagoa = sessao.fase === 'lago';
    const abertura = daPilha(lagoa ? 'broncaLago' : 'bronca', lagoa ? BRONCAS_LAGO : BRONCAS)(juntos, nomes.length > 1);
    const p = `Alguém do chat acabou de mandar ${lagoa ? 'um caranguejo roubar as' : 'a raposa comer os'} ${lista[0].ovos >= 100 ? 'muitos ' : ''}${lagoa ? 'conchas que você catou na lagoa' : 'ovos da sua cesta'} (é brincadeira do jogo). Escreva SÓ UMA frase curta (até 18 palavras), indignada e engraçada, de velho rabugento que perdeu ${lagoa ? 'as conchas' : 'os ovos'}, brigando com ${lagoa ? 'o caranguejo' : 'a raposa'} ou reclamando do prejuízo, sem xingar, sem dizer nome de ninguém e sem dizer nome de presente. Ex.: "Agora vou ter que catar tudo de novo, com essa minha coluna!". Não repita: ${sessao.agrados.join(' | ') || 'nada'}`;
    let resto = (await chamaIA(p, 70)).replace(/^["“]|["”]$/g, '').trim();
    if (!resto) resto = lagoa ? daPilha('broncaRestoLago', BRONCA_RESTO_LAGO) : daPilha('broncaResto', BRONCA_RESTO);
    return abertura + ' ' + semPresente(resto);
  }
  const varios = nomes.length > 1;
  const abertura = varios ? daPilha('aberturaGrupo', ABERTURAS_GRUPO)(juntos) : daPilha('abertura', ABERTURAS)(juntos);
  const grande = lista.some(i => i.tamanho === 'grande' || i.tamanho === 'enorme');
  const sorte = Math.random(), granja = sessao.modo === 'ovos';
  const doJogo = granja && sorte < .45; // fala dos ovos aparecendo, da meta dos mil, do caminhão
  const velho = !doJogo && sorte < .75;
  const ideia = doJogo ? daPilha('jogo' + sessao.fase, sessao.fase === 'lago' ? IDEIAS_LAGO : IDEIAS_OVOS) : velho ? daPilha('velho', COISAS_DE_VELHO) : [daPilha('plano', PLANOS), daPilha('plano', PLANOS)].join(' e ');
  const p = `Você está feliz da vida, dançando, porque ${varios ? 'várias pessoas lembraram' : 'alguém lembrou'} de você. Escreva SÓ UMA frase curta e eufórica (até ${grande ? 26 : 20} palavras), com jeito de velho do interior feliz. Ideia desta vez: ${ideia}. ${velho ? 'Exemplos do estilo: "Os véi do dominó vão tudo ficar com inveja quando eu chegar na praça hoje!"; "Vou já fazer uma fezinha na loteria, que o véi adora um bingo!".' : 'Conte o plano maluco de rico (ex.: "Vou comprar uma boiada e botar os netos na escola particular!").'}${grande ? ' Foi um agrado enorme: diga que agora é quase milionário.' : ''} NÃO agradeça, NÃO diga "que alegria", "obrigado", "valeu" nem "agrado", NÃO cumprimente e NÃO diga o nome de ninguém: a frase começa direto. Não repita estas frases recentes: ${sessao.agrados.join(' | ') || 'nenhuma'}`;
  let resto = (await chamaIA(p, 90)).replace(/^["“]|["”]$/g, '').trim();
  if (!resto || /obrigad|valeu|alegria/i.test(resto.split(/[.!?]/)[0])) resto = velho ? (ideia.charAt(0).toUpperCase() + ideia.slice(1) + '!') : daPilha('planoPronto', PLANO_PRONTO)(ideia);
  return abertura + ' ' + semPresente(resto);
}
// o chat ajuda ou atrapalha: rosa/capivara põem ovos na cesta; GG/rosquinha mandam a raposa roubar
// (nada disso aparece escrito na tela; o chat descobre vendo acontecer)
function efeitoDoAgrado(nome, moedas, qtd) {
  const n = String(nome || '').toLowerCase();
  const q = Math.max(1, qtd || 1);
  if (/^gg$|\bgg\b/.test(n)) return { tipo: 'atrapalha', qtd: 10 * q };
  if (/donut|rosquinha|doughnut/.test(n)) return { tipo: 'atrapalha', qtd: 500 * q };
  // quanto mais diamantes vale o agrado, muito mais ovos aparecem (30 ovos por diamante)
  if (/rose|rosa/.test(n)) return { tipo: 'ajuda', qtd: 30 * q };
  if (/capy|capivara/.test(n)) return { tipo: 'ajuda', qtd: 500 * q };
  return { tipo: 'ajuda', qtd: Math.max(30, Math.round((moedas || 1) * 30)) * q };
}
const BRONCAS = [
  (n) => `Xô, raposa safada! Larga meus ovos! E você, ${n}, que soltou essa bicha!`,
  (n) => `Sai daqui, raposa! Vai comer ovo na casa do ${n}, que foi quem te chamou!`,
  (n) => `Raposa safada, cospe esse ovo! ${n}, isso é coisa que se faça?`,
  (n, v) => `${n}, ${v ? 'seus' : 'seu'} sem-vergonha! Mandou a raposa comer meus ovos!`,
  (n) => `Eu vi, ${n}! Foi você que soltou essa raposa!`,
  (n) => `${n}, isso é coisa que se faça com um velho trabalhador?`,
  (n) => `Ô ${n}, você vai me pagar cada ovo, viu?`,
  (n) => `Pega ladrão! ${n}, eu sei que foi você!`,
  (n) => `${n}, a raposa é sua? Porque o prejuízo é meu!`,
];
const BRONCAS_LAGO = [
  (n) => `Larga minhas conchas, caranguejo ladrão! E você, ${n}, que chamou esse bicho!`,
  (n) => `Ô caranguejo safado, devolve! ${n}, eu sei que foi você que mandou!`,
  (n) => `Sai, caranguejo! Vai beliscar o ${n}, que foi quem te chamou!`,
  (n) => `${n}, mandou um caranguejo roubar um velho no meio da lagoa? Tem coração não?`,
];
const BRONCA_RESTO_LAGO = ['Era a concha mais bonita da lagoa!', 'Com essa água gelada eu ainda tenho que catar tudo de novo!', 'Esse bicho anda de lado, mas rouba direitinho!'];
const BRONCA_RESTO = ['Agora vou ter que catar tudo de novo, com essa minha coluna!', 'Era o almoço da semana inteira!', 'Assim eu não fico rico nunca!', 'Vou contar pra galinha, ela que se vire pra botar mais!'];
const ABERTURAS_GRUPO = [
  (n) => `${n}, vocês são dos meus!`,
  (n) => `Eita, ${n}! O velho tá rico!`,
  (n) => `${n}, vocês salvaram o meu dia!`,
  (n) => `Olha só, ${n}! Hoje é festa!`,
  (n) => `${n}, agora sim, gente de bem!`,
  (n) => `Misericórdia, ${n}! Que coisa linda!`,
  (n) => `${n}, nem minha família me trata assim!`,
  (n) => `Para tudo! ${n}, vocês são demais!`,
];
const ABERTURAS = [
  (n) => `Ô ${n}, você é das minhas!`,
  (n) => `Eita, ${n}! Pela primeira vez no ano eu sorri!`,
  (n) => `Agora sim, ${n}! Isso é que é gente de bem!`,
  (n) => `${n}, segura meu chapéu que o velho ficou rico!`,
  (n) => `Valeu, ${n}! Hoje até o meu bigode tá feliz!`,
  (n) => `${n}, meu coração de ovo até amoleceu!`,
  (n) => `Olha só quem lembrou do velho: ${n}!`,
  (n) => `Ai, ${n}, assim eu me emociono!`,
  (n) => `${n}, você salvou o meu dia!`,
  (n) => `Ô beleza, ${n}! O velho tá rico!`,
  (n) => `Misericórdia, ${n}! Que coisa linda!`,
  (n) => `${n}, você é a única pessoa que presta nessa cidade!`,
  (n) => `Eu tô sorrindo, ${n}! Isso é raro, aproveita!`,
  (n) => `Hoje é festa, ${n}!`,
  (n) => `${n}, se eu tivesse um troféu, era seu!`,
  (n) => `Uhuu, ${n}! O rabugento tá dançando!`,
  (n) => `Que gesto bonito, ${n}!`,
  (n) => `${n}, você é o anjo da guarda dos aposentados!`,
  (n) => `Para tudo, ${n}! O velho tá feliz!`,
  (n) => `${n}, agora eu gostei de você!`,
  (n) => `Ê laiá, ${n}! Que coisa boa!`,
  (n) => `${n}, nem minha família me trata tão bem!`,
];
const PLANO_PRONTO = [
  (p) => `Agora eu vou ${p}!`,
  (p) => `Já tô indo ${p}!`,
  (p) => `Segura que agora eu vou ${p}!`,
  (p) => `Amanhã mesmo eu vou ${p}!`,
];
const AGRADECE = [
  (n, p) => `Ô ${n}, que alegria! Você é das minhas! Agora eu vou ${p}!`,
  (n, p) => `Valeu demais, ${n}! Pela primeira vez na vida eu tô feliz! Vou ${p}!`,
  (n, p) => `${n}, que agrado bonito! Segura que agora eu vou ${p}!`,
  (n, p) => `Obrigado, ${n}! Hoje o velho tá rico! Já vou ${p}!`,
];
const CHEGADA = [
  (n) => `Chegou ${n}. Mais uma pessoa pra me perguntar besteira.`,
  (n) => `Ô ${n}, entra, mas limpa o pé que a calçada é nova.`,
  (n) => `${n} chegou. Bem-vindo, mas não tem café, que o pó acabou.`,
  (n) => `Olha só quem chegou, ${n}. Senta, mas a cadeira é minha.`,
];
const RECUSA_SALVE = [
  (n) => `Salve pra ninguém, ${n}. Já tenho gente demais me enchendo.`,
  (n) => `${n}, eu não mando oi pra ninguém. Tem muito gaiato querendo fazer o velho passar vergonha.`,
  (n) => `Manda você, ${n}. O celular é seu e a boca também.`,
];
// falas do Luga sobre o próprio jogo (prontas: não gastam IA; a voz fica guardada)
const JOGO_FALAS = {
  comecou: ['Lá vou eu atrás do dinheiro. Sai da frente!', 'Corre, Luga, que o cobrador tá vindo!', 'Bora juntar moeda que a padaria não perdoa!', 'Segura que o velho vai correr! Faz tempo que eu não corro, desde o último boleto.', 'Vamos lá. Hoje eu fico rico ou morro cansado.'],
  bateu: {
    buraco: ['Pronto, caí no buraco. A prefeitura não conserta e eu que pago o pato.', 'Buraco de novo! Essa rua tem mais buraco que a minha conta bancária.'],
    poca: ['Molhei o sapato! Era o único sapato bom que eu tinha.', 'Caí na poça! Agora tô pobre e molhado.'],
    cone: ['Quem botou esse cone aqui? Eu tava quase rico!', 'Tropecei no cone. Até o cone tá contra mim.'],
    tabua: ['Bati a canela na tábua! Ai, minha canela de ovo!', 'Essa tábua apareceu do nada, criatura!'],
    lixeira: ['Bati de cara na lixeira. Pelo menos achei uma moeda lá dentro. Não, não achei.', 'Lixeira no meio da rua? Só no meu bairro mesmo.'],
    cachorro: ['Esse cachorro de novo! Ele também deve dinheiro pro cobrador.', 'Sai, cachorro! Eu não tenho nem pão, quanto mais osso!'],
    carrinho: ['Atropelado por um carrinho de mão. Que fim de carreira.', 'Bati no carrinho. O dono vai querer que eu pague, e eu não tenho!'],
    placa: ['A placa dizia cuidado. Eu não li porque o óculos é do meu pai.', 'Bati na placa! Quem lê placa hoje em dia?'],
    _: ['Pronto. O cobrador me pegou. Era só o que faltava.', 'Perdi tudo de novo. A história da minha vida.', 'Tá vendo? É por isso que eu não corro. Correr é coisa de quem tem dinheiro pra remédio.', 'Ai, minha coluna! Foi o cobrador que empurrou, eu vi!'],
  },
  recorde: (n) => [`Recorde! ${n} moedas! Nunca vi tanto dinheiro junto na minha vida!`, `${n} moedas! É o novo recorde! Os véi do dominó vão morrer de inveja!`, `Recorde de ${n} moedas! Hoje o velho janta fora!`],
  marco: { 50: ['Cinquenta moedinhas! Já dá pra um pão com manteiga!', 'Cinquenta! Tô ficando rico, devagarinho!'], 100: ['Cem moedas! Já dá pra pagar o fiado da padaria!', 'Cem! Segura que o velho tá rico!'], 200: ['Duzentas moedas! Vou comprar uma dentadura nova!', 'Duzentas! Nunca fui tão rico na vida!'], 300: ['Trezentas! Tô quase comprando uma cabra!'], 500: ['Quinhentas moedas! Agora eu compro o terreno!'], 1000: ['Mil moedas! Sou milionário! Quase!'] },
};
JOGO_FALAS.ovos = {
  marco: { 1000: ['Mil ovos! Já dá pra fazer uma omelete do tamanho da praça!', 'Mil! Essas galinhas tão trabalhando mais que eu!'], 2500: ['Dois mil e quinhentos ovos! A coluna já tá reclamando!', 'Dois mil e quinhentos! Vou vender e comprar uma galinha nova!'], 5000: ['Cinco mil ovos! Metade do caminho, e eu já tô morto de cansado!', 'Cinco mil! Os véi do dominó não acreditam!'], 7500: ['Sete mil e quinhentos! O caminhão já tá esquentando o motor!', 'Sete mil e quinhentos ovos! Segura a cesta que ela tá pesando!'], 9000: ['Nove mil! Falta só um tiquinho pro caminhão chegar!'] },
  marcoLago: { 1000: ['Mil conchinhas! Vou vender pra turista na praia!', 'Mil! E a água tá gelada, viu?'], 2500: ['Duas mil e quinhentas conchas! Tô parecendo um peixe velho!'], 5000: ['Cinco mil! Metade do barco já!'], 7500: ['Sete mil e quinhentas! Já tô enrugado que nem uva passa!'], 9000: ['Nove mil conchas! O barco já tá vindo!'] },
  veiculo: ['Olha o caminhão chegando! Dez mil ovos, minha gente! Agora eu fico rico!', 'Chegou o caminhão! Cuidado com os ovos, motorista, que é meu sustento!', 'Dez mil ovos! O caminhão veio buscar! Hoje o velho janta fora!'],
  veiculoLago: ['O barco chegou! Dez mil conchas pra vender na feira!', 'Olha o barco! Leva minhas conchas com cuidado, marinheiro!'],
  lago: ['Agora é na lagoa! Bora catar concha, que ovo eu já enjoei!', 'Água gelada! Quem mandou eu aceitar esse emprego?'],
  granja: ['De volta pra granja! As galinhas tavam com saudade, eu não.', 'Outro dia de trabalho. Bora catar ovo, Luga!'],
  piloto: ['Vou trabalhar sozinho um pouco, que o patrão foi tomar um café.', 'Deixa comigo, eu cato sozinho. Como sempre, aliás.'],
  porco: ['Peguei! Peguei o porco! Agora volta pro chiqueiro, sem-vergonha!', 'Porco fujão! Na minha idade eu ainda corro mais que você!', 'Te peguei, toicinho! Vai fugir pra onde agora?', 'Esse porco acha que é atleta. Peguei!'],
  porcoMonta: ['Eita, montei no porco! Corre, toicinho, corre!', 'Isso aqui não é cavalo, mas serve. Bora, porco!', 'Olha o vaqueiro do chiqueiro! Upa, porquinho!'],
  porcoCaiu: ['Até o porco me derruba! Que vergonha, meu Deus!', 'Porco traidor! Vai virar torresmo!', 'Ai! Caí do porco! Ninguém conta pros véi do dominó!'],
  monta: ['Bora, jumento! Hoje tu me leva pra praça!', 'Segura, Luga! Esse jumento tem cara de traidor...', 'Montei! Agora eu sou o vaqueiro da granja!'],
  caiu: ['Ai, minha coluna! Jumento traíra!', 'Me derrubou! Eu sabia que esse jumento não prestava!', 'Caí de novo! Esse bicho é pior que a raposa!', 'Ai, ai, ai... Alguém chama o doutor, que o jumento me quebrou!'],
  pilotoFim: ['Pronto, voltou o patrão. Agora me ajuda aí!', 'Cansei de trabalhar sozinho. Cadê o patrão?'],
};
let ultimaFalaJogo = 0;
function falaDoJogo(ev) {
  const agora = Date.now();
  if (ev.tipo === 'comecou') { if (agora - ultimaFalaJogo < 20000) return null; return daPilha('jogoComeca', JOGO_FALAS.comecou); }
  if (ev.tipo === 'bateu') {
    const n = Math.max(0, Number(ev.moedas) || 0);
    if (ev.recorde && n >= 10) return daPilha('jogoRecorde', JOGO_FALAS.recorde(n));
    const lista = JOGO_FALAS.bateu[ev.nome] && Math.random() < .7 ? JOGO_FALAS.bateu[ev.nome] : JOGO_FALAS.bateu._;
    return daPilha('jogoBateu' + (lista === JOGO_FALAS.bateu._ ? '_' : ev.nome), lista);
  }
  if (ev.tipo === 'marco') { const tab = ev.fase === 'lago' ? JOGO_FALAS.ovos.marcoLago : ev.fase === 'granja' ? JOGO_FALAS.ovos.marco : JOGO_FALAS.marco; const l = tab[ev.valor]; return l ? daPilha('jogoMarco' + ev.fase + ev.valor, l) : null; }
  if (ev.tipo === 'veiculo') return daPilha('veic' + ev.fase, ev.fase === 'lago' ? JOGO_FALAS.ovos.veiculoLago : JOGO_FALAS.ovos.veiculo);
  if (ev.tipo === 'fase') sessao.fase = ev.fase;
  if (ev.tipo === 'fase') return daPilha('fase' + ev.fase, ev.fase === 'lago' ? JOGO_FALAS.ovos.lago : JOGO_FALAS.ovos.granja);
  if (ev.tipo === 'porco') return ev.fase === 'monta' ? daPilha('porcoMonta', JOGO_FALAS.ovos.porcoMonta) : ev.fase === 'caiu' ? daPilha('porcoCaiu', JOGO_FALAS.ovos.porcoCaiu) : daPilha('porco', JOGO_FALAS.ovos.porco);
  if (ev.tipo === 'jumento') return daPilha('jumento' + ev.fase, ev.fase === 'monta' ? JOGO_FALAS.ovos.monta : JOGO_FALAS.ovos.caiu);
  if (ev.tipo === 'piloto') return daPilha('piloto' + ev.ligado, ev.ligado ? JOGO_FALAS.ovos.piloto : JOGO_FALAS.ovos.pilotoFim);
  return null;
}
const MONO_GRANJA = [
  'Essa galinha bota um ovo e canta como se tivesse ganhado na loteria. Exagerada.',
  'Ovo, ovo, ovo... Eu sou um ovo catando ovo. Isso é quase canibalismo.',
  'Minha coluna tá rangendo mais que a porteira dessa granja.',
  'Se a galinha ganhasse por ovo, ela era mais rica que eu.',
  'Essa vaca me olhando com essa cara... Vai trabalhar, vaca!',
  'Patrão disse que a cesta é leve. Leve é a carteira dele, que ele nunca abre.',
  'Cheiro de mato, passarinho cantando... Bonito. Mas não paga boleto.',
  'No meu tempo ovo custava um tostão. Hoje custa um rim.',
  'Esse jumento tá parado faz uma hora. É o funcionário do mês, com certeza.',
  'Galinha, bota mais rápido, que eu não tenho a vida toda. Na verdade tenho pouca.',
  'Ninguém pergunta como o ovo tá. Só querem saber do ovo dos outros.',
  'Quando eu juntar dinheiro vou comprar umas cabras. Cabra não bota ovo, graças a Deus.',
  'Os véi do dominó acham que eu tô de férias. Tô é na labuta!',
  'Essa raposa anda rondando por aí... Se aparecer, leva uma bengalada.',
  'Já catei tanto ovo hoje que tô vendo ovo até quando fecho o olho.',
  'Chão cheio de mato, sol na cabeça... E o salário? Uma omelete.',
  'Essas galinhas fofocam mais que as vizinhas da praça.',
  'O caminhão só vem com mil ovos. Quem inventou essa regra nunca catou ovo.',
  'Alpaca, pare de me encarar. Eu sei que sou bonito.',
  'Meu neto queria vir ajudar. Mandei estudar, que ovo eu cato sozinho.',
];
const MONO_LAGO = [
  'Água gelada da peste! Quem mandou eu aceitar esse emprego?',
  'Ovo boia, sabia? Eu sou a prova viva. Infelizmente.',
  'Concha bonita não paga conta, mas turista paga. Bora catar.',
  'Se um peixe me morder eu processo o lago.',
  'Tô nadando sim, e daí? Nunca viu ovo nadando, não?',
  'No meu tempo a gente nadava de roupa e sapato. E gostava.',
  'Essa água tá mais fria que o coração do meu patrão.',
  'Já tô enrugado que nem uva passa. Mais ainda, quero dizer.',
  'Coqueiro bonito... Se caísse um coco na minha cabeça, pelo menos eu descansava.',
  'Concha, concha, concha... Daqui a pouco eu viro caranguejo.',
  'O barco só vem com mil conchas. Que regra besta.',
  'Se eu afundar, alguém avisa os véi do dominó.',
];
const MONOLOGOS = [
  'Pão a um real e cinquenta. No meu tempo, com isso eu comprava a padaria.',
  'Aposentadoria caiu ontem. Hoje já não tem mais nada. Rápido que nem o vento.',
  'Essa cidade é bonita, cheia de flor... Pena que flor não enche barriga.',
  'Os netos ligaram. Pensei que era saudade. Era pra pedir dinheiro.',
  'Esses passarinhos cantando de graça. Pelo menos alguém aqui trabalha sem cobrar.',
  'Meu médico mandou eu andar todo dia. Ele não sabe que eu ando porque não tenho dinheiro pro ônibus.',
  'Vizinho comprou carro novo. Eu comprei um chinelo. Cada um com sua conquista.',
  'Fui no banco hoje. Fiquei duas horas na fila pra descobrir que tinha zero reais.',
  'Óculos novo? Não. Esse aqui era do meu pai. Ele também não enxergava nada com ele.',
  'Dizem que dinheiro não traz felicidade. Mas eu queria ter a chance de conferir.',
  'Tá todo mundo quieto. Ótimo. Melhor assim do que me perguntando besteira.',
  'Comprei um bilhete da loteria. Não ganhei nem o troco.',
  'Bonito esse jardim. Mas o jardineiro deve ganhar mais que eu.',
  'Minha velha pediu um anel. Dei um parafuso com porca. É quase a mesma coisa.',
  'Esse sol tá de graça e mesmo assim eu reclamo. É o costume.',
  'Olha esse carro passando. Deve custar mais que a minha casa, meu sítio e eu juntos.',
  'Passarinho cantando, flor cheirando... e eu aqui sem um real pra comprar um picolé.',
  'Fui no mercado ver o preço da carne. Saí de lá vegetariano.',
  'Meu neto disse que vai ser influenciador. Eu disse que vai ser é desempregado com celular.',
  'Ontem achei uma moeda de cinquenta centavos na rua. Foi o melhor dia do ano.',
  'O vizinho me deu bom dia. Desconfiei. Ninguém é bonzinho assim de graça.',
  'Minha velha mandou eu comprar pão. Comprei. Agora tô sem dinheiro pra voltar.',
  'Esse povo correndo de manhã cedo... Eu só corro quando o cobrador aparece.',
  'Dentadura nova custa uma fortuna. Por isso eu só sorrio de boca fechada.',
  'Me chamaram de arrogante. Arrogante não, meu amigo. Eu sou é sincero e sem dinheiro.',
  'Aposentado é assim: trabalha a vida toda pra no fim contar moeda na padaria.',
  'Essa calçada aqui é bonita. Foi a única coisa que a prefeitura fez nesses trinta anos.',
  'Me ofereceram um cartão de crédito. Eu disse: moça, eu não tenho nem o débito.',
  'Se eu ganhasse um real por cada besteira que me perguntam, eu já era milionário.',
  'Meu chapéu velho sumiu. Desconfio que foi o vento ou o meu genro.',
  'Pobre não tira férias. Pobre tira cochilo, e olhe lá.',
  'O médico disse que eu preciso relaxar. Relaxar com que dinheiro, doutor?',
  'Comprei um remédio pra pressão. Quando vi o preço, a pressão subiu.',
  'Essas casas todas pintadinhas... A minha é da cor que a tinta acabou.',
  'Tem gente que fala que o dinheiro não dá em árvore. Aqui tem árvore de monte e eu continuo liso.',
  'Já tô andando faz meia hora e ninguém veio me dizer uma coisa boa.',
  'Quem inventou o boleto não tinha coração.',
  'Hoje eu acordei de bom humor. Aí lembrei que tava sem dinheiro e passou.',
  'Meu genro pediu dinheiro emprestado. Eu emprestei um conselho: trabalhe.',
  'Ninguém fala comigo. Melhor. Assim eu não preciso responder besteira.',
  'Meu sonho era ter um sítio com uma vaca. Hoje eu me contento com um copo de leite.',
  'Esse ônibus passou cheio de novo. Ainda bem que eu não tinha dinheiro pra passagem mesmo.',
  'Dizem que o ovo é saudável. Eu sou um ovo e vivo doente de raiva.',
  'Bonito o dia, né? Pena que a conta de luz chega igual com sol ou com chuva.',
  'Tô procurando emprego de velho rabugento profissional. Experiência eu tenho de sobra.',
  'Se alguém aí quiser conversar, fala logo, que eu não tenho o dia todo. Tenho, mas não quero.',
  'Lá em casa a internet é do vizinho. Quando ele desliga, eu fico sem saber das notícias.',
  'Antigamente o povo respeitava os mais velhos. Hoje só me pedem pra sair da frente.',
  'Aquela padaria ali vende fiado? Não? Então nem olho pra ela.',
  'Essa galinha bota um ovo e canta como se tivesse ganhado na loteria. Exagerada.',
  'Ovo, ovo, ovo... Eu sou um ovo catando ovo. Isso é quase canibalismo.',
  'Minha coluna tá rangendo mais que a porteira dessa granja.',
  'Se a galinha ganhasse por ovo, ela era mais rica que eu.',
  'Essa vaca me olhando com essa cara... Vai trabalhar, vaca!',
  'Patrão disse que a cesta é leve. Leve é a carteira dele, que ele nunca abre.',
  'Cheiro de mato, passarinho cantando... Bonito. Mas não paga boleto.',
];
function frasePronta(n) { return daPilha('pronta', PRONTAS)(n); }

// filtro final: sem nome de presente, sem a palavra "presente" e sem palavrão
function semPresente(t) {
  if (!t) return t;
  return t
    .replace(/\b(porra|caralho|merda|bosta|puta|puto|fod[ae]r?|fodido|cacete|desgraçad[oa]|viad[oa]|cuz[aã]o|arrombad[oa]|piroca|buceta|cu)\b/gi, (m) => m[0] === m[0].toUpperCase() ? 'Caramba' : 'caramba')
    .replace(/\b([Pp]el[ao]s?|[Dd][ao]s?|[Nn][ao]s?|[Ee]ss[ae]s?|[Ee]st[ae]s?|[Uu]ma?|[Ss]ua|[Ss]eu|[Aa]|[Oo])\s+(rosas?|roses?|capivaras?|capybaras?|trevos?|caracol|caracóis|dinos?)\b/gi, () => 'o carinho')
    .replace(/\b(rosas?|roses?|finger heart|heart me|tiny din[oy]|mini dino|capybara|capivaras?|shamrock|galaxy|universe|tiktok gift)\b/gi, 'carinho')
    .replace(/\bpresentes\b/gi, (m) => m[0] === 'P' ? 'Agrados' : 'agrados').replace(/\bpresente\b/gi, (m) => m[0] === 'P' ? 'Agrado' : 'agrado')
    .replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}

// ---------------- voz
let edge = null;
async function vozEdge(texto) {
  try {
    if (!edge) { edge = new MsEdgeTTS(); await edge.setMetadata(EDGE_VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3); }
    const { audioStream } = edge.toStream(texto.replace(/[<>&]/g, ' '), { rate: '-4%', pitch: '-14Hz' });
    const chunks = [];
    await new Promise((res, rej) => { audioStream.on('data', c => chunks.push(c)); audioStream.on('close', res); audioStream.on('end', res); audioStream.on('error', rej); setTimeout(() => rej(new Error('timeout')), 30000); });
    const buf = Buffer.concat(chunks); if (buf.length < 500) throw new Error('áudio vazio');
    return buf;
  } catch (e) { console.log('Erro voz Microsoft:', e.message); try { edge?.close(); } catch { } edge = null; return null; }
}
function textoPraVoz(t) {
  return String(t || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\b(k{3,}|(ha){2,}h?|(rs){2,})\b/gi, '')
    .replace(/\.{2,}|…/g, ',').replace(/([!?])[!?]+/g, '$1').replace(/[~*_#"“”]/g, '')
    .replace(/\s{2,}/g, ' ').trim();
}
async function vozEleven(texto) {
  if (!ELEVEN_API_KEY || !ELEVEN_VOICE_ID) return null;
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(ELEVEN_VOICE_ID)}?output_format=mp3_44100_64`, {
      method: 'POST', signal: AbortSignal.timeout(40000),
      headers: { 'xi-api-key': ELEVEN_API_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: textoPraVoz(texto), model_id: ELEVEN_MODEL, language_code: 'pt', voice_settings: { stability: .45, similarity_boost: .8, style: .3 } }),
    });
    if (!r.ok) throw new Error('Eleven ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 500) throw new Error('áudio vazio');
    return buf;
  } catch (e) { console.log('Erro ElevenLabs:', e.message); sessao.ultimoErro = e.message; return null; }
}
async function vozFish(texto, voz, feliz) {
  if (!FISH_API_KEY || !voz) return null;
  try {
    const r = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST', signal: AbortSignal.timeout(40000),
      headers: { Authorization: `Bearer ${FISH_API_KEY}`, 'Content-Type': 'application/json', model: FISH_MODEL },
      body: JSON.stringify({ text: (feliz ? '[excited] ' : '') + textoPraVoz(texto), reference_id: voz, format: 'mp3', mp3_bitrate: 64, latency: 'balanced', normalize: true }),
    });
    if (!r.ok) throw new Error('Fish ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 500) throw new Error('áudio vazio');
    return buf;
  } catch (e) { console.log('Erro Fish:', e.message); return null; }
}
const cacheVoz = new Map(); // voz das frases prontas (monólogos), para não pagar de novo
async function gerarAudio(texto, feliz, guardar) {
  const chave = sessao.voz + '|' + texto;
  let buf = guardar ? cacheVoz.get(chave) : null, qual = 'guardado';
  if (!buf) { buf = await vozEleven(texto); qual = 'eleven'; if (!buf) { buf = await vozFish(texto, sessao.voz, feliz); qual = 'fish'; } if (buf && guardar) cacheVoz.set(chave, buf); }
  if (!buf) { buf = await vozEdge(texto); qual = 'microsoft'; }
  if (!buf) return { audio: null, qual: 'navegador' };
  const id = randomUUID(); audios.set(id, { buf, t: Date.now() }); return { audio: '/audio/' + id, qual };
}

// ---------------- fila de falas
const sessao = { fila: [], ocupado: false, pendentes: 0, ultimaFala: Date.now(), ultimoTocou: 0, ultimaChegada: 0, voz: FISH_VOICE_ID, recentes: [], agrados: [], vistos: new Map(), respondidos: new Map(), ultimoErro: '', gratidao: [], urgentes: new Set(), agradecendo: null };
function enfileira(item) {
  item.t = Date.now();
  if (item.tipo === 'presente') {
    const ja = sessao.gratidao.find(i => i.nome === item.nome && (i.efeito || 'ajuda') === (item.efeito || 'ajuda'));
    if (ja) { ja.qtd += item.qtd || 1; ja.valor += item.valor || 0; ja.ovos = (ja.ovos || 0) + (item.ovos || 0); } else sessao.gratidao.push(item);
    agradeceJa(); return;
  }
  if (item.tipo === 'jogo') { sessao.fila = sessao.fila.filter(i => i.tipo !== 'jogo'); sessao.fila.unshift(item); processa(); return; } // comentário do jogo vai na frente
  sessao.fila.push(item);
  const agora = Date.now();
  // presentes primeiro (o maior antes), depois comentários (só os de até 4 min, no máximo 12)
  const pres = sessao.fila.filter(i => i.tipo === 'presente').sort((a, b) => (b.valor || 0) - (a.valor || 0) || a.t - b.t); // nenhum agrado é descartado: todo mundo é agradecido
  const resto = sessao.fila.filter(i => i.tipo !== 'presente' && agora - i.t < 240e3).slice(-10); // no máximo 10 comentários esperando
  sessao.fila = [...pres, ...resto];
  processa();
}
let vezDe = 'presente';
const recenteResp = (i) => Date.now() - (sessao.respondidos.get(i.nome) || 0) < 60e3;
function pegaGrupo() {
  if (sessao.fila[0] && sessao.fila[0].tipo === 'jogo') return { tipo: 'um', itens: [sessao.fila.shift()] };
  // alterna: um grupo de agradecimentos (até 3 pessoas de uma vez) e um grupo de comentários (até 3)
  const temPres = sessao.fila.some(i => i.tipo === 'presente'), temCom = sessao.fila.some(i => i.tipo === 'comentario');
  let tipo = temPres ? 'presente' : vezDe; // quem manda agrado é atendido primeiro, sempre
  if (tipo === 'presente' && !temPres) tipo = 'comentario';
  if (tipo === 'comentario' && !temCom) tipo = temPres ? 'presente' : 'outro';
  if (tipo === 'outro') return { tipo: 'um', itens: [sessao.fila.shift()] };
  vezDe = tipo === 'presente' ? 'comentario' : 'presente';
  let doTipo = sessao.fila.filter(i => i.tipo === tipo);
  if (tipo === 'presente' && doTipo.length) doTipo = doTipo.filter(i => (i.efeito || 'ajuda') === (doTipo[0].efeito || 'ajuda'));
  const escolhidos = [];
  const ordem = tipo === 'comentario' ? [...doTipo.filter(i => !recenteResp(i)), ...doTipo.filter(recenteResp)] : doTipo;
  const max = tipo === 'presente' ? (doTipo.length > 12 ? 5 : doTipo.length > 6 ? 4 : 3) : 3; // muita gente mandando: agradece mais gente por vez
  for (const i of ordem) { if (escolhidos.length >= max) break; if (!escolhidos.some(e => e.nome === i.nome)) escolhidos.push(i); }
  if (process.env.DEPURA) console.log('GRUPO', tipo, escolhidos.length, 'fila', sessao.fila.map(i => i.tipo + ':' + i.nome).join(','));
  sessao.fila = sessao.fila.filter(i => !escolhidos.includes(i));
  return { tipo, itens: escolhidos };
}
// tira do começo o chamamento ("Meu amigo,", "Criatura,"...) se ele já apareceu nas últimas respostas
const RE_CHAMA = /^\s*(ô\s+)?(meu amigo|minha amiga|minha filha|meu filho|criatura|rapaz|moça|meu caro|minha querida|meu querido)\s*[,!.…]+\s*/i;
const chamamentos = [];
function variaComeco(t) {
  const m = t.match(RE_CHAMA); const k = m ? m[2].toLowerCase() : '';
  if (k && (chamamentos.includes(k) || chamamentos.filter(Boolean).length >= 1)) { t = t.slice(m[0].length); t = t.charAt(0).toUpperCase() + t.slice(1); chamamentos.push(''); }
  else chamamentos.push(k);
  if (chamamentos.length > 4) chamamentos.shift();
  return t;
}
function guardaAudio(buf) { if (!buf) return null; const id = randomUUID(); audios.set(id, { buf, t: Date.now() }); return '/audio/' + id; }
function emiteFala(it, txt, audio, extra = {}) {
  sessao.pendentes++; sessao.ultimaFala = Date.now();
  io.emit('fala', { id: randomUUID(), tipo: it.tipo, nome: it.nome, arroba: it.arroba || '', foto: it.foto || '', pergunta: it.tipo === 'comentario' ? it.texto : '', presenteImg: it.giftImg || null, qtd: it.qtd || 1, tamanho: it.tamanho || '', resposta: txt, audio, ...extra });
}
function anotaComentario(it, txt) { sessao.respondidos.set(it.nome, Date.now()); if (sessao.respondidos.size > 500) sessao.respondidos.clear(); sessao.recentes.push(txt.slice(0, 90)); if (sessao.recentes.length > 5) sessao.recentes.shift(); }
// vários comentários numa chamada só da IA (respostas curtas, tocadas uma atrás da outra)
// temperos: um rumo inesperado por resposta, para o Luga não ficar no mesmo assunto
const TEMPEROS = ['se combinar, cite uma galinha pelo nome (Dona Cotinha, Joelma, Bigodinha...)', 'se combinar, meta a raposa ou o jumento na história', 'se combinar, use um ditado inventado', 'se combinar, lembre de algo absurdo dos anos 70', 'exagere o número ou a situação', 'se combinar, fale da coluna ou da dentadura', 'dê um detalhe inesperado e específico', 'responda com ignorância literal (leve a pergunta ao pé da letra)', 'se combinar, compare com ovo', 'termine com uma condição absurda', 'se combinar, cite a vizinha fofoqueira', 'responda curto e seco, mas respondendo'];
async function respostasEmGrupo(itens) {
  const txts = new Array(itens.length).fill('');
  const paraIA = [];
  itens.forEach((i, k) => {
    if (RE_CUIDADO.test(i.texto)) txts[k] = `${limpaNome(i.nome)}, agora falando sério: você importa, viu? Procura alguém de confiança ou liga pro CVV, no 188. É de graça, a qualquer hora. Se cuida.`;
    else if (RE_SALVE.test(i.texto)) txts[k] = daPilha('salve', RECUSA_SALVE)(limpaNome(i.nome));
    else paraIA.push(k);
  });
  if (paraIA.length) {
    const lista = paraIA.map((k, j) => `${j + 1}) ${limpaNome(itens[k].nome)}: "${String(itens[k].texto).slice(0, 150)}"${RE_FE.test(itens[k].texto) ? ' (fala de Deus/fé: responda com respeito, sem piada)' : ''}`).join('\n');
    const t = await chamaIA(`Responda RAPIDINHO estes ${paraIA.length} comentários do chat, na MESMA ordem, separados por "||" (duas barras). Cada resposta: no MÁXIMO 20 palavras. PRIMEIRO responda de verdade o que cada pessoa perguntou ou pediu (com sentido e coerência com AQUELA mensagem; nada de resposta evasiva tipo "tô ocupado"), DEPOIS o toque rabugento, irônico e excêntrico. Cada uma começa de um jeito diferente e vai por um caminho diferente; no máximo UMA delas pode começar com o nome da pessoa ou com um chamamento. Não puxe assunto de dinheiro por conta própria (só se a pessoa perguntar). Não repita piada. Toque de cada uma (só se não atrapalhar a resposta): ${paraIA.map((k, j) => `${j + 1}) ${sorteia(TEMPEROS)}`).join('; ')}.\n${lista}`, 60 * paraIA.length);
    const partes = t.split(/\s*\|\|\s*/).map(x => x.replace(/^\s*\d+\)\s*/, '').replace(/^[^:]{1,25}:\s*/, (m) => /^[A-ZÀ-Ú][a-zà-ú]+:\s*$/.test(m) ? '' : m).trim()).filter(Boolean);
    paraIA.forEach((k, j) => { txts[k] = partes[j] || ''; });
  }
  for (let k = 0; k < itens.length; k++) if (!txts[k]) txts[k] = frasePronta(limpaNome(itens[k].nome));
  return txts.map(t => variaComeco(semPresente(t).slice(0, 220)));
}
async function processa() {
  if (sessao.ocupado || !sessao.fila.length) return;
  if (sessao.pendentes >= 2) return; // espera a tela tocar o que já foi mandado
  // agrado acabou de chegar? espera 1,5 s pra juntar quem mandou junto e agradecer todo mundo de uma vez
  const pres = sessao.fila.filter(i => i.tipo === 'presente');
  if (pres.length && pres.length < 3 && (vezDe === 'presente' || !sessao.fila.some(i => i.tipo === 'comentario')) && Date.now() - Math.max(...pres.map(i => i.t)) < 800) { clearTimeout(processa.tm); processa.tm = setTimeout(processa, 300); return; }
  sessao.ocupado = true;
  const g = pegaGrupo();
  try {
    if (g.tipo === 'presente') {
      // até 3 pessoas agradecidas de uma vez só (todas aparecem no balão)
      const txt = (await agradecimento(g.itens)).slice(0, 360);
      const { audio, qual } = await gerarAudio(txt, true, false);
      sessao.agrados.push(txt.slice(0, 90)); if (sessao.agrados.length > 5) sessao.agrados.shift();
      console.log('Fala enviada: [presente x' + g.itens.length + ']', g.itens.map(i => i.nome).join(', '), '|', txt.slice(0, 70), '| voz:', qual);
      emiteFala(g.itens[0], txt, audio, { efeito: g.itens[0].efeito || 'ajuda', pessoas: g.itens.map(i => ({ nome: i.nome, arroba: i.arroba || '', foto: i.foto || '', presenteImg: i.giftImg || null, qtd: i.qtd || 1 })) });
    } else if (g.tipo === 'comentario' && g.itens.length > 1) {
      const txts = await respostasEmGrupo(g.itens);
      const bufs = await Promise.all(txts.map(t => vozEleven(t).then(b => b || vozFish(t, sessao.voz, false)).then(b => b || vozEdge(t))));
      g.itens.forEach((it, k) => {
        anotaComentario(it, txts[k]);
        console.log('Fala enviada: [comentario em grupo]', it.nome, '|', txts[k].slice(0, 70));
        emiteFala(it, txts[k], guardaAudio(bufs[k]));
      });
    } else {
      const it = g.itens[0];
      let txt = semPresente(await resposta(it)).slice(0, 300);
      if (it.tipo === 'comentario') txt = variaComeco(txt);
      if (!txt) throw new Error('resposta vazia');
      const { audio, qual } = await gerarAudio(txt, false, it.tipo === 'monologo' || (it.tipo === 'jogo' && !/\d/.test(txt)));
      if (it.tipo === 'comentario') anotaComentario(it, txt);
      console.log('Fala enviada: [' + it.tipo + ']', it.nome, '|', txt.slice(0, 70), '| voz:', qual);
      emiteFala(it, txt, audio);
    }
  } catch (e) { console.log('Erro na fala:', e.message); }
  sessao.ocupado = false;
  processa();
}
// resmunga sozinho quando o chat fica quieto (frases prontas: não gasta IA)
setInterval(() => {
  if (!MONOLOGO_SEG || !io.engine.clientsCount) return;
  if (![...io.sockets.sockets.values()].some(x => x.data.iniciou)) return;
  if (sessao.ocupado || sessao.fila.length || sessao.pendentes) return;
  if (Date.now() - (sessao.ultimoComentario || 0) < 15000) return;
  if (Date.now() - Math.max(sessao.ultimaFala, sessao.ultimoTocou || 0) < MONOLOGO_SEG * 1000) return;
  sessao.ultimaFala = Date.now();
  enfileira({ tipo: 'monologo', nome: '', texto: '' });
}, 5000);
// se a tela não avisar que tocou, destrava depois de 45 s
setInterval(() => { if (sessao.pendentes > 0 && Date.now() - (sessao.ultimoTocou || sessao.ultimaFala) > 45000) { sessao.pendentes = 0; processa(); } }, 10000);

// ---------------- filtros do chat
function comentarioOk(nome, texto) {
  if (!texto || texto.length < 2) return false;
  if (/https?:|www\./i.test(texto)) return false;
  if (!/[a-zà-ú0-9]/i.test(texto)) return false; // só emoji
  const limpo = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/(.)\1+/g, '$1').trim();
  const agora = Date.now();
  const minhas = (sessao.vistos.get(nome) || []).filter(x => agora - x.t < 180000);
  if (minhas.some(x => x.f === limpo)) return false; // a mesma pessoa repetindo a mesma coisa
  minhas.push({ f: limpo, t: agora }); sessao.vistos.set(nome, minhas.slice(-20)); if (sessao.vistos.size > 2000) sessao.vistos.clear();
  return true;
}
function foto(u) {
  const url = u?.profilePicture?.url?.[0] || u?.profilePicture?.urls?.[0] || u?.avatarThumb?.urlList?.[0] || u?.avatarThumb?.url?.[0] || u?.avatarMedium?.urlList?.[0] || u?.avatarLarge?.urlList?.[0] || u?.profilePictureUrl || '';
  return url ? '/foto?u=' + encodeURIComponent(url) : '';
}
function nomeDe(d) { const u = d.user || {}; return u.nickname || u.displayId || u.uniqueId || d.nickname || d.uniqueId || ''; }
const vistosTT = new Map();
function repetido(d, tipo) {
  const u = d.user?.userId || d.user?.uniqueId || '';
  const id = d.common?.msgId && String(d.common.msgId) !== '0' ? tipo + ':' + d.common.msgId : null;
  const chave2 = tipo === 'gift' ? 'gift:' + u + ':' + (d.giftId || '') + ':' + (d.groupId || d.logId || '') + ':' + (d.repeatCount || 1) : null;
  const agora = Date.now();
  if ((id && vistosTT.has(id)) || (chave2 && d.groupId && String(d.groupId) !== '0' && vistosTT.has(chave2))) return true;
  if (id) vistosTT.set(id, agora); if (chave2) vistosTT.set(chave2, agora);
  if (vistosTT.size > 2000) for (const [k, t] of vistosTT) if (agora - t > 120e3) vistosTT.delete(k);
  return false;
}

// ---------------- TikTok
let live = null, liveUser = '', ultimoEvento = Date.now(), reconTimer = null, conexGen = 0, retryTimer = null, conectandoUser = '';
function reconectar(motivo, espera = 15000) {
  if (reconTimer) return;
  const u = liveUser; if (!u) return;
  console.log('Reconectando na live (' + motivo + ') em', espera / 1000, 's');
  io.emit('status', { texto: 'Procurando a live de novo…' });
  reconTimer = setTimeout(() => { reconTimer = null; conexGen++; conectandoUser = ''; try { live?.disconnect(); } catch { } live = null; liveUser = ''; ultimoEvento = Date.now(); conectar(u); }, espera);
}
setInterval(() => { if (live && liveUser && !conectandoUser && !reconTimer && io.engine.clientsCount && Date.now() - ultimoEvento > 180e3) reconectar('3 min sem sinal da live', 1000); }, 30000);
let semInfoSala = false;
async function conectar(usuario) {
  if (!usuario) return;
  if (live && liveUser === usuario && Date.now() - ultimoEvento < 90e3) return;
  if (conectandoUser === usuario) return;
  clearTimeout(retryTimer); retryTimer = null;
  const gen = ++conexGen;
  try { live?.disconnect(); } catch { }
  liveUser = usuario; conectandoUser = usuario;
  // confere se a sala está mesmo AO VIVO (evita ficar preso numa live antiga que já terminou)
  const opts = { processInitialData: false, fetchRoomInfoOnConnect: !semInfoSala };
  if (EULER_API_KEY) opts.signApiKey = EULER_API_KEY;
  live = new TikTokLiveConnection(usuario, opts);
  const esta = live;
  live.on(WebcastEvent.CHAT, (d) => {
    if (live !== esta || repetido(d, 'chat')) return;
    const nome = nomeDe(d), texto = String(d.content ?? d.comment ?? '').trim();
    console.log('Comentário:', nome, '→', texto);
    if (!comentarioOk(nome, texto)) return;
    if (sessao.fila.filter(i => i.nome === nome && i.tipo === 'comentario').length >= 2) return;
    sessao.ultimoComentario = Date.now();
    enfileira({ tipo: 'comentario', nome, arroba: d.user?.uniqueId || '', foto: foto(d.user), texto: texto.slice(0, 150) });
  });
  live.on(WebcastEvent.GIFT, (d) => {
    if (live !== esta) return;
    const tipoP = d.giftType ?? d.giftDetails?.giftType ?? d.gift?.type;
    if (tipoP === 1 && !d.repeatEnd) return; // sequência ainda em andamento
    if (repetido(d, 'gift')) return;
    const nome = nomeDe(d);
    const giftName = d.giftDetails?.giftName || d.gift?.name || d.extendedGiftInfo?.name || 'agrado';
    const gImg = d.giftDetails?.giftImage?.url?.[0] || d.giftDetails?.giftImage?.urlList?.[0] || d.gift?.image?.url_list?.[0] || d.gift?.image?.urlList?.[0] || d.giftPictureUrl || '';
    const qtd = Math.max(1, Number(d.repeatCount || d.comboCount || 1));
    const moedas = Number(d.gift?.diamondCount || d.giftDetails?.diamondCount || d.extendedGiftInfo?.diamond_count || 0);
    const valor = (moedas || 1) * qtd;
    const tamanho = valor >= 500 ? 'enorme' : valor >= 30 ? 'grande' : valor >= 10 ? 'medio' : 'pequeno';
    console.log('Presente:', nome, '→', giftName, 'x' + qtd, '| valor', valor);
    const ef = efeitoDoAgrado(giftName, moedas, qtd);
    io.emit('presente', { nome, arroba: d.user?.uniqueId || '', foto: foto(d.user), qtd, efeito: ef });
    // presentes soltos da mesma pessoa em poucos segundos viram um agradecimento só
    const ja = sessao.fila.find(i => i.tipo === 'presente' && i.nome === nome && i.efeito === ef.tipo);
    if (ja) { ja.qtd += qtd; ja.valor += valor; ja.ovos += ef.qtd; return; }
    enfileira({ tipo: 'presente', nome, arroba: d.user?.uniqueId || '', foto: foto(d.user), giftImg: gImg ? '/foto?u=' + encodeURIComponent(gImg) : null, qtd, valor, tamanho, efeito: ef.tipo, ovos: ef.qtd });
  });
  live.on(WebcastEvent.MEMBER, (d) => {
    if (live !== esta) return;
    if (Date.now() - sessao.ultimaChegada < 90000 || sessao.fila.length || sessao.pendentes) return;
    const nome = nomeDe(d); if (!nome) return;
    sessao.ultimaChegada = Date.now();
    enfileira({ tipo: 'chegada', nome, foto: foto(d.user), texto: '' });
  });
  const sinal = () => { ultimoEvento = Date.now(); };
  for (const ev of [WebcastEvent.CHAT, WebcastEvent.GIFT, WebcastEvent.MEMBER, WebcastEvent.LIKE, WebcastEvent.ROOM_USER, WebcastEvent.FOLLOW, WebcastEvent.SOCIAL]) if (ev) live.on(ev, sinal);
  live.on(WebcastEvent.STREAM_END, () => { if (live !== esta) return; console.log('A live terminou'); reconectar('a live terminou', 20000); });
  live.on(ControlEvent.DISCONNECTED, () => { if (live !== esta) return; console.log('Desconectado da live'); reconectar('conexão caiu', 20000); });
  try {
    const st = await Promise.race([live.connect(), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou demais para conectar (40 s)')), 40000))]);
    conectandoUser = '';
    if (gen !== conexGen) { try { esta.disconnect(); } catch { } return; }
    io.emit('status', { texto: `Conectado na live de @${usuario}`, ok: true });
    ultimoEvento = Date.now();
    console.log('Conectado na live', usuario, st?.roomId);
  } catch (e) {
    conectandoUser = '';
    try { esta.disconnect(); } catch { }
    if (gen !== conexGen) return;
    console.log('Erro ao conectar:', e.message);
    if (/online|offline/i.test(e.message)) console.log('A live de @' + usuario + ' ainda não está no ar (ou é uma live antiga). Tentando de novo...');
    else if (!semInfoSala && /room ?info|roominfo|fetchRoomInfo/i.test(e.message)) { semInfoSala = true; console.log('Sem informação da sala: conectando sem conferir'); }
    sessao.ultimoErro = new Date().toISOString().slice(11, 19) + ' ' + e.message;
    io.emit('status', { texto: `Não consegui conectar em @${usuario} (a live está aberta?). Tentando de novo em 30 s…` });
    live = null; const u = usuario; liveUser = '';
    retryTimer = setTimeout(() => { retryTimer = null; conectar(u); }, 30000);
  }
}

// ---------------- telas do jogo
// só UMA tela fala em voz alta (a do OBS/LIVE Studio); as outras ficam mudas, para não sair eco na live
let telaVoz = null;
function defineVoz(id) { telaVoz = id; for (const [sid, so] of io.sockets.sockets) so.emit('papel', { voz: sid === telaVoz }); }
const TESTES = [['maria_lu', 'seu Luga, tá tudo bem?'], ['joaozinho77', 'posso ir pra academia seu Luga?'], ['bia.santos', 'boa noite seu Luga'], ['rafa_gamer', 'seu Luga me empresta 10 reais'], ['ana_paula', 'qual seu time seu Luga?'], ['carlos.ff', 'o senhor é bonito seu Luga']];
let testeK = 0;
io.on('connection', (s) => {
  s.on('disconnect', () => {
    if (telaVoz !== s.id) return;
    const outra = [...io.sockets.sockets.values()].find(x => x.id !== s.id && x.data.iniciou && !x.data.teste) || [...io.sockets.sockets.values()].find(x => x.id !== s.id && x.data.iniciou);
    defineVoz(outra ? outra.id : null);
  });
  s.on('iniciar', ({ usuario, voz, teste, modo } = {}) => {
    s.data.iniciou = true; s.data.teste = !!teste;
    if (['ovos', 'corrida', 'passeio'].includes(modo)) sessao.modo = modo;
    const atual = telaVoz && io.sockets.sockets.get(telaVoz);
    if (!teste || !atual || atual.data.teste) defineVoz(s.id); else s.emit('papel', { voz: false });
    if (voz) sessao.voz = String(voz).trim();
    s.emit('status', { texto: `Voz: ${ELEVEN_API_KEY && ELEVEN_VOICE_ID ? 'ElevenLabs' : sessao.voz && FISH_API_KEY ? 'Fish Audio' : 'Microsoft (grátis)'} · Respostas: ${OPENAI_API_KEY ? 'IA (OpenAI)' : GEMINI_API_KEY ? 'IA (Google)' : 'frases prontas'}`, ok: true });
    sessao.pendentes = 0; sessao.ultimaFala = Date.now();
    if (!teste && usuario) conectar(String(usuario).replace(/^@/, '').trim());
  });
  // botões do modo teste (só funcionam sem live conectada, para não aparecer na live)
  // foto de mentirinha para os testes (bolinha colorida com a inicial), igual aparece a foto de quem comenta na live
  const fotoTeste = (n) => { const cores = ['#f97316', '#0ea5e9', '#a855f7', '#22c55e', '#ef4444']; const c = cores[[...n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % cores.length];
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${c}"/><text x="32" y="43" font-size="32" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">${n[0].toUpperCase()}</text></svg>`); };
  s.on('testeComentario', (txt) => {
    if (!s.data.teste || (live && Date.now() - ultimoEvento < 90e3)) return;
    const [n, t] = TESTES[testeK++ % TESTES.length];
    enfileira({ tipo: 'comentario', nome: n, foto: fotoTeste(n), texto: String(txt || t).slice(0, 150) });
  });
  s.on('testePresente', (qtd, qual) => {
    if (!s.data.teste || (live && Date.now() - ultimoEvento < 90e3)) return;
    const q = Math.max(1, Math.min(99, Number(qtd) || 1));
    const nome = 'teste_' + Math.floor(Math.random() * 900 + 100);
    const nomeAgrado = { rosa: 'Rose', capivara: 'Capybara', gg: 'GG', rosquinha: 'Donut' }[qual];
    let ef;
    if (nomeAgrado) ef = efeitoDoAgrado(nomeAgrado, 1, 1); // vindo do painel de teste do jogo (o efeito já foi feito na tela)
    else { ef = q >= 30 ? efeitoDoAgrado('Capybara', 99, 1) : efeitoDoAgrado('Rose', 1, q); io.emit('presente', { nome, arroba: nome, foto: '', qtd: q, efeito: ef }); }
    enfileira({ tipo: 'presente', nome, foto: '', giftImg: null, qtd: q, valor: q, tamanho: q >= 30 ? 'grande' : 'pequeno', efeito: ef.tipo, ovos: ef.qtd });
  });
  s.on('log', (t) => console.log('Tela do jogo:', String(t).slice(0, 200)));
  // controle do jogo pelo celular: repassa para as telas do jogo
  s.on('controle', (acao) => { if (/^(esq|dir|pular|cima|baixo|pulo|piloto|correr|monta)(:(aperta|solta))?$/.test(String(acao))) io.emit('controle', acao); });
  // a tela do jogo conta o que aconteceu (bateu, recorde...) e o Luga comenta
  s.on('evento', (ev) => {
    if (telaVoz && s.id !== telaVoz) return;
    if (!ev || typeof ev !== 'object' || !['comecou', 'bateu', 'marco', 'veiculo', 'fase', 'piloto', 'porco', 'jumento'].includes(ev.tipo)) return;
    const txt = falaDoJogo(ev); if (!txt) return;
    ultimaFalaJogo = Date.now();
    enfileira({ tipo: 'jogo', nome: '', texto: txt });
  });
  s.on('tocou', (id) => {
    if (telaVoz && s.id !== telaVoz) return;
    if (sessao.urgentes.has(id)) { sessao.urgentes.delete(id); if (sessao.agradecendo === id) sessao.agradecendo = null; agradeceJa(); return; }
    sessao.pendentes = Math.max(0, sessao.pendentes - 1); sessao.ultimoTocou = Date.now(); processa();
  });
});

http.listen(PORT, () => console.log('Luga no ar na porta', PORT));
