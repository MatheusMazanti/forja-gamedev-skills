# Game feel no navegador

**Prova:** executado em Node, em `scripts/impacto.mjs --teste`: tremor, pausa, mola, a volta da câmera para a base e a mesma ligação em um Canvas de 540 px.

## O código (testado em `scripts/impacto.mjs`)

[scripts/impacto.mjs](../scripts/impacto.mjs) traz `Tremor`, `Pausa` e `Mola`, e esta função, que liga as três:

```js scripts/impacto.mjs#ligar
/**
 * Liga as peças, em 2D ou 3D. A unidade é a do seu jogo, metro ou pixel, e quem diz a escala é alturaDaTela.
 * alturaDaTela: quanto do mundo cabe na tela, de cima a baixo: 10 em metros, 540 em um Canvas de 540 px. O tremor vai até 3,5% dela.
 * camera: { position: { x, y }, rotation: { z } }, como a do three.js. No Canvas não existe câmera: deixe de fora e use a que volta daqui.
 * alvos: o que deforma, cada um com scale: { x, y } e mola: new Mola(). A escala do primeiro quadro vira o repouso; se o jogo mudar o tamanho depois, mude alvo.repouso.
 * simular(dt): avança o jogo. moverBase(base, dt): leva a base, que é onde a câmera estaria sem tremor. Em câmera fixa, não passe.
 */
export function criarImpacto({ camera = { position: { x: 0, y: 0 }, rotation: { z: 0 } }, alvos, simular, moverBase = () => {}, alturaDaTela = 10 }) {
  const tremor = new Tremor({ max: 0.035 * alturaDaTela }), pausa = new Pausa(), base = { x: camera.position.x, y: camera.position.y };
  function impacto(nivel, alvo) {
    tremor.bater([0.1, 0.3, 0.7][nivel]); pausa.bater([0, 0.06, 0.12][nivel]);
    alvo.mola.chute([-2, -5, -9][nivel]);
  }
  function quadro(dtReal) { // todo quadro, com o tempo real
    simular(dtReal * pausa.escala(dtReal));
    moverBase(base, dtReal);
    const t = tremor.passo(dtReal);
    // Atribui, nunca +=: somado sobre si mesmo, o tremor empurra a câmera a cada golpe.
    camera.position.x = base.x + t.x; camera.position.y = base.y + t.y;
    camera.rotation.z = t.giro;
    for (const alvo of alvos) {
      const { mola, scale } = alvo, m = mola.passo(dtReal), r = alvo.repouso ??= { x: scale.x, y: scale.y, z: scale.z ?? 1 }; // modelo que o jogo já reduziu a 0,01 continua com 0,01
      scale.x = r.x * m.xz; scale.y = r.y * m.y; scale.z = r.z * m.xz; // conserva o volume
    }
  }
  return { impacto, quadro, tremor, camera }; // tremor.forca é a opção do menu: 0 desliga, 1 é o normal
}
```

Crie uma vez, `const { impacto, quadro, tremor, camera } = criarImpacto({ alvos, simular, alturaDaTela })`. Chame `impacto(nivel, alvo)` no acerto, com nível 0, 1 ou 2, e `quadro(dtReal)` uma vez por quadro, em segundos, antes de desenhar. A opção de tremor do menu escreve em `tremor.forca`, de 0 a 1.

**Diga a altura da tela, na unidade do seu jogo.** O tremor vai até 3,5% dela. Sem dizer, vale 10, que serve para 3D em metros; em um Canvas de 540 px, 10 daria um tremor de um terço de pixel. Em câmera 3D com perspectiva, a altura visível é `2 × distância × tan(fov ÷ 2)`.

`base` é onde a câmera estaria sem tremor. Leia e mova a base, nunca `camera.position`, que já tem o tremor. Com a mola de `camera-systems`, `moverBase` é `(base, dt) => { base.x = seguir(base.x, jogador.x, mola, 0.2, dt); }`.

## Canvas 2D, em pixels (testado em `scripts/impacto.mjs`)

No Canvas não existe câmera nem objeto com escala. Deixe `camera` de fora, que `criarImpacto` cria uma e devolve. `ligarNoCanvas` é o jogo inteiro ligado; troque os `pintar` pelos seus:

```js scripts/impacto.mjs#canvas
/**
 * Desenha o mundo em Canvas 2D, com o tremor e o achatamento. Tudo em pixels do jogo; camera.position é o canto de cima, à esquerda.
 * cenario(ctx) desenha o que não deforma. Cada alvo traz x, y, que é o pé dele, e pintar(ctx), que desenha com o pé em (0, 0).
 * Céu e HUD ficam fora desta função: o céu para não mostrar a beirada quando a tela treme, e o HUD para continuar legível.
 */
export function pintarMundo(ctx, { largura, altura, camera, alvos, cenario }) {
  ctx.save();
  ctx.translate(largura / 2, altura / 2); ctx.rotate(camera.rotation.z); ctx.translate(-largura / 2, -altura / 2); // gira em volta do meio da tela
  ctx.translate(-camera.position.x, -camera.position.y);
  cenario(ctx);
  for (const alvo of alvos) {
    ctx.save(); ctx.translate(alvo.x, alvo.y); ctx.scale(alvo.scale.x, alvo.scale.y); // achata em volta do pé, que não sai do chão
    alvo.pintar(ctx);
    ctx.restore();
  }
  ctx.restore();
}

/** O jogo inteiro ligado, em 960 × 540. heroi.x e heroi.y são o pé dele; simular e os quatro pintar são seus. */
export function ligarNoCanvas(ctx, heroi, { simular, pintarCeu, pintarChao, pintarHud }) {
  const TELA = { largura: 960, altura: 540 };
  heroi.mola = new Mola(); heroi.scale = { x: 1, y: 1 };
  const { impacto, quadro, tremor, camera } = criarImpacto({ alvos: [heroi], simular, alturaDaTela: TELA.altura,
    moverBase(base) { base.x = heroi.x - TELA.largura / 2; } }); // o herói no meio da tela
  function desenhar(dtReal) { // uma vez por quadro
    quadro(dtReal);
    pintarCeu(ctx);
    pintarMundo(ctx, { ...TELA, camera, alvos: [heroi], cenario: pintarChao });
    pintarHud(ctx);
  }
  return { impacto, desenhar, tremor, camera };
}
```

Medido nessa tela: o golpe médio move o mundo 1 px, e o forte, 6 px. O pé do alvo não sai do chão enquanto ele achata.

- **O cenário precisa passar da beirada** em 3,5% da altura de cada lado, ou o tremor mostra o vazio. Por isso o céu fica fora de `pintarMundo`.
- **Tela de celular com `devicePixelRatio`:** chame `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` antes, e `alturaDaTela` continua em pixels do jogo.
- **Pixel art:** arredonde `camera.position` e zere `camera.rotation.z` antes de desenhar.

## three.js

Passe a sua câmera e os seus objetos: `criarImpacto({ camera, alvos, simular, moverBase })`. Todo `Object3D` já tem `scale`; falta dar a cada alvo `mola = new Mola()`. Ele deforma a partir da escala com que chegou, então modelo em 0,01 serve. A função move a câmera em x e y, como em jogo visto de lado. Em câmera que gira para seguir, use dois nós: o pai segue e aponta, e a câmera, filha dele, vai para `criarImpacto` sem `moverBase`. No three.js, comece com `camera.rotation.y = Math.PI`: o `lookAt` de um grupo aponta o +Z, e a câmera olha para −Z.
