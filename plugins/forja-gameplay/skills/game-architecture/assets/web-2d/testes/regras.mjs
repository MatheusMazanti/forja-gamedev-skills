// Joga sem tela, com um robô, e sai com código 1 se uma regra quebrar.   Uso: node testes/regras.mjs
import assert from 'node:assert/strict';
import { MUNDO, novaPartida, passo } from '../src/jogo.js';
import { PASSO } from '../src/laco.js';

/** Vai para a estrela e foge do morcego perto. Troque pelo robô do seu jogo. */
export function robo(e) {
  const h = e.heroi, perto = e.morcegos.find((m) => Math.hypot(m.x - h.x, m.y - h.y) < 50);
  const [dx, dy] = perto ? [h.x - perto.x, h.y - perto.y] : [e.estrela.x - h.x, e.estrela.y - h.y], m = Math.hypot(dx, dy) || 1;
  return { x: dx / m, y: dy / m, acao: !!perto };
}
export function jogar(semente, limite = 300) {
  const e = novaPartida(semente);
  for (let i = 0; i < limite / PASSO && !e.fim; i++) {
    passo(e, robo(e), PASSO); e.eventos.length = 0;
    for (const c of [e.heroi, ...e.morcegos]) assert.ok(c.x > 0 && c.x < MUNDO.l && c.y > 0 && c.y < MUNDO.a, `semente ${semente}: algo saiu do mundo aos ${e.tempo.toFixed(1)} s`);
  }
  assert.ok(e.fim, `semente ${semente}: a partida não terminou em ${limite} s`);
  return e;
}

if (process.argv[1]?.endsWith('regras.mjs')) {
  const partidas = Array.from({ length: 200 }, (_, i) => jogar(i + 1)), pontos = partidas.map((e) => e.pontos).sort((a, b) => a - b);
  assert.deepEqual(jogar(7), jogar(7), 'a mesma semente terminou diferente');
  assert.ok(pontos[100] >= 3, `metade das partidas acabou com menos de 3 estrelas: ${pontos[100]}`);
  console.log(`ok: 200 partidas; estrelas: pior ${pontos[0]}, meio ${pontos[100]}, melhor ${pontos[199]}; tempo médio ${(partidas.reduce((s, e) => s + e.tempo, 0) / 200).toFixed(0)} s`);
}
