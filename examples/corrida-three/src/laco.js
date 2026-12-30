// Passo fixo com interpolação, da skill fixed-timestep: a simulação anda em fatias iguais e o desenho acontece quando a tela quiser.
export class PassoFixo {
  constructor(passo, desenhar, dt, maxPassos = 12) { Object.assign(this, { passo, desenhar, dt, maxPassos, acumulado: 0 }); }
  /** Uma vez por quadro, com o tempo real decorrido, em segundos. */
  quadro(decorrido) {
    this.acumulado += decorrido;
    let n = 0;
    while (this.acumulado >= this.dt - 1e-9 && n < this.maxPassos) { this.passo(this.dt); this.acumulado -= this.dt; n++; } // 1e-9 cobre o arredondamento
    if (this.acumulado >= this.dt) this.acumulado = 0; // depois de uma travada, o jogo atrasa em vez de saltar
    this.desenhar(Math.max(0, this.acumulado / this.dt));
  }
}
