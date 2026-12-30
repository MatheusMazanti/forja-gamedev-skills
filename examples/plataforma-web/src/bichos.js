// O cão caramelo, o caracol e o besouro, desenhados por peças. A âncora é o pé, no meio: virar ou achatar não tira o pé do lugar.
import { circulo, estrela, recorte } from './arte.js';

const PELO = '#e39a45', SOMBRA = '#b8702c', CREME = '#fff0d6', LENCO = '#e2434f', ESCURO = '#2b1a20';
const elipse = (x, y, l, a, giro = 0) => { const d = new Path2D(); d.ellipse(x, y, l, a, giro, 0, 7); return d; };

/**
 * x, y: o pé. o: { lado, ritmo (0 parado, 1 correndo), fase (cresce com a distância), noChao, vy (-1 a 1), mola { y, xz }, t, feliz }
 */
export function pintarCao(ctx, x, y, o, contorno) {
  const { ritmo, fase, noChao, vy, t } = o, quica = noChao ? -Math.abs(Math.sin(fase)) * 2 * ritmo : 0;
  const respira = noChao && ritmo < 0.1 ? Math.sin(t * 3) * 0.5 : 0, voa = noChao ? 0 : 1;
  ctx.save();
  ctx.translate(x, y); ctx.scale(o.lado * o.mola.xz, o.mola.y); ctx.rotate(voa * vy * 0.3 + Math.sin(fase * 2) * 0.03 * ritmo);

  const perna = (quadril, atraso, frente) => {
    const passo = fase + atraso, d = new Path2D();
    const px = voa ? quadril + (frente ? 5 : -5) * (vy < 0 ? 1 : 0.3) : quadril + Math.sin(passo) * 6.5 * ritmo;
    const py = voa ? (vy < 0 ? -4 : -1.5) : -Math.max(0, Math.cos(passo)) * 4.5 * ritmo;
    d.moveTo(quadril, -9 + quica); d.quadraticCurveTo(quadril + (px - quadril) * 0.2, -4 + py, px, py - 2); d.lineTo(px + 1.4, py - 1.8);
    return d;
  };
  const abana = Math.sin(t * (o.feliz ? 22 : ritmo > 0.1 ? 16 : 7)) * (o.feliz ? 5 : 3), rabo = new Path2D();
  rabo.moveTo(-9, -13 + quica); rabo.quadraticCurveTo(-15, -14 + voa * vy * -4, -17 + abana * 0.4, -23 + abana + voa * vy * -7);
  const cabeca = -20.5 + quica * 1.3 + respira, orelha = new Path2D(), cai = voa ? -vy * 6 : Math.sin(fase * 2) * 1.5 * ritmo;
  orelha.moveTo(7, cabeca - 5.5); orelha.quadraticCurveTo(1, cabeca - 5 - cai, 0.5, cabeca + 4 - cai * 1.4);
  orelha.quadraticCurveTo(4, cabeca + 5 - cai, 8.5, cabeca - 1); orelha.closePath();
  const ponta = new Path2D(), sopra = Math.sin(t * 14) * 1.8 * Math.max(ritmo, voa), abre = Math.max(ritmo, voa * 0.8);
  ponta.moveTo(4, -15 + quica); ponta.lineTo(-3 - 8 * abre, -13 + 6 * (1 - abre) + sopra + voa * vy * -5);
  ponta.lineTo(0 - 5 * abre, -9 + 5 * (1 - abre) + sopra * 0.6 + voa * vy * -3); ponta.closePath();
  const gola = new Path2D(); gola.moveTo(3.5, -16.5 + quica); gola.quadraticCurveTo(7, -11.5 + quica, 11.5, -13.5 + quica);
  recorte(ctx, [
    { d: rabo, cor: PELO, linha: 4 },
    { d: perna(-5, 2.6, false), cor: SOMBRA, linha: 4.2 }, { d: perna(8, 0.5, true), cor: SOMBRA, linha: 4.2 },
    { d: elipse(0, -12.5 + quica, 11.5, 6.6 + respira * 0.5), cor: PELO },
    { d: elipse(1, -9.6 + quica, 8, 3), cor: CREME, solto: true },
    { d: perna(-7.5, 0, false), cor: PELO, linha: 4.4 }, { d: perna(5.5, Math.PI, true), cor: PELO, linha: 4.4 },
    { d: ponta, cor: LENCO },
    { d: elipse(11, cabeca, 7.6, 7), cor: PELO }, { d: elipse(17, cabeca + 2.2, 4.8, 3.6), cor: CREME },
    { d: gola, cor: LENCO, linha: 3.4 }, { d: orelha, cor: SOMBRA },
  ], contorno);
  ctx.fillStyle = ESCURO; circulo(ctx, 20.4, cabeca + 0.7, 1.7);
  if (o.feliz || t % 3.4 < 0.12) {                                  // olho fechado: piscando, ou sorrindo em casa
    ctx.strokeStyle = ESCURO; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(12.6, cabeca - 0.4, 1.8, Math.PI, 0); ctx.stroke();
  } else { circulo(ctx, 12.6, cabeca - 1.2, 1.7); ctx.fillStyle = '#fff'; circulo(ctx, 13.2, cabeca - 1.8, 0.6); }
  if (ritmo > 0.6 || o.feliz) { ctx.fillStyle = '#ff8d94'; ctx.beginPath(); ctx.ellipse(16.2, cabeca + 5.6, 1.6, 2.6, 0.3, 0, 7); ctx.fill(); }
  ctx.restore();
}

