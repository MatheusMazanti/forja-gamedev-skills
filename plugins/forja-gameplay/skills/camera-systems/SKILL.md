---
name: camera-systems
description: Cria câmera que acompanha sem tremer nem enjoar, com zona morta, antecipação, amortecimento que não depende do FPS, colisão e FOV por velocidade. Use quando a câmera treme, atrasa, atravessa parede, dá enjoo, não mostra o que vem, ou quando pedirem "câmera", "follow", "terceira pessoa", "screen shake" ou "split screen".
metadata:
  forja-origem: complementar
  forja-verificacao: script, unity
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
2. **Zona morta** para movimentos pequenos não mexerem a tela.
3. **Antecipe:** mire à frente na direção do movimento ou da mira, com transição lenta ao inverter.
4. **Amorteça com mola crítica**, separando horizontal (rápida) e vertical (lenta, só ao pousar em plataforma nova).
5. **Escolha o que a mola amortece.** Na posição do mundo, a câmera fica para trás cerca de `velocidade × tempo da mola`: 0,9 m a 6 m/s com 0,15 s, e 16 m a 64 m/s com 0,25 s. A pé, sirva-se disso. Em veículo, amorteça só o ângulo e o recuo no espaço do alvo.
6. **Atualize depois de tudo que se move,** e use a posição interpolada do alvo.
7. **Colisão:** lance uma esfera do alvo até a câmera. Aproxime na hora, afaste devagar.
8. **Some efeitos em outra camada:** seguimento no nó pai, tremor no filho. A posição do filho é atribuída a cada quadro (`= tremor`), nunca somada (`+=`), senão a câmera sai do lugar.
9. **Corte em vez de deslizar** acima de umas 2 telas de distância.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js, Canvas) | [scripts/camera.mjs](scripts/camera.mjs), explicado abaixo | executado |
| Unity, com e sem Cinemachine | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Godot e Unreal | porte `seguir`, `acompanhar` e `perseguir`, que são conta pura, e veja os nós no fim desta seção | a conta, executada; a ligação com a engine, não executada aqui |

### Navegador (testado em `scripts/camera.mjs`)

[scripts/camera.mjs](scripts/camera.mjs) traz `seguir` (a mola), `zonaMorta`, `antecipar`, `fovPorVelocidade` e duas câmeras prontas: leve o arquivo inteiro. A pé, um eixo por vez, com `cam = { x, mola: { v: 0 } }`:

```js scripts/camera.mjs#a-pe
export function acompanhar(cam, jogador, dt, tempo = 0.2) {
  const alvo = zonaMorta(cam.x, jogador.x + antecipar(jogador.vx), 0.8);
  cam.x = seguir(cam.x, alvo, cam.mola, tempo, dt); // a velocidade da mola fica guardada em cam.mola.v
}
```

Atrás de um veículo, crie com `novaPerseguicao(alvo)` e chame `perseguir` a cada quadro. O `alvo` é `{ x, z, ang, vx, vz }`:

- posição e ângulo já interpolados, em radianos, com a frente do veículo em (cos `ang`, sen `ang`);
- `vx` e `vz` nos eixos **do mundo**. O carro de `vehicle-handling` guarda a velocidade nos eixos dele mesmo, então passe `noMundo(carro)`, de `carro.mjs`. Em outro carro, com a velocidade para a `frente` e para o `lado`: `vx = cos(ang) * frente - sen(ang) * lado` e `vz = sen(ang) * frente + cos(ang) * lado`.

Trocar os eixos não dá erro nenhum, só aponta a câmera para o lado errado. Medido com aquele carro, em 15 s de curva saindo de parado, com meio volante e 40% do gás: a mira cai a até 0,8 m de onde ele está 0,4 s depois; sem a conversão, a até 13 m.

