// Ajuda sem texto: o desenho do botão aparece em cima do cão, só para quem ainda não fez aquilo (skill onboarding-tutorial).
import { BLOCO, CAO } from './ajustes.js';
import { caixa } from './arte.js';

const ESPERA = 1.2;                       // s parado antes de aparecer a dica de andar
const PRIMEIRO_DEGRAU = 14 * BLOCO;

export class Dicas {
  constructor() { this.zerar(); }
  zerar() { Object.assign(this, { t: 0, parado: 0, pulou: false, forca: 0, qual: '' }); }
  sentir(ev) { if (ev.tipo === 'pulou') this.pulou = true; }

  pintar({ ctx, camera }, e, aparelho, dt) {
    this.t += dt; this.parado = Math.abs(e.cao.vx) > 5 ? 0 : this.parado + dt;
    const x = e.cao.x + CAO.largura / 2, chegando = !this.pulou && x > PRIMEIRO_DEGRAU - 4.5 * BLOCO;
    const qual = chegando ? 'pular' : !e.valendo && this.parado > ESPERA ? 'andar' : '';
    if (qual) this.qual = qual;
    this.forca = Math.max(0, Math.min(1, this.forca + (qual ? dt : -dt) * 5));
    document.body.dataset.dica = qual;                                 // no toque, quem pulsa é o próprio botão da tela
    if (!this.forca || aparelho === 'toque') return;
    ctx.globalAlpha = this.forca;
    const y = e.cao.y - 40 - camera.y, px = x - camera.x, aperta = Math.sin(this.t * 6) > 0 ? 2 : 0, c = aparelho === 'controle';
    if (this.qual === 'andar') {
      tecla(ctx, px - 13, y, 22, c, 0); seta(ctx, px - 13, y, -1);
      tecla(ctx, px + 13, y, 22, c, aperta); seta(ctx, px + 13, y + aperta, 1);
    } else { tecla(ctx, px, y, c ? 22 : 62, c, aperta); (c ? letraA : espaco)(ctx, px, y + aperta); }
    ctx.globalAlpha = 1;
  }
}
function tecla(ctx, x, y, l, redonda, desce) {
  const r = redonda ? 11 : 5;
  ctx.fillStyle = '#2b1a3a'; caixa(ctx, x - l / 2 - 1.5, y - 12.5, l + 3, 27, r + 1.5);
  ctx.fillStyle = '#c9c3da'; caixa(ctx, x - l / 2, y - 9, l, 22, r);
  ctx.fillStyle = '#ffffff'; caixa(ctx, x - l / 2, y - 11 + desce, l, 21, r);
}
function traco(ctx, pontos) {
  ctx.strokeStyle = '#2b1a3a'; ctx.lineWidth = 2.6; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath(); for (const [x, y] of pontos) ctx.lineTo(x, y); ctx.stroke();
}
const seta = (ctx, x, y, lado) => { traco(ctx, [[x - 5 * lado, y], [x + 5 * lado, y]]); traco(ctx, [[x + lado, y - 4], [x + 5 * lado, y], [x + lado, y + 4]]); };
const espaco = (ctx, x, y) => traco(ctx, [[x - 18, y - 2], [x - 18, y + 3], [x + 18, y + 3], [x + 18, y - 2]]);
const letraA = (ctx, x, y) => { traco(ctx, [[x - 4.5, y + 5], [x, y - 6], [x + 4.5, y + 5]]); traco(ctx, [[x - 3, y + 1.5], [x + 3, y + 1.5]]); };
