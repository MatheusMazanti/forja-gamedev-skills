// O que está no plano do jogo: chão, plantas, plataformas, moedas, espinhos, postes e a casa. Tudo em unidades do mundo.
import { BLOCO } from './ajustes.js';
import { SOL, LUA, acaso, brilhar, caixa, circulo, crescente, estrela, recorte } from './arte.js';

/** Trechos de chão com o topo livre que aparecem na tela: { c0, c1, y }, em colunas. */
function topos(mapa, cx0, cx1, cy0, cy1) {
  const lista = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    if (!mapa.solido(cx, cy) || mapa.solido(cx, cy - 1)) continue;
    const ultimo = lista.at(-1);
    if (ultimo && ultimo.y === cy * BLOCO && ultimo.c1 === cx - 1) ultimo.c1 = cx; else lista.push({ c0: cx, c1: cx, y: cy * BLOCO });
  }
  return lista;
}

export function pintarCenario(ctx, cam, p, noite, t, virouHa) {
  const { mapa, vista: v } = cam, B = BLOCO, x1 = cam.x + v.l, y1 = cam.y + v.a;
  const cx0 = Math.floor(cam.x / B) - 3, cx1 = Math.ceil(x1 / B) + 2, cy0 = Math.floor(cam.y / B) - 1, cy1 = Math.ceil(y1 / B);
  const lista = topos(mapa, cx0, cx1, cy0, cy1), perto = (o, folga = 60) => o.x > cam.x - folga && o.x < x1 + folga;
  for (const { c0, c1, y } of lista) for (let cx = c0; cx <= c1; cx++) pintarPlanta(ctx, mapa, cx, y, p, t);
  if (perto(mapa.fim, 160)) pintarCasa(ctx, mapa.fim.x + 62, mapa.fim.y, p, noite, t);
  for (const s of mapa.postes) if (perto(s)) pintarPoste(ctx, s, p);
  pintarBuracos(ctx, mapa, p, cx0, cx1, y1);
  pintarTerra(ctx, mapa, p, cx0, cx1, cy0, cy1);
  for (const c of lista) pintarCapim(ctx, c, p, t);
  for (const s of mapa.espinhos) if (perto(s)) pintarEspinho(ctx, s, p);
  for (const f of mapa.plataformas) if (f.x + f.l > cam.x - 20 && f.x < x1 + 20) pintarPlataforma(ctx, f, p, noite, t, virouHa);
}

/** Onde não há chão, a tela escurece para baixo, a partir da beirada mais baixa: buraco tem de parecer buraco, e não um campo lá embaixo. */
function pintarBuracos(ctx, mapa, p, cx0, cx1, y1) {
  for (let cx = Math.max(0, cx0); cx <= cx1; cx++) {
    if (mapa.solido(cx, mapa.linhas - 1)) continue;
    let c0 = cx, fim = cx; while (!mapa.solido(c0 - 1, mapa.linhas - 1)) c0--; while (!mapa.solido(fim + 1, mapa.linhas - 1)) fim++;
    const beira = (c) => { let cy = 0; while (!mapa.solido(c, cy)) cy++; return cy * BLOCO; };
    const topo = Math.max(beira(c0 - 1), beira(fim + 1)) + BLOCO, g = ctx.createLinearGradient(0, topo, 0, topo + BLOCO * 2.6);
    g.addColorStop(0, `${p.abismo}00`); g.addColorStop(1, `${p.abismo}e6`);
    ctx.fillStyle = g; ctx.fillRect(cx * BLOCO, topo, (fim - cx + 1) * BLOCO, Math.max(0, y1 + 8 - topo));
    cx = fim;
  }
}

