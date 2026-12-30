// Lê o estado e pinta. Nunca muda uma regra.
import { MUNDO, AJUSTES } from './jogo.js';

export class Desenho {
  constructor(imagens) { Object.assign(this, { imagens, aneis: [] }); }
  sentir(ev) { this.aneis.push({ x: ev.x, y: ev.y, idade: 0, cor: ev.tipo === 'perdeu' ? '#ff5d5d' : '#ffd84d' }); }

  quadro(tela, e, alfa, dt, dedo) {
    const { ctx } = tela, meio = (c) => [c.ax + (c.x - c.ax) * alfa, c.ay + (c.y - c.ay) * alfa];   // entre o passo anterior e o atual: sem isto, a 144 Hz treme
    const por = (nome, [x, y], raio, k = 1) => ctx.drawImage(this.imagens[nome], x - raio * k, y - raio, raio * 2 * k, raio * 2);
    tela.soltar(); ctx.fillStyle = '#0f1a2b'; ctx.fillRect(0, 0, innerWidth, innerHeight);
    tela.olhar(...meio(e.heroi), MUNDO);
    ctx.fillStyle = '#1d3350'; ctx.fillRect(0, 0, MUNDO.l, MUNDO.a);
    ctx.fillStyle = '#28456b'; for (let y = 15; y < MUNDO.a; y += 30) for (let x = 15; x < MUNDO.l; x += 30) ctx.fillRect(x - 1, y - 1, 2, 2);
    por('estrela', [e.estrela.x, e.estrela.y + Math.sin(e.tempo * 4) * 2], AJUSTES.estrela.raio);
    for (const m of e.morcegos) por('morcego', meio(m), AJUSTES.morcego.raio, 4 / 3);
    por('heroi', meio(e.heroi), AJUSTES.heroi.raio);
    for (const a of this.aneis) {
      a.idade += dt; ctx.globalAlpha = Math.max(0, 1 - a.idade / 0.35); ctx.strokeStyle = a.cor; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(a.x, a.y, 10 + a.idade * 70, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1; this.aneis = this.aneis.filter((a) => a.idade < 0.35);
    if (dedo) { tela.soltar(); ctx.fillStyle = '#ffffff55'; for (const [x, y, r] of [[dedo.x0, dedo.y0, 44], [dedo.x0 + dedo.x * 40, dedo.y0 + dedo.y * 40, 20]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } }
  }
}
