// Uma tela por vez, em HTML por cima do canvas. O nome dela fica em body[data-tela], e o CSS mostra a <section> com esse id.
const ESPERA = 400;                                    // ms em que a tela nova não aceita botão: quem ainda martela o espaço não pula o resultado

export class Telas {
  /** acoes: { jogar() {}, pausar() {} }, uma para cada data-acao dos botões. */
  constructor(acoes) {
    this.aberta = document.body.dataset.tela; this.desde = 0;
    document.addEventListener('click', ({ target }) => {
      const acao = target.closest('button')?.dataset.acao;
      if (acao && !(this.aberta === 'fim' && performance.now() - this.desde < ESPERA)) acoes[acao]();
    });
    document.addEventListener('pointerdown', ({ target }) => { if (target.closest('[data-acao="pausar"]')) acoes.pausar(); });   // com um dedo já na tela, o segundo não gera click
    addEventListener('keydown', (e) => {
      if (this.aberta === 'jogo') return;
      if (e.repeat) e.preventDefault();                                                          // a tecla que já vinha presa não aperta o botão
      else if (e.code === 'Enter' && !document.activeElement.closest('button')) this.botao?.click();   // um clique no cenário tira o foco do botão
    });
  }
  get botao() { return document.querySelector(`#${this.aberta} button`); }
  ir(nome) {
    this.aberta = document.body.dataset.tela = nome; this.desde = performance.now();
    document.activeElement?.blur();                                                              // senão o espaço, no jogo, aperta o botão escondido
    if (nome !== 'jogo' && (self === top || navigator.userActivation?.hasBeenActive)) this.botao?.focus();   // no quadro de outro site, focar antes do primeiro gesto dá erro no console
  }
}
