// Fotografa e mede scripts/particulas2d.mjs em um Canvas de verdade. Quem chama é demo.js.
import { Particulas, RECEITAS } from '../scripts/particulas2d.mjs';

const L = 640, A = 360, CHAO = 168, Z = 1.6; // o chão e tudo na cena em pixels do jogo; Z amplia para a foto
const tela = (l, a) => Object.assign(document.createElement('canvas'), { width: l, height: a }).getContext('2d', { willReadFrequently: true });

/** Um boneco de papel recortado: contorno de tudo, e depois as cores. */
function boneco(g, x, y, { passo = 0, braco = 0.4, achata = 1 } = {}) {
  const partes = [['#4d61a0', 7, [[-4, -16], [-4 - passo, -2]]], ['#4d61a0', 7, [[4, -16], [4 + passo, -2]]], ['#e8484f', 22, [[0, -26], [0, -20]]], ['#ffd9b3', 24, [[1, -46], [2, -46]]], ['#ff6f6b', 7, [[-2, -30], [-2 + Math.cos(braco) * 14, -30 + Math.sin(braco) * 14]]]];
  g.save(); g.translate(x, y); g.scale(1 / Math.sqrt(achata), achata); g.lineCap = 'round';
  for (const cor of ['#3d2430', null]) for (const [c, w, [[a, b], [q, r]]] of partes) { g.strokeStyle = cor ?? c; g.lineWidth = w + (cor ? 3 : 0); g.beginPath(); g.moveTo(a, b); g.lineTo(q, r); g.stroke(); }
  g.fillStyle = '#2b1a24'; g.fillRect(7, -49, 3, 6);
  g.restore();
}

/** O mesmo instante, 0,1 s depois de cada acontecimento. antes: bolinhas iguais, para todo lado, sumindo por transparência. */
function cena(rng, novo) {
  const g = tela(L, A), l = L / Z; g.scale(Z, Z);
  const ceu = g.createLinearGradient(0, 0, 0, CHAO); ceu.addColorStop(0, '#79bfc4'); ceu.addColorStop(1, '#cfe6cf');
  g.fillStyle = ceu; g.fillRect(0, 0, l, A); g.fillStyle = '#8dbfae'; g.beginPath(); g.moveTo(0, CHAO); for (let x = 0; x <= l; x += 10) g.lineTo(x, CHAO - 50 - Math.sin(x / 45) * 14); g.lineTo(l, CHAO); g.fill();
  g.fillStyle = '#a9663f'; g.fillRect(0, CHAO, l, A); g.fillStyle = '#57a54b'; g.fillRect(0, CHAO, l, 8); g.fillStyle = '#c3ea6d'; g.fillRect(0, CHAO, l, 2.5);
  boneco(g, 54, CHAO, { passo: 9 }); boneco(g, 150, CHAO, { braco: 0.9, achata: 0.8 }); boneco(g, 226, CHAO, { braco: 0, passo: 4 }); boneco(g, 350, CHAO, { braco: -1.3 });
  g.lineCap = 'round'; for (const [cor, w] of [['#3d2430', 6], ['#eef4ff', 3]]) { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); g.moveTo(240, CHAO - 30); g.lineTo(264, CHAO - 34); g.stroke(); } // espada
  g.strokeStyle = '#3d2430'; g.lineWidth = 3; g.fillStyle = '#8d93b8'; g.beginPath(); g.roundRect(268, CHAO - 58, 14, 58, 4); g.stroke(); g.fill();
  const onde = [['passo', 40, CHAO], ['pouso', 150, CHAO], ['faisca', 266, CHAO - 34, { angulo: -2.4 }], ['moeda', 354, CHAO - 72]], p = new Particulas({ sorteio: rng });
  if (novo) for (const [nome, x, y, op] of onde) p.soltar(RECEITAS[nome], x, y, op);
  else for (const [nome, x, y] of onde) for (let i = 0; i < 12; i++) { const a = rng() * 6.28, r = rng() * 20; g.globalAlpha = 0.55; g.fillStyle = nome === 'faisca' ? '#ff9d3c' : nome === 'moeda' ? '#ffd45e' : '#bbbbbb'; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 4, 0, 7); g.fill(); g.globalAlpha = 1; }
  for (let i = 0; i < 6; i++) p.passo(1 / 60);
  p.pintar(g);
  g.font = '600 11px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; [['passo', 50], ['pouso', 150], ['faísca', 246], ['moeda', 350]].forEach(([t, x]) => g.fillText(t, x, CHAO + 30));
  return g;
}

