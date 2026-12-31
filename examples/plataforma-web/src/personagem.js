// O corpo que corre e pula, da skill character-controller (scripts/plataforma.mjs), sem mudança na conta.
// y cresce para baixo. Nada aqui sabe de tela, fase ou tecla.

export const novoPersonagem = (x = 0, y = 0) =>
  ({ x, y, vx: 0, vy: 0, noChao: false, virando: false, pulando: false, tBorda: 0, tBotao: 0 });

const rumoA = (v, alvo, max) => (v < alvo ? Math.min(v + max, alvo) : Math.max(v - max, alvo));

/** Um passo fixo. entrada: { direcao: -1 a 1, apertou, segura }. mover(p, dx, dy) desloca, resolve a batida e devolve { chao, teto }. */
export function andar(p, entrada, dt, mover, a) {
  const alvo = entrada.direcao * a.velocidade;
  if (entrada.direcao * p.vx < 0) p.virando = true;           // vale até a máxima do outro lado, e não só até o zero
  else if (!entrada.direcao || p.vx === alvo) p.virando = false;
  const tempo = !entrada.direcao ? a.ateParar : p.virando ? a.paraVirar / 2 : a.ateMaxima;
  p.vx = rumoA(p.vx, alvo, a.velocidade / tempo * dt);

  const gSobe = 2 * a.altura / a.ateTopo ** 2, gDesce = 2 * a.altura / a.queda ** 2;
  p.tBorda = p.noChao ? a.borda : p.tBorda - dt;
  p.tBotao = entrada.apertou ? a.memoria : p.tBotao - dt;
  if (p.noChao) p.pulando = false;
  if (p.tBotao > 0 && p.tBorda > 0) {
    p.vy = -gSobe * a.ateTopo;
    p.tBotao = p.tBorda = 0;                                  // sem zerar os dois, um aperto vira dois pulos
    p.pulando = true;
  }
  if (p.pulando && !entrada.segura) p.vy = Math.max(p.vy, -Math.sqrt(2 * gSobe * a.alturaMinima)); // soltou cedo: pulo curto

  const antes = p.vy;
  p.vy = Math.min(p.vy + (p.vy < 0 ? gSobe : gDesce) * dt, a.quedaMaxima);
  const bateu = mover(p, p.vx * dt, (antes + p.vy) / 2 * dt); // média das duas velocidades: a altura sai igual em qualquer taxa
  p.noChao = bateu.chao;
  if (bateu.chao || (bateu.teto && p.vy < 0)) p.vy = 0;
}

/** Impulso para cima que não veio do botão: pisar em inimigo. Sobe a altura cheia mesmo com o botão solto. */
export function quicar(p, a) {
  Object.assign(p, { vy: -2 * a.altura / a.ateTopo, noChao: false, pulando: false, tBorda: 0, tBotao: 0 });
}
