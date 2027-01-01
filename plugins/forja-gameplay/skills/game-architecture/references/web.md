# O começo de um jogo web 2D, sem biblioteca

**Prova:** executado no Chromium 159, em `demo/demo.js` (três telas, 30 a 144 quadros por segundo, toque, pausa, rotação, recorde), e em Node, em `scripts/comecar.mjs --teste`. `testes/navegador.mjs`, que vai junto na cópia, passou em 01/01/2027 com teclado, dois dedos e o som preso até o primeiro toque, como no celular.

Um jogo pequeno e completo em módulos, sem instalar nada: título, partida, pausa, fim, som, recorde, teclado e toque. Copie tudo e troque a regra. Para muitos objetos com brilho e filtro, vá de `phaser-workflow`; para 3D, de `threejs-workflow`.

![À esquerda, o herói esticado e borrado no celular em pé; à direita, redondo e nítido nas três telas](../demo/antes-depois.jpg)

## Comece assim

```bash
node scripts/comecar.mjs ../meu-jogo "Nome do jogo"     # copia assets/web-2d, com o nome no título e na chave do save
cd ../meu-jogo && python3 -m http.server 8000           # e abra http://localhost:8000
```

Sem o Node, copie a pasta `assets/web-2d/` e troque à mão "Meu jogo" em `index.html` e `'meu-jogo'` em `src/principal.js`. Com dois cliques no `index.html` o jogo não abre: módulo pede servidor, e a página diz isso.

| Arquivo | O que faz | Quando mexer |
|---|---|---|
| `src/jogo.js` | as regras: `novaPartida(semente)` e `passo(e, intencao, dt)` | **primeiro:** é aqui que entra o seu jogo |
| `src/desenho.js` | lê o estado e pinta | junto com a regra |
| `testes/regras.mjs` | um robô joga 200 partidas em Node | junto com a regra |
| `src/principal.js` | liga as partes: abertura, partida, pausa, fim | ao ganhar tela ou evento novo |
| `index.html`, `estilo.css`, `src/telas.js` | uma `<section>` por tela; `telas.ir('pausa')` troca | ao mudar os textos e a cara |
| `src/entrada.js` | teclado e toque viram `{ x, y, acao }` | ao mudar os botões |
| `src/som.js` | bipes sintetizados, ou o arquivo carregado com o mesmo nome | ao trocar os efeitos |
| `src/carregar.js` | o único lugar que baixa arquivo; a lista fica em `principal.js` | raramente |
| `src/tela.js`, `src/laco.js`, `src/guarda.js` | canvas, passo fixo e recorde | raramente |
| `testes/navegador.mjs` | joga no Chromium com teclado e dois dedos; pede o pacote `playwright` | ao acrescentar uma tela |
| `arte/heroi.png`, `arte/estrela.png`, `arte/morcego.png`, `package.json` | a arte de exemplo e os comandos `npm run teste` | troque a arte pela sua |

**Unidades:** a regra e o desenho usam unidades do mundo, e não pixels. O mundo do exemplo tem 480 × 270; o herói tem raio de 10 e anda a 130 por segundo. O lado menor da tela mostra sempre 270 unidades.

## A ordem para trocar o jogo

1. Troque as regras de `jogo.js` pelas suas, com `ax` e `ay` guardando a posição do passo anterior. Rode `node testes/regras.mjs`.
2. Pinte com formas simples em `desenho.js`. Jogue até ser divertido.
3. Só então arte, som e telas. Cada imagem entra em `IMAGENS` e cada som em `SONS`, no topo de `principal.js`, com caminho sem `/` no começo.
4. Publique com `web-publish`. O que vai ao ar é só isto, mais a pasta dos sons, se você criou uma: `mkdir -p dist && cp -r index.html estilo.css src arte dist/`.

## A tela (testada em `scripts/comecar.mjs` e em `demo/demo.js`)

O canvas de tamanho fixo, esticado por CSS, borra no celular e deforma quando a tela gira. Este se mede no começo de cada quadro:

