# Game feel no navegador

**Prova:** executado em Node, em `scripts/impacto.mjs --teste`: tremor, pausa, mola e a volta da câmera para a base.

## O código (testado em `scripts/impacto.mjs`)

[scripts/impacto.mjs](../scripts/impacto.mjs) traz `Tremor`, `Pausa` e `Mola`, e esta função, que liga as três:

```js scripts/impacto.mjs#ligar
export function criarImpacto({ camera, alvos, simular, moverBase = () => {} }) {
  const tremor = new Tremor(), pausa = new Pausa(), base = { x: camera.position.x, y: camera.position.y };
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
    for (const alvo of alvos) { const m = alvo.mola.passo(dtReal); alvo.scale.set(m.xz, m.y, m.xz); } // conserva o volume
  }
  return { impacto, quadro, tremor }; // tremor.forca é a opção do menu: 0 desliga, 1 é o normal
}
```

Crie uma vez, `const { impacto, quadro, tremor } = criarImpacto({ camera, alvos, simular, moverBase })`. Chame `impacto(nivel, alvo)` no acerto, com nível 0, 1 ou 2, e `quadro(dtReal)` uma vez por quadro, antes de desenhar. A opção de tremor do menu escreve em `tremor.forca`, de 0 a 1. Você passa:

- `alvos`: o que deforma ao apanhar. Cada um tem `scale`, como os objetos do three.js, e `mola = new Mola()`.
- `simular(dt)`: a sua função que avança o jogo. Na pausa do golpe, ela recebe 5% do tempo.
- `moverBase(base, dt)`: a sua função que leva `base.x` e `base.y` para onde a câmera deve estar. Em câmera fixa, não passe. Com a mola de `camera-systems`, é `base.x = seguir(base.x, jogador.x, mola, 0.2, dt)`.

`base` é onde a câmera estaria sem tremor. Leia e mova a base, nunca `camera.position`, que já tem o tremor. A função move a câmera em x e y, como em jogo 2D ou visto de lado. Em câmera que gira para seguir, use dois nós: o pai segue e aponta, e a câmera, filha dele, vai para `criarImpacto` sem `moverBase`. No three.js, comece com `camera.rotation.y = Math.PI`: o `lookAt` de um grupo aponta o +Z, e a câmera olha para −Z.
