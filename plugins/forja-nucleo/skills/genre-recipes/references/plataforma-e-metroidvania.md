# Plataforma e metroidvania

São duas receitas com o mesmo começo. A pergunta que separa: **a pessoa volta a um lugar antigo com um corpo novo?** Se não, é plataforma linear, e tudo o que está na parte de metroidvania é peso morto.

| | Plataforma linear (Celeste, Mario) | Metroidvania (Hollow Knight) |
|---|---|---|
| A pergunta do protótipo | em uma sala vazia, andar e pular já é gostoso? | ao pegar a habilidade, a pessoa lembra sozinha de uma porta que viu antes? |
| O que se desenha | salas em fila, uma pergunta por sala | lugares ligados, e o que cada ligação exige |
| Arquivo | `fase.json`, em letras | `mundo.json`, com portas e itens |
| Prova de que é possível | `fase.mjs`, de `level-design` | `progresso.mjs`, desta skill |
| O que se salva | fase alcançada, melhor tempo e opções | porta aberta, item pego e lugar |

**O erro típico no linear:** desenhar vinte salas antes de o pulo estar pronto. **No metroidvania:** desenhar o mapa como sala ligada a sala e a habilidade como chave. Sala não é a unidade: uma sala com mezanino que só se alcança com o salto duplo são dois lugares. E habilidade que só abre porta é um cartão magnético: ela precisa mudar também o jeito de andar ou de lutar.

## O que o jogador sente quando funciona

Primeiro, obediência: o personagem faz o que o dedo pediu. No linear, depois vem domínio: a sala que matou dez vezes passa de primeira. No metroidvania, vem posse: o corredor que custou dez minutos passa em vinte segundos, porque o corpo mudou e o mapa não.

## O começo dos dois, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Movimento, com plataforma vazada e desvio de quina | você anda 2 min na sala vazia por gosto. Daqui em diante, mudar o pulo é refazer a fase | `character-controller` |
| 2 | Câmera | nenhum pulo nem queda termina fora da tela | `camera-systems` |
| 3 | Medidas e blocos | todo vão obrigatório está abaixo de 75% do alcance | `level-design`, `tilemaps` |

## Plataforma linear

**A primeira versão jogável:** uma fase de 4 salas cinza, em fila. Uma ideia só, em quatro tempos: apresenta, desenvolve, surpreende, conclui. Vãos de 50% a 75% do alcance, e um buraco que devolve o jogador em menos de 1 s. **Fora:** segunda fase, mapa, loja, chefe, vidas e arte.

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 4 | Fase em letras | o jogo abre `fase.json`, e `fase.mjs` sai com código 0 | `level-design` |
| 5 | Morte e volta | do erro ao controle passa menos de 1 s, e cada ponto de volta custa até 20 s de novo | esta ficha |
| 6 | A ideia da fase | cada sala faz uma pergunta que a anterior não fez | `level-design` |
| 7 | Um inimigo | ele pede um movimento diferente dos vãos | `enemy-ai` |
| 8 | Resposta e som | pulo, pouso, erro e volta se reconhecem de olhos fechados | `game-feel`, `audio-synthesis` |
| 9 | Fim e melhor tempo | terminou, viu o tempo, recomeça em um botão | `save-system`, `game-ui` |

Uma sala do `fase.json`. O formato inteiro e o leitor, `lerFase`, estão em `level-design`:

```json
{ "bloco": 16, "corpo": { "l": 16, "a": 32 },
  "salas": [ { "nome": "vão raso", "pergunta": "atravesso sem cair? E se cair, saio de lá?", "mapa": [
    "....................",
    ".........o..........",
    "....................",
    "P..................F",
    "#######.....########",
    "####################" ] } ] }
```

**Teste sozinho,** a cada sala nova e a cada mudança no pulo:

```bash
node scripts/fase.mjs fase.json --controle src/plataforma.mjs
```

Ele joga com o personagem do jogo e acusa o vão impossível, o obrigatório que passa de 75%, o poço de onde não se sai e a moeda que ninguém alcança. Regra própria do jogo, como plataforma que troca de estado a cada pulo, ele não conhece: aí quem joga é o bot `procura`, de `automated-playtest`, com a simulação do jogo.

