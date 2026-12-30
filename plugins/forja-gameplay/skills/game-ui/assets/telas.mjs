// Título, pausa e fim para jogo pequeno: uma tela por vez, com teclado, controle, mouse e toque. Sem dependência: copie para o projeto e troque os textos.

// trecho: telas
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
// fim: telas
