---
name: camera-systems
description: Cria câmera que acompanha sem tremer nem enjoar, com zona morta, antecipação, amortecimento que não depende do FPS, colisão e FOV por velocidade. Use quando a câmera treme, atrasa, atravessa parede, dá enjoo, não mostra o que vem, ou quando pedirem "câmera", "follow", "terceira pessoa", "screen shake" ou "split screen".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Camera systems

A câmera decide o que o jogador sabe. Quando está boa, ninguém nota. O defeito mais comum está em uma linha que todo tutorial ensina, `pos += (alvo - pos) * 0.1`: ela responde quatro vezes mais rápido a 240 FPS que a 60.

## Quando usar

- Qualquer jogo em que a câmera se mexe.

**Não é esta skill:** tremor de impacto (`game-feel`: some por cima do seguimento); borrão (`motion-blur`).

## Peça assim

> Crie a câmera de **[corrida em terceira pessoa]**: segue atrás do carro com mola de **[0,25 s]**, olha **[0,4 s]** à frente na direção do movimento, FOV de **[60° a 78°]** pela velocidade e recua ao bater em parede. Atualize depois da física, com amortecimento que não dependa do FPS. Opções de sensibilidade, inversão e tremor de 0 a 100%.

## Como fazer

1. **Escolha pela informação:** o que o jogador precisa ver 1 segundo antes?
2. **Zona morta** para movimentos pequenos não mexerem a tela.
3. **Antecipe:** mire à frente na direção do movimento ou da mira, com transição lenta ao inverter.
4. **Amorteça com mola crítica**, separando horizontal (rápida) e vertical (lenta, só ao pousar em plataforma nova).
5. **Atualize depois de tudo que se move,** e use a posição interpolada do alvo.
6. **Colisão:** lance uma esfera do alvo até a câmera. Aproxime na hora, afaste devagar.
7. **Some efeitos em outra camada:** seguimento no nó pai, tremor no filho.
8. **Corte em vez de deslizar** acima de umas 2 telas de distância.

## Código

[scripts/camera.mjs](scripts/camera.mjs) traz `seguir`, `zonaMorta`, `antecipar` e `fovPorVelocidade`, testadas:

```js
const mola = { v: 0 };
const alvo = zonaMorta(cam.x, jogador.x + antecipar(jogador.vx), 0.8);
cam.x = seguir(cam.x, alvo, mola, 0.25, dt);   // guarda a velocidade em mola.v
camera.fov = fovPorVelocidade(v, 60); camera.updateProjectionMatrix();
```

Medido: depois de 0,3 s, a mola está em 6,91 tanto a 30 quanto a 240 FPS. O `lerp` por quadro dá 6,13 e 9,99.

- **Godot:** `SpringArm3D` cuida da colisão; em 2D, `Camera2D` com `position_smoothing_enabled` e margens de arrasto.
- **Unity:** Cinemachine 3 (`CinemachineCamera`), com *Damping* e *Deoccluder*.
- **Unreal:** *Spring Arm* com *Camera Lag*.

## Valores de partida

| Jogo | Tempo da mola | Antecipação | FOV |
|---|---|---|---|
| Plataforma 2D | 0,15 a 0,25 s | 10 a 15% da tela | – |
| Terceira pessoa | 0,1 a 0,2 s | leve | 55 a 65° |
| Corrida | 0,2 a 0,35 s | 0,3 a 0,5 s | 60 → 75 a 80° |
| Primeira pessoa | nenhum | nenhuma | 80 a 100° horizontal, ajustável |

## Verifique

- `node scripts/camera.mjs --teste` passa.
- Parado, a câmera não se mexe 1 pixel.
- Corra e inverta 10 vezes: sem tranco nem enjoo.
- Encoste em cada canto da fase: a câmera nunca mostra o lado de fora.
- Teste com a pessoa mais sensível a enjoo que você conhece.

## Armadilhas

- **Tremor constante ao seguir corpo físico:** atualização em ritmo diferente. Ligue interpolação (`fixed-timestep`).
- **Seguir cada pulo na vertical** cansa. Espere o pouso.
- **Câmera de cima sem marcação de altura:** ponha sombra redonda embaixo do personagem.
- **Balanço de cabeça obrigatório** em primeira pessoa. Sempre com opção de desligar.

## Skills vizinhas

`game-feel` soma tremor. `level-design` pode mudar a câmera por área. `accessibility` lista as opções obrigatórias.
