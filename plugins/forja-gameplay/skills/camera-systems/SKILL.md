---
name: camera-systems
description: Cria câmera que acompanha sem tremer nem enjoar, com zona morta, antecipação, amortecimento que não depende do FPS, colisão e FOV por velocidade. Use quando a câmera treme, atrasa, atravessa parede, dá enjoo, não mostra o que vem, ou quando pedirem "câmera", "follow", "terceira pessoa", "screen shake" ou "split screen".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, unity, unreal
---

# Camera systems

A câmera decide o que o jogador sabe. Quando está boa, ninguém nota. O defeito mais comum está em uma linha que todo tutorial ensina, `pos += (alvo - pos) * 0.1`: ela responde quatro vezes mais rápido a 240 FPS que a 60.

## Quando usar

- Qualquer jogo em que a câmera se mexe.

**Não é esta skill:** tremor de impacto (`game-feel`: a câmera recebe seguimento + tremor); borrão (`motion-blur`).

## Peça assim

> Crie a câmera de **[corrida em terceira pessoa]**: segue atrás do carro com mola de **[0,25 s]** no ângulo e no recuo, medidos no espaço do carro e não no mundo, a uma distância de **[6 a 7,5 m]** de parado até **[230 km/h]**. Aponta **[0,4 s]** à frente na direção do movimento, abre o FOV de **[60° a 78°]** pela velocidade e se aproxima quando uma parede entra no caminho. Atualize depois da física, com amortecimento que não dependa do FPS. Opções de sensibilidade, inversão e tremor de 0 a 100%.

## Como fazer

1. **Escolha pela informação:** o que o jogador precisa ver 1 segundo antes?
2. **Meça em fração da tela,** e não em metros ou pixels soltos. Um limite de 3 mostra 3 metros de caminho em um jogo, e 3 pixels no outro.
3. **Zona morta** de uns 2% da tela, para movimentos pequenos não a mexerem.
4. **Antecipe:** mire à frente na direção do movimento ou da mira, com transição lenta ao inverter.
5. **Amorteça com mola crítica,** uma por eixo.
6. **Devolva o atraso da mola.** Na posição do mundo, a câmera fica para trás cerca de `velocidade × tempo da mola`: 44 px a 220 px/s com 0,2 s, e 16 m a 64 m/s com 0,25 s. Em plataforma, some isso ao alvo, senão o atraso come a antecipação inteira. Em terceira pessoa a pé, 0,9 m de atraso (6 m/s com 0,15 s) pode ficar. Em veículo, amorteça só o ângulo e o recuo no espaço do alvo.
7. **Na vertical, espere o pouso.** O pulo não mexe a tela; pousar mais alto a sobe devagar. **A exceção é a queda:** abaixo do último chão, ela desce junto com ele, com mola de 0,1 s, ou o personagem some por baixo da tela em 0,3 s. Trampolim e elevador também a levam, quando passam da altura de um pulo.
8. **Atualize depois de tudo que se move,** e use a posição interpolada do alvo.
9. **Colisão:** lance uma esfera do alvo até a câmera. Aproxime na hora, afaste devagar.
10. **Some efeitos em outra camada:** seguimento no nó pai, tremor no filho. A posição do filho é atribuída a cada quadro (`= tremor`), nunca somada (`+=`), senão a câmera sai do lugar.
11. **Corte em vez de deslizar** acima de umas 2 telas de distância.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js, Canvas) | [references/web.md](references/web.md), com [scripts/camera.mjs](scripts/camera.mjs) | executado |
| Unity, com e sem Cinemachine | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal, com Spring Arm ou câmera por código | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |
| Godot | [references/godot.md](references/godot.md) | executado, em 2D |

Em qualquer uma, a conta é a mesma:

