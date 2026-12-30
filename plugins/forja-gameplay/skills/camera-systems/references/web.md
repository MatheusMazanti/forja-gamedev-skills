# Camera systems no navegador

**Prova:** executado em Node, em `scripts/camera.mjs --teste`: mola, zona morta, distância, mira e volta pelo lado curto, de 30 a 240 FPS.

## O código (testado em `scripts/camera.mjs`)

[scripts/camera.mjs](../scripts/camera.mjs) traz `seguir` (a mola), `zonaMorta`, `antecipar`, `fovPorVelocidade` e duas câmeras prontas: leve o arquivo inteiro. A pé, um eixo por vez, com `cam = { x, mola: { v: 0 } }`:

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