export function painel(criarRng) {
  const g = tela(L * 2 + 4, A); g.fillStyle = '#fff'; g.fillRect(0, 0, L * 2 + 4, A); g.font = '600 18px sans-serif'; g.textBaseline = 'middle';
  [['12 bolinhas para todo lado', false], ['uma receita para cada acontecimento', true]].forEach(([t, novo], i) => {
    const x = i * (L + 4); g.drawImage(cena(criarRng(5), novo).canvas, x, 0);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 10, 10, g.measureText(t).width + 20, 30); g.fillStyle = '#fff'; g.fillText(t, x + 20, 26);
  });
  return g.canvas.toDataURL('image/jpeg', 0.86);
}

export function medir(criarRng) {
  const r = {}, contar = (p, l = 200, a = 200) => { const g = tela(l, a); g.translate(l / 2, a / 2); p.pintar(g); const px = g.getImageData(0, 0, l, a).data, s = { n: 0, x: 0, rasgo: 0 }; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) { s.n++; s.x += (i >> 2) % l - l / 2; } s.x /= s.n || 1; return s; };
  for (const [nome, receita] of Object.entries(RECEITAS)) { const p = new Particulas({ sorteio: criarRng(5) }); p.soltar(receita, 0, 0); for (let i = 0; i < 6; i++) p.passo(1 / 60); r[nome] = contar(p); }
  // Cor com transparência: um traço só não soma, e a nuvem fica lisa. Um fill por bola escurece onde elas se cruzam.
  const tons = (um) => { const g = tela(60, 60), p = new Particulas({ sorteio: () => 0.99 }); for (let i = 0; i < 4; i++) p.soltar({ ...RECEITAS.passo, n: 1, cores: ['#00000080'], tam: 14, forca: 0 }, 22 + i * 5, 30); p.passo(0.12); if (um) p.pintar(g); else for (let i = 0; i < 4; i++) { g.fillStyle = '#00000080'; g.beginPath(); g.arc(p.x[i], p.y[i], p.tam[i], 0, 7); g.fill(); } const px = g.getImageData(14, 24, 32, 12).data; let max = 0; for (let i = 3; i < px.length; i += 4) max = Math.max(max, px[i]); return max / 255; };
  r.tons = [tons(false), tons(true)];
  return r;
}

export function conferir({ efeitos: r }) {
  if (!r) return [{ nome: 'as partículas 2D foram medidas', ok: false }];
  return [
    { nome: 'em 2D, as quatro receitas aparecem no Canvas', ok: ['passo', 'pouso', 'faisca', 'moeda'].every((n) => r[n].n > 25), detalhe: ['passo', 'pouso', 'faisca', 'moeda'].map((n) => `${n} ${r[n].n}`).join(', ') + ' pixels' },
    { nome: 'em 2D, o passo joga a poeira para trás e o pouso para os dois lados', ok: r.passo.x < -4 && Math.abs(r.pouso.x) < 5, detalhe: `centro a ${r.passo.x.toFixed(1)} e a ${r.pouso.x.toFixed(1)} px do pé` },
    { nome: 'em 2D, a nuvem transparente não escurece onde as bolas se cruzam', ok: r.tons[0] > 0.8 && r.tons[1] < 0.55, detalhe: `opacidade máxima de ${r.tons[1].toFixed(2)} em um traço só, e ${r.tons[0].toFixed(2)} com um fill por bola` },
  ];
}
