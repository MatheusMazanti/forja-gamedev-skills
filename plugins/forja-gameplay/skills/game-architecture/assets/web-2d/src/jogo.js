// As regras do jogo de exemplo: é este arquivo que você troca. Não conhece tela, som nem relógio, e por isso roda em Node (testes/regras.mjs).
export const MUNDO = { l: 480, a: 270 };               // em unidades do mundo. Quantos pixels cada uma ocupa é assunto de tela.js
export const AJUSTES = {                               // unidades, unidades por segundo e segundos
  heroi: { raio: 10, velocidade: 130, pique: 3, dura: 0.14, recarga: 0.7 },
  morcego: { raio: 8, velocidade: 60 }, estrela: { raio: 9 }, aCada: 3,
};

function sortear(e) {                                  // a sorte mora no estado: a mesma semente repete a partida
  e.sorte = (e.sorte + 0x6d2b79f5) >>> 0;
  let t = Math.imul(e.sorte ^ (e.sorte >>> 15), e.sorte | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const longe = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** ax e ay guardam o passo anterior, para o desenho deslizar entre os dois. Quem nasce ou teleporta começa com os dois iguais. */
const corpo = (x, y) => ({ x, y, ax: x, ay: y });
function lugar(e, folga) {                             // um ponto do mundo a pelo menos "folga" do herói
  for (;;) { const c = corpo(20 + sortear(e) * (MUNDO.l - 40), 20 + sortear(e) * (MUNDO.a - 40)); if (longe(c, e.heroi) > folga) return c; }
}
function novoMorcego(e) {
  const rumo = sortear(e) * Math.PI * 2, v = AJUSTES.morcego.velocidade * (1 + e.pontos * 0.03);
  e.morcegos.push({ ...lugar(e, 120), vx: Math.cos(rumo) * v, vy: Math.sin(rumo) * v });
}

export function novaPartida(semente) {
  const e = { sorte: semente >>> 0, tempo: 0, pontos: 0, fim: false, heroi: { ...corpo(MUNDO.l / 2, MUNDO.a / 2), pique: 0, espera: 0 }, morcegos: [], estrela: null, eventos: [] };
  e.estrela = lugar(e, 60); novoMorcego(e);
  return e;
}

/** Um passo. intencao: { x, y, acao }. Só acrescenta em e.eventos: quem esvazia é quem escuta, uma vez por quadro. */
export function passo(e, intencao, dt) {
  if (e.fim) return;
  const { heroi: h, morcego: m, estrela: s, aCada } = AJUSTES, p = e.heroi, preso = (v, max, r) => Math.max(r, Math.min(max - r, v));
  e.tempo += dt; p.espera -= dt; p.pique -= dt;
  for (const c of [p, ...e.morcegos]) { c.ax = c.x; c.ay = c.y; }
  if (intencao.acao && p.espera <= 0) { p.espera = h.recarga; p.pique = h.dura; e.eventos.push({ tipo: 'pique', x: p.x, y: p.y }); }
  const v = h.velocidade * (p.pique > 0 ? h.pique : 1) * dt;
  p.x = preso(p.x + intencao.x * v, MUNDO.l, h.raio); p.y = preso(p.y + intencao.y * v, MUNDO.a, h.raio);
  for (const c of e.morcegos) {
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.x < m.raio || c.x > MUNDO.l - m.raio) { c.vx = Math.abs(c.vx) * (c.x < m.raio ? 1 : -1); }
    if (c.y < m.raio || c.y > MUNDO.a - m.raio) { c.vy = Math.abs(c.vy) * (c.y < m.raio ? 1 : -1); }
  }
  if (longe(p, e.estrela) < h.raio + s.raio) {
    e.pontos++; e.eventos.push({ tipo: 'pegou', x: e.estrela.x, y: e.estrela.y });
    e.estrela = lugar(e, 60);
    if (e.pontos % aCada === 0) novoMorcego(e);
  }
  if (e.morcegos.some((c) => longe(c, p) < h.raio + m.raio - 3)) { e.fim = true; e.eventos.push({ tipo: 'perdeu', x: p.x, y: p.y }); }
}
