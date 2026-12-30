// Fotografa e mede desenho.js: a mesma cena em quatro degraus, e a última nas três horas do dia. Quem chama é demo.js.
import { HORAS, RITMO, PASSADA, conferirPaleta, pintarFundo, pintarChao, pintarHeroi, pecasDaPlataforma, recorte } from './desenho.js';

const L = 640, A = 360, CHAO = 280, CAM = 340, HEROI = { x: 236, y: CHAO, k: 1.6 };
const tela = (l, a) => Object.assign(document.createElement('canvas'), { width: l, height: a }).getContext('2d', { willReadFrequently: true });
const caminho = (texto) => new Path2D(texto), PLATAFORMA = pecasDaPlataforma(132, 18);
const disco = (r) => { const d = new Path2D(); d.arc(0, 0, r, 0, 7); return d; };
const MOEDA = [{ d: disco(10), cor: '#d9791f' }, { d: disco(7.6), cor: '#ffc043', interna: true }, { d: caminho('M-2.6 -3 L-2.6 3'), cor: '#fff0ae', linha: 2.4, interna: true }];
const COGUMELO = [{ d: caminho('M-8 -10 Q-10 0 -7 0 H7 Q10 0 8 -10 Z'), cor: '#ffe6c4' }, { d: caminho('M-17 -9 Q-16 -27 0 -27 Q16 -27 17 -9 Q0 -4 -17 -9 Z'), cor: '#8e55e0' },
  { d: caminho('M-8 -17 L-7.9 -17 M3 -21 L3.1 -21 M10 -14 L10.1 -14'), cor: '#d9bcff', linha: 5, interna: true }, { d: caminho('M-4 -5 L-4 -4 M2 -5 L2 -4'), cor: '#2b1a24', linha: 2.4, interna: true }];
const TOCAVEIS = [[PLATAFORMA, 356, 196], [MOEDA, 392, 168], [MOEDA, 422, 168], [MOEDA, 452, 168], [COGUMELO, 480, CHAO]];

/** O rascunho que se costuma receber: a cor de cada coisa pelo nome, e contorno preto em tudo. */
function fundoCru(g, linha) {
  const pintar = (cor) => { g.fillStyle = cor; g.fill(); if (linha) g.stroke(); };
  g.strokeStyle = '#000'; g.lineWidth = 2;
  g.fillStyle = '#87ceeb'; g.fillRect(0, 0, L, A);
  g.beginPath(); g.arc(500, 72, 24, 0, 7); pintar('#ffff00');
  for (const x of [60, 250, 440]) { g.beginPath(); g.ellipse(x, 62, 34, 14, 0, 0, 7); pintar('#ffffff'); }
  for (const [x, l, a] of [[90, 170, 120], [330, 200, 140], [570, 160, 110]]) { g.beginPath(); g.ellipse(x, CHAO + 10, l, a, 0, 0, 7); pintar('#2e9b3e'); }
  for (const x of [40, 170, 300, 560]) { g.beginPath(); g.rect(x - 5, CHAO - 40, 10, 40); pintar('#8b4513'); g.beginPath(); g.arc(x, CHAO - 52, 22, 0, 7); pintar('#0b7a20'); }
  g.beginPath(); g.rect(-4, CHAO, L + 8, 14); pintar('#00c030'); g.beginPath(); g.rect(-4, CHAO + 14, L + 8, A); pintar('#8b4513');
}
/** Um herói de retângulos, com as cores do outro: o que muda no último degrau é o desenho. */
function heroiCru(g, linha) {
  g.lineWidth = 1.3; g.strokeStyle = linha;
  for (const [x, y, l, a, cor] of [[-7, -13, 6, 13, '#4d61a0'], [1, -13, 6, 13, '#4d61a0'], [-9, -27, 18, 15, '#e8484f'], [-12, -26, 4, 11, '#ff6f6b'], [-9, -46, 18, 18, '#ffd9b3'], [-10, -48, 20, 6, '#e8484f'], [4, -38, 3, 4, '#2b1a24']]) {
    g.fillStyle = cor; g.beginPath(); g.rect(x, y, l, a); g.fill(); if (linha) g.stroke();
  }
}

