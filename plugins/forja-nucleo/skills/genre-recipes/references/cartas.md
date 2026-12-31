# Cartas

**A pergunta do protótipo:** com a mesma mão, duas pessoas boas jogam cartas diferentes, e as duas têm razão?

**O erro típico:** confundir a carta com a cópia dela. "Golpe" é uma definição; as cinco cópias no baralho são cinco objetos, e a que ficou mais barata nesta luta é só uma delas. Guardar a mudança na definição barateia todas, até na próxima partida.

## O que o jogador sente quando funciona

"Se eu comprar aquela, fecha." O turno é um quebra-cabeça curto, e a sorte fez a pergunta, não a resposta.

## A primeira versão jogável

- **Contra a máquina, montando o baralho no caminho:** 10 cartas iniciais, 15 para ganhar, 3 inimigos que mostram o que vão fazer, 5 lutas seguidas.
  O motor disso está pronto e é pequeno: o `Duelo`, da `turn-based-systems` (`references/cartas-contra-um.md`), em Godot e na web, com a intenção, a prévia, o save e três robôs. Troque os dados e comece a jogar.
- **Um contra um:** dois baralhos prontos de 30 a 40 cartas, na mesma tela ou contra um bot.
- Jogue em papel antes de programar: uma tarde responde a pergunta.
- **Fora:** coleção, pacotes, montador de baralho, online, efeitos na carta, 100 cartas.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Zonas e cópias | toda cópia está em uma zona só, sempre | `turn-based-systems` |
| 2 | Pilha de efeitos | uma carta causa outra sem laço infinito | `turn-based-systems` |
| 3 | Curva do baralho | `cartas.mjs` sai sem ERRO, e você sabe responder a cada AVISO | esta ficha |
| 4 | Intenção do inimigo | o golpe que sai é o número do ícone, e a pessoa decide entre bater e se defender | `turn-based-systems` |
| 5 | Mão, arrastar, prever | dá para ver o dano antes de soltar | `game-ui` (`references/mao-godot.md` ou `references/mao-web.md`), `input-handling` |
| 6 | Peso | a carta forte parece forte | `game-feel` |
| 7 | Recompensa entre lutas | recusar é uma opção boa | `economy-progression` |
| 8 | Texto gerado dos dados | o número na carta é o que ela faz | `localization` |

## Dados do jogo

Para quem escreve o próprio motor. O `Duelo` e a `Mesa` têm o formato deles, em que o nome da carta é a chave: `node duelo.mjs --exemplo` imprime um inteiro.

```json
{ "id": "golpe", "custo": 1, "alvo": "inimigo", "faz": [{ "tipo": "golpe", "n": 6 }], "etiquetas": ["ataque"] }
```

O inimigo usa a mesma lista de ações, e um `plano`: `"javali": { "vida": 60, "plano": ["uivo", "pancada", ["mordida", "rasgo"]] }`. Ele roda em ordem, e uma lista dentro dele é sorteio. A próxima jogada é decidida no fim da vez dele e guardada no estado pelo nome; o dano no ícone sai das regras, com o jogo de agora.

```json
{ "copias": { "c7": { "carta": "golpe", "custo": 0 } }, "compra": ["c7", "c2"], "mao": ["c9"], "descarte": [], "exilio": [], "sorteio": 40277 }
```

O `cartas.mjs` lê outra coisa, a lista do baralho: `{ "nome", "custo", "copias" }` de cada carta, mais a mão, a compra e a energia. Gere-a das definições. A forma sai com `--exemplo comum` (um ponto por turno) ou `--exemplo construir` (energia fixa).

Um efeito põe outros em cima da pilha, e só um lugar a esvazia, de cima para baixo: assim a reação resolve antes do golpe que ela interrompe. Acima de 500 efeitos no mesmo comando, pare e registre: é combinação infinita. É o que a `turn-based-systems` já faz. De `scripts/cartas.mjs` (o `sorteador` do mesmo arquivo é o `rng`):

```js scripts/cartas.mjs#embaralhar
/** Fisher-Yates: toda ordem tem a mesma chance. rng.proximo() devolve de 0 a menos de 1, com semente. */
export function embaralhar(cartas, rng) {
  const c = [...cartas];
  for (let i = c.length - 1; i > 0; i--) { const k = Math.floor(rng.proximo() * (i + 1)); [c[i], c[k]] = [c[k], c[i]]; }
  return c;
}
```

`cartas.sort(() => Math.random() - 0.5)` vicia. Medido com 40 cartas: a de cima continua em cima 7,0% das vezes, contra 2,6% embaralhando certo (o justo é 2,5%).

## Números de partida

Chance de já ter visto uma carta, pela função `chance` (com mão de 7 e uma compra por turno, no turno 4 são 10 vistas):

| Baralho | 1 cópia | 2 | 3 | 4 |
|---|---|---|---|---|
| 30 cartas, 6 vistas | 20% | 37% | 50% | 61% |
| 40 cartas, 10 vistas | 25% | 44% | 59% | 70% |
| 60 cartas, 10 vistas | 17% | 31% | 43% | 53% |

- **Curva,** com `node scripts/cartas.mjs baralho.json`. O exemplo de 40 cartas com 17 de recurso:

```text
40 cartas; mão inicial morta: 1%, já com uma troca (usada em 12% das partidas)
turno  joga algo  energia usada  viu a chave
    1        53%            53%          32%
    2        86%            84%          36%
    3        94%            87%          40%
    4        96%            83%          44%
    5        95%            74%          47%
    6        88%            54%          51%
AVISO no turno 6, só 54% da energia tem uso: a mão acabou, ou faltam cartas caras
```

O AVISO é pergunta, e não defeito. Aqui, a energia que sobra no turno 6 quer dizer que a partida já devia ter acabado, ou que falta em que gastar.

- **Baralho que cresce enfraquece.** A melhor carta vem na primeira mão de 5 em 50% das lutas com 10 cartas, e em 25% com 20 (`5 ÷ 20`). Por isso remover carta vale tanto quanto ganhar, e recusar precisa ser permitido.

## O que mata em projeto pequeno

- **Uma classe por carta.** Na trigésima, cada mudança de regra quebra dez. Efeito é dado, com uma dúzia de tipos.
- **Coleção e um contra um online** sem público: a fila fica vazia.
- **Carta que só é melhor.** Se ninguém recusa, tire ou cobre.

## Teste sozinho

- Bot ao acaso e bot guloso (gasta toda a energia no maior dano), 1.000 lutas com semente em `automated-playtest`. Se o guloso vence tanto quanto você, não há decisão.
- As 5 lutas em sequência: `node duelo.mjs dados.json --robos 200 > medido.json`, da `turn-based-systems`, e `python3 sequencia.py --medido medido.json`, da `difficulty-balance`. O robô que não olha a intenção vence até 15% das corridas, o que olha, de 25% a 55%, e o que planeja o turno, de 80% a 95% (pontos de partida).
- `conferir`: soma das cópias em todas as zonas constante, energia nunca negativa, pilha vazia no fim do turno.
- Vitórias por carta que entrou no baralho: as extremas são as que mudam. `dominancia.py`, de `core-loop`, compara duas da mesma faixa de custo.
