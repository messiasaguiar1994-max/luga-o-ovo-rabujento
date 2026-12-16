# Luga, o ovo rabugento — live do TikTok

O Luga anda resmungando por uma cidade arborizada e responde o chat da live com voz.
Quando recebe um agrado, muda a cara: pula, dança e conta os planos de rico (terreno, boiada, escola particular pros netos…). Na mesma hora fecha a cara de novo e volta a andar.

## Como colocar no ar (GitHub + Render)

1. Envie todos os arquivos desta pasta para o repositório do GitHub (inclusive as pastas `public` e `src`).
2. No Render: New → Blueprint → escolha esse repositório → Apply.
3. Preencha as variáveis (as mesmas do Tio Julius):
   - `OPENAI_API_KEY`: chave da OpenAI (respostas com IA). Vazio = frases prontas, grátis.
   - `FISH_API_KEY`: chave da API do Fish Audio.
   - `FISH_VOICE_ID`: ID da voz do Luga no Fish Audio.
   - `EULER_API_KEY`: chave da Euler (conexão com a live).
4. Espere o deploy terminar e abra o endereço que o Render mostrar.

## Modo jogo: Luga atrás do dinheiro (padrão)
- O Luga corre pela rua na direção da câmera, com o cobrador de boleto atrás dele.
- Você joga: muda de faixa e pula para pegar moedas e desviar de buraco, poça, cone, tábua, lixeira, cachorro, carrinho de mão e placa.
- Controle pelo celular: abra `https://SEU-ENDERECO.onrender.com/controle.html` (botões PULAR/JOGAR, ◀ e ▶).
- Ou pelo teclado do PC (setas, A/D, espaço) com a janela do jogo selecionada.
- Enquanto você joga, ele responde o chat e comenta o jogo (quando bate, recorde, 50/100/200 moedas).
- Para voltar ao modo só andando: acrescente `&modo=passeio` no link.

## Como usar

- Tela inicial: digite o @ da conta que está ao vivo e clique em CONECTAR NA LIVE.
- MODO TESTE: botões de comentário e agrado para ver tudo funcionando sem live.
- Link direto para o OBS / TikTok LIVE Studio:
  `https://SEU-ENDERECO.onrender.com/?user=SEU_ARROBA&auto=1`
- Volume da voz: acrescente `&volume=3` no link (padrão 2.2).

## Regras de segurança da live
- Ele nunca pede agrado, curtida ou seguidor e nunca fala o nome de presente nem a palavra "presente".
- Nenhum texto na tela pede presente.
- Quando o chat fica quieto, ele resmunga sozinho com frases prontas (não gasta IA).
