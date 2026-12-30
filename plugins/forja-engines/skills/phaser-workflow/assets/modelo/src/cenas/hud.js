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

    const botao = (x, rotulo) => {
      this.add.text(x, height - 26, rotulo, { fontFamily: 'monospace', fontSize: 14 }).setOrigin(0.5).setAlpha(0.6);
      return this.add.zone(x, height - 26, 46, 46);
    };
    if (this.sys.game.device.input.touch) {
      const esquerda = botao(28, '<'), direita = botao(78, '>');
      // Pergunta a cada passo onde estão os dedos. Quem guarda "apertado" no pointerdown perde o soltar que cai na tela de pausa, e o herói anda sozinho.
      const apertado = (zona) => this.input.manager.pointers.some((dedo) => dedo.isDown && zona.getBounds().contains(dedo.x, dedo.y));
      jogo.entrada.toque = () => apertado(direita) - apertado(esquerda);
      botao(width - 30, '^').setInteractive().on('pointerdown', () => jogo.entrada.pular());
    }
    this.add.text(width - 6, 4, '||', { fontFamily: 'monospace', fontSize: 12 }).setOrigin(1, 0).setInteractive({ hitArea: new Phaser.Geom.Rectangle(-20, -10, 48, 40), hitAreaCallback: Phaser.Geom.Rectangle.Contains }).on('pointerup', () => jogo.pausar());
  }
}
