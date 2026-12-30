// O que está longe: céu, sol ou lua, nuvens, três fileiras de morros e a casa com a janela acesa, que cresce conforme a fase anda.
// Tudo em unidades da tela, com x = 0 na esquerda. Longe é claro e lento; perto é escuro e rápido (skill lighting-2d).
import { acaso, brilhar, caixa, circulo } from './arte.js';

const RITMO = [0.05, 0.14, 0.3];          // quanto cada fileira de morros anda com a câmera
const TOPO = [96, 62, 34], ONDA = [26, 20, 14], LARGURA = [210, 150, 105];
const relevo = (x, i) => TOPO[i] + Math.sin(x / LARGURA[i] + i * 2) * ONDA[i] + Math.sin(x / LARGURA[i] * 2.7 + i) * ONDA[i] * 0.35;

export function pintarFundo(ctx, { vista: v, x: camX, y: camY, mapa }, p, noite, t) {
  const horizonte = v.a * v.chao, sobe = (mapa.altura - camY - v.a * v.chao) * 0.05;
  const ceu = ctx.createLinearGradient(0, 0, 0, horizonte);
  p.ceu.forEach((cor, i) => ceu.addColorStop(i / 2, cor));
  ctx.fillStyle = ceu; ctx.fillRect(0, 0, v.l, v.a);

  if (noite) for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * (0.4 + acaso(i)) + i));
    ctx.fillStyle = p.astro; circulo(ctx, acaso(i + 0.3) * v.l, acaso(i + 0.7) ** 1.4 * horizonte * 0.8, 0.5 + acaso(i + 0.1) * 0.9);
  }
  ctx.globalAlpha = 1;
  pintarAstro(ctx, v.l * 0.74, Math.min(v.a * 0.2, 84), p, noite, t);
  pintarNuvens(ctx, v, p, camX, horizonte, t);

  for (let i = 0; i < 3; i++) {
    const anda = camX * RITMO[i], base = horizonte + sobe * (i + 1) * 0.5 + 8;
    if (i === 2) pintarCasaLonge(ctx, v, base, camX / (mapa.largura - v.l), p);
    const cor = ctx.createLinearGradient(0, base - TOPO[i] - ONDA[i], 0, base + 30);
    cor.addColorStop(0, p.morros[i]); cor.addColorStop(1, p.nevoa);
    ctx.fillStyle = i < 2 ? cor : p.morros[i];
    ctx.beginPath(); ctx.moveTo(0, v.a);
    for (let x = 0; x <= v.l + 8; x += 8) ctx.lineTo(x, base - relevo(x + anda, i));
    ctx.lineTo(v.l + 8, v.a); ctx.fill();
    if (i > 0) pintarBosque(ctx, v, i, anda, base);
  }
}

function pintarAstro(ctx, x, y, p, noite, t) {
  brilhar(ctx, x, y, noite ? 95 : 150, p.halo, noite ? 0.4 : 0.9);
  ctx.fillStyle = p.astro; circulo(ctx, x, y, 21);
  if (noite) {
    ctx.fillStyle = '#cfc9f2';
    for (const [dx, dy, r] of [[-7, -5, 4.5], [6, 3, 5.5], [-4, 9, 3], [9, -9, 2.4]]) circulo(ctx, x + dx, y + dy, r);
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.12); ctx.fillStyle = p.raio;
  for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); caixa(ctx, -1.6, -34 - (i % 2) * 5, 3.2, 8 + (i % 2) * 5, 1.6); }
  ctx.restore();
}

function pintarNuvens(ctx, v, p, camX, horizonte, t) {
  ctx.fillStyle = p.nuvem; ctx.globalAlpha = p.brilhoDaNuvem;
  const volta = Math.max(v.l + 160, 640);
  for (let i = 0; i < 7; i++) {
    const x = ((acaso(i) * volta + t * (2 + i % 3) - camX * (0.02 + 0.015 * (i % 3))) % volta + volta) % volta - 80;
    const y = 26 + acaso(i + 0.5) * horizonte * 0.42, k = 0.6 + acaso(i + 0.2) * 0.8;
    ctx.beginPath(); ctx.roundRect(x - 34 * k, y, 68 * k, 11 * k, 5.5 * k);
    for (const [dx, dy, r] of [[-12, 2, 11], [8, 0, 15]]) { ctx.moveTo(x + (dx + r) * k, y + dy * k); ctx.arc(x + dx * k, y + dy * k, r * k, 0, 7); } // sem o moveTo, sobra uma farpa entre as peças
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function pintarBosque(ctx, v, i, anda, base) {
  const passo = i === 1 ? 23 : 38, k = i === 1 ? 0.55 : 1;
  for (let n = Math.floor(anda / passo) - 1; n * passo < anda + v.l + passo; n++) {
    if (acaso(n + i * 50) < 0.35) continue;
    const xm = n * passo + acaso(n) * passo * 0.7, x = xm - anda, y = base - relevo(xm, i) + 4, r = (8 + acaso(n + 0.4) * 9) * k;
    ctx.beginPath();
    if (acaso(n + 0.6) < 0.5) { ctx.moveTo(x - r * 0.75, y); ctx.lineTo(x, y - r * 3.4); ctx.lineTo(x + r * 0.75, y); } // pinheiro
    else { ctx.rect(x - r * 0.13, y - r * 1.4, r * 0.26, r * 1.4); ctx.ellipse(x, y - r * 1.9, r, r * 1.25, 0, 0, 7); }    // copa redonda
    ctx.fill();
  }
}

/** O destino aparece desde o primeiro segundo: uma janela acesa no morro. */
function pintarCasaLonge(ctx, v, base, quanto, p) {
  if (quanto > 0.93) return;                                        // perto do fim, aparece a casa de verdade
  const k = 0.8 + quanto * 1.1, x = v.l * (0.86 - quanto * 0.1), y = base - 84 + quanto * 14;
  ctx.fillStyle = p.morros[1]; ctx.beginPath(); ctx.ellipse(x, y + 46, 74 * k, 46, 0, 0, 7); ctx.fill();
  ctx.fillStyle = p.tronco; ctx.fillRect(x - 9 * k, y - 13 * k, 18 * k, 14 * k); ctx.fillRect(x + 4 * k, y - 25 * k, 3.4 * k, 9 * k);
  ctx.beginPath(); ctx.moveTo(x - 13 * k, y - 12 * k); ctx.lineTo(x, y - 24 * k); ctx.lineTo(x + 13 * k, y - 12 * k); ctx.fill();
  ctx.fillStyle = '#ffd97a'; ctx.fillRect(x - 3.2 * k, y - 10 * k, 6.4 * k, 6.4 * k);
  brilhar(ctx, x, y - 7 * k, 30 * k, '#ffb84d', 0.8);
}
