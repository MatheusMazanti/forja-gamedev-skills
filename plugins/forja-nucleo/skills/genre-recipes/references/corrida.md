# Corrida

**A pergunta do protótipo:** sozinha na pista, sem rival, a pessoa pede mais uma volta para baixar o tempo?

**O erro típico:** desenhar a pista antes de fechar o carro. A curva tem raio, e o carro tem um raio mínimo em cada velocidade: `raio = v² ÷ (0,84 × aderência × 9,81)`. O 0,84 é o que o carro de `vehicle-handling` entrega na curva: a frente cede antes do limite do pneu. Mude o carro e toda curva muda de velocidade.

## O que o jogador sente quando funciona

O limite sob a mão: frear um pouco mais tarde do que na volta passada, e dar certo.

## A primeira versão jogável

- 1 pista de 40 a 60 s por volta com uma curva de cada tipo (de pé embaixo, de frear, dupla), 1 carro, cronômetro e o fantasma da sua melhor volta.
- **Fora:** rivais, garagem, dano, clima, segunda pista, online. O fantasma é o primeiro rival, e de graça.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Dirigir em um plano vazio, pelo teclado | os números de `carro.mjs --tabela` são os que você quer | `vehicle-handling`, `fixed-timestep` |
| 2 | Câmera e velocidade | 100 km/h parece rápido | `camera-systems`, `motion-blur` |
| 3 | Pista como linha central, com muro e ré | `pista.mjs` fecha a volta com o robô sem sair do asfalto | `vehicle-handling` (`references/pista-e-batida.md`), `level-design` |
| 4 | Volta que não se frauda | cortar caminho não conta | esta ficha |
| 5 | Fantasma | sobrevive a um ajuste no carro | `save-system` |
| 6 | Rivais e batida entre carros | usam o mesmo carro que você, e ninguém gruda em ninguém | `vehicle-handling` (`pilotar`, `desencalhar`, `baterCarros`), `enemy-ai` |
| 7 | Som do motor e do pneu | dá para dirigir de olho fechado até a freada | `audio-synthesis` (`references/som-continuo.md`), `sound-mix` |

## Dados do jogo

```json
{ "pista": [ { "x": 0, "z": 0, "largura": 12, "piso": "asfalto" }, { "x": 80, "z": 10, "largura": 10, "piso": "neve" } ],
  "marcos": [0, 210, 480, 760], "voltas": 3 }
```

`node pista.mjs sua-pista.json`, em `vehicle-handling/scripts`, lê este arquivo (pede pelo menos 4 pontos) e devolve o comprimento, o raio e a velocidade de cada curva, a volta do rival e a de quem derrapa. O mesmo módulo faz a curva fechada, a projeção e a linha ideal dentro do jogo.

- **Tudo se mede em `s`,** a distância na linha central. Posição na corrida é a distância andada desde a linha (`andou`, em `pista.mjs`), negativa para quem larga atrás dela, e não a distância até a chegada, que erra em toda curva em U.
- **A volta só vale se os marcos foram cruzados em ordem.** Um gatilho só na chegada conta volta para quem dá ré.
- **`s` se procura a partir do último valor** (`projetar`). Buscar o ponto mais próximo da pista inteira faz o carro pular de trecho onde ela passa por cima de si mesma.
- **Fantasma guarda posição a 10 Hz,** e não os botões. Botões repetem a volta só enquanto a física não muda uma vírgula.

## Números de partida

Raio mínimo sem frear, pela conta acima, com a aderência de `vehicle-handling` (andando de verdade, o carro fez 81 m a 100 km/h e 337 m a 200):

| Velocidade | Asfalto (1,15) | Neve (0,5) |
|---|---|---|
| 100 km/h | 81 m | 187 m |
| 150 km/h | 183 m | 421 m |
| 200 km/h | 326 m | 749 m |

- **Curva de frear:** raio de 40 m se faz a 70 km/h (`√(40 × 0,84 × 1,15 × 9,81)`). Chegando a 200, a freada pede 113 m: a curva precisa aparecer bem antes disso. O `carro.mjs` mede 35 m de 100 a 0 no asfalto e 76 m na neve.
- **Largura:** 10 a 12 m, ou três carros lado a lado com folga (ponto de partida).
- **Curva para derrapar:** de 40 a 90 m de raio, virando mais de 90°. Derrapar só ganha tempo onde dá tempo de derrapar: na pista de teste, 3% por volta com o carro padrão; em outras três, de 0 a 2%. O raio é ponto de partida.
- **Rival:** velocidade alvo em cada ponto = `√(raio × 0,84 × aderência × 9,81)`, com a freada antes da curva, vezes a habilidade, de 0,85 a 1. Medido: 0,85 perde 13% da volta e 1 é o limite do carro. Sem o 0,84, o de habilidade 1 sai da pista. Ajuda de quem está atrás, até 4%, e nunca em linha reta à vista do jogador (ponto de partida).

## O que mata em projeto pequeno

- **Vinte carros.** Um carro com três ajustes muda mais que vinte modelos com a mesma física.
- **Pista modelada à mão** antes da linha central: cada mudança de curva custa um dia.
- **Colisão entre carros** cedo demais. Fantasma e contrarrelógio são um jogo inteiro. Quando chegar a hora, é `baterCarros`, de `batida.mjs`: um par de cada vez, depois que todos andaram.
- **Muro sem ré.** Quem bate de frente fica preso. As duas coisas entram no mesmo dia.
- **Só testar com controle.** No teclado o gás é sempre total, e o carro derrapa sem querer: passe os comandos por `comandar`, de `carro.mjs`.

## Teste sozinho

- Um bot que persegue um ponto na linha ideal e freia pela tabela de velocidade: é o `pilotar` de `pista.mjs`. Ele precisa fechar a volta sem sair da pista, e o tempo dele é a sua régua: mudou o carro, compare.
- O mesmo bot indo reto de um marco ao outro acha o atalho que você não viu.
- A volta do bot a 30 e a 144 FPS dá o mesmo tempo. Se não der, é `fixed-timestep`.
- Leve para `automated-playtest` com `fase` igual à pista e `fim` em 3 voltas.