```js scripts/camera.mjs#perseguir
export function perseguir(cam, alvo, dt, { tempo = 0.25, recuo = 6, folga = 1.5, altura = 2.2, olhar = 0.4, vmax = 64 } = {}) {
  const falta = Math.atan2(Math.sin(alvo.ang - cam.ang), Math.cos(alvo.ang - cam.ang)); // pelo lado curto, senão ela dá a volta ao cruzar 180°
  cam.ang = seguir(cam.ang, cam.ang + falta, cam.molaAng, tempo, dt);
  const rapidez = Math.min(1, Math.hypot(alvo.vx, alvo.vz) / vmax);
  cam.recuo = seguir(cam.recuo, recuo + folga * rapidez, cam.molaRecuo, tempo, dt); // recua um pouco com a velocidade, até a folga
  cam.x = alvo.x - Math.cos(cam.ang) * cam.recuo;
  cam.y = (alvo.y ?? 0) + altura;
  cam.z = alvo.z - Math.sin(cam.ang) * cam.recuo;
  cam.mira = { x: alvo.x + alvo.vx * olhar, z: alvo.z + alvo.vz * olhar }; // para onde apontar
}
export const novaPerseguicao = (alvo, recuo = 6) => ({ x: alvo.x, y: 0, z: alvo.z, ang: alvo.ang, recuo, molaAng: { v: 0 }, molaRecuo: { v: 0 } });
```

A posição sai do ângulo e do recuo, então a câmera não perde o carro: no teste, a distância fica entre 6 e 7,5 m de 0 a 230 km/h, com curva e freada, a 30, 60 e 240 FPS. A mola na posição do mundo ficaria 15,5 m mais longe. Em curva de 0,8 rad/s, a câmera abre 11° para o lado, e é isso que mostra o carro virando. Em uma batida a 230 km/h, a mola do recuo traz a câmera de volta a no máximo 7 cm por quadro, a 60 FPS; sem ela, seria um pulo de 1,5 m.

No three.js, logo depois de `perseguir`:

```js scripts/camera.mjs#enquadrar
export function enquadrar(camera, cam, alvo) {
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(cam.mira.x, alvo.y ?? 0, cam.mira.z); // na altura do carro
  camera.fov = fovPorVelocidade(Math.hypot(alvo.vx, alvo.vz), 64); // em m/s: 60° parado, 78° a 64 m/s (230 km/h)
  camera.updateProjectionMatrix(); // sem isto, o FOV novo não aparece
}
```

Medido: depois de 0,3 s, a mola está em 6,91 tanto a 30 quanto a 240 FPS. O `lerp` por quadro dá 6,13 e 9,99.

### Godot e Unreal (não executado aqui; confirme na sua versão)

- **Godot:** `SpringArm3D` cuida da colisão; em 2D, `Camera2D` com `position_smoothing_enabled` e margens de arrasto.
- **Unreal:** *Spring Arm* com *Camera Lag*. Ele atrasa a posição no mundo: em veículo, limite com *Camera Lag Max Distance*.

## Valores de partida

Pontos de partida: ajuste jogando.

| Jogo | Tempo da mola | Antecipação | FOV |
|---|---|---|---|
| Plataforma 2D | 0,15 a 0,25 s | 10 a 15% da tela | – |
| Terceira pessoa | 0,1 a 0,2 s | leve | 55 a 65° |
| Corrida | 0,2 a 0,35 s, no ângulo e no recuo | 0,3 a 0,5 s | 60 → 75 a 80° |
| Primeira pessoa | nenhum | nenhuma | 80 a 100° horizontal, ajustável |

## Verifique

- Parado, a câmera não se mexe 1 pixel.
- Corra e inverta 10 vezes: sem tranco nem enjoo.
- Acelere ao máximo em reta: a distância até o alvo fica na faixa que você escolheu.
- Encoste em cada canto da fase: a câmera nunca mostra o lado de fora.
- Teste com a pessoa mais sensível a enjoo que você conhece.
- `node scripts/camera.mjs --teste` confere, com os números que vêm no arquivo, a distância, a mira, a volta pelo lado curto ao cruzar 180° e a resposta igual a 30 e 240 FPS.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs camera-systems` e `node bancada/csharp.mjs camera-systems`.

## Armadilhas

- **Tremor constante ao seguir corpo físico:** atualização em ritmo diferente. Ligue interpolação (`fixed-timestep`).
- **Tremor só na mira, com o alvo já interpolado:** a velocidade da física também muda em degraus. Com física a 50 por segundo e tela a 144, a mira de 0,4 s à frente dá trancos de 5 px (1080 linhas) em curva a 20 m/s. Interpole a velocidade como você interpola a posição.
- **Seguir cada pulo na vertical** cansa. Espere o pouso.
- **Câmera de cima sem marcação de altura:** ponha sombra redonda embaixo do personagem.
- **Balanço de cabeça obrigatório** em primeira pessoa. Sempre com opção de desligar.

## Skills vizinhas

`game-feel` soma tremor. `level-design` pode mudar a câmera por área. `accessibility` lista as opções obrigatórias.
