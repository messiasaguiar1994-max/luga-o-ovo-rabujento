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

## Jogo dos ovos (padrão)
- Granja com galinhas, vacas, jumento, alpaca e flores. O Luga cata os ovos que as galinhas botam e põe na cesta.
- Teclado do PC (janela do jogo selecionada): **W** frente · **S** trás · **A** esquerda · **D** direita · **Espaço** pula · **Shift** (segurando) corre · **E** monta/desce do jumento · **P** liga/desliga o piloto automático.
- Porcos fogem do Luga: segure **Shift** para correr e pegar. O jumento derruba quem monta depois de alguns segundos.
- Piloto automático: o Luga cata sozinho; desliga sozinho em 10 minutos ou quando você aperta qualquer tecla de andar.
- A cada 1000 ovos o caminhão vem buscar e o cenário muda para a lagoa (ele nadando e catando conchas); depois de 1000 conchas o barco vem e volta para a granja do dia seguinte.
- O chat mexe na cesta sem nada escrito na tela: rosa põe 10, capivara põe 100; GG e rosquinha soltam a raposa, que rouba 10 ou 100. Outros agrados também ajudam.
- Controle pelo celular: `https://SEU-ENDERECO.onrender.com/controle.html` (segure as setas para andar).
- Outros modos: `&modo=corrida` (Luga atrás do dinheiro) e `&modo=passeio` (andando na cidade).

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
