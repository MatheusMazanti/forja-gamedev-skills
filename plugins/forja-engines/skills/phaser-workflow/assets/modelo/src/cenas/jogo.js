import Phaser from 'phaser';
import { AJUSTE, DT, lerTiled, novo, passo } from '../sim/partida.mjs';
import { Entrada } from '../entrada.js';
import { ligar } from '../ponte.mjs';

export class Jogo extends Phaser.Scene {
  constructor() { super('Jogo'); } // roda uma vez só. O que é da partida nasce no create, que roda a cada restart

  create() {
    const mapa = this.make.tilemap({ key: 'fase' });
    mapa.createLayer('Terreno', mapa.addTilesetImage('blocos', 'blocos')); // nomes iguais aos do Tiled, com maiúsculas
    this.partida = novo(lerTiled(this.cache.tilemap.get('fase').data));
    this.sobra = 0;
    this.entrada = new Entrada(this);

    this.moedas = this.partida.fase.moedas.map((m) => this.add.image(m.x, m.y, 'moeda'));
    this.brilhos = this.add.group({ defaultKey: 'moeda', maxSize: 12 });
    this.add.rectangle(this.partida.fase.fim.x, this.partida.fase.fim.y, 4, 28, 0xffffff);
    this.heroi = this.add.rectangle(0, 0, AJUSTE.largura, AJUSTE.altura, 0xff6b4a).setOrigin(0);
    this.cameras.main.setBounds(0, 0, mapa.widthInPixels, mapa.heightInPixels).startFollow(this.heroi, true);

    this.scene.launch('Hud');
    this.events.once('shutdown', () => this.scene.stop('Hud')); // start e restart param só esta cena: sem isto, o HUD fica no menu
    ligar(this, this.game.events, 'hidden', this.pausar);
    ligar(this, this.game.events, 'blur', this.pausar);
    this.input.keyboard.on('keydown-P', this.pausar, this); // este some com a cena: this.input e this.load se limpam sozinhos
  }

  update(_, delta) {
    this.sobra = Math.min(this.sobra + delta / 1000, 5 * DT); // no máximo 5 passos por quadro
    for (; this.sobra >= DT - 1e-9; this.sobra -= DT) for (const fato of passo(this.partida, this.entrada.ler())) this.mostrar(fato);
    const { x, y, antesX, antesY, fim, pegas } = this.partida, alfa = Math.max(0, this.sobra / DT);
    this.heroi.setPosition(antesX + (x - antesX) * alfa, antesY + (y - antesY) * alfa);
    this.moedas.forEach((m, i) => m.setVisible(!pegas[i]));
    if (fim) this.scene.restart(); // no próximo passo do jogo, e não nesta linha
  }

  mostrar(fato) {
    this.events.emit('fato', fato);
    if (fato !== 'moeda') return;
    // Com o som preso, cada play fica na fila, e todos tocam juntos no primeiro toque.
    // E play de som que não chegou lança um erro, que pararia o update no meio.
    if (!this.sound.locked && this.cache.audio.exists('moeda')) this.sound.play('moeda');
    const brilho = this.brilhos.get(this.partida.x, this.partida.y); // null quando os 12 estão em uso
    if (!brilho) return;
    brilho.setActive(true).setVisible(true).setAlpha(1); // get não liga o que reaproveita: sem setActive, o próximo get devolve este mesmo
    this.tweens.add({ targets: brilho, y: brilho.y - 24, alpha: 0, duration: 400, onComplete: () => this.brilhos.killAndHide(brilho) });
  }

  pausar() {
    if (!this.scene.isActive()) return;
    this.scene.pause();
    this.scene.launch('Pausa');
  }
}