```text
mola:     w = 2 ÷ tempo;  x = w × dt;  cai = 1 ÷ (1 + x + 0,48x² + 0,235x³);  falta = atual − alvo
          anda = (v + w × falta) × dt;  v = (v − w × anda) × cai;  atual = alvo + (falta + anda) × cai
a pé:     alvo = posição + frente × tela × (velocidade ÷ máxima) + velocidade × tempo;  frente = 0,15, menos a zona morta de 0,02
veículo:  rumo = bico + 0,5 × (direção da velocidade − bico), ou só o bico se parado ou de ré;  mola no rumo, pelo lado curto, e no recuo;  posição = alvo − frente(ângulo) × recuo;  mira = alvo + velocidade × 0,4 s, com a velocidade por uma mola de 0,1 s
FOV:      mínimo + (máximo − mínimo) × (velocidade ÷ máxima)^1,5
```

Medido: 0,3 s depois de o alvo pular 10 m, a mola de 0,25 s está em 6,91 tanto a 30 quanto a 240 FPS. O `lerp` por quadro dá 6,13 e 9,99.

## Valores de partida

Pontos de partida: ajuste jogando.

| Jogo | Tempo da mola | Antecipação | FOV |
|---|---|---|---|
| Plataforma 2D | 0,2 a 0,4 s na horizontal; 0,4 s subindo e 0,1 s caindo na vertical | 10 a 15% da tela | – |
| Terceira pessoa | 0,1 a 0,2 s | leve | 55 a 65° |
| Corrida | 0,2 a 0,35 s, no ângulo e no recuo | 0,3 a 0,5 s | 60 → 75 a 80° |
| Primeira pessoa | nenhum | nenhuma | 80 a 100° horizontal, ajustável |

## Verifique

- Parado, a câmera não se mexe 1 pixel.
- Correndo na velocidade máxima, meça `(câmera − personagem) ÷ largura da tela`: de 0,10 a 0,15, para o lado da corrida. Negativo quer dizer que ela está atrás dele.
- Caia do ponto mais alto da fase: o personagem não sai da tela, e o chão aparece antes dele.
- Corra e inverta 10 vezes: sem tranco nem enjoo.
- Acelere ao máximo em reta: a distância até o alvo fica na faixa que você escolheu.
- Encoste em cada canto da fase: a câmera nunca mostra o lado de fora.
- Teste com a pessoa mais sensível a enjoo que você conhece.
- `node scripts/camera.mjs --teste` confere, com os números que vêm no arquivo, a plataforma em pixels e em metros, a queda longa, a distância, a mira, a volta pelo lado curto ao cruzar 180° e a resposta igual a 30 e 240 FPS.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs camera-systems`, `node bancada/godot.mjs camera-systems`, `node bancada/csharp.mjs camera-systems` e `node bancada/cpp.mjs camera-systems`.

## Armadilhas

- **Tremor constante ao seguir corpo físico:** atualização em ritmo diferente. Ligue interpolação (`fixed-timestep`).
- **Tremor só na mira, com o alvo já interpolado:** a velocidade da física também muda em degraus. Com física a 50 por segundo e tela a 144, a mira de 0,4 s à frente dá trancos de 5 px (1080 linhas) em curva a 20 m/s. Interpole a velocidade como você interpola a posição.
- **Câmera presa ao bico do carro que derrapa:** ele fica de lado bem na frente da saída da curva. Ponha-a no meio do caminho entre o bico e a direção do movimento (`caminho`, 0,5).
- **Batida que vira a câmera de uma vez:** no muro, a velocidade muda em um quadro, e com ela a mira e o FOV. Crua, a câmera deu um tranco de 12 a 21°. Passe a velocidade por uma mola curta antes de usá-la.
- **Seguir cada pulo na vertical** cansa. Espere o pouso, com a exceção da queda.
- **Duas suavizações somadas,** a sua e a da engine: os atrasos se somam. Desligue uma.
- **Câmera de cima sem marcação de altura:** ponha sombra redonda embaixo do personagem.
- **Balanço de cabeça obrigatório** em primeira pessoa. Sempre com opção de desligar.

## Skills vizinhas

`game-feel` soma tremor. `level-design` pode mudar a câmera por área. `accessibility` lista as opções obrigatórias.