/** Bicho pisado: cambaleia, fica claro e ganha estrelinhas. Enquanto isso, ele não machuca. */
export function pintarInimigo(ctx, i, x, y, t, contorno) {
  const tonto = i.tonto > 0, acordando = tonto && i.tonto < 0.5;
  ctx.save(); ctx.translate(x, y);
  if (tonto) { ctx.globalAlpha = 0.8; ctx.scale(1.12, acordando ? 0.7 + Math.sin(t * 40) * 0.06 : 0.6); }
  ctx.scale(i.lado, 1);
  (i.tipo === 'caracol' ? pintarCaracol : pintarBesouro)(ctx, t, tonto, contorno);
  ctx.restore();
  if (tonto) for (let k = 0; k < 3; k++) {
    ctx.fillStyle = '#ffe27a'; estrela(ctx, x + Math.cos(t * 5 + k * 2.1) * 13, y - 20 + Math.sin(t * 5 + k * 2.1) * 3.5, 3, t * 3);
  }
}

function olhos(ctx, x, y, tonto) {
  ctx.strokeStyle = ESCURO; ctx.lineWidth = 1.2; ctx.fillStyle = ESCURO;
  if (!tonto) return circulo(ctx, x, y, 1.4);
  ctx.beginPath(); ctx.moveTo(x - 1.6, y - 1.6); ctx.lineTo(x + 1.6, y + 1.6); ctx.moveTo(x + 1.6, y - 1.6); ctx.lineTo(x - 1.6, y + 1.6); ctx.stroke();
}

function pintarCaracol(ctx, t, tonto, contorno) {
  const estica = tonto ? 0 : Math.sin(t * 5) * 1.4, corpo = new Path2D(), antena = new Path2D(), casco = new Path2D();
  corpo.moveTo(-13 - estica, -2.2); corpo.lineTo(9 + estica, -2.2); corpo.quadraticCurveTo(13 + estica, -3, 12 + estica, -9);
  antena.moveTo(11 + estica, -9); antena.lineTo(9.5 + estica, -15); antena.moveTo(13 + estica, -9); antena.lineTo(15 + estica, -14.5);
  casco.arc(-2, -9.5, 8.4, 0, 7);
  recorte(ctx, [{ d: antena, cor: '#ffd9a8', linha: 1.6 }, { d: corpo, cor: '#ffd9a8', linha: 5 }, { d: casco, cor: '#ec5f7c' }], contorno, 2.4);
  ctx.strokeStyle = '#ffd0d8'; ctx.lineWidth = 1.7; ctx.beginPath();
  for (let a = 0; a < 11; a += 0.4) ctx.lineTo(-2 + Math.cos(a) * a * 0.55, -9.5 + Math.sin(a) * a * 0.55);
  ctx.stroke();
  olhos(ctx, 9.5 + estica, -15, tonto); olhos(ctx, 15 + estica, -14.5, tonto);
}

function pintarBesouro(ctx, t, tonto, contorno) {
  const bate = tonto ? 0.2 : Math.sin(t * 55) * 0.5;
  ctx.fillStyle = '#ffffffaa';
  for (const k of [1, -1]) { ctx.beginPath(); ctx.ellipse(-4 * k, -20, 10, 4, k * (0.5 + bate), 0, 7); ctx.fill(); }
  const pata = new Path2D(); for (const x of [-6, 0, 6]) { pata.moveTo(x, -5); pata.lineTo(x + 1.5, 0); }
  const costas = new Path2D(); costas.ellipse(-1, -8, 12, 9, 0, Math.PI, 0); costas.closePath();
  recorte(ctx, [
    { d: pata, cor: '#4a2b6e', linha: 1.8 }, { d: elipse(-1, -7, 11.5, 4), cor: '#ffc7a6' },
    { d: costas, cor: '#8e55e0' }, { d: elipse(10, -9, 5.4, 5), cor: '#5d3696' },
  ], contorno, 2.4);
  ctx.fillStyle = '#ffd35a'; circulo(ctx, -6, -11, 1.8); circulo(ctx, 1, -13, 1.8); circulo(ctx, 5, -9.5, 1.4);
  ctx.fillStyle = '#fff'; circulo(ctx, 11.6, -10, 2.4); olhos(ctx, 12.2, -10, tonto);
}
