# Plataforma e metroidvania

**A pergunta do protótipo:** em uma sala vazia, andar e pular já é gostoso? No metroidvania há uma segunda: ao pegar a habilidade, a pessoa lembra sozinha de uma porta que viu antes?

**O erro típico:** desenhar o mapa como sala ligada a sala e a habilidade como chave. Sala não é a unidade: uma sala com mezanino que só se alcança com o salto duplo são dois lugares. E habilidade que só abre porta é um cartão magnético: ela precisa mudar também o jeito de andar ou de lutar.

## O que o jogador sente quando funciona

Primeiro, obediência: o personagem faz o que o dedo pediu. Depois, posse: o corredor que custou dez minutos passa em vinte segundos, porque o corpo mudou e o mapa não.

## A primeira versão jogável

- **Plataforma:** uma sala cinza com três vãos, a 50%, 70% e 90% do alcance, e um buraco que devolve o jogador em menos de 1 s.
- **Metroidvania:** de 8 a 12 lugares, 2 habilidades, 3 portas que se veem antes de poder abrir e 1 ponto de save, do começo ao fim em 10 minutos.
- **Fora:** mapa na tela, moeda, loja, chefe, segunda região e arte. Com menos de 15 lugares, ninguém precisa de mapa.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Movimento | você anda 2 min na sala vazia por gosto. Daqui em diante, mudar o pulo é refazer a fase | `character-controller` |
| 2 | Câmera por sala | nenhum pulo termina fora da tela | `camera-systems` |
| 3 | Blocos e medidas | todo vão obrigatório está abaixo de 75% do alcance | `tilemaps`, `level-design` |
| 4 | Mundo em JSON | `progresso.mjs` sai com código 0, antes de existir a segunda sala | esta ficha |
| 5 | Primeira habilidade | ela abre, anda e luta | `character-controller`, `combat-system` |
| 6 | Mundo salvo | porta aberta e item pego voltam pelo identificador; inimigo morto, não | `save-system` |
| 7 | Inimigos | cada um pede um movimento diferente | `enemy-ai` |
| 8 | Mapa e marcador | a pessoa marca a porta que não abriu | `game-ui` |

## Dados do jogo

Um trecho; o arquivo inteiro sai com `node scripts/progresso.mjs --exemplo mundo`:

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

## Números de partida

- **Degrau que barra quem não tem o salto duplo:** 7 blocos de 16 px. Conta: o pulo de `character-controller` sobe 72 px, ou 4,5 blocos; dois pulos iguais somam 9. O degrau fica no meio, longe dos dois.
- **Vão que barra quem não tem a corrida:** 12 blocos. O limite do pulo é 8,8, mas a tolerância de borda leva a 10,2 (coluna "com borda" de `alcance.py`, em `level-design`). Um vão de 10 blocos parece fechado e não é.
- **Portas vistas antes de cada habilidade:** pelo menos 1, de preferência 2 (ponto de partida). O script conta.
- **Volta ao lugar da morte:** até 20 s (ponto de partida).

## O que mata em projeto pequeno

- **Mapa grande antes do pulo pronto.** Cada ajuste de 5% no pulo invalida todos os vãos.
- **Ida e volta vazias.** Quem volta precisa achar algo diferente: atalho aberto, inimigo que agora morre em um golpe, passagem que só a habilidade revela.
- **Dez habilidades.** Quatro boas, combinadas duas a duas, já dão seis usos.

## Teste sozinho

Rode `node scripts/progresso.mjs mundo.json` a cada porta nova. Ele visita todo estado possível, inclusive o de quem passa por um item sem pegar. No exemplo que acompanha, basta mudar a garra do poço para a floresta:

```text
8 lugares, 55 estados possíveis
garra: 4 porta(s), 2 vista(s) antes de ter
salto: 2 porta(s), 1 vista(s) antes de ter; só depois de garra
ERRO  beco sem saída em 'poço': vila → floresta → poço
```

Depois, `alcance.py` confere os vãos, e o `bot.mjs` de `automated-playtest` joga cada região como uma `fase`, com um bot que segue a rota do script. Para os encontros em sequência, `difficulty-balance`.
