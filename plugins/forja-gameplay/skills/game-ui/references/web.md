# Game UI na web

**Prova:** executado no Chromium 159, em `scripts/juntas.mjs --teste`: tecla, dedo e mouse de verdade, com o menu e o jogo na mesma página. O controle do teste é um objeto no formato que o navegador devolve.

HTML por cima do canvas, e não texto dentro do WebGL: a letra fica nítida, o leitor de tela lê, o texto quebra sozinho e o navegador já traz foco e rolagem. Serve para Canvas 2D, three.js, Phaser e PixiJS.

| O jogo tem | Use |
|---|---|
| título, pausa e fim, só com botões | a versão mínima, aqui embaixo: um arquivo |
| opções com barra, tela que abre sobre outra, "tem certeza?", lista longa ou opção de tamanho da interface | [web-completa.md](web-completa.md): três arquivos |

Comece pela mínima. A troca depois é pequena: `telas.ir('pausa')` vira `ui.abrir(tela('pausa'))`, e `telas.livre`, `ui.pilha.livre`.

## Versão mínima (testado em `scripts/juntas.mjs`)

Copie [assets/telas.mjs](../assets/telas.mjs) e troque os textos:

```js assets/telas.mjs#telas
/** Uma <section> por tela, com os botões em coluna. data-ir="pausa" abre a tela com esse id, e data-ir="jogo" fecha todas. data-volta, na section, é para onde vão Esc e B. */
export const TELAS = `<style>
  #telas section { position: fixed; inset: 0; z-index: 1; box-sizing: border-box; overflow-y: auto; display: grid; justify-items: center; align-content: safe center; gap: 12px;
    padding: max(24px, env(safe-area-inset-top)) 24px max(24px, env(safe-area-inset-bottom)); background: rgb(10 14 22 / 0.75); color: #f2f5fa; font: clamp(20px, 3vmin, 40px)/1.35 system-ui, sans-serif; }
  #telas section[hidden] { display: none; }   /* senão o display: grid vence o hidden, e a tela fechada continua na frente */
  #telas h1, #telas p { margin: 0; text-align: center; }
  #telas button { width: min(100%, 20em); min-height: max(48px, 2.2em); padding: 0.4em 1em; border: 0; border-radius: 8px; background: #2a3448; color: inherit; font: inherit; touch-action: manipulation; }
  #telas button:focus { outline: 3px solid #ffc53d; outline-offset: 2px; box-shadow: 0 0 0 7px rgb(0 0 0 / 0.85); }   /* :focus-visible some no controle depois de um clique */
</style>
<div id="telas">
  <section id="titulo" hidden><h1>Nome do jogo</h1><button data-ir="jogo">Jogar</button></section>
  <section id="pausa" data-volta="jogo" hidden><h1>Pausa</h1><button data-ir="jogo">Continuar</button><button data-ir="titulo">Sair</button></section>
  <section id="fim" hidden><h1>Fim</h1><p id="placar"></p><button data-ir="jogo">De novo</button><button data-ir="titulo">Menu</button></section>
</div>`;
const TECLAS = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, Space: 'aperta', Enter: 'aperta', NumpadEnter: 'aperta', Escape: 'volta' };

export class Telas {
  /** aoMudar(nome, de): os ids da tela nova e da anterior; "jogo" quando não há tela. É aqui que a partida começa. */
  constructor(aoMudar) {
    Object.assign(this, { aoMudar, aberta: null, livre: true, presas: new Set(), antes: 0 });   // livre: o jogo pode ler a entrada
    document.getElementById('telas').addEventListener('click', ({ target }) => { const { ir } = target.closest('button')?.dataset ?? {}; if (ir) this.ir(ir); });
    addEventListener('keydown', (e) => this.tecla(e));
    addEventListener('keyup', (e) => this.presas.delete(e.code));
    addEventListener('blur', () => this.presas.clear());
  }
  ir(nome) {
    const de = this.aberta?.id ?? 'jogo';
    if (this.aberta) this.aberta.hidden = true;
    this.aberta = nome === 'jogo' ? null : document.getElementById(nome);
    if (this.aberta) { this.livre = this.aberta.hidden = false; this.botoes[0].focus(); } else document.activeElement?.blur();
    this.aoMudar(nome, de);
  }
  get botoes() { return [...this.aberta.querySelectorAll('button')]; }
  /** pedido: -1 e 1 andam, "aperta" clica, "volta" sai da tela. */
  fazer(pedido) {
    if (!this.aberta || !pedido) return;
    const bs = this.botoes, i = bs.indexOf(document.activeElement);
    if (pedido === 'volta') { if (this.aberta.dataset.volta) this.ir(this.aberta.dataset.volta); }
    else if (pedido === 'aperta') (bs[i] ?? bs[0]).click();              // clicaram no cenário e o foco sumiu: vale o primeiro botão
    else bs[(i + pedido + bs.length) % bs.length].focus();
  }
  tecla(e) {
    const pedido = TECLAS[e.code];
    if (typeof pedido === 'string') this.presas.add(e.code);
    if (!this.aberta || !pedido) return;
    e.preventDefault();                                                  // o clique é nosso: o do navegador some se o jogo também segurar o Espaço, e repete com o Enter preso
    if (!e.repeat) this.fazer(pedido);
  }
  /** Em todo requestAnimationFrame: lê o controle, e devolve a entrada ao jogo quando o botão que fechou a tela for solto. */
  quadro() {
    let pads = [];
    try { pads = [...navigator.getGamepads()].filter(Boolean); } catch { /* iframe sem allow="gamepad" */ }
    const tem = (n) => pads.some((g) => g.buttons[n]?.pressed), y = pads.find((g) => Math.abs(g.axes[1]) > 0.5)?.axes[1] ?? 0;
    const agora = tem(0) ? 'aperta' : tem(1) || tem(9) ? 'volta' : tem(12) || y < 0 ? -1 : tem(13) || y > 0 ? 1 : 0;
    if (agora !== this.antes) this.fazer(agora);
    this.antes = agora;
    if (!this.aberta && !this.presas.size && typeof agora === 'number') this.livre = true;
  }
}
```

