# Tático

**A pergunta do protótipo:** olhando o tabuleiro, a pessoa vê dois ou três planos bons, e precisa pensar antes de escolher?

**O erro típico:** esconder informação para criar tensão. Tático vive do contrário: a pessoa precisa ver o que o inimigo pode fazer antes de se mexer. Sem isso, a posição vira palpite, e resta comparar dano.

## O que o jogador sente quando funciona

"Se eu empurro este para lá, o outro não alcança." Um turno sem saída vira um turno perfeito.

## A primeira versão jogável

- 1 mapa de 8 × 8, 3 contra 4, 3 tipos de unidade, cobertura ou altura (uma das duas), de 5 a 8 rodadas.
- Área de ameaça do inimigo em um toque, previsão exata antes de confirmar e desfazer o movimento enquanto nada foi revelado nem atacado.
- **Fora:** campanha, base, morte permanente, nível, neblina, segundo mapa.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Tabuleiro e turno como dado | uma partida entre bots roda sem tela | `turn-based-systems` |
| 2 | Alcance de movimento | respeita terreno, e a unidade no caminho | `turn-based-systems` |
| 3 | Previsão | sai da mesma função que resolve o golpe | `turn-based-systems` |
| 4 | Seleção, ameaça, desfazer | ninguém pergunta "por que não dá?" | `game-ui`, `input-handling` |
| 5 | Inimigo que pontua opções | responde em menos de 0,5 s | `turn-based-systems` |
| 6 | Mapa com escolha | ninguém repete a abertura | `level-design` |
| 7 | Campanha e perdas | recarregar o save não compensa | `save-system`, `economy-progression` |

## Dados do jogo

```json
{ "casas": { "3,4": { "custo": 2, "cobertura": 0.4 } },
  "unidades": [ { "id": "a1", "lado": "azul", "em": "2,4", "mover": 3, "alcance": 3, "vida": 6, "agiu": false } ],
  "vez": "azul", "rodada": 2, "sorteio": 40277 }
```

Na `turn-based-systems`, a cobertura é `mapa.cobertura`: uma lista com um inteiro por casa, em pontos de chance (40, e não 0.4).

- **Alcance de movimento é uma busca com custo** (Dijkstra) a partir da unidade, e não distância em casas. Guarde de onde veio cada casa: é o caminho que a tela desenha.
- **Ameaça** é a união das casas que o inimigo acerta a partir de cada casa que alcança. Calcule uma vez por turno.
- **Previsão e golpe usam a mesma função,** com o sorteio como parâmetro. Duas contas separadas, uma hora, prometem 80% e entregam 70%.

## Números de partida

- **Distância entre os lados no começo:** `movimento + alcance + 1`, pelo menos. Menos que isso, quem começa já atira. Movimento 3 e alcance 3 pedem 7 casas e cabem em 8 × 8; movimento 4 e alcance 5 pedem 10. Muito mais que o mínimo só acrescenta rodada vazia.
- **Opções do inimigo:** movimento 3 em campo aberto dá 25 casas (`2 × 3 × 4 + 1`). Com 3 ações, são umas 75 opções por unidade: pontue todas, sem busca esperta.
- **A sorte dói mais do que parece.** Três tiros de 65% erram todos em 4% das vezes; em 10 tiros de 90%, pelo menos um erra em 65% das partidas (`1 − 0,9¹⁰`). Se um erro perde a missão, a missão está errada, e não a sorte.
- **Sem sorte também serve:** dano fixo e intenção do inimigo à vista. É mais fácil de balancear e de testar. Escolha antes de escrever o golpe. No tático, a intenção é o lugar: mostre a `ameaca()` da `turn-based-systems`. O `plano` de lá, que anuncia a jogada, é para jogo sem mapa.

## O que mata em projeto pequeno

- **Campanha com morte permanente** antes de um mapa bom. A pessoa recarrega o save, e você testa 20 horas.
- **Inimigo que joga perfeito.** Ele concentra fogo no mais fraco sempre, e não tem graça. Dê a cada tipo uma preferência legível: um vai no mais perto, outro protege.
- **Tartaruga:** se ficar parado na cobertura é o melhor, ponha pressa (reforço, objetivo, limite de rodadas).

## Teste sozinho

- O mesmo bot dos dois lados, 400 partidas em mapa espelhado: quem começa vence de 45% a 55%. A margem com 400 é de 5 pontos (`1,96 × √(0,25 ÷ 400)`).
- Um bot que nunca sai da cobertura e outro que só avança. Nenhum vence sempre. Contra a máquina, os alvos por perfil estão em `difficulty-balance`; em campanha com feridos que não se curam, o que conta é a sequência: `sequencia.py --medido`, de lá.
- Em `automated-playtest`, `conferir` cobra: uma unidade por casa, ninguém age duas vezes, e a chance mostrada igual à frequência de 10 mil sorteios do mesmo golpe.
- `dominancia.py`, de `core-loop`, com uma linha por ação e uma coluna por situação do tabuleiro.
