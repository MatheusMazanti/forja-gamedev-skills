# Fazenda e simulação

**A pergunta do protótipo:** na hora de dormir, a pessoa já sabe o que quer fazer amanhã?

**O erro típico:** cada planta crescer no próprio `update`, em tempo real. O gênero anda em **dias**: tudo muda em uma função só, ao dormir. É ela que deixa testar um ano em um segundo, salvar sem dor e fazer a pessoa acordar curiosa.

## O que o jogador sente quando funciona

Ordem que rende. O dia acaba um pouco antes de a lista acabar, e a manhã seguinte tem uma surpresa que ela mesma plantou.

## A primeira versão jogável

- 1 canteiro de 5 × 5, 3 plantas, regar e colher, 1 loja, 1 vizinho com 1 pedido, 7 dias de uns 4 minutos.
- Uma melhoria que devolve tempo: o regador que molha 3 de uma vez.
- **Fora:** estações, animais, pesca, mina, casamento, decoração. Cada um é um segundo jogo com o mesmo relógio.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | `virarDia(estado)` | 28 dias rodam sem tela | esta ficha, `game-architecture` |
| 2 | Relógio e energia | sobra vontade no fim do dia, e não tempo | `core-loop` |
| 3 | Plantar, regar, colher | 25 canteiros em menos de 1 min, sem raiva | `game-feel`, `tilemaps` |
| 4 | Plantas em tabela | cada uma vence em uma situação | esta ficha |
| 5 | Loja e baú de venda | paga ao dormir, e a manhã começa com o resultado | `inventory-items`, `economy-progression` |
| 6 | Melhorias | devolvem tempo, em vez de só vender mais caro | `economy-progression` |
| 7 | Vizinhos com rotina | a rotina é tabela por hora | `dialogue-quests`, `narrative-design` |
| 8 | Save ao dormir | só ali, e por isso é simples | `save-system` |

## Dados do jogo

```json
{ "dia": 5, "hora": 6, "energia": 100, "dinheiro": 140, "sorteio": 911,
  "canteiros": { "2,3": { "planta": "nabo", "idade": 3, "regada": true } }, "bau": [ { "item": "nabo", "n": 4 } ],
  "vizinhos": { "rosa": { "amizade": 2, "falou_no_dia": 4 } } }
```

A ordem dentro de `virarDia` é regra do jogo. Com a chuva antes do crescimento, por exemplo, cresce a planta que ninguém regou:

```text
1. paga o que está no baú      4. soma o dia e enche a energia
2. planta regada: idade + 1    5. sorteia o tempo do novo dia; se chove, marca "regada"
3. apaga "regada"              6. posiciona os vizinhos pela tabela do dia e salva
```

`idade` conta dias **regados**. Guardar o dia do plantio e subtrair faz a planta crescer seca.

## Números de partida

O que limita a pessoa muda durante o jogo: primeiro dinheiro, depois energia, depois espaço. Uma planta para cada momento, em 28 dias replantando sempre:

| Planta | Semente → venda | Dias | Dinheiro vezes | Lucro por rega | Lucro por canteiro |
|---|---|---|---|---|---|
| nabo | 20 → 35 | 4 | **28,7** (`1,75⁶`) | 3,8 | 90 |
| batata | 30 → 80 | 7 | 19,0 | **7,1** | 150 |
| abóbora | 100 → 190 | 13 | 3,6 | 6,9 | **180** |

Colheitas em 28 dias: `27 ÷ dias`, sem a fração. Cada coluna tem uma dona diferente, e é isso que cria a decisão. Se uma planta ganha nas três, as outras são enfeite. Preços: ponto de partida.

- **Dia de 4 a 12 min** (ponto de partida), com energia para uns 70% do que a pessoa quer fazer.

## O que mata em projeto pequeno

- **Largura.** Quatro estações multiplicam plantas, falas e cenário por quatro.
- **Economia que a primeira planta boa quebra.** A renda vira dinheiro sem uso na segunda semana.
- **Falas que se repetem** no terceiro dia. Dez falas por vizinho, por condição, valem mais que dez vizinhos.

## Teste sozinho

- Três bots por 28 dias, com `virarDia` sem tela: só nabo; só a mais cara que cabe; troca conforme o que falta. O terceiro vence por pelo menos 20% (ponto de partida).
- `dominancia.py`, de `core-loop`, com as plantas nas linhas e "falta dinheiro", "falta energia" e "falta espaço" nas colunas, cada valor dividido pelo melhor da sua coluna. `economia.py`, de `economy-progression`, para as melhorias.
- Em `automated-playtest`, `conferir`: energia de 0 ao máximo, nada no baú depois de dormir, e o mesmo save virado duas vezes dá o mesmo dia.
- `difficulty-balance` quase não entra: aqui ninguém perde, só rende menos.
