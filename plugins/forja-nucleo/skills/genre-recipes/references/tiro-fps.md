# Tiro em primeira pessoa

**A pergunta do protótipo:** atirar em uma parede por dois minutos já é bom? E, com inimigos, o que obriga a pessoa a sair de trás da cobertura?

**O erro típico:** multiplicar o movimento do mouse por `dt`. O mouse já entrega deslocamento, e não velocidade: com `dt`, a mira fica duas vezes mais lenta a 120 FPS do que a 60. O analógico do controle é velocidade, e aí sim leva `dt`.

## O que o jogador sente quando funciona

A mira é a mão. O tiro responde no mesmo quadro, e a sala vira um problema de ângulo: onde eu fico para ver um por vez.

## A primeira versão jogável

- 1 arena com 4 coberturas, 1 arma, 2 inimigos com papéis opostos (um avança e tira você da cobertura, outro segura um ângulo), partida de 90 s.
- **Fora:** segunda arma, inventário, recarga animada, granada, campanha, multiplayer.

## Sistemas, na ordem

| | Sistema | Pronto quando | Skill |
|---|---|---|---|
| 1 | Mirar | igual a 60 e a 144 FPS, e a pessoa ajusta a sensibilidade | `input-handling` |
| 2 | Andar | parar é imediato: mirar andando é ruim por escolha sua | `character-controller`, `camera-systems` |
| 3 | Arma | raio, cadência e recuo em dados | esta ficha, `physics-fundamentals` |
| 4 | Resposta do acerto | de olhos fechados, dá para saber que acertou | `game-feel`, `sound-mix` |
| 5 | Um inimigo justo | erra o primeiro tiro e avisa antes | `enemy-ai` |
| 6 | O segundo inimigo | contradiz o primeiro | `enemy-ai`, `recast-navigation` |
| 7 | Arena | cada cobertura tem um lado aberto | `level-design` |
| 8 | Encontros em sequência | a curva sobe sem salto | `difficulty-balance` |

## Dados do jogo

```json
{ "id": "fuzil", "dano": 25, "cabeca": 2, "tiros_por_minuto": 600, "abertura": 0.6, "alcance": 60, "pente": 30, "recarga": 1.8,
  "recuo": [[0, 0.5], [0.1, 0.5], [-0.2, 0.6]], "volta": 0.15 }
```

- **O raio sai da câmera; o clarão, do cano.** Raio que sai do cano erra o que está na mira a curta distância e atira através da quina em que a arma encostou.
- **Recuo soma por cima da mira** e volta sozinho. Se ele altera a mira guardada, controlar o recuo e a volta automática brigam, e a mira desce sozinha.
- **Virar a câmera é por quadro desenhado,** e não no passo fixo de física. No passo fixo, uma tela de 144 Hz repete a mesma imagem e parece travar.
- **Mira aproximada:** multiplique a sensibilidade por `tan(campo aproximado ÷ 2) ÷ tan(campo normal ÷ 2)`. De 90° para 60°, 0,58.

## Números de partida

- **Tempo para matar** = `(tiros − 1) × 60 ÷ cadência`. Com 100 de vida, 25 de dano e 600 por minuto: 4 tiros, 0,3 s. Contra gente, de 0,3 a 0,8 s; inimigo comum, de 1 a 4 s (`combat-system`), contando os erros.
- **Tempo exposto até morrer** = `vida ÷ (atacantes × dano × tiros por segundo × acerto)`. Três atacantes de 10 de dano, 2 tiros por segundo e 40% de acerto: 4,2 s. A 5 m/s, são 21 m. Coberturas a cada 10 m custam metade da vida por corrida: é a planta da fase que sai do dano, e não o contrário.
- **Abertura** vira metros: 2° a 20 m são 0,7 m para cada lado (`20 × tan 2°`). Um corpo tem uns 0,5 m de largura, então mais da metade dos tiros passa ao lado.
- **Sensibilidade:** 0,05° por ponto do mouse, a 800 pontos por polegada, dá uma volta completa em 23 cm (`360 ÷ 0,05 ÷ 800 × 2,54`). Bom meio de faixa (ponto de partida).

## O que mata em projeto pequeno

- **Multiplayer competitivo.** É outro jogo, com servidor, trapaça e público. Ver `multiplayer-netcode` antes de prometer.
- **Seis armas iguais** no lugar de dois inimigos diferentes. É o inimigo que muda o jeito de jogar.
- **Corredor.** Sem ângulo a escolher, sobra pontaria.

## Teste sozinho

- `encontros.py`, de `difficulty-balance`, serve bem: `mira` é a pontaria, e `juntos`, quantos têm linha de tiro. Mexa em `juntos` antes de mexer no dano.
- Bot com erro de mira de 3°, 1° e 0,3° e 0,25 s de atraso, em `automated-playtest`: o pior passa da primeira sala, o melhor não termina sem levar tiro.
- Gire a câmera 360° com o mesmo movimento gravado a 30 e a 240 FPS. O ângulo final é idêntico.
