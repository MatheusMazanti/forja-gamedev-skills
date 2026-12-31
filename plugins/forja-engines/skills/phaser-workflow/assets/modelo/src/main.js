import Phaser from 'phaser';
import { Carregar } from './cenas/carregar.js';
import { Jogo } from './cenas/jogo.js';
import { Hud } from './cenas/hud.js';
import { Pausa } from './cenas/pausa.js';
import { contarSobras, zoomInteiro } from './ponte.mjs';

const width = 320, height = 180, zoom = () => zoomInteiro(document.querySelector('#jogo').getBoundingClientRect(), width, height, devicePixelRatio);
try {
  const game = new Phaser.Game({
    type: Phaser.WEBGL, // AUTO cai no Canvas sem avisar, e lá não há filtro, luz nem máscara nova
    parent: 'jogo',
    backgroundColor: '#243049',
    pixelArt: true,
    scale: { width, height, mode: Phaser.Scale.NONE, zoom: zoom(), autoCenter: Phaser.Scale.CENTER_BOTH }, // só escala inteira. Arte que não é pixel: FIT, sem zoom
    input: { activePointers: 3, gamepad: true }, // o padrão aceita um dedo só
    fps: { smoothStep: false }, // o passo fixo quer o tempo real de cada quadro
    scene: [Carregar, Jogo, Hud, Pausa], // a primeira começa sozinha; as de baixo da lista desenham por cima
  });
  game.scale.on('resize', () => { if (game.scale.zoom !== zoom()) game.scale.setZoom(zoom()); }); // a janela muda, e a barra do celular some
  // Existe no servidor de desenvolvimento e em "vite build --mode teste". Some do build publicado.
  if (import.meta.env.MODE !== 'production') window.__jogo = {
    game,
    sobras: () => contarSobras(game),
    cena: (nome) => game.scene.getScene(nome),
    estado: () => { const { x, y, vidas, pegas, fim, noChao } = game.scene.getScene('Jogo').partida ?? {}; return { x, y, vidas, fim, noChao, moedas: pegas?.filter(Boolean).length }; },
  };
} catch (e) {
  const caixa = document.querySelector('#erro');
  caixa.textContent = `Este navegador não abriu o WebGL.\n${e.message}`;
  caixa.hidden = false;
}
