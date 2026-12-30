# Party local

**A pergunta do protótipo:** quem nunca viu o jogo entende em 10 segundos olhando os outros, e ri quando perde?

**O erro típico:** percorrer os jogadores em ordem e resolver um por um. Quando dois chegam ao mesmo tempo na mesma caixa, o jogador 1 sempre ganha. Ninguém descobre o motivo, mas todo mundo passa a querer o controle 1.

## O que o jogador sente quando funciona

A graça está no sofá, e não na tela: acusação, vingança, revanche. O jogo é a desculpa.

## A primeira versão jogável

- 1 minijogo de 2 a 4 pessoas, um botão além do direcional, rodada de 60 s, revanche em um toque.
- Entrar é apertar um botão no controle: a pessoa aparece na tela, já podendo se mexer. É ali que ela aprende.
- **Fora:** tabuleiro, dez minijogos, desbloqueio, perfil, online, nome digitado.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Entrar e sair | controle sem pilha no meio da rodada pausa e volta à mesma pessoa | `input-handling` |
| 2 | Um minijogo como contrato | o segundo entra sem mexer no primeiro | `game-architecture` |
| 3 | Quem é quem | cor **e** forma, visíveis a 3 m da tela | `accessibility`, `hud-ux` |
| 4 | Câmera que cabe todos | ninguém some, e o mais lento não segura os outros | `camera-systems` |
| 5 | Exagero | quem assiste ri | `game-feel`, `physics-fundamentals` |
| 6 | Placar e revanche | 5 s entre o fim e a próxima | `game-ui` |
| 7 | Som por pessoa | cada uma reconhece o seu | `sound-mix` |

## Dados do jogo

```json
{ "pessoas": [ { "id": 1, "aparelho": "controle-3", "cor": "laranja", "forma": "triângulo", "pontos": 2 } ],
  "rodada": { "minijogo": "queijo", "semente": 77, "segundos": 60, "vivos": [1, 3] } }
```

- **Contrato do minijogo:** `iniciar(pessoas, semente)`, `passo(estado, entradas, dt)` e `acabou(estado)`, que devolve a ordem de chegada. Placar, contagem e revanche ficam fora dele.
- **A pessoa não é o número do controle.** O sistema renumera ao reconectar. Guarde o vínculo e, na volta, peça um botão.
- **Resolva em duas passadas:** primeiro junte o que cada um quer (pegar, empurrar, acertar), depois aplique. No empate, sorteie com a semente ou dê para ninguém.
- **Dois no mesmo teclado:** muitos teclados perdem teclas quando três ou mais são apertadas juntas. Ofereça combinações distantes e teste no seu.

## Números de partida

- **Rodada de 45 a 90 s** (ponto de partida).
- **Espera de quem sai:** em 60 s com 4 pessoas caindo em intervalos iguais, a primeira assiste a 45 s. Dê algo a fazer (fantasma que atrapalha) ou devolva a pessoa em 3 s.
- **Do menu ao jogo:** até 15 s com 4 controles na mão (ponto de partida).
- **Ajuda a quem está atrás:** item melhor, nunca trava em quem lidera. A última rodada vale o dobro, e todo mundo chega a ela com chance.
- **Tamanho:** personagem com pelo menos 5% da altura da tela (ponto de partida). Teste de longe.

## O que mata em projeto pequeno

- **Dez minijogos medianos.** Um excelente segura a noite, e os outros nascem do mesmo contrato.
- **Online como plano B.** Sem o sofá, falta metade do jogo, e a rede custa o dobro (`multiplayer-netcode`).
- **Testar sozinho com um controle.** O defeito mora em quatro pessoas apertando tudo ao mesmo tempo.

## Teste sozinho

- **Justiça entre lugares:** quatro bots iguais, 1.000 rodadas. Cada lugar vence 25%, com margem de 2,7 pontos (`1,96 × √(0,25 × 0,75 ÷ 1.000)`). O jogador 1 com 30% é o defeito do começo desta ficha.
- **Caos:** bots aleatórios que entram, saem e desconectam em qualquer passo, em `automated-playtest`. `conferir`: nunca zero pessoas ativas em rodada, e nenhuma pessoa com dois aparelhos.
- **Habilidade conta?** Um bot bom contra três ruins vence de 40% a 60% (ponto de partida). Acima disso, ninguém pede revanche.
- O resto é gente: `human-playtest`, em silêncio, olhando os rostos. `difficulty-balance` entra só se houver modo contra a máquina.
