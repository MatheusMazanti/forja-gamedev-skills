# Game UI na web

**Prova:** executado no Chromium 159, em `scripts/juntas.mjs --teste`: tecla, dedo e mouse de verdade, com o menu e o jogo na mesma página. O controle do teste é um objeto no formato que o navegador devolve.

HTML por cima do canvas, e não texto dentro do WebGL: a letra fica nítida, o leitor de tela lê, o texto quebra sozinho e o navegador já traz foco e rolagem. Serve para Canvas 2D, three.js, Phaser e PixiJS.

| O jogo tem | Use |
|---|---|
| título, pausa e fim, só com botões | a versão mínima, aqui embaixo: um arquivo |
| opções com barra, tela que abre sobre outra, "tem certeza?", lista longa ou opção de tamanho da interface | [web-completa.md](web-completa.md): três arquivos |
| a partida jogada pela interface: mão de cartas, tabuleiro | a completa, e mais [mao-web.md](mao-web.md) |

Comece pela mínima. A troca depois é pequena: `telas.ir('pausa')` vira `ui.abrir(tela('pausa'))`, e `telas.livre`, `ui.pilha.livre`.

## Versão mínima (testado em `scripts/juntas.mjs`)

Copie [assets/telas.mjs](../assets/telas.mjs) e troque os textos:

```js assets/telas.mjs#telas
/** Uma <section> por tela, com os botões em coluna. data-ir="pausa" abre a tela com esse id, e data-ir="jogo" fecha todas.
 *  Na section: data-volta é para onde vão Esc e B. data-espera é para a tela que abre sozinha, como a de fim: ela ignora botão por 0,7 s, ou o último pulo aperta "De novo". */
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
  <section id="fim" data-espera hidden><h1>Fim</h1><p id="resultado"></p><button data-ir="jogo">De novo</button><button data-ir="titulo">Menu</button></section>
</div>`;
const TECLAS = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, Space: 'aperta', Enter: 'aperta', NumpadEnter: 'aperta', Escape: 'volta' };
const ESPERA = 700;                                                      // ms

