# Camera systems no navegador

**Prova:** executado em Node, em `scripts/camera.mjs --teste`: mola, zona morta, a mesma corrida em pixels e em metros, plataforma com pulo, queda longa e trampolim, distância, mira e volta pelo lado curto, de 30 a 240 FPS.

[scripts/camera.mjs](../scripts/camera.mjs) traz `seguir` (a mola), `zonaMorta`, `fovPorVelocidade` e três câmeras prontas: leve o arquivo inteiro. **A unidade é a sua:** posição, velocidade e `tela` vão todas em pixels, ou todas em metros. O que é medida de tela entra como fração dela.

| Seu jogo | Use |
|---|---|
| Plataforma 2D | `novaCamera` e `enquadrarPlataforma` |
| Visto de cima, ou a pé em 3D | `acompanhar`, uma vez por eixo |
| Atrás de um veículo | `novaPerseguicao`, `perseguir` e `enquadrar` |

## Plataforma 2D, em pixels (testado em `scripts/camera.mjs`)

A tela do exemplo mostra 480 × 270 px do mundo, e o personagem é o de `character-controller`: 220 px/s e pulo de 72 px.

```js scripts/camera.mjs#plataforma
export const novaCamera = ({ x, y }) => ({ x, y, chao: y, mola: { v: 0 }, molaY: { v: 0 } });

/** jogador: { x: o meio do corpo, y: o pé, vx, vy, noChao }. vista: { l, a }, o que a tela mostra. fase: { l, a }. Devolve o canto de cima à esquerda da tela. */
export function enquadrarPlataforma(cam, jogador, dt, vista, fase, { vmax, chaoNaTela = 0.66 }) {
  if (Math.hypot(jogador.x - cam.x, jogador.y - cam.y) > 2 * vista.l) Object.assign(cam, novaCamera(jogador)); // teleporte: corta, em vez de deslizar
  acompanhar(cam, jogador, dt, { tela: vista.l, vmax });
  acompanharAltura(cam, jogador, dt, { tela: vista.a });
  const caber = (v, sobra, lado) => (sobra < 0 ? sobra * lado : Math.max(0, Math.min(v, sobra))); // nunca mostra o lado de fora da fase
  return { x: caber(cam.x - vista.l / 2, fase.l - vista.l, 0.5), y: caber(cam.y - vista.a * chaoNaTela, fase.a - vista.a, 1) }; // fase menor que a tela: no meio, e encostada embaixo
}
```

Na horizontal:

```js scripts/camera.mjs#a-pe
/** tela: quanto a câmera mostra neste eixo. vmax: a velocidade máxima dele. Na mesma unidade da posição: 480 px e 220 px/s, ou 18 m e 6 m/s. */
export function acompanhar(cam, jogador, dt, { tela, vmax, tempo = 0.3, frente = 0.15, morta = 0.02 }) {
  if (!(tela > 0 && vmax > 0)) throw new Error('acompanhar() precisa de tela e vmax, na unidade da posição');
  const max = frente * tela, segundos = max / vmax, antecipar = (velocidade) => Math.max(-max, Math.min(max, velocidade * segundos));
  const alvo = zonaMorta(cam.x, jogador.x + antecipar(jogador.vx), morta * tela) + jogador.vx * tempo; // a mola fica velocidade × tempo para trás: isto devolve
  cam.x = seguir(cam.x, alvo, cam.mola, tempo, dt); // a velocidade da mola fica guardada em cam.mola.v
}
```

Correndo a 220 px/s, a tela mostra 13% dela a mais para a frente (64 de 480 px); na virada, a passagem de um lado ao outro leva 1 s. Sem a última parcela do alvo, a mola deixaria a câmera 64 px para trás dele. Por isso `tempo` aqui só escolhe a suavidade, e não onde a câmera para.

Na vertical, a câmera espera o pouso, com uma exceção: abaixo do último chão, ela desce junto.

```js scripts/camera.mjs#altura
/** Vertical de plataforma, com y para baixo. cam: { y, chao, molaY: { v: 0 } }. jogador.y é o pé, e não a cabeça. tela: a altura que a câmera mostra. */
export function acompanharAltura(cam, jogador, dt, { tela, calma = 0.4, rapida = 0.1 }) {
  const { y, noChao } = jogador, folga = 0.4 * tela;      // precisa ser mais que a altura do pulo
  const caindo = !noChao && y > cam.chao, voando = y < cam.chao - folga; // passou do último chão, para baixo; ou subiu mais que um pulo
  if (voando) cam.chao = y + folga;                       // trampolim, elevador: a tela sobe junto
  else if (noChao || caindo) {
    if (y < cam.chao - 0.01 * tela) cam.tempo = calma;    // pousou mais alto: a tela sobe devagar. A folga é para o pé que treme ao pousar
    cam.chao = y;
  }
  if (caindo || voando) cam.tempo = rapida;               // sem isto, ele sai da tela
  const junto = caindo || voando ? jogador.vy * rapida : 0; // devolve o atraso da mola, como na horizontal
  cam.y = seguir(cam.y, cam.chao + junto, cam.molaY, cam.tempo ?? calma, dt);
}
```

Medido a 30, 60 e 240 FPS: o pulo de 72 px não mexe a tela. Na queda de 100 blocos, a 720 px/s, o pé fica entre 60 e 67% da altura da tela. Esperando o pouso, ele sairia dela em 0,3 s.

Com `y` para cima (three.js de lado), passe `-y` e `-vy`, e troque o sinal do resultado.

## No quadro do jogo

Crie com `cam = novaCamera(pe)` e, a cada quadro, depois dos passos da física, chame `enquadrarPlataforma`. Não executado aqui, porque depende do seu canvas:

