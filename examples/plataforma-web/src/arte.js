// Cores e pincéis. Trocar as paletas muda o clima do jogo inteiro. O cão, os bichos e as plataformas têm cor própria:
// o fundo é sempre mais apagado que eles, e só o que se toca tem contorno escuro (skills lighting-2d e accessibility).
export const DIA = {
  ceu: ['#45a9d4', '#9fe0dc', '#fff0c4'], astro: '#ffe58a', halo: '#fff3c2', raio: '#ffcf57', nuvem: '#ffffff', brilhoDaNuvem: 0.75,
  morros: ['#aedbd0', '#83c7b4', '#5bab94'], nevoa: '#fdf1cd', abismo: '#1d4c56', vinheta: '#1c5a8a22', luaApagada: '#343a94', arvore: '#469079', tronco: '#7a5a48',
  terra: '#a8643f', funda: '#844a33', pedra: '#c48357', capim: '#4f9f49', luz: '#b9e36a', flor: '#ff7f8f', contorno: '#43262a',
};
export const NOITE = {
  ceu: ['#10123a', '#302b6c', '#86528f'], astro: '#f3f0ff', halo: '#a9a6ff', raio: '#ffcf57', nuvem: '#7c6bb8', brilhoDaNuvem: 0.35,
  morros: ['#4d4186', '#392f6b', '#2a2352'], nevoa: '#6d4a8c', abismo: '#0f0c2b', vinheta: '#0d0a2877', luaApagada: '#cfd6ff', arvore: '#201b45', tronco: '#1b1638',
  terra: '#3a2a5c', funda: '#291d46', pedra: '#533d7c', capim: '#2c6f80', luz: '#74dbc8', flor: '#b79bff', contorno: '#0f0c2b',
};
/** Para quem liga "menos clarões": o fundo fica no fim da tarde, e só as plataformas, o sol e a lua trocam. */
const TARDE = {
  ...NOITE, ceu: ['#3b4f8c', '#7d6199', '#f0a894'], nuvem: '#ffd9cf', morros: ['#8069a0', '#645388', '#4b4070'], nevoa: '#c98a9c',
  arvore: '#3c3560', terra: '#5b3f62', funda: '#43304f', pedra: '#77557c', capim: '#4d8a80', luz: '#a5dcae',
};
export const paleta = (noite, suave) => (suave ? { ...TARDE, astro: noite ? NOITE.astro : DIA.halo } : noite ? NOITE : DIA);
export const SOL = { cheio: '#ffc043', borda: '#d9791f', claro: '#fff0ae', apagado: '#ffcf70' };
export const LUA = { cheio: '#cfd6ff', borda: '#6a74cf', claro: '#ffffff' };

/** Número entre 0 e 1 que depende só de n: a flor nasce sempre no mesmo lugar. */
export const acaso = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

export function circulo(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
export function caixa(ctx, x, y, l, a, r) { ctx.beginPath(); ctx.roundRect(x, y, l, a, r); ctx.fill(); }
export function estrela(ctx, x, y, r, giro = 0, pontas = 5) {
  ctx.beginPath();
  for (let i = 0; i < pontas * 2; i++) {
    const a = giro + i * Math.PI / pontas - Math.PI / 2, k = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath(); ctx.fill();
}
/** Lua minguante com as pontas para a direita. */
export function crescente(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0.75, Math.PI * 2 - 0.75);
  ctx.arc(x + r * 0.62, y, r * 0.69, Math.PI * 2 - 1.72, 1.72, true); ctx.closePath(); ctx.fill();
}

/** Desenho de papel recortado: primeiro o contorno de todas as peças, depois as cores. As emendas entre elas somem. */
export function recorte(ctx, pecas, contorno, grossura = 2.6) {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = contorno;
  for (const { d, linha = 0, solto } of pecas) if (!solto) { ctx.lineWidth = linha + grossura; ctx.stroke(d); }
  for (const { d, cor, linha } of pecas) {
    if (linha) { ctx.strokeStyle = cor; ctx.lineWidth = linha; ctx.stroke(d); } else { ctx.fillStyle = cor; ctx.fill(d); }
  }
}

const brilhos = new Map();
/** Luz redonda e macia. O degradê é desenhado uma vez por cor e reaproveitado. */
export function brilhar(ctx, x, y, raio, cor, forca = 1) {
  if (!brilhos.has(cor)) {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d');
    const luz = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    luz.addColorStop(0, cor); luz.addColorStop(0.35, `${cor}66`); luz.addColorStop(1, `${cor}00`);
    g.fillStyle = luz; g.fillRect(0, 0, 128, 128);
    brilhos.set(cor, c);
  }
  ctx.globalAlpha = forca;
  ctx.drawImage(brilhos.get(cor), x - raio, y - raio, raio * 2, raio * 2);
  ctx.globalAlpha = 1;
}
