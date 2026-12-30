import Phaser from 'phaser';
import { faltantes } from '../ponte.mjs';

export class Carregar extends Phaser.Scene {
  constructor() { super('Carregar'); }

  preload() {
    this.faltam = faltantes(this.load); // antes do primeiro arquivo
    const { width, height } = this.scale, barra = this.add.rectangle(width / 4, height / 2, 1, 6, 0xffffff).setOrigin(0, 0.5);
    this.load.on('progress', (v) => { barra.width = (width / 2) * v; });
    // Servidor que não responde, ou load.pack e load.animation que recebem uma página no lugar do JSON: o create nunca roda. 20 s sem chegar nada, e a tela avisa.
    const esperar = () => { clearTimeout(this.prazo); this.prazo = setTimeout(() => this.avisar(), 20000); };
    this.load.on('progress', esperar).on('fileprogress', esperar); esperar();
    // Caminho relativo e sem barra no começo: funciona em subpasta.
    this.load.tilemapTiledJSON('fase', 'fase.json');
    this.load.svg('blocos', 'blocos.svg');
  }

  create() {
    clearTimeout(this.prazo);
    if (this.faltam.size) return this.avisar(); // sem isto, o jogo abre com um quadrado preto de risco verde no lugar de cada imagem
    document.querySelector('#erro').hidden = true; // chegou tudo, mesmo depois do aviso
    // Desenho e som de exemplo, feitos no código. No seu jogo, saem de arquivos carregados acima.
    this.make.graphics().fillStyle(0xffd84a).fillCircle(4, 4, 4).generateTexture('moeda', 8, 8);
    const { context } = this.sound;
    if (context) { // nulo quando não há Web Audio
      const som = context.createBuffer(1, 4000, 22050), onda = som.getChannelData(0);
      for (let i = 0; i < onda.length; i++) onda[i] = Math.sin(i * (i < 1200 ? 0.28 : 0.38)) * 0.3 * (1 - i / onda.length);
      this.cache.audio.add('moeda', som);
    }
    this.scene.start('Jogo');
  }

  avisar() {
    const caixa = document.querySelector('#erro');
    caixa.textContent = `Não consegui carregar o jogo. Confira a internet e toque para tentar de novo.\n${[...this.faltam].join('\n')}`;
    caixa.hidden = false;
    caixa.onclick = () => location.reload();
  }
}
