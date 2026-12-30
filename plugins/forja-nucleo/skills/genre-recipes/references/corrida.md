# Corrida

**A pergunta do protótipo:** sozinha na pista, sem rival, a pessoa pede mais uma volta para baixar o tempo?

**O erro típico:** desenhar a pista antes de fechar o carro. A curva tem raio, e o carro tem um raio mínimo em cada velocidade: `raio = v² ÷ (aderência × 9,81)`. Mude a aderência e toda curva muda de marcha.

## O que o jogador sente quando funciona

O limite sob a mão: frear um pouco mais tarde do que na volta passada, e dar certo.

## A primeira versão jogável

- 1 pista de 40 a 60 s por volta com uma curva de cada tipo (de pé embaixo, de frear, dupla), 1 carro, cronômetro e o fantasma da sua melhor volta.
- **Fora:** rivais, garagem, dano, clima, segunda pista, online. O fantasma é o primeiro rival, e de graça.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Dirigir em um plano vazio | os números de `carro.mjs` são os que você quer | `vehicle-handling`, `fixed-timestep` |
| 2 | Câmera e velocidade | 100 km/h parece rápido | `camera-systems`, `motion-blur` |
| 3 | Pista como linha central | largura e piso mudam no dado, sem modelar | `level-design` |
| 4 | Volta que não se frauda | cortar caminho não conta | esta ficha |
| 5 | Fantasma | sobrevive a um ajuste no carro | `save-system` |
| 6 | Rivais | usam o mesmo carro que você | `enemy-ai` |
| 7 | Som do motor e do pneu | dá para dirigir de olho fechado até a freada | `audio-synthesis`, `sound-mix` |

## Dados do jogo

```json
{ "pista": [ { "x": 0, "z": 0, "largura": 12, "piso": "asfalto" }, { "x": 80, "z": 10, "largura": 10, "piso": "neve" } ],
  "marcos": [0, 210, 480, 760], "voltas": 3 }
```

- **Tudo se mede em `s`,** a distância na linha central. Posição na corrida é `volta × comprimento + s`, e não distância até a chegada, que erra em toda curva em U.
- **A volta só vale se os marcos foram cruzados em ordem.** Um gatilho só na chegada conta volta para quem dá ré.
- **`s` se procura perto do último valor,** em uma janela de poucos metros. Buscar o ponto mais próximo da pista inteira faz o carro pular de trecho onde ela passa por cima de si mesma.
- **Fantasma guarda posição a 10 Hz,** e não os botões. Botões repetem a volta só enquanto a física não muda uma vírgula.

## Números de partida

Raio mínimo sem frear, pela conta acima, com a aderência de `vehicle-handling`:

| Velocidade | Asfalto (1,15) | Neve (0,5) |
|---|---|---|
| 100 km/h | 68 m | 157 m |
| 150 km/h | 154 m | 354 m |
| 200 km/h | 274 m | 629 m |

- **Curva de frear:** raio de 40 m se faz a 76 km/h (`√(40 × 1,15 × 9,81)`). Chegando a 200, a freada pede 117 m: a curva precisa aparecer bem antes disso. O `carro.mjs` mede 35 m de 100 a 0 no asfalto e 76 m na neve.
- **Largura:** 10 a 12 m, ou três carros lado a lado com folga (ponto de partida).
- **Rival:** velocidade alvo em cada ponto = `√(raio × aderência × 9,81)` vezes a habilidade, de 0,85 a 1. Ajuda de quem está atrás, até 4%, e nunca em linha reta à vista do jogador (ponto de partida).

## O que mata em projeto pequeno

- **Vinte carros.** Um carro com três ajustes muda mais que vinte modelos com a mesma física.
- **Pista modelada à mão** antes da linha central: cada mudança de curva custa um dia.
- **Colisão entre carros** cedo demais. Fantasma e contrarrelógio são um jogo inteiro.

## Teste sozinho

- Um bot que persegue um ponto na linha central, uns 12 m à frente (ponto de partida), e freia pela tabela de raio. Ele precisa fechar a volta sem sair da pista, e o tempo dele é a sua régua: mudou o carro, compare.
- O mesmo bot indo reto de um marco ao outro acha o atalho que você não viu.
- A volta do bot a 30 e a 144 FPS dá o mesmo tempo. Se não der, é `fixed-timestep`.
- Leve para `automated-playtest` com `fase` igual à pista e `fim` em 3 voltas.
