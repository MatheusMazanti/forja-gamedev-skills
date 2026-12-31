// As regras, sem nada do three.js: rodam em Node, e testes/regras.mjs joga 200 partidas em segundos. TROQUE PELO SEU JOGO.
// Unidades: metros e segundos. x para a direita, y para cima, z para quem olha. A posição do herói é a do pé.
export const ILHA = 14;                                // raio de onde se anda
export const HEROI = { velocidade: 6, pulo: 6.5, folga: 0.12 }, PEDRA = { raio: 0.5, velocidade: 4.5 };
const GRAVIDADE = 18;                                  // com o pulo de 6,5 m/s, sobe 1,2 m

/** Sorteio com semente, guardado no estado: a mesma semente e a mesma entrada dão a mesma partida. */
function sortear(e) {
  let t = (e.sorte = (e.sorte + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function acender(e) { const a = sortear(e) * Math.PI * 2, r = Math.sqrt(sortear(e)) * (ILHA - 2); e.luz = { x: Math.cos(a) * r, z: Math.sin(a) * r }; }

export function novaPartida(semente) {
  const e = { sorte: semente | 0, tempo: 0, pontos: 0, fim: false, proxima: 2, pedras: [], eventos: [],
    heroi: { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, vx: 0, vy: 0, vz: 0, rumo: 0, quer: 0 } };                          // ax, ay e az: onde estava no passo anterior, para o desenho
  acender(e);
  return e;
}

/** Um passo de 1/60 s. intencao: { x, y, acao }, de entrada.js. y positivo é para baixo na tela, que aqui é z. */
export function passo(e, { x, y, acao }, dt) {
  const h = e.heroi, k = 1 - Math.exp(-14 * dt);
  e.tempo += dt; h.ax = h.x; h.ay = h.y; h.az = h.z;
  h.vx += (x * HEROI.velocidade - h.vx) * k; h.vz += (y * HEROI.velocidade - h.vz) * k;
  h.x += h.vx * dt; h.z += h.vz * dt;
  const longe = Math.hypot(h.x, h.z); if (longe > ILHA) { h.x *= ILHA / longe; h.z *= ILHA / longe; }
  if (Math.hypot(h.vx, h.vz) > 0.5) h.rumo = Math.atan2(h.vx, h.vz);
  h.quer = acao ? HEROI.folga : h.quer - dt;                                                                            // quem aperta um pouco antes de pousar também pula
  if (h.quer > 0 && h.y === 0) { h.vy = HEROI.pulo; h.quer = 0; e.eventos.push({ tipo: 'pulou', x: h.x, z: h.z }); }
  h.vy -= GRAVIDADE * dt; h.y = Math.max(0, h.y + h.vy * dt); if (h.y === 0) h.vy = 0;

  if (Math.hypot(e.luz.x - h.x, e.luz.z - h.z) < 1) { e.pontos++; e.eventos.push({ tipo: 'pegou', ...e.luz }); acender(e); }

  if ((e.proxima -= dt) <= 0) {                                                                                         // uma pedra nasce na beira e rola na direção do herói
    e.proxima = Math.max(0.7, 2.4 - 0.07 * e.pontos);
    const a = sortear(e) * Math.PI * 2, px = Math.cos(a) * (ILHA + 2), pz = Math.sin(a) * (ILHA + 2), mira = Math.atan2(h.z - pz, h.x - px) + (sortear(e) - 0.5) * 0.5, v = PEDRA.velocidade + 0.08 * e.pontos;
    e.pedras.push({ x: px, z: pz, ax: px, az: pz, vx: Math.cos(mira) * v, vz: Math.sin(mira) * v });
  }
  for (const p of e.pedras) {
    p.ax = p.x; p.az = p.z; p.x += p.vx * dt; p.z += p.vz * dt;
    if (Math.hypot(p.x - h.x, h.y, p.z - h.z) < 0.85 && !e.fim) { e.fim = true; e.eventos.push({ tipo: 'perdeu', x: h.x, z: h.z }); }
  }
  e.pedras = e.pedras.filter((p) => Math.hypot(p.x, p.z) < ILHA + 2.5);
}
