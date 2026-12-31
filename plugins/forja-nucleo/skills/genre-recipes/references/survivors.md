# Survivors (hordas)

**A pergunta do protótipo:** aos 2 minutos a pessoa corre com medo, e aos 5 é a tela que tem medo dela?

**O erro típico:** dar corpo de física, navmesh e nó próprio a cada inimigo. Eles só andam em linha reta até o jogador. São números em uma lista, com uma grade para achar vizinhos, e o desenho é um lote só.

## O que o jogador sente quando funciona

Poder que foi difícil. A mesma onda que o encurralou some em um segundo, por causa de três escolhas que ele fez.

## A primeira versão jogável

- 5 minutos, 1 personagem que só anda (a arma atira sozinha), 1 arma, 6 melhorias, 3 inimigos: lento em massa, rápido em pouca quantidade, resistente.
- Escolha de 1 entre 3 a cada nível, com o jogo parado.
- **Fora:** moeda permanente, segundo personagem, evolução de arma, mapa com obstáculo, chefe com fases.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Linha do tempo em JSON | `ondas.mjs` acusa quem fica parado e a tela vazia | esta ficha |
| 2 | Andar | desviar por um corpo de distância é gostoso | `character-controller`, `camera-systems` |
| 3 | Horda em lista | o teto da linha do tempo roda a 60 FPS no aparelho mais fraco | `object-pooling`, `draw-call-batching` |
| 4 | Arma automática | a posição da pessoa decide quem morre | `combat-system` |
| 5 | Experiência e escolha | toda oferta tem uma dúvida real | `economy-progression` |
| 6 | Peso da morte em massa | 50 mortes por segundo não viram barulho | `game-feel`, `sound-mix` |
| 7 | Combinações | dois itens juntos fazem algo novo | `difficulty-balance` |

## Dados do jogo

Um trecho; o arquivo inteiro, com a arma, o jogador e as melhorias, sai com `node scripts/ondas.mjs --exemplo hordas`:

```json
{ "linha": [ { "de": 0, "ate": 60, "inimigo": "morcego", "por_segundo": 1 }, { "de": 45, "ate": 180, "inimigo": "zumbi", "por_segundo": 2 } ],
  "inimigos": { "zumbi": { "vida": 40, "vel": 1.2, "dano": 10, "xp": 2 } }, "xp": { "base": 5, "soma": 8 } }
```

A fase é uma linha do tempo, e não uma lista de ondas: os trechos se sobrepõem. De `scripts/ondas.mjs`, onde está também o `sorteador`, que é o `rng`:

```js scripts/ondas.mjs#nascer
/** Quantos nascem neste passo, onde, e o que fazer com quem ficou para trás. Roda uma vez por passo fixo. */
export function nascer(jogo, estado, rng, dt, raio = 12) {
  const { eu, vivos, t } = estado, naBorda = () => { const a = rng.proximo() * 2 * Math.PI; return { x: eu.x + Math.cos(a) * raio, y: eu.y + Math.sin(a) * raio }; };
  jogo.linha.forEach((l, i) => {
    if (t < l.de || t >= l.ate) return;
    estado.resto[i] = (estado.resto[i] ?? 0) + l.por_segundo * dt; // guarda a fração: 1,2 por segundo não vira 1
    for (; estado.resto[i] >= 1; estado.resto[i]--) vivos.push({ ...jogo.inimigos[l.inimigo], ...naBorda() });
  });
  for (const i of vivos) if (Math.hypot(i.x - eu.x, i.y - eu.y) > raio * 1.5) Object.assign(i, naBorda()); // reaparece na borda, e a horda não some
}
```

- **Quem ficou para trás reaparece na borda.** Sem isso, correr em linha reta vence o jogo e enche a memória.
- **Dano de contato tem folga** de 0,5 s no jogador. Senão, dez inimigos encostados matam em um quadro.
- **Junte as gemas de experiência:** acima de umas 200 no chão, some duas próximas em uma.
- **Limite as vozes de som** por tipo, e não o número de mortes.

## Números de partida

O exemplo, com 5 minutos e três melhorias (dano × 1,3, cadência × 1,2, mais 1 alvo):

```text
melhor mistura: força + força + leque, chega ao fim com 100 de vida
5 de 10 jeitos de jogar vencem
só ritmo: morre aos 200 s
só força: morre aos 187 s
só leque: morre aos 184 s
parado, com a melhor mistura: morre aos 61 s
```

- **Mais dano não salva quem acerta um por vez.** Quem só escolhe dano morre aos 187 s com × 1,3, aos 198 s com × 1,6 e aos 198 s com × 4. O que passa da vida do inimigo se perde: o poder real é `alvos × cadência × min(dano, vida)`. Todas as misturas que vencem têm mais alvos e outra melhoria.
- **Parado, morre em 1 minuto.** Se não morre, não há motivo para andar.
- **Experiência por nível:** `5 + 8 × nível` dá uns 25 níveis em 5 minutos, um a cada 12 s. Em partida longa, suba a soma.
- **Teto de inimigos vivos:** 300 no exemplo, e a melhor mistura chega a 252. É esse pico que precisa rodar liso no aparelho mais fraco (`performance-triage`).

## O que mata em projeto pequeno

- **Moeda permanente cedo.** Ela conserta a curva no lugar de você, e a pessoa repete a mesma partida por número.
- **30 armas em que só muda a cor.** Três com alcance e ritmo opostos bastam para provar.
- **Efeito que cobre o inimigo.** Quem morre sem ver de onde veio não aprende nada para a próxima.

## Teste sozinho

- `node scripts/ondas.mjs jogo.json` joga as melhorias sozinhas e misturadas, com um bot que foge e outro que larga o controle. Ele entende melhoria de dano, cadência, alcance, alvos, velocidade e vida. Ímã, cura e escudo ficam fora do modelo: tire-os do arquivo e teste-os no jogo.
- No jogo de verdade, os mesmos dois bots em `automated-playtest`, com `resumo` de vivos, nível e vida por minuto. O resultado se compara com o do script.
- A chance de um par de melhorias aparecer: `cartas.mjs --oferta`, explicado em [roguelike](roguelike.md).
- `encontros.py`, de `difficulty-balance`, não serve para horda. Use as metas dele para iniciante, médio e experiente, trocando a velocidade de reação do bot.
