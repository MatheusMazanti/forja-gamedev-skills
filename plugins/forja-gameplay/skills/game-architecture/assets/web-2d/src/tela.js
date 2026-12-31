// trecho: tela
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
// fim: tela
