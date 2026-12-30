// trecho: laco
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
// fim: laco