function pintarTerra(ctx, mapa, p, cx0, cx1, cy0, cy1) {
  const B = BLOCO, onda = (x) => Math.sin(x / 37) * 5 + Math.sin(x / 13) * 2, colunas = [];
  for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {   // junta cada pilha de blocos em uma coluna só
    if (!mapa.solido(cx, cy)) continue;
    let fim = cy, topo = cy;
    while (fim < cy1 && mapa.solido(cx, fim + 1)) fim++;
    while (topo > cy - 4 && mapa.solido(cx, topo - 1)) topo--;                // o começo da pilha pode estar acima da tela
    colunas.push({ cx, cy, fim, fundo: (topo + 2.6) * B });
    cy = fim;
  }
  ctx.fillStyle = p.terra;                                                    // uma camada por vez: coluna por coluna, apareceriam riscos nas emendas
  for (const { cx, cy, fim } of colunas) ctx.fillRect(cx * B, cy * B, B + 0.5, (fim - cy + 1) * B);
  ctx.fillStyle = p.funda;
  for (const { cx, cy, fim, fundo } of colunas) {
    const y = cy * B, base = (fim + 1) * B;
    ctx.beginPath(); ctx.moveTo(cx * B, base);
    for (let k = 0; k <= 4; k++) { const x = cx * B + k * (B + 0.5) / 4; ctx.lineTo(x, Math.min(base, Math.max(y, fundo + onda(x)))); }
    ctx.lineTo(cx * B + B + 0.5, base); ctx.fill();
  }
  ctx.fillStyle = p.pedra; ctx.globalAlpha = 0.55;
  for (const { cx, cy, fim } of colunas) for (let k = cy; k <= fim; k++) {
    const s = acaso(cx * 31 + k * 17.3); if (s < 0.72) continue;
    ctx.beginPath(); ctx.ellipse(cx * B + 5 + acaso(s) * 14, k * B + 12 + s * 5, 2 + s * 2.4, 1.4 + acaso(s + 1) * 1.6, s * 3, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function pintarCapim(ctx, { c0, c1, y }, p, t) {
  const x = c0 * BLOCO, l = (c1 - c0 + 1) * BLOCO;
  ctx.fillStyle = p.capim; caixa(ctx, x - 2.5, y - 1.5, l + 5, 7.5, 3.7);
  ctx.beginPath();
  for (let q = x + 3; q < x + l - 1; q += 8) { ctx.moveTo(q + 4, y + 4); ctx.arc(q, y + 5, 3.4 + acaso(q) * 1.8, 0, Math.PI); }
  ctx.fill();
  ctx.beginPath();
  for (let q = x + 2; q < x + l - 2; q += 6) {                       // fios que balançam. 6 divide o bloco: eles não pulam quando a tela anda
    const s = acaso(q + y), vento = Math.sin(t * 1.6 + q * 0.05) * 1.6;
    if (s > 0.45) { ctx.moveTo(q, y); ctx.lineTo(q + 1.4 + vento, y - 3 - s * 4.5); ctx.lineTo(q + 2.8, y); }
  }
  ctx.fill();
  ctx.fillStyle = p.luz; caixa(ctx, x - 2, y - 1.5, l + 4, 2.6, 1.3);
}

function pintarPlanta(ctx, mapa, cx, y, p, t) {
  const s = acaso(cx * 3.1 + y), x = cx * BLOCO + 12, cy = y / BLOCO;
  const naBorda = [cx - 1, cx + 1].some((c) => !mapa.solido(c, cy) || mapa.solido(c, cy - 1));
  if (naBorda || mapa.postes.some((q) => Math.abs(q.x - x) < 40) || mapa.espinhos.some((q) => Math.abs(q.x + 8 - x) < 20) || Math.abs(mapa.fim.x + 62 - x) < 90) return;
  ctx.fillStyle = p.arvore;
  if (s < 0.13) pintarArvore(ctx, x, y, 0.8 + acaso(cx) * 0.5, Math.sin(t * 0.8 + cx) * 1.2, p);
  else if (s < 0.3) for (const [dx, r] of [[-8, 7], [0, 10], [8, 6.5]]) circulo(ctx, x + dx, y - 1, r); // moita
  else if (s < 0.5) for (const dx of [-6, 1, 7]) {                   // flores
    const h = 7 + acaso(cx + dx) * 7, q = x + dx + Math.sin(t * 1.6 + x + dx) * 1.2;
    ctx.fillStyle = p.capim; ctx.fillRect(x + dx - 0.6, y - h, 1.2, h);
    ctx.fillStyle = p.flor; for (let a = 0; a < 5; a++) circulo(ctx, q + Math.cos(a * 1.26) * 2, y - h + Math.sin(a * 1.26) * 2, 1.5);
    ctx.fillStyle = '#ffe9a0'; circulo(ctx, q, y - h, 1.3);
  }
}

function pintarArvore(ctx, x, y, k, vento, p) {
  ctx.fillStyle = p.tronco; ctx.beginPath(); ctx.moveTo(x - 4 * k, y); ctx.lineTo(x - 2 * k + vento, y - 44 * k);
  ctx.lineTo(x + 2 * k + vento, y - 44 * k); ctx.lineTo(x + 4 * k, y); ctx.fill();
  ctx.fillStyle = p.arvore;
  for (const [dx, dy, r] of [[-13, -42, 13], [12, -40, 14], [0, -56, 17]]) circulo(ctx, x + dx * k + vento, y + dy * k, r * k);
  ctx.globalAlpha = 0.25; ctx.fillStyle = p.luz;
  circulo(ctx, x - 4 * k + vento, y - 62 * k, 8 * k); circulo(ctx, x - 17 * k + vento, y - 46 * k, 5 * k);
  ctx.globalAlpha = 1;
}

/** Acesa: cheia, com brilho e desenho de sol ou de lua. Apagada: só o tracejado, com o mesmo símbolo. A forma informa, e não só a cor. */
function pintarPlataforma(ctx, { x, y, l, lua }, p, noite, t, virouHa) {
  const c = lua ? LUA : SOL, apagado = lua ? p.luaApagada : SOL.apagado, acesa = lua === noite, a = 13;
  const simbolo = (px, r) => (lua ? crescente(ctx, px, y + a / 2, r) : estrela(ctx, px, y + a / 2, r * 1.15, t * 0.5, 8));
  if (!acesa) {
    ctx.fillStyle = apagado; ctx.globalAlpha = 0.16; caixa(ctx, x + 1, y + 1, l - 2, a - 2, 5);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = apagado; ctx.lineWidth = 1.7; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.roundRect(x + 1, y + 1, l - 2, a - 2, 5); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = apagado; simbolo(x + l / 2, 3.6); ctx.globalAlpha = 1;
    return;
  }
  const k = 1 + Math.max(0, 1 - virouHa / 0.22) * 0.1;               // nasce um pouco maior e assenta
  brilhar(ctx, x + l / 2, y + a / 2, l * 0.75, c.cheio, 0.35);
  ctx.save(); ctx.translate(x + l / 2, y + a / 2); ctx.scale(k, 1 + (k - 1) * 3); ctx.translate(-x - l / 2, -y - a / 2);
  ctx.fillStyle = p.contorno; caixa(ctx, x - 1.3, y - 1.3, l + 2.6, a + 2.6, 6.8);
  ctx.fillStyle = c.borda; caixa(ctx, x, y, l, a, 5.5);
  ctx.fillStyle = c.cheio; caixa(ctx, x, y, l, a - 3, 5);
  ctx.fillStyle = c.claro; caixa(ctx, x + 3, y + 1.2, l - 6, 2, 1);
  ctx.fillStyle = c.borda;
  for (let px = x + BLOCO / 2; px < x + l; px += BLOCO) simbolo(px, 3.4);
  ctx.restore();
}

/** De dia ela é ouro com um sol; de noite, prata com uma lua. */
export function pintarMoeda(ctx, m, p, noite, t) {
  const gira = Math.cos(t * 2.4 + m.x * 0.03), y = m.y + Math.sin(t * 2 + m.x * 0.04) * 2, c = noite ? LUA : SOL;
  brilhar(ctx, m.x, y, 15, c.cheio, 0.4);
  ctx.save(); ctx.translate(m.x, y); ctx.scale(Math.max(0.18, Math.abs(gira)), 1);
  ctx.fillStyle = p.contorno; circulo(ctx, 0, 0, 8.2); ctx.fillStyle = c.borda; circulo(ctx, 0, 0, 7); ctx.fillStyle = c.cheio; circulo(ctx, 0, 0, 5.6);
  ctx.fillStyle = c.claro; if (noite) crescente(ctx, -0.6, 0, 3.4); else estrela(ctx, 0, 0, 3.8, 0, 8);
  ctx.restore();
}

function pintarEspinho(ctx, s, p) {
  const pecas = [[3, 8, -3], [9, 13, 0], [15, 9, 3]].map(([dx, h, tomba]) => {
    const d = new Path2D(); d.moveTo(s.x - 4 + dx, s.y + s.a + 1); d.lineTo(s.x + dx + tomba, s.y + s.a - h); d.lineTo(s.x + 4 + dx, s.y + s.a + 1); d.closePath();
    return { d, cor: '#f0506a' };
  });
  recorte(ctx, pecas, p.contorno, 2.2);
}

function pintarPoste(ctx, s, p) {
  const { x, y } = s, haste = new Path2D(), pe = new Path2D(), gancho = new Path2D(), lampiao = new Path2D(), chapeu = new Path2D();
  haste.moveTo(x, y); haste.lineTo(x, y - 62); gancho.moveTo(x, y - 62); gancho.quadraticCurveTo(x + 3, y - 74, x + 14, y - 70);
  pe.roundRect(x - 6, y - 5, 12, 6, 2); lampiao.roundRect(x + 8.5, y - 66, 11, 13, 3);
  chapeu.moveTo(x + 6.5, y - 65); chapeu.lineTo(x + 14, y - 72); chapeu.lineTo(x + 21.5, y - 65); chapeu.closePath();
  recorte(ctx, [{ d: haste, cor: '#5b5470', linha: 3 }, { d: gancho, cor: '#5b5470', linha: 2.4 }, { d: pe, cor: '#474060' },
    { d: lampiao, cor: s.aceso ? '#ffe08a' : '#8c88a3' }, { d: chapeu, cor: '#474060' }], p.contorno, 2);
  if (s.aceso) { brilhar(ctx, x + 14, y - 59, 78, '#ffb84d', 0.7); brilhar(ctx, x + 14, y - 59, 20, '#fff1b8', 0.9); }
}

function pintarCasa(ctx, x, y, p, noite, t) {
  const parede = '#f3d9b1', escura = '#c98f62', teto = '#c4485a';
  for (let i = 0; i < 4; i++) {                                     // fumaça da chaminé
    const k = (t * 0.22 + i / 4) % 1;
    ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = p.nuvem; circulo(ctx, x + 31 + Math.sin(k * 5 + i) * 5 + k * 12, y - 112 - k * 46, 4 + k * 9);
  }
  ctx.globalAlpha = 1;
  const corpo = new Path2D(), telhado = new Path2D(), chamine = new Path2D();
  corpo.rect(x - 46, y - 62, 92, 63); chamine.rect(x + 24, y - 110, 13, 30);
  telhado.moveTo(x - 58, y - 58); telhado.lineTo(x - 6, y - 104); telhado.lineTo(x + 6, y - 104); telhado.lineTo(x + 58, y - 58); telhado.closePath();
  recorte(ctx, [{ d: chamine, cor: escura }, { d: corpo, cor: parede }, { d: telhado, cor: teto }], p.contorno, 3);
  ctx.fillStyle = '#a93749'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 46 + k * 7, y - 65 - k * 10, 92 - k * 14, 2);
  ctx.fillStyle = '#8a4b32'; caixa(ctx, x - 38, y - 42, 26, 43, [13, 13, 0, 0]);
  ctx.fillStyle = '#ffe9a8'; circulo(ctx, x - 17, y - 18, 2);
  ctx.fillStyle = p.contorno; caixa(ctx, x + 1, y - 50, 36, 31, 4);
  ctx.fillStyle = '#ffd97a'; caixa(ctx, x + 3, y - 48, 32, 27, 3);
  ctx.fillStyle = '#8b4a5b'; circulo(ctx, x + 17, y - 35, 6); caixa(ctx, x + 8, y - 30, 18, 9, [6, 6, 0, 0]);   // quem espera, acenando
  ctx.strokeStyle = '#8b4a5b'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x + 24, y - 27); ctx.lineTo(x + 29 + Math.sin(t * 7) * 2.6, y - 38); ctx.stroke();
  ctx.strokeStyle = '#a9693f'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y - 49, 34, 29);
  brilhar(ctx, x + 19, y - 34, noite ? 90 : 55, '#ffb84d', noite ? 0.75 : 0.45);
}
