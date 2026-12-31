# Tower defense

**A pergunta do protótipo:** a pessoa hesita antes de colocar a torre, e na onda seguinte colocaria outra?

**O erro típico:** balancear pelo dano por segundo da ficha. O que vale é quanto tempo o inimigo passa no alcance: `dano por segundo × metros cobertos ÷ velocidade`. No mapa de exemplo, o melhor lugar cobre 3,6 vezes mais caminho que o pior. A posição pesa mais que o preço, e é ela o jogo.

## O que o jogador sente quando funciona

Orgulho de engenheiro: a onda que o destruiu passa pelo mesmo caminho e derrete no ponto que ele montou.

## A primeira versão jogável

- 1 mapa de caminho fixo com duas curvas fechadas, 8 lugares, 3 torres (uma que bate rápido, uma em área, uma que atrasa), 3 inimigos (comum, rápido, blindado) e 10 a 15 ondas.
- Vender devolve 75% (ponto de partida), a próxima onda fica à vista, e há um botão de 2×.
- **Fora:** árvore de melhorias, herói, inimigo voador, segundo mapa, caminho montado pelo jogador.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Ondas e torres em números | `ondas.mjs` diz que há de 3 a 6 jeitos de vencer | esta ficha |
| 2 | Simulação de passo fixo | a 3× o resultado da onda é idêntico | `fixed-timestep`, `game-architecture` |
| 3 | Colocar, vender, ver o alcance | ao mirar um lugar, aparece o caminho coberto | `game-ui`, `input-handling` |
| 4 | Próxima onda à vista | a pessoa compra pensando nela | `hud-ux` |
| 5 | Peso do tiro e da morte | dá para saber qual torre matou | `game-feel`, `particles` |
| 6 | Centenas de inimigos | uma chamada de desenho por tipo | `object-pooling`, `procedural-instancing` |

## Dados do jogo

O arquivo que o jogo e o script leem (dinheiro, caminho, lugares, torres, inimigos e ondas) sai com `node scripts/ondas.mjs --exemplo torres`. O inimigo de caminho fixo não usa física nem navmesh: é `{ tipo, vida, s, lento }`, e a posição sai de `s`. O bloco vem de `scripts/ondas.mjs`:

```js scripts/ondas.mjs#trilha
/** O inimigo de caminho fixo é um número: quanto já andou (s). A posição sai daqui, e "o primeiro da fila" é o maior s. */
export function pontoEm(caminho, s) {
  for (let i = 1; i < caminho.length; i++) {
    const [x, y] = caminho[i - 1], [u, v] = caminho[i], trecho = Math.hypot(u - x, v - y);
    if (s <= trecho) return [x + ((u - x) * s) / trecho, y + ((v - y) * s) / trecho];
    s -= trecho;
  }
  return caminho.at(-1);
}
export const comprimento = (caminho) => caminho.slice(1).reduce((soma, [x, y], i) => soma + Math.hypot(x - caminho[i][0], y - caminho[i][1]), 0);

/** Metros de caminho dentro do alcance. Dano de uma torre por inimigo = dano por segundo × cobertura ÷ velocidade dele. */
export function cobertura(caminho, [x, y], alcance, passo = 0.05) {
  const total = comprimento(caminho); let metros = 0;
  for (let s = passo / 2; s < total; s += passo) { const [u, v] = pontoEm(caminho, s); if (Math.hypot(u - x, v - y) <= alcance) metros += passo; }
  return metros;
}
```

- "Primeiro da fila" é o maior `s`; "mais perto da saída" sai de graça. Mirar no mais próximo da torre faz o tiro trocar de alvo e não matar ninguém.
- **Se o jogador monta o caminho:** antes de aceitar a torre, faça uma busca da saída até a entrada. Sem rota, recuse. A mesma busca dá a direção em cada casa, uma conta só para todos os inimigos.
- **Armadura que desconta de cada tiro** (com mínimo de 1) é o que separa a torre rápida da pesada. Aqui a fórmula suave de `combat-system` apagaria a escolha.

## Números de partida

Vida que multiplica por onda, com prêmio fixo por inimigo, sempre acaba em parede. Medido no exemplo, com a melhor mistura e ondas sem fim:

| Vida × por onda | Cai na onda |
|---|---|
| 1,08 | 35 |
| 1,12 | 20 |
| 1,16 | 14 |
| 1,2 | 11 |

Por isso, use de 1,10 a 1,15, termine o mapa antes da parede e varie a **mistura** de inimigos em vez de só somar vida. O exemplo, com 15 ondas a 1,12:

```text
melhor mistura: flecha + flecha + canhão, vence com 7 vidas
4 de 10 jeitos de jogar vencem
só flecha: cai na onda 15
só canhão: cai na onda 14
só gelo: cai na onda 2
caminho coberto por 'flecha': 9.0 no melhor lugar, 2.5 no pior
```

**Ficou fácil do meio em diante?** O dinheiro entra mais rápido do que a vida sobe. O exemplo com 30 ondas e vida × 1,05 fica assim, e isto é o que cada ajuste faz:

| Mudança | Jeitos que vencem | Ondas sem tensão |
|---|---|---|
| nada | 7 de 10 | 4 a 30 |
| prêmio pela metade | 4 de 10 | 10 a 14 |
| vida × 1,07 por onda | 4 de 10 | 7 a 20 |
| prêmio × 0,6 e vida × 1,06 | 3 de 10 | nenhuma |
| 50% mais inimigos por onda | 7 de 10 | 4 a 30 |

Mexa nesta ordem: o prêmio, que aperta desde o começo; depois a vida por onda, de 0,01 em 0,01, que aperta o fim (com × 1,08, só 2 de 10 vencem). Somar inimigos não adianta, porque cada um traz o prêmio dele: na mistura, troque comum por blindado ou rápido. Deixe as torres por último.

## O que mata em projeto pequeno

- **Dez torres parecidas.** Três com função clara dão mais decisão. O script acusa a que vence sozinha.
- **Ondas longas sem nada a fazer.** Se ninguém passa da metade do caminho por três ondas, a pessoa está assistindo.
- **Caminho livre com navmesh** quando o fixo bastava: a posição da torre deixa de ser previsível, e a simulação, barata.

## Teste sozinho

`node scripts/ondas.mjs jogo.json` joga cada torre sozinha e cada mistura de até três, compra sempre no lugar de maior cobertura e sai com erro se ninguém vence ou se uma torre só basta. O bot não pensa: compare versões, não preveja jogadores. Com o jogo pronto, leve as mesmas estratégias para os `bots` de `automated-playtest`. Para escolha dentro da onda (vender, usar poder), `dominancia.py`, de `core-loop`. O `encontros.py` de `difficulty-balance` não serve aqui: ele não conhece caminho nem alcance.
