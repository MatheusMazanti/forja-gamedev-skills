# Sobrevivência e craft

**A pergunta do protótipo:** ao cair da primeira noite, a pessoa está com medo e com um plano para amanhã?

**O erro típico:** fazer da fome um relógio de castigo. A fome é uma corda: ela diz até onde dá para ir e voltar. Comida que dura 100 s, a 4 m/s, dá 200 m de raio (`4 × 100 ÷ 2`). Comida melhor aumenta o mapa, e é assim que a receita vira exploração.

## O que o jogador sente quando funciona

Segurança construída com a própria mão. A mesma luz de fogueira que era sorte na primeira noite é endereço na quarta.

## A primeira versão jogável

- 1 ilha de uns 200 m de raio, 3 materiais, 8 a 10 receitas, 1 ameaça que só vem à noite, 2 dias e 2 noites. De 26 a 30 minutos.
- Uma barra só (fome **ou** frio). A segunda entra quando a primeira já muda uma decisão.
- **Fora:** cooperativo, terreno que se cava, 100 receitas, construção com encaixe, história, animais domésticos.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Receitas em JSON | `progresso.mjs` sai sem erro e a meta toma metade do dia | esta ficha |
| 2 | Coletar | o centésimo golpe na árvore ainda é bom | `game-feel`, `character-controller` |
| 3 | Mochila e bancada | montar o machado custa 2 toques | `inventory-items`, `game-ui` |
| 4 | Dia, noite e a barra | dá para sentir as horas sem relógio | `lighting-2d` ou `hdri-sky` |
| 5 | Ameaça da noite | o abrigo muda o resultado | `enemy-ai` |
| 6 | Mundo salvo | guarda semente e mudanças, e não o mapa | `save-system`, `procedural-generation` |
| 7 | Segunda região | pede comida ou roupa melhor para chegar | `level-design` |

## Dados do jogo

Um trecho; o arquivo inteiro sai com `node scripts/progresso.mjs --exemplo receitas`:

```json
{ "dia": 600, "meta": ["machado", "fogueira", "abrigo"],
  "itens": {
    "madeira": { "segundos": 4 }, "pedra": { "segundos": 6, "precisa": "picareta" },
    "bancada": { "gasta": { "madeira": 8 }, "segundos": 2 },
    "picareta": { "gasta": { "madeira": 5, "corda": 1 }, "segundos": 3, "precisa": "bancada" } } }
```

- **`gasta` some, `precisa` fica.** Misturar os dois faz a bancada desaparecer ao criar o machado, ou o machado sair de graça.
- **`segundos` é o tempo de coletar um,** já com a caminhada. Cronometre no protótipo e corrija.
- **Mundo = semente + diferenças:** `{ "semente": 7, "mudou": { "12,40": { "arvore": "cortada", "dia": 3 } } }`. Com o dia da mudança, a árvore volta sem temporizador, inclusive na região que não estava carregada.

## Números de partida

O script soma a árvore inteira de mãos vazias, com cada ferramenta feita uma vez. O exemplo:

```text
camada 1: madeira (4 s), fibra (3 s)
camada 2: bancada (34 s), corda (10 s)
camada 3: picareta (67 s), abrigo (130 s)
camada 4: pedra (73 s)
camada 5: machado (116 s), fogueira (123 s)
meta: machado + fogueira + abrigo em 302 s, ou 50% do dia de 600 s
```

- **`dia` é o tempo de luz,** do começo até a primeira noite. A noite vem depois e não entra na conta.
- **Meta da primeira noite entre 25% e 70% do dia** (ponto de partida; o script avisa fora disso). Abaixo, não há pressa. Acima, um erro mata.
- **10 min de luz e mais 3 a 5 de noite** (ponto de partida). A noite que só faz esperar é tempo morto: dê algo para fazer no abrigo.
- **Camada com uma coisa só** é gargalo, como a da pedra no exemplo. Uma é um objetivo claro; duas seguidas são fila, e não árvore.

## O que mata em projeto pequeno

- **"E cooperativo".** Mundo que muda, mochila e bancada compartilhada pela rede são o dobro do projeto. Decida antes (`multiplayer-netcode`), nunca depois.
- **Mundo grande e vazio.** O raio da comida diz o tamanho que será visto.
- **Receita como conteúdo.** Quarenta espadas são uma. Conte as que permitem ir a um lugar novo.

## Teste sozinho

- `node scripts/progresso.mjs receitas.json` a cada receita nova. Ele acha a que nunca pode ser feita, como a picareta que pede pedra que pede picareta, e o material que ninguém usa.
- Bot que segue a `meta` na ordem das camadas, em `automated-playtest`: chega à primeira noite com tudo em 9 de 10 sementes. Um que só foge morre na segunda noite.
- A noite como encontro em `encontros.py`, de `difficulty-balance`, com e sem abrigo. Se o resultado é igual, o abrigo é enfeite.
- Salve, ande 300 m, volte: a árvore cortada continua cortada.
