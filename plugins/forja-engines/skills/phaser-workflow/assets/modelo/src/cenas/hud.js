import Phaser from 'phaser';
import { ligar } from '../ponte.mjs';

export class Hud extends Phaser.Scene {
  constructor() { super('Hud'); }

  create() {
    const jogo = this.scene.get('Jogo'), { width, height } = this.scale;
    const texto = this.add.text(6, 4, '', { fontFamily: 'monospace', fontSize: 10 });
    const escrever = () => texto.setText(`moedas ${jogo.partida.pegas.filter(Boolean).length}  vidas ${jogo.partida.vidas}`);
    escrever();
    ligar(this, jogo.events, 'fato', escrever); // o emissor é de outra cena, que vive mais do que esta

    const botao = (x, rotulo, apertar, soltar = () => {}) => {
      this.add.text(x, height - 26, rotulo, { fontFamily: 'monospace', fontSize: 14 }).setOrigin(0.5).setAlpha(0.6);
      this.add.zone(x, height - 26, 46, 46).setInteractive().on('pointerdown', apertar).on('pointerover', (dedo) => { if (dedo.isDown) apertar(); }) // o dedo que desliza de um botão para o outro
        .on('pointerup', soltar).on('pointerout', soltar);
    };
    if (this.sys.game.device.input.touch) {
      botao(28, '<', () => { jogo.entrada.toque = -1; }, () => { jogo.entrada.toque = 0; });
      botao(78, '>', () => { jogo.entrada.toque = 1; }, () => { jogo.entrada.toque = 0; });
      botao(width - 30, '^', () => jogo.entrada.pular());
    }
    this.add.text(width - 6, 4, '||', { fontFamily: 'monospace', fontSize: 12 }).setOrigin(1, 0).setInteractive({ hitArea: new Phaser.Geom.Rectangle(-20, -10, 48, 40), hitAreaCallback: Phaser.Geom.Rectangle.Contains }).on('pointerup', () => jogo.pausar());
  }
}