export class Telas {
  /** aoMudar(nome, de): os ids da tela nova e da anterior; "jogo" quando não há tela. É aqui que a partida começa. */
  constructor(aoMudar) {
    Object.assign(this, { aoMudar, aberta: null, livre: true, presas: new Set(), doJogo: new Set(), antes: 0 });   // livre: o jogo pode andar e ler a entrada
    document.getElementById('telas').addEventListener('click', ({ target }) => { const { ir } = target.closest('button')?.dataset ?? {}; if (ir) this.ir(ir); });
    addEventListener('keydown', (e) => this.tecla(e));
    addEventListener('keyup', (e) => this.presas.delete(e.code));
    addEventListener('blur', () => this.presas.clear());
  }
  ir(nome) {
    const de = this.aberta?.id ?? 'jogo';
    if (this.aberta) this.aberta.hidden = true;
    this.aberta = nome === 'jogo' ? null : document.getElementById(nome);
    if (this.aberta) { this.livre = this.aberta.hidden = false; this.aberta.inert = 'espera' in this.aberta.dataset; this.desde = performance.now(); this.focar(); } else document.activeElement?.blur();
    this.aoMudar(nome, de);
  }
  /** No quadro de um portal, focar antes do primeiro gesto da pessoa dá aviso no console. Sem foco, Enter vale para o primeiro botão. */
  focar() { if (navigator.userActivation?.hasBeenActive || self === top) this.botoes[0]?.focus(); }
  get botoes() { return [...this.aberta.querySelectorAll('button')]; }
  /** pedido: -1 e 1 andam, "aperta" clica, "volta" sai da tela. */
  fazer(pedido) {
    if (!this.aberta || this.aberta.inert || !pedido) return;
    const bs = this.botoes, i = bs.indexOf(document.activeElement);
    if (pedido === 'volta') { if (this.aberta.dataset.volta) this.ir(this.aberta.dataset.volta); }
    else if (pedido === 'aperta') (bs[i] ?? bs[0])?.click();              // clicaram no cenário e o foco sumiu: vale o primeiro botão
    else bs[(i + pedido + bs.length) % bs.length]?.focus();        // ?.: tela sem botão, como a de "carregando", só espera
  }
  tecla(e) {
    const pedido = TECLAS[e.code];
    if (!this.aberta || !pedido) return;
    if (typeof pedido === 'string' && !e.repeat) this.presas.add(e.code);   // só o que foi apertado aqui: o Espaço do pulo, preso desde antes da pausa, continua do jogo
    e.preventDefault();                                                  // o clique é nosso: o do navegador some se o jogo também segurar o Espaço, e repete com o Enter preso
    if (!e.repeat) this.fazer(pedido);
  }
  /** Em todo requestAnimationFrame: lê o controle, e devolve a entrada ao jogo quando o botão que fechou a tela for solto. */
  quadro() {
    let pads = [];
    try { pads = [...navigator.getGamepads()].filter(Boolean); } catch { /* iframe sem allow="gamepad" */ }
    const tem = (n) => pads.some((g) => g.buttons[n]?.pressed), y = pads.find((g) => Math.abs(g.axes[1]) > 0.5)?.axes[1] ?? 0;
    for (const n of [0, 1]) if (!tem(n)) this.doJogo.delete(n); else if (this.livre) this.doJogo.add(n);   // o A do pulo, preso desde antes da pausa, também é do jogo
    const novo = (n) => tem(n) && !this.doJogo.has(n), agora = novo(1) || tem(9) ? 'volta' : novo(0) ? 'aperta' : tem(12) || y < 0 ? -1 : tem(13) || y > 0 ? 1 : 0;
    if (agora !== this.antes) this.fazer(agora);
    this.antes = agora;
    if (this.aberta?.inert && performance.now() - this.desde > ESPERA) { this.aberta.inert = false; this.focar(); }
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
  if (telas.livre) for (sobra += dt; sobra >= DT; sobra -= DT) { passoDoJogo(DT); entrada.fimDoPasso(); }   // e não !telas.aberta: com o Esc ainda preso, o pulo que estava no ar perderia o botão
  if (jogo.fim && !telas.aberta) telas.ir('fim');
  desenhar(); requestAnimationFrame(quadro);
}
telas.ir('titulo'); requestAnimationFrame(quadro);
```

- **Botão que não troca de tela** (som, idioma): `<button id="som">`, sem `data-ir`, com o seu `click`. O foco e o controle já passam por ele.
- **Placar do fim:** escreva em `#resultado` antes de `telas.ir('fim')`.
- **Outra tela que abre sozinha** (subiu de nível, conexão caiu): ponha `data-espera` nela também. Sem isso, medido: um pulo a mais no fim da partida apertou "De novo", e a partida seguinte começou sem mostrar o resultado.
- **Página:** ponha `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` no `<head>`. Sem `viewport-fit=cover`, a área segura vale zero e o recorte do celular come o menu.

## Quem segura cada tecla

Com tela aberta, setas, Espaço, Enter e Esc são do menu, que faz o clique por conta própria. Sem tela, são do jogo. Entre uma coisa e outra, ninguém, e o jogo fica parado: `livre` só volta quando o botão que fechou a tela é solto, e a `Entrada` não guarda o que foi apertado antes disso. O mesmo vale para A, B, Start e dedo.

O botão que já vinha preso quando a tela abriu continua do jogo. Quem pausa no meio do pulo, com o Espaço preso, volta com o pulo inteiro. Por isso o laço anda com `if (telas.livre)`, e não com `if (!telas.aberta)`: nos quadros em que o Esc ainda está apertado, `segura('pular')` responde não, e o personagem despenca.

As duas metades precisam desse acordo. Com o jogo segurando o Espaço o tempo todo, para a página não rolar, o botão com foco recebeu zero cliques. E o Espaço que apertou "Continuar" virou pulo quando a entrada não olhava `livre`.

## Conferir

- Desligue o mouse. Espaço começa o jogo, Esc pausa, Espaço continua, e o personagem não pula em nenhum dos três.
- Segure a seta e o Espaço, aperte Esc duas vezes: ele continua andando e subindo.
- Nas ferramentas do navegador, ligue o modo de aparelho em 390×844 e em 844×390: nenhum botão corta.

## Só na web

- **`:focus-visible` some no controle.** Medido no Chromium 159: depois de um clique em um botão, `focus()` chamado por código não acende `:focus-visible`. A mínima mostra o anel sempre, com `:focus`; a completa o esconde no mouse e no toque, por `data-aparelho`.
- **`display: grid` na tela vence o atributo `hidden`,** e o menu fechado continua aparecendo. A linha com `[hidden]` corrige.
- **Botão usado durante o jogo escuta `pointerdown`, e não `click`.** Com um dedo na seta, o segundo dedo não gera `click` (medido em `input-handling`): a pausa e a arma ficam mudas para quem está correndo. Em `TELA_DE_TOQUE`, basta o `data-acao`.
- **No quadro de um portal, `focus()` antes do primeiro gesto** deixa no console `Permissions policy violation: focus-without-user-activation`. `focar()` espera o gesto, e até lá Enter vale para o primeiro botão.
- **O clique no menu também atira,** se o jogo escuta `pointerdown` em `window`. Escute no canvas.
- **Pausa aberta dentro do `keydown`.** O mesmo Esc chega ao menu em seguida e a fecha. Abra pelo laço, com `entrada.consumir('pausar')`.
- **Esc com o mouse preso** só solta o mouse; a tecla pode nem chegar à página. Abra a pausa em `pointerlockchange`, quando `document.pointerLockElement` virar nulo (conhecimento; não medido).
- **Tela cheia e som pedidos pelo controle** podem ser recusados, porque o navegador exige um gesto na página. Trate a promessa recusada e peça um clique ou toque.
- **`100vh` no celular** inclui a barra do navegador. Com `position: fixed; inset: 0`, como aqui, o tamanho é o que se vê.
