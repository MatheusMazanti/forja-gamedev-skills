import Phaser from 'phaser';

export class Pausa extends Phaser.Scene {
  constructor() { super('Pausa'); }

  create() {
    const { width, height } = this.scale, estilo = { fontFamily: 'monospace', fontSize: 14, padding: { x: 12, y: 8 } };
    this.sound.pauseAll(); // a pausa da cena não para o som
    this.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0).setInteractive(); // segura o toque, que passaria para o HUD
    this.add.text(width / 2, height / 2 - 20, 'Continuar', estilo).setOrigin(0.5).setInteractive().on('pointerup', this.voltar, this);
    if (this.scale.fullscreen.available) { // falso no navegador do iPhone
      this.add.text(width / 2, height / 2 + 20, 'Tela cheia', estilo).setOrigin(0.5).setInteractive().on('pointerup', () => this.scale.toggleFullscreen()); // no pointerdown, a tela de toque recusa
    }
    this.input.keyboard.on('keydown-P', this.voltar, this);
  }

  voltar() {
    this.sound.resumeAll();
    this.scene.resume('Jogo');
    this.scene.stop();
  }
}
