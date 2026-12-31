// Partículas: poeira, brilho, pétalas. São só enfeite: a simulação nem sabe que existem.
import { circulo, estrela } from './arte.js';

const LIMITE = 260;

export class Faiscas {
  constructor() { this.vivas = []; }
  /** n faíscas a partir de (x, y). angulo e abertura em radianos; forca é a velocidade máxima. */
  soltar(n, x, y, { cor, angulo = -Math.PI / 2, abertura = Math.PI * 2, forca = 90, tam = 3, vida = 0.6, peso = 160, forma = 'ponto' }) {
    for (let i = 0; i < n && this.vivas.length < LIMITE; i++) {
      const a = angulo + (Math.random() - 0.5) * abertura, v = forca * (0.35 + Math.random() * 0.65);
      const dura = vida * (0.6 + Math.random() * 0.4), cores = [].concat(cor);
      this.vivas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, peso, forma, dura, resta: dura, giro: Math.random() * 6,
        tam: tam * (0.35 + Math.random() ** 2 * 0.9), cor: cores[i % cores.length] });          // muitas pequenas e poucas grandes
    }
  }
  passo(dt) {
    for (const f of this.vivas) {
      f.resta -= dt; f.vy += f.peso * dt; f.vx *= 1 - 1.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.giro += dt * 4;
    }
    this.vivas = this.vivas.filter((f) => f.resta > 0);
  }
  pintar(ctx) {
    for (const f of this.vivas) {
      const k = f.resta / f.dura;
      ctx.globalAlpha = Math.min(1, k * 1.6); ctx.fillStyle = f.cor;
      if (f.forma === 'estrela') estrela(ctx, f.x, f.y, f.tam * (0.5 + k * 0.7), f.giro);
      else if (f.forma === 'coracao') coracao(ctx, f.x, f.y, f.tam);
      else circulo(ctx, f.x, f.y, f.tam * (f.forma === 'poeira' ? 1.6 - k * 0.8 : 0.4 + k * 0.6));
    }
    ctx.globalAlpha = 1;
  }
}

function coracao(ctx, x, y, r) {
  ctx.beginPath(); ctx.moveTo(x, y + r); ctx.bezierCurveTo(x - r * 1.8, y - r * 0.3, x - r * 0.7, y - r * 1.5, x, y - r * 0.5);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.5, x + r * 1.8, y - r * 0.3, x, y + r); ctx.fill();
}