**Números de partida:** de 60 a 180 s por fase na primeira vez, e de 5 a 15 s por sala. No repositório da Forja, `examples/plataforma-web` é esta receita terminada: 12 salas, que um bot cuidadoso leva 132 s para atravessar.

## Metroidvania

**A primeira versão jogável:** de 8 a 12 lugares, 2 habilidades, 3 portas que se veem antes de poder abrir e 1 ponto de save, do começo ao fim em 10 minutos. **Fora:** mapa na tela, moeda, loja, chefe, segunda região e arte. Com menos de 15 lugares, ninguém precisa de mapa.

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 4 | Mundo em JSON | `progresso.mjs` sai com código 0, antes de existir a segunda sala | esta ficha |
| 5 | Primeira habilidade | ela abre, anda e luta | `character-controller`, `combat-system` |
| 6 | Mundo salvo | porta aberta e item pego voltam pelo identificador; inimigo morto, não | `save-system` |
| 7 | Inimigos | cada um pede um movimento diferente | `enemy-ai` |
| 8 | Mapa e marcador | a pessoa marca a porta que não abriu | `game-ui` |

Um trecho do mundo; o arquivo inteiro sai com `node scripts/progresso.mjs --exemplo mundo`:

```json
{ "inicio": "vila", "fim": "trono",
  "portas": [
    { "de": "floresta", "para": "poço", "so_ida": true },
    { "de": "poço", "para": "floresta", "precisa": "garra" },
    { "de": "abismo", "para": "trono", "precisa": "salto + garra" },
    { "de": "cripta", "para": "poço", "atalho": true } ],
  "itens": { "garra": "poço" }, "chaves": { "ferro": ["telhado"] } }
```

- `precisa` aceita alternativas: `salto + garra | corrida`. Sem isso, a rota de quem joga bem vira defeito em vez de prêmio.
- `so_ida` é toda queda mais alta que o pulo. É dela que saem os becos.
- Coração, moeda e o resto que não abre nada ficam fora do arquivo: só aumentam a busca.

**Números de partida,** com o personagem de `character-controller` (corpo de 16 px, 220 px/s, pulo de 72 px):

- **Degrau que barra quem não tem o salto duplo:** 7 blocos de 16 px. Um pulo sobe 4,5 blocos, e dois seguidos, 9. O degrau fica no meio, longe dos dois.
- **Vão que barra quem não tem a corrida:** 12 blocos. Medido no passo daquele controlador, a 60 por segundo: ele atravessa 9,9 blocos, e 11,1 com a tolerância de borda. Um vão de 11 parece fechado e não é. Com outros números, fique acima da coluna "com borda" de `alcance.py`, em `level-design`.
- **Portas vistas antes de cada habilidade:** pelo menos 1, de preferência 2 (ponto de partida). O script conta.
- **Volta ao lugar da morte:** até 20 s (ponto de partida).

**Teste sozinho:** rode `node scripts/progresso.mjs mundo.json` a cada porta nova. Ele visita todo estado possível, inclusive o de quem passa por um item sem pegar. No exemplo que acompanha, basta mudar a garra do poço para a floresta:

```text
8 lugares, 55 estados possíveis
garra: 4 porta(s), 2 vista(s) antes de ter
salto: 2 porta(s), 1 vista(s) antes de ter; só depois de garra
ERRO  beco sem saída em 'poço': vila → floresta → poço
```

Ele confere as ligações, e não os pulos: dentro de cada lugar, os vãos passam por `alcance.py`, e o `bot.mjs` de `automated-playtest` joga cada região como uma `fase`, com o bot `procura`, que acha o caminho pelas regras do jogo. Para os encontros em sequência, `difficulty-balance`.

## O que mata em projeto pequeno

- **Fase ou mapa grande antes do pulo pronto.** Cada ajuste de 5% no pulo invalida todos os vãos.
- **Receita trocada.** Fase linear com mundo em JSON, mapa e porta trancada antes da segunda sala: são três sistemas que não respondem se pular é gostoso.
- **Ida e volta vazias,** no metroidvania. Quem volta precisa achar algo diferente: atalho aberto, inimigo que agora morre em um golpe, passagem que só a habilidade revela.
- **Dez habilidades.** Quatro boas, combinadas duas a duas, já dão seis usos.
