// Teclado, controle e toque viram { dir, pulo }. O toque vem dos botões do HUD.
export class Entrada {
  constructor(cena) {
    const { keyboard, gamepad } = cena.input;
    this.teclas = keyboard.addKeys('A,D,LEFT,RIGHT');
    this.controles = gamepad;
    this.toque = () => 0; // o HUD troca pela leitura dos botões da tela
    // O aperto entra pelo evento. JustDown(tecla) no update perde o toque que começa e acaba entre dois quadros.
    for (const nome of ['SPACE', 'W', 'UP']) keyboard.addKey(nome).on('down', this.pular, this);
    gamepad?.on('down', (_, botao) => { if (botao.index === 0) this.pular(); });
  }
  pular() { this.pulo = true; }
  /** Chame uma vez por passo: o aperto vale para um passo só. */
  ler() {
    const { A, D, LEFT, RIGHT } = this.teclas, eixo = this.controles?.pad1?.leftStick.x ?? 0;
    const pulo = this.pulo === true;
    this.pulo = false;
    return { dir: Math.sign((D.isDown || RIGHT.isDown) - (A.isDown || LEFT.isDown) + (Math.abs(eixo) > 0.3 ? eixo : 0) + this.toque()), pulo };
  }
}