```js
const vista = { l: canvas.width / zoom, a: canvas.height / zoom }; // pixels do mundo que cabem na tela
const pe = { x: jogador.x + 8, y: jogador.y + 32, vx: jogador.vx, vy: jogador.vy, noChao: jogador.noChao }; // corpo de 16 × 32
const { x, y } = enquadrarPlataforma(cam, pe, dt, vista, fase, { vmax: AJUSTES.velocidade });
ctx.setTransform(zoom, 0, 0, zoom, -Math.round(x * zoom), -Math.round(y * zoom)); // inteiro na tela, senão o pixel art treme
```

## Atrás de um veículo, em metros (testado em `scripts/camera.mjs`)

Crie com `novaPerseguicao(alvo)` e chame `perseguir` a cada quadro. O `alvo` é `{ x, z, ang, vx, vz }`:

- posição e ângulo já interpolados, em radianos, com a frente do veículo em (cos `ang`, sen `ang`);
- `vx` e `vz` nos eixos **do mundo**. O carro de `vehicle-handling` guarda a velocidade nos eixos dele mesmo, então passe `noMundo(carro)`, de `carro.mjs`. Em outro carro, com a velocidade para a `frente` e para o `lado`: `vx = cos(ang) * frente - sen(ang) * lado` e `vz = sen(ang) * frente + cos(ang) * lado`.

Trocar os eixos não dá erro nenhum, só aponta a câmera para o lado errado. Medido com aquele carro, em 15 s de curva saindo de parado, com meio volante e 40% do gás: a mira cai a até 1,2 m de onde ele está 0,4 s depois; sem a conversão, a até 13 m.

```js scripts/camera.mjs#perseguir
export function perseguir(cam, alvo, dt, { tempo = 0.25, recuo = 6, folga = 1.5, altura = 2.2, olhar = 0.4, vmax = 64, caminho = 0.5, pancada = 0.1 } = {}) {
  const curto = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // pelo lado curto, senão ela dá a volta ao cruzar 180°
  const desvio = curto(Math.atan2(alvo.vz, alvo.vx) - alvo.ang); // na derrapagem, o bico aponta para um lado, e o carro vai para o outro
  const peso = Math.abs(desvio) < 1.5 ? caminho * Math.min(1, Math.hypot(alvo.vx, alvo.vz) / 14) : 0; // de ré e parado, vale só o bico
  const falta = curto(alvo.ang + desvio * peso - cam.ang);
  cam.ang = seguir(cam.ang, cam.ang + falta, cam.molaAng, tempo, dt);
  const rapidez = Math.min(1, Math.hypot(alvo.vx, alvo.vz) / vmax);
  cam.recuo = seguir(cam.recuo, recuo + folga * rapidez, cam.molaRecuo, tempo, dt); // recua um pouco com a velocidade, até a folga
  cam.x = alvo.x - Math.cos(cam.ang) * cam.recuo;
  cam.y = (alvo.y ?? 0) + altura;
  cam.z = alvo.z - Math.sin(cam.ang) * cam.recuo;
  cam.vx = seguir(cam.vx, alvo.vx, cam.molaVx, pancada, dt); cam.vz = seguir(cam.vz, alvo.vz, cam.molaVz, pancada, dt); // na batida a velocidade muda em um quadro: crua, ela viraria a câmera até 20° de uma vez
  cam.mira = { x: alvo.x + cam.vx * olhar, z: alvo.z + cam.vz * olhar }; // para onde apontar
}
export const novaPerseguicao = (alvo, recuo = 6) => ({ x: alvo.x, y: 0, z: alvo.z, ang: alvo.ang, vx: alvo.vx, vz: alvo.vz, recuo, molaAng: { v: 0 }, molaRecuo: { v: 0 }, molaVx: { v: 0 }, molaVz: { v: 0 } });
```

A posição sai do ângulo e do recuo, então a câmera não perde o carro: no teste, a distância fica entre 6 e 7,5 m de 0 a 230 km/h, com curva e freada, a 30, 60 e 240 FPS. A mola na posição do mundo ficaria 15,5 m mais longe. Em curva de 0,8 rad/s, a câmera abre 11° para o lado, e é isso que mostra o carro virando. Em uma batida a 230 km/h, a mola do recuo traz a câmera de volta a no máximo 7 cm por quadro, a 60 FPS; sem ela, seria um pulo de 1,5 m. A mira tem a mola dela (`pancada`, 0,1 s): raspando no muro a 25 m/s, a câmera vira no máximo 2,4° por quadro, e com a velocidade crua viraria de 12 a 21° em um só.

**Na derrapagem,** o bico aponta para dentro da curva, e o carro vai para fora dela. `caminho` diz quanto a câmera sai de trás do bico (0) para trás de onde o carro vai (1). Medido a 90 km/h, com 30° de derrapagem: com 0, o carro e o lugar onde ele vai estar 1 s depois ficam no mesmo ponto da tela, a 15° do centro, e o carro tapa a saída; com 0,5, ficam a 12° um do outro, e o carro, a 5° do centro. Abaixo de 14 m/s o efeito diminui, e de ré ele some.

No three.js, logo depois de `perseguir`:

```js scripts/camera.mjs#enquadrar
export function enquadrar(camera, cam, alvo) {
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(cam.mira.x, alvo.y ?? 0, cam.mira.z); // na altura do carro
  camera.fov = fovPorVelocidade(Math.hypot(cam.vx, cam.vz), 64); // em m/s: 60° parado, 78° a 64 m/s (230 km/h)
  camera.updateProjectionMatrix(); // sem isto, o FOV novo não aparece
}
```