/** degrau: 0 rascunho, 1 paleta e camadas, 2 contorno só no que se toca, 3 herói de peças. */
function cena(degrau, hora = 'dia') {
  const g = tela(L, A), p = HORAS[hora];
  if (degrau) { pintarFundo(g, L, A, CHAO, CAM, p); g.save(); g.translate(-CAM, 0); pintarChao(g, CAM, CAM + L, CHAO, A, p); g.restore(); } else fundoCru(g, true);
  for (const [pecas, x, y] of TOCAVEIS) {
    g.save(); g.translate(x, y);
    if (degrau >= 2) recorte(g, pecas, p.contorno); else { g.lineWidth = 2; g.strokeStyle = '#000'; for (const q of pecas.filter((o) => !o.interna)) { g.fillStyle = q.cor; g.fill(q.d); if (!degrau) g.stroke(q.d); } }
    g.restore();
  }
  g.save(); g.translate(HEROI.x, HEROI.y); g.scale(HEROI.k, HEROI.k);
  if (degrau === 3) pintarHeroi(g, 0, 0, { ritmo: 1, fase: 1.9, t: 1.2 }, p.contorno); else heroiCru(g, degrau === 1 ? null : degrau ? p.contorno : '#000');
  g.restore();
  return g;
}

/** Seis quadros: os quatro degraus e a mesma cena em outras duas horas. */
export function painel() {
  const l = 480, a = 270, g = tela(l * 3 + 8, a * 2 + 4);
  g.fillStyle = '#fff'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.font = '600 17px sans-serif'; g.textBaseline = 'middle';
  [['antes: cor pelo nome, linha em tudo', 0], ['1. paleta e camadas', 1], ['2. contorno só no que se toca', 2], ['3. herói de peças', 3], ['a mesma cena, só com a paleta da tarde', 3, 'tarde'], ['e com a da noite', 3, 'noite']].forEach(([nome, degrau, hora], i) => {
    const x = (i % 3) * (l + 4), y = Math.floor(i / 3) * (a + 4);
    g.drawImage(cena(degrau, hora).canvas, x, y, l, a);
    g.fillStyle = 'rgba(0,0,0,.68)'; g.fillRect(x + 8, y + 8, g.measureText(nome).width + 18, 27); g.fillStyle = '#fff'; g.fillText(nome, x + 17, y + 22);
  });
  return g.canvas.toDataURL('image/jpeg', 0.86);
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Pontos pintados de um desenho em tela vazia: [[x, y, r, g, b]]. */
function pontos(l, a, pintar) {
  const g = tela(l, a), saida = []; pintar(g);
  const px = g.getImageData(0, 0, l, a).data;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) saida.push([(i / 4) % l, Math.floor(i / 4 / l), px[i], px[i + 1], px[i + 2]]);
  return saida;
}
const parecida = (p, cor, folga = 40) => cor.every((c, i) => Math.abs(p[i + 2] - c) < folga);