```js assets/web-2d/src/tela.js#tela
const LADO = 270;                                      // unidades de mundo no lado menor da tela. O lado maior mostra mais mundo, e nada estica
const TETO = 2;                                        // pixels do canvas por pixel de CSS. Sem teto, um celular de 3 pinta 2,25 vezes mais pixels. Se o jogo pesar, tente 1.5

export class Tela {
  constructor(canvas) {
    Object.assign(canvas.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', touchAction: 'none' }); // aqui, e não no CSS: sem tamanho próprio, o canvas dobraria a cada medir()
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.medir();
  }

  /** No começo de todo quadro, antes de desenhar: assim pega o celular que girou, a janela arrastada e a troca de monitor, sem piscar. */
  medir() {
    const { canvas } = this, escala = Math.min(devicePixelRatio, TETO);
    const l = Math.max(1, Math.round(canvas.clientWidth * escala)), a = Math.max(1, Math.round(canvas.clientHeight * escala)); // o quadro de um portal pode nascer com tamanho zero
    if (canvas.width !== l || canvas.height !== a) { canvas.width = l; canvas.height = a; }                                  // só quando muda: atribuir apaga o desenho
    this.escala = escala; this.zoom = Math.min(l, a) / LADO;
    this.l = l / this.zoom; this.a = a / this.zoom;    // quanto do mundo cabe na tela
  }
  /** Daqui em diante, desenhe em unidades do mundo. A vista segue o ponto e para nas bordas; mundo menor que a tela fica no meio. O canto dela fica em x e y. */
  olhar(x, y, mundo) {
    const eixo = (ponto, cabe, tamanho) => tamanho <= cabe ? (tamanho - cabe) / 2 : Math.max(0, Math.min(tamanho - cabe, ponto - cabe / 2));
    const ex = Math.round(eixo(x, this.l, mundo.l) * this.zoom), ey = Math.round(eixo(y, this.a, mundo.a) * this.zoom); // pixel inteiro: o cenário não treme quando a vista anda
    this.x = ex / this.zoom; this.y = ey / this.zoom;
    this.ctx.setTransform(this.zoom, 0, 0, this.zoom, -ex, -ey);
  }
  /** Para o que fica preso à tela, em pixels de CSS. */
  soltar() { this.ctx.setTransform(this.escala, 0, 0, this.escala, 0, 0); }
}
```

Pixel art pede zoom inteiro e `ctx.imageSmoothingEnabled = false` depois de `medir()`, porque mudar o tamanho do canvas apaga esse ajuste (`pixel-art`).

## O laço (testado em `scripts/comecar.mjs` e em `demo/demo.js`)

Um passo por quadro faz o jogo correr na velocidade do monitor. Medido na demo, em 1 s com a seta apertada: 65, 130 e 312 unidades a 30, 60 e 144 quadros por segundo. Com o laço, 130 nas três:

```js assets/web-2d/src/laco.js#laco
export const PASSO = 1 / 60;                           // segundos. A regra anda sempre neste passo, em tela de 30, 60 ou 144 quadros por segundo
const LIMITE = 5;                                      // passos por quadro: depois de uma travada, o jogo atrasa em vez de saltar

export class Laco {
  sobra = 0;
  /** Uma vez por quadro, com os segundos que passaram. Chama passo(dt) nenhuma, uma ou várias vezes. */
  quadro(segundos, passo) {
    this.sobra += segundos;
    for (let n = 0; this.sobra >= PASSO - 1e-9 && n < LIMITE; n++) { passo(PASSO); this.sobra -= PASSO; }
    if (this.sobra >= PASSO) this.sobra = 0;
  }
  /** De 0 a 1: em que ponto entre o passo anterior e o atual o desenho está. */
  get alfa() { return Math.max(0, this.sobra / PASSO); }
}
```

O desenho mistura a posição do passo anterior com a atual, na proporção `alfa`. Quem teleporta iguala as duas (`ax = x`), senão risca a tela. A teoria está em `fixed-timestep`.

## O que já está resolvido, e quebra se você tirar

- **O som nasce em `pointerup` ou `keydown`.** Antes do primeiro gesto, o navegador não deixa tocar. O mesmo `som.acordar()` religa o que a aba escondida parou.
- **Perder o foco solta as teclas e pausa.** O `keyup` não chega a uma janela sem foco, e o herói voltaria andando sozinho.
- **O botão de pausa responde a `pointerdown`.** Com um dedo já na tela, o navegador não manda `click` para o segundo.
- **A tela de fim ignora botões por 0,7 s,** e a tecla que já vinha presa não vale. Quem martela o espaço pularia o resultado.
- **`focus()` só depois do primeiro gesto dentro de iframe.** Antes dele, o Chromium recusa e escreve erro no console.
- **O recorde passa pela classe `Guarda`,** e o jogo segue quando o site bloqueia o armazenamento (`save-system`).
- **Arquivo que falta aparece pelo nome,** e erro no meio do jogo também, no lugar da tela parada. Erro de anúncio, de portal ou de extensão não para o jogo.
- **Os menus têm `z-index: 1`.** Sem ele, os botões de toque postos depois na página cobrem o menu, e no celular ninguém aperta Jogar.