## Ligar no jogo (testado em `scripts/juntas.mjs`)

`Entrada` e `TELA_DE_TOQUE` são de `input-handling` (`scripts/entrada.mjs`). `passoDoJogo`, `desenhar`, `novaPartida` e `jogo.fim` são seus:

```js assets/jogo-minimo.mjs#jogo
document.body.insertAdjacentHTML('beforeend', TELA_DE_TOQUE + TELAS);
const telas = new Telas((nome, de) => { if (nome === 'jogo' && de !== 'pausa') novaPartida(); });
const entrada = new Entrada(7, { livre: () => telas.livre }).ligar(window).ligarToque(document.getElementById('toque'));   // com tela aberta, as teclas são dela
const DT = 1 / 60;
let sobra = 0, antes = performance.now();
function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  telas.quadro(); entrada.lerControle();                     // sempre, com tela aberta ou não
  if (entrada.consumir('pausar')) telas.ir('pausa');         // abra por aqui, e não em um keydown: o mesmo Esc fecharia a tela
  if (!telas.aberta) for (sobra += dt; sobra >= DT; sobra -= DT) { passoDoJogo(DT); entrada.fimDoPasso(); }
  if (jogo.fim && !telas.aberta) telas.ir('fim');
  desenhar(); requestAnimationFrame(quadro);
}
telas.ir('titulo'); requestAnimationFrame(quadro);
```

- **Botão que não troca de tela** (som, idioma): `<button id="som">`, sem `data-ir`, com o seu `click`. O foco e o controle já passam por ele.
- **Placar do fim:** escreva em `#placar` antes de `telas.ir('fim')`.
- **Página:** ponha `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` no `<head>`. Sem `viewport-fit=cover`, a área segura vale zero e o recorte do celular come o menu.

## Quem segura cada tecla

Com tela aberta, setas, Espaço, Enter e Esc são do menu, que faz o clique por conta própria. Sem tela, são do jogo. Entre uma coisa e outra, ninguém: `livre` só volta quando o botão que fechou a tela é solto, e a `Entrada` não guarda o que foi apertado antes disso. O mesmo vale para A, B, Start e dedo.

As duas metades precisam desse acordo. Com o jogo segurando o Espaço o tempo todo, para a página não rolar, o botão com foco recebeu zero cliques. E o Espaço que apertou "Continuar" virou pulo quando a entrada não olhava `livre`.

## Conferir

- Desligue o mouse. Espaço começa o jogo, Esc pausa, Espaço continua, e o personagem não pula em nenhum dos três.
- Nas ferramentas do navegador, ligue o modo de aparelho em 390×844 e em 844×390: nenhum botão corta.

## Só na web

- **`:focus-visible` some no controle.** Medido no Chromium 159: depois de um clique em um botão, `focus()` chamado por código não acende `:focus-visible`. A mínima mostra o anel sempre, com `:focus`; a completa o esconde no mouse e no toque, por `data-aparelho`.
- **`display: grid` na tela vence o atributo `hidden`,** e o menu fechado continua aparecendo. A linha com `[hidden]` corrige.
- **O clique no menu também atira,** se o jogo escuta `pointerdown` em `window`. Escute no canvas.
- **Pausa aberta dentro do `keydown`.** O mesmo Esc chega ao menu em seguida e a fecha. Abra pelo laço, com `entrada.consumir('pausar')`.
- **Esc com o mouse preso** só solta o mouse; a tecla pode nem chegar à página. Abra a pausa em `pointerlockchange`, quando `document.pointerLockElement` virar nulo (conhecimento; não medido).
- **Tela cheia e som pedidos pelo controle** podem ser recusados, porque o navegador exige um gesto na página. Trate a promessa recusada e peça um clique ou toque.
- **`100vh` no celular** inclui a barra do navegador. Com `position: fixed; inset: 0`, como aqui, o tamanho é o que se vê.