export function medir() {
  const r = {}, preto = [10, 0, 10], corLinha = '#0a000a';
  r.paletas = Object.entries(HORAS).flatMap(([hora, p]) => conferirPaleta(p, '#e8484f').map((e) => `${hora}, ${e}`));
  r.paletaRuim = conferirPaleta({ ...HORAS.dia, morros: ['#2e9b3e', '#2e9b3e', '#0b7a20'], contorno: '#000000' }, '#e8484f').length; // os verdes do rascunho
  r.heroiSome = conferirPaleta({ ...HORAS.dia, morros: ['#a8a8a8', '#888888', '#6a6a6a'], contorno: '#777777' }, '#8a8a8a').filter((e) => e.includes('nem o contorno')).length;

  // Duas peças da mesma cor, uma por cima da outra: o miolo da segunda fica limpo, ou riscado pela linha da primeira.
  const [a, b] = [{ d: disco(16), cor: '#e8484f', x: 30, y: 30 }, { d: disco(12), cor: '#e8484f', x: 48, y: 30 }];
  const riscos = (pintar) => pontos(80, 60, pintar).filter((p) => p[0] > 34 && p[0] < 44 && Math.abs(p[1] - 30) < 8 && !parecida(p, rgb('#e8484f'))).length;
  r.emenda = [riscos((g) => { recorte(g, [a], corLinha); recorte(g, [b], corLinha); }), riscos((g) => recorte(g, [a, b], corLinha))];
  const grossa = pontos(80, 60, (g) => recorte(g, [a, b], corLinha, 3)).filter((p) => p[1] === 30 && parecida(p, preto)).length;
  r.linha = grossa / 2; // o que se vê da linha de cada lado, para grossura 3

  // O herói correndo, ampliado 4 vezes: a sola mais baixa em 24 pontos da passada, e o meio dela ao virar e ao achatar.
  const Z = 4, heroi = (o) => pontos(320, 280, (g) => { g.translate(160, 240); g.scale(Z, Z); pintarHeroi(g, 0, 0, { t: 1, ...o }, corLinha); });
  const baixo = (o) => Math.max(...heroi(o).map((p) => p[1])) - 240, volta = Array.from({ length: 24 }, (_, i) => baixo({ ritmo: 1, fase: i * Math.PI / 12 }) / Z);
  r.sola = [Math.min(...volta), Math.max(...volta)];
  const bota = (o) => { const xs = heroi(o).filter((p) => p[1] > 226 && parecida(p, rgb('#7f4e36'), 20)).map((p) => p[0]); return (Math.min(...xs) + Math.max(...xs)) / 2 - 159.5; };
  r.virar = Math.abs(bota({}) + bota({ lado: -1 })) / Z;
  r.achatar = baixo({ mola: { x: 1.25, y: 0.7 } }) / Z;
  // Apoiado, o pé recua o mesmo que o corpo avança: a bota da frente, de fase 90° a 270°, contra PASSADA.
  r.recuo = (bota({ ritmo: 1, fase: Math.PI / 2 }) - bota({ ritmo: 1, fase: Math.PI * 1.5 })) / Z; r.meiaVolta = Math.PI / PASSADA;
  const area = (o) => heroi(o).filter((p) => parecida(p, [0xff, 0xcf, 0x4d], 20));
  r.cachecol = [area({}), area({ ritmo: 1, fase: 0 })].map((ps) => (160 - Math.min(...ps.map((p) => p[0]))) / Z);
  r.piscou = heroi({ t: 3.45 }).filter((p) => parecida(p, [255, 255, 255], 12)).length; r.olho = heroi({}).filter((p) => parecida(p, [255, 255, 255], 12)).length;
const forma = (o) => new Set(heroi(o).map((p) => p[1] * 320 + p[0])), parada = forma({}); // pixels que não coincidem com a pose parada
  r.salto = Math.min(...[-0.6, 0.6].map((vy) => { const s = forma({ noAr: true, vy }); return [...s].filter((p) => !parada.has(p)).length; }));

  r.solaNoAr = baixo({ noAr: true, vy: -0.6 }) / Z;

  // Quanto cada fileira de morros anda com a câmera: uma cor por fileira, sem névoa, e a borda de cima de cada uma.
  const cores = ['#ff0000', '#00ff00', '#0000ff'], lisa = { ...HORAS.dia, ceu: ['#000000', '#000000'], nevoa: '#ff0000', morros: cores, astro: '#000000', nuvem: '#000000' };
  const topos = (cam) => { const g = tela(L, A); pintarFundo(g, L, A, CHAO, cam, lisa); const px = g.getImageData(0, 0, L, A).data; return Array.from({ length: L }, (_, x) => { for (let y = 0; y < A; y++) if (px[(y * L + x) * 4] > 128) return y; return A; }); };
  const parado = topos(0), depois = topos(400); // a de trás não tem árvore: a curva dela é a mesma, deslocada
  let melhor = [1e9]; for (let k = 0; k <= 40; k++) { let e = 0, n = 0; for (let x = 0; x < L - 40; x++) if (parado[x + k] < A && depois[x] < A) { e += Math.abs(parado[x + k] - depois[x]); n++; } if (e / n < melhor[0]) melhor = [e / n, k]; }
  r.anda = melhor[1] / 400; r.ritmo = RITMO;

  // Contraste (desvio da claridade) na faixa dos morros e no que se toca, e a claridade média de cada hora.
  const claridade = (px, i) => (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
  const faixa = (g, x0, y0, l, a2) => { const px = g.getImageData(x0, y0, l, a2).data, v = []; for (let i = 0; i < px.length; i += 4) v.push(claridade(px, i)); const m = v.reduce((s, q) => s + q, 0) / v.length; return { media: m, desvio: Math.sqrt(v.reduce((s, q) => s + (q - m) ** 2, 0) / v.length) }; };
  r.fundo = [0, 3].map((d) => faixa(cena(d), 0, 130, 180, 140).desvio); r.frente = faixa(cena(3), 196, 196, 80, 84).desvio;
  r.horas = Object.keys(HORAS).map((h) => faixa(cena(3, h), 0, 0, L, A).media);
  return r;
}

export function conferir({ desenho: r }) {
  if (!r) return [{ nome: 'o desenho por código foi medido', ok: false }];
  const f = (v, n = 1) => v.toFixed(n);
  return [
    { nome: 'as três paletas passam na conferência, e a crua não', ok: !r.paletas.length && r.paletaRuim > 2 && r.heroiSome === 3, detalhe: r.paletas.join('; ') || `${r.paletaRuim} erros com os verdes do rascunho` },
    { nome: 'a emenda entre as peças some', ok: r.emenda[0] > 15 && r.emenda[1] === 0, detalhe: `${r.emenda[0]} pixels riscados peça por peça, ${r.emenda[1]} com recorte()` },
    { nome: 'a linha tem a grossura pedida', ok: Math.abs(r.linha - 3) <= 0.5, detalhe: `${r.linha} px de cada lado, para 3 pedidos` },
    { nome: 'o pé de apoio fica no chão em toda a passada', ok: r.sola[0] > 0.7 && r.sola[1] < 1.9, detalhe: `sola entre ${f(r.sola[0])} e ${f(r.sola[1])} px, com 1,3 px de linha` },
    { nome: 'virar e achatar não tiram o pé do lugar', ok: r.virar < 0.3 && Math.abs(r.achatar) < 1.9, detalhe: `${f(r.virar, 2)} px ao virar, ${f(r.achatar)} px de sola ao achatar` },
    { nome: 'o pé recua o mesmo que o corpo anda', ok: Math.abs(r.recuo - r.meiaVolta) < 1.2, detalhe: `${f(r.recuo)} px em meia volta, para ${f(r.meiaVolta)} px de chão` },
    { nome: 'correndo, o cachecol voa para trás', ok: r.cachecol[1] > r.cachecol[0] + 4, detalhe: `${f(r.cachecol[0])} px atrás do pé parado, ${f(r.cachecol[1])} px correndo` },
    { nome: 'o herói pisca, e muda de pose no ar', ok: r.olho > 3 && r.piscou === 0 && r.salto > 800 && r.solaNoAr < 0, detalhe: `brilho do olho: ${r.olho} e ${r.piscou} pixels; no ar, ${r.salto} pixels fora da pose parada, e a sola a ${f(-r.solaNoAr)} px do chão` },
    { nome: 'cada fileira de morros anda no ritmo dela', ok: Math.abs(r.anda - r.ritmo[0]) < 0.006 && r.ritmo[0] < r.ritmo[1] && r.ritmo[1] < r.ritmo[2], detalhe: `a mais longe anda ${f(r.anda, 3)} da câmera` },
    { nome: 'o fundo fala mais baixo que o herói', ok: r.fundo[1] < r.fundo[0] * 0.7 && r.fundo[1] < r.frente * 0.7, detalhe: `contraste de ${f(r.fundo[0], 3)} no rascunho e ${f(r.fundo[1], 3)} aqui; no herói, ${f(r.frente, 3)}` },
    { nome: 'trocar a paleta troca a hora', ok: r.horas[0] > r.horas[1] * 1.2 && r.horas[1] > r.horas[2] * 1.8, detalhe: `claridade média: ${r.horas.map((v) => f(v, 2)).join(', ')}` },
  ];
}