## Quando crescer

| Falta | Abra | Onde entra |
|---|---|---|
| fase em blocos, desenhada em letras | `tilemaps`, com `references/web.md` | `montarFase()` em `novaPartida`; em `desenho.js`, logo depois de `tela.olhar(...)`, `terreno.desenhar(ctx, tela.x, tela.y, tela.zoom)` |
| correr e pular | `character-controller`, com `references/web.md` | em `jogo.js`, o `passo` de lá no lugar do movimento. `x` e `y` viram o canto do corpo, e `ax` e `ay` continuam sendo seus |
| controle, botões na tela e teclas | `input-handling`, com `references/web.md` | `new Entrada(7, { livre: () => telas.aberta === 'jogo' })`; `lerControle()` depois de `tela.medir()`, `fimDoPasso()` no fim de cada passo. Tire o `entrada.soltar()` e um dos dois botões de pausa |
| título, pausa e fim que o controle também aperta | `game-ui`, com `references/web.md` | no lugar de `src/telas.js`, junto com a `Entrada` da linha de cima: a ordem está abaixo |
| opções com barra, telas empilhadas e lista longa | `game-ui`, com `references/web-completa.md` | o mesmo |
| câmera que olha para a frente | `camera-systems`, com `references/web.md` | `vista` é a própria `tela`. Ela devolve o canto, e `olhar` quer o meio: `tela.olhar(canto.x + tela.l / 2, canto.y + tela.a / 2, mundo)` |
| música e efeitos melhores | `audio-synthesis` → `sound-mix` | `src/som.js`. Música que muda com o jogo: `adaptive-music` |

As três primeiras linhas foram conferidas à mão, juntas, em um jogo de plataforma no Chromium 159, com teclado e dois dedos, em 30/12/2026. A da câmera, em Node.

**Trocar as telas pelas de `game-ui`.** Conferido à mão no Chromium 159, com teclado, mouse e dois dedos (30/12/2026); os testes não cobrem, então conte como não executado aqui. Sem o item 2, "Carregando…" fica na frente do jogo, e o placar não aparece.

1. Em `index.html`, apague as seções `titulo`, `pausa` e `fim`. `carregando` e `#placar` ficam. Traga `telas.mjs` e `entrada.mjs` para o lugar de `src/telas.js` e `src/entrada.js`.
2. Em `principal.js`, no lugar de `const telas`, `continuar`, `pausar` e da `Entrada` antiga:

```js
document.body.insertAdjacentHTML('beforeend', TELA_DE_TOQUE + TELAS);
const telas = new Telas((nome, de) => {
  document.body.dataset.tela = nome;                                     // o estilo.css lê isto
  if (nome === 'jogo' && de !== 'pausa') { e = novaPartida(Date.now()); laco.sobra = 0; $('pontos').textContent = 0; }
});
const entrada = new Entrada(7, { livre: () => telas.livre }).ligar(window).ligarToque($('toque'));
document.querySelector('#toque .pausa').remove();                        // fica só o botão do placar
document.querySelector('#placar button').addEventListener('pointerdown', () => telas.ir('pausa'));
```

3. Em `quadro`, depois de `tela.medir()`: `telas.quadro(); entrada.lerControle(); if (entrada.consumir('pausar')) telas.ir('pausa');`. A partida anda com `if (telas.livre)`, e o desenho para com `telas.aberta?.id === 'pausa'`.
4. Apague as escutas de `blur` e de `Escape`, e o `pausar()` de `visibilitychange`: a `Entrada` já pede a pausa.
5. `acabar()` acha o `#resultado` na tela de lá. O recorde, o `#motivo` e o botão de som, que estavam nas seções apagadas, voltam por sua conta em `TELAS`; sem eles, tire a linha do `#motivo`, mas não o `guarda.mudar` que está dentro dela.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs game-architecture` e `node bancada/scripts.mjs game-architecture`.
