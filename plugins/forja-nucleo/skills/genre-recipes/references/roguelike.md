# Roguelike

**A pergunta do protótipo:** depois de morrer, a pessoa começa outra partida em menos de 5 segundos e joga de um jeito diferente?

**O erro típico:** um sorteio só para tudo e progressão permanente cedo demais. Com um sorteio só, abrir um baú muda o mapa do andar seguinte e nenhum defeito se repete. E a progressão permanente esconde o problema: a pessoa avança porque os números subiram, e não porque aprendeu.

## O que o jogador sente quando funciona

"Desta vez vai." A derrota tem culpa conhecida, e a partida seguinte já começou na cabeça antes de a tela sumir.

## A primeira versão jogável

- Uma partida de 10 a 12 minutos: 8 salas feitas à mão em ordem sorteada, 3 inimigos, 12 melhorias, 1 chefe.
- Escolha de 1 entre 3 melhorias ao fim de cada sala. Metade delas muda o que o botão faz, e não um número.
- **Fora:** progressão permanente, personagens, história entre partidas, gerador de salas, segundo bioma.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Uma sala boa | você luta nela 10 vezes seguidas sem enjoar | `combat-system`, `enemy-ai` |
| 2 | Partida como dado, com semente | a mesma semente e as mesmas entradas terminam iguais | `game-architecture`, `fixed-timestep` |
| 3 | Melhorias por gatilho | a 13ª entra só com dados | esta ficha |
| 4 | Morte e recomeço | menos de 5 s entre morrer e jogar | `hud-ux` |
| 5 | Ordem das salas | toda partida tem uma escolha de caminho | `procedural-generation` |
| 6 | Curva | o iniciante chega ao meio | `difficulty-balance` |
| 7 | Salvar no meio | fechar e abrir não muda a próxima oferta | `save-system` |
| 8 | Desbloqueio entre partidas | abre opção, e não força | `economy-progression` |

## Dados do jogo

```json
{ "versao": 3, "semente": 48213, "andar": 2, "sala": 5,
  "sorteio": { "mapa": 911, "loot": 40277, "combate": 1203 },
  "base": { "vida": 80, "dano": 10 }, "vida": 52, "melhorias": ["ricochete", "pressa"] }
```

```json
{ "id": "ricochete", "quando": "ao_acertar", "faz": [{ "tipo": "projetil", "alvos": 1 }], "etiquetas": ["projétil"], "peso": 1 }
```

- **`base` nunca muda.** O dano final sai de `base` mais a lista, sempre na mesma ordem: primeiro soma, depois multiplica. Alterar o número a cada melhoria impede retirar uma e faz a ordem de compra mudar o resultado.
- **Um sorteio por assunto,** cada um salvo no estado. `procedural-generation` mostra os canais.
- **Efeito criado por melhoria não dispara outra melhoria,** ou dispara até um limite de profundidade. "Ao acertar, lança um raio" com "raio conta como acerto" trava o jogo.

## Números de partida

Mais melhorias não dão mais combinações: diluem. Chance de aparecer em uma partida com 8 ofertas de 3, medida por `node scripts/cartas.mjs --oferta 60 3 8`:

| Melhorias no jogo | Uma específica | As duas de um par que combina |
|---|---|---|
| 12 | 90% | 81% |
| 30 | 56% | 32% |
| 60 | 34% | 11% |
| 60, com peso 3 para o que combina | 69% | 47% |

Ao passar de umas 20 melhorias, sorteie com peso maior o que divide etiqueta com o que a pessoa já tem. Primeira vitória entre a 5ª e a 15ª partida: ponto de partida.

## O que mata em projeto pequeno

- **Gerador de mapas antes de uma sala boa.** Ele multiplica o que você tem, inclusive o tédio.
- **40 melhorias de "+10%".** A pessoa não consegue contar a partida para ninguém.
- **Partida de uma hora.** A morte custa caro, e cada teste também.

## Teste sozinho

- `bot.mjs`, de `automated-playtest`: 500 sementes, com um bot que escolhe melhoria ao acaso e outro que segue uma etiqueta. O segundo precisa vencer mais, senão não há construção.
- Grave `{ semente, melhorias, venceu }`. Melhoria com vitória muito acima da média é a que todos vão pegar. Com 150 partidas em que ela aparece, a margem é de 8 pontos (`1,96 × √(0,25 ÷ 150)`): diferença menor que isso é sorte.
- `encontros.py`, de `difficulty-balance`, mostra a sala que trava o iniciante, com a vida que passa de uma para a outra.
