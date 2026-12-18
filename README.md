# RAV.GAMES xat bot

Bot de xat que fica 24h na nuvem e anuncia no chat quando alguém joga no RAV.GAMES:

> Ana fez 87 pontos no Flappy DJ! Novo recorde pessoal (2º no ranking)
> Leo venceu no Bomber e fez 300 pontos! Total: 1.540 (1º no ranking)

Baseado no [free-xat-bot](https://github.com/xlaming/free-xat-bot) de @xlaming (licença MIT). Todos os comandos dele continuam funcionando.

## Como funciona

O bot escuta as tabelas de ranking do Supabase em tempo real, pelo mesmo canal que o painel usa para atualizar o ranking ao vivo. A cada mudança, ele compara com o que tinha antes e anuncia:

| Jogo | Tabela | Quando anuncia |
|---|---|---|
| Flappy DJ | `fd_ranking` | novo recorde pessoal (pontos) |
| RAV Devil | `ldv_ranking` | fechou um mundo (fase 10, 20… 100) |
| Snake 2 | `sn2_ranking` | novo recorde pessoal (a partir de 100 pontos; mude com `SN2_MINIMO`) |
| Animales | `anm_ranking` | novo melhor tempo no modo |
| Sinuca | `sin_ranking` | vitória online ou contra a CPU |
| Bomber | `bmb_ranking` | pontos ganhos na partida (+ vitória) |
| Snake Vibe | `snk_ranking` | vitória |

Não precisa mexer no painel nem rodar SQL: o bot só lê, com a mesma chave pública que já está no `index.html`.

## Colocar na nuvem (Railway)

1. **GitHub:** crie um repositório novo (por exemplo `rav-xat-bot`), clique em **Add file → Upload files → choose your files**, selecione todos os arquivos (não há pastas) e clique em **Commit changes**. Pode ser **privado**. Nunca suba um arquivo `.env`.
2. **Railway:** entre em railway.com com a conta do GitHub, clique em **New Project → Deploy from GitHub repo** e escolha o repositório. Ele acha o `Dockerfile` sozinho.
3. **Variáveis:** no serviço, abra **Variables → Raw Editor** e cole (trocando pelos seus dados):

   ```
   BOT_USER=nome_da_conta_do_bot
   BOT_APIKEY=sua_api_key_do_xat
   BOT_CHAT=NomeDoSeuChat
   BOT_OWNERS=[seu_id_xat]
   BOT_NICK=RAV.GAMES
   SUPABASE_URL=https://wwkwijqqfobwirklrymv.supabase.co
   SUPABASE_KEY=sb_publishable_-Ig8mskzQ9VA5erLITjNKw_M9OSpd0k
   ```

4. Clique em **Deploy**. Em **Deployments → View logs** deve aparecer:
   - `Login feito como ...`
   - `Bot conectado no chat ...`
   - `Ranking: tempo real conectado.`

**Importante:**
- A conta precisa ter o **(bot)** atribuído no chat, como no projeto original.
- Pare o bot no seu PC antes. A mesma conta em dois lugares gera "DUP" e um derruba o outro.
- Para mudar uma mensagem, edite o `mensagens.json` no GitHub. O Railway publica de novo sozinho.

## Variáveis

| Variável | Para que serve |
|---|---|
| `BOT_USER`, `BOT_APIKEY` | conta do bot no xat (obrigatório) |
| `BOT_CHAT` | nome do chat. `BOT_CHAT_ID` (número) é opcional e evita consultar a API externa |
| `BOT_OWNERS` | IDs que podem usar comandos de admin, ex.: `[123,456]` |
| `SUPABASE_URL`, `SUPABASE_KEY` | Supabase do painel (sem elas o bot roda sem anúncios) |
| `ANUNCIAR` | `on`/`off` |
| `ANUNCIAR_JOGOS` | só alguns jogos, ex.: `flappy,bmb,sin` (vazio = todos) |
| `ANUNCIAR_SO_TOP` | só anuncia quem está no top N, ex.: `10` (0 = todo mundo) |
| `ANUNCIO_INTERVALO_MS` | intervalo entre mensagens (padrão 2000 = 2s), para não dar flood |
| `BOT_NICK`, `BOT_STATUS`, `BOT_AVATAR`, `BOT_HOME` | visual do bot (aplicado a cada início) |
| `MODERACAO` | moderação automática do bot original (kick por caps, links...). **Padrão: off** |
| `BOAS_VINDAS` | mensagem de boas-vindas em PM. **Padrão: off** |
| `LOG_PACKETS` | `on` mostra os pacotes do xat no log (para depurar) |

## Comandos novos

| Comando | Quem | O que faz |
|---|---|---|
| `!top [jogo] [modo]` | todos | top 5. Ex.: `*top flappy`, `*top devil`, `*top snake2`, `*top uno`, `*top sinuca cpu` |
| `!anuncios on/off` | donos | liga ou desliga os anúncios na hora |

Jogos aceitos: `flappy`, `devil`, `snake2`, `uno`, `sinuca`, `bomber`, `snake`.

## Mensagens

Ficam no `mensagens.json`. Campos disponíveis: `{nome}`, `{pos}`, `{pontos}`, `{delta}`, `{total}`, `{tempo}`, `{modo}`, `{vitorias}`. Escreva `"off"` para desligar uma mensagem.

## Diferenças do bot original

- **Reconexão automática:** se a conexão cair, volta sozinho (3s, 6s, 12s... até 60s). Se o xat parar de responder por 2 minutos, ele reconecta.
- **Logs sem segredos:** a API key e os tokens aparecem como `***`.
- **Moderação e boas-vindas desligadas por padrão**, para o bot não sair kickando ninguém.
- **Disco temporário:** a cada deploy o bot faz login de novo com a API key, e as configurações feitas por comando (`!nick` etc.) voltam ao que está nas variáveis. Para guardar essas mudanças, crie um Volume no Railway montado em `/data` e defina `DATA_DIR=/data`.

## Sobre esta versão

Todo o código do bot está num arquivo só, o `bot.js`, para dar para subir no GitHub sem pastas. Para mudar textos, use o `mensagens.json`; para o resto, as variáveis do Railway.

Rodar no PC (opcional): copie `.env.example` para `.env`, preencha e rode `npm install` e depois `npm start`.

## Bingo (1 a 90)

Cada jogador coloca os 4 números da cartela no próprio nick, por exemplo `F33H 05 12 51 69`, `F33H 05-12-51-69` ou `F33H 05*12*51*69`. Cada rodada tem até 5 ganhadores.

| Comando | Quem | O que faz |
|---|---|---|
| `*startb` | donos | registra quem está na sala com cartela no nick, mostra "Jogadores dessa rodada", contagem de 5s, raia `-----` e começa a sortear |
| `rav` | jogadores | pede bingo: o bot pausa, avisa que está conferindo e dá o resultado 10 segundos depois |
| `*startg` | donos | contagem de 5s, raia e continua |
| `*stopb` | donos | mostra os ganhadores da rodada e finaliza |
| `*jogadores` | donos | jogadores da rodada com as cartelas registradas |
| `*conferir` | donos | números que já saíram, em ordem |

**Regras:**
- **Quem joga:** só quem estava na sala com os 4 números no nick no `*startb`. A cartela fica registrada no início, então trocar o nick no meio não muda nada.
- **Só o primeiro "rav" vale:** se dois pedirem juntos, o bot confere só o primeiro. O outro recebe um aviso em PM para escrever "rav" de novo quando o bingo voltar.
- **Ganhou:** "F33H Parabéns, você ganhou! (clap#)". O bingo fica pausado até o `*startg`. Quem já ganhou não ganha de novo na mesma rodada.
- **Ainda não:** o bot diz quais números faltam e volta sozinho, com contagem e raia.
- **5º ganhador:** o bot avisa que a rodada está completa; aí só o `*stopb` encerra.
- Quem não está na rodada e escreve "rav" não pausa o bingo (recebe aviso em PM).
- Durante o bingo, os anúncios de ranking esperam. Tempo entre números: 5s (variável `BINGO_INTERVALO_MS`).

## Bingo de cartela

Jogo separado do Bingo acima (os dois não rodam ao mesmo tempo). Usa 30 cartelas fixas (5x5, centro livre) guardadas no `cartelas.json`. O número da cartela de cada jogador fica **no começo do nick**, por exemplo `12 Zark` (cartela #12) ou `1 Laura` (cartela #1).

| Comando | Quem | O que faz |
|---|---|---|
| `*CS` | donos | começa o jogo e pergunta a modalidade |
| `*CL` | donos | modalidade linha (qualquer fileira, coluna ou diagonal) e começa a sortear |
| `*CF` | donos | modalidade cartela cheia (os 24 números, o centro já conta) e começa a sortear |
| `rav` | jogadores | pede bingo: o bot pausa, lê o número da cartela no nick e dá o resultado alguns segundos depois |
| `*CC` | donos | depois da pausa, retoma o sorteio |
| `*CSTOP` | donos | encerra o jogo a qualquer momento |

**Regras:**
- **Cartela:** lida na hora do "rav", pelo nick atual (número no começo). Sem o número no nick, o bot avisa em PM e não pausa o sorteio.
- **Só o primeiro "rav" vale:** se chegar outro enquanto ainda está conferindo, recebe aviso em PM para escrever de novo quando o sorteio voltar.
- **Depois do resultado (bateu ou não), o jogo sempre fica pausado:** só o dono decide com `*CC` (continua) ou `*CSTOP` (encerra) — não tem continuação automática.
- Tempo entre números: 5s (variável `CARTELA_INTERVALO_MS`). Contagem antes de começar/continuar: 5s (`CARTELA_CONTAGEM_MS`). Espera antes do resultado: 10s (`CARTELA_CONFERIR_MS`).
- Durante o bingo de cartela, os anúncios de ranking e os outros jogos (Bingo, `*qq`, Pisão) esperam.
- Para trocar as cartelas, edite o `cartelas.json`: uma lista 5x5 por número de cartela, com `null` no centro (★).

## *qq (usuário aleatório)

`*qq` sorteia alguém da sala e manda o nome com uma frase do arquivo `frases_qq.json`. Depois o bot conta `3`, `2`, `1`, uma linha por segundo:
- **Se a pessoa sorteada escrever "rav" a tempo:** "Parabéns você não é um cabidu (un#)".
- **Se não escrever:** "Cabidu detectado!(bot1#)".

Detalhes:
- Qualquer pessoa pode usar. Só o "rav" da pessoa sorteada conta.
- Nunca sorteia o próprio bot nem os bots arcbot, EVOXBOT e FEXBot (variável `QQ_IGNORAR` para mudar a lista, separada por vírgula).
- As frases saem embaralhadas e só repetem depois que todas saírem. A mesma pessoa não é sorteada duas vezes seguidas.
- Espera de 10 segundos entre um `*qq` e outro (variável `QQ_ESPERA_MS`). Não funciona durante o bingo.
- Para mudar as frases, edite o `frases_qq.json`. Cada frase precisa ter `[NOME]`.

## Pisão

Cada jogador começa com 3 vidas. A cada rodada o bot pisa em até 3 jogadores, um a cada 10 segundos, e cada pisão tira 1 vida. O último vivo ganha.

| Comando | Quem | O que faz |
|---|---|---|
| `*PR` | donos | abre as inscrições; o bot mostra a lista de inscritos a cada 10 segundos |
| `*PG` | todos | entra no jogo (confirmação em PM) |
| `*PS` | donos | começa o jogo (precisa de pelo menos 2 inscritos) |
| `*PC` | donos | depois do resumo da rodada, começa a próxima |
| `*PF` | donos | cancela o jogo |

Frases:
- Pisão: "[NOME] Levou um pisão na cabeça. (dazed#)"
- No 3º pisão, eliminado: "[NOME] foi pra Baixa da Égua! (banish#)"
- Vencedor: "[NOME] Ganhou 2 pacotes de Cuscuz, e uma Cuscuzera! (maniac#cry2)" e o jogo acaba.

No fim de cada rodada sai o resumo (vidas de cada um e eliminados) e o jogo pausa até o `*PC`. Em cada rodada sempre sobra pelo menos 1 jogador sem pisão, então nunca são todos eliminados de uma vez. Durante o Pisão, o bingo, o `*qq` e os anúncios de ranking esperam.
