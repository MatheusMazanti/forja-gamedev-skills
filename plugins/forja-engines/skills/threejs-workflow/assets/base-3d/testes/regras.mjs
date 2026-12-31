// Joga sem tela, com um robô, e sai com código 1 se uma regra quebrar.   Uso: npm run regras
import assert from 'node:assert/strict';
import { ILHA, novaPartida, passo } from '../src/sim/jogo.js';
import { PASSO } from '../src/laco.js';

/** Vai para a luz e pula a pedra que vem. Troque pelo robô do seu jogo. */
export function robo(e) {
  const h = e.heroi, dx = e.luz.x - h.x, dz = e.luz.z - h.z, m = Math.hypot(dx, dz) || 1;
  const vem = e.pedras.some((p) => { const x = p.x - h.x, z = p.z - h.z, longe = Math.hypot(x, z), perto = ((h.vx - p.vx) * x + (h.vz - p.vz) * z) / longe; return perto > 0 && (longe - 0.85) / perto < 0.2; }); // encosta em menos de 0,2 s
  return { x: dx / m, y: dz / m, acao: vem };
}
export function jogar(semente, limite = 300) {
  const e = novaPartida(semente);
  for (let i = 0; i < limite / PASSO && !e.fim; i++) {
    passo(e, robo(e), PASSO); e.eventos.length = 0;
    assert.ok(Math.hypot(e.heroi.x, e.heroi.z) < ILHA + 1e-6 && e.heroi.y >= 0 && e.pedras.length < 40, `semente ${semente}: algo saiu do lugar aos ${e.tempo.toFixed(1)} s`);
  }
  assert.ok(e.fim, `semente ${semente}: a partida não terminou em ${limite} s`);
  return e;
}

if (process.argv[1]?.endsWith('regras.mjs')) {
  const partidas = Array.from({ length: 200 }, (_, i) => jogar(i + 1)), pontos = partidas.map((e) => e.pontos).sort((a, b) => a - b);
  assert.deepEqual(jogar(7), jogar(7), 'a mesma semente terminou diferente');
  assert.ok(pontos[100] >= 3, `metade das partidas acabou com menos de 3 luzes: ${pontos[100]}`);
  console.log(`ok: 200 partidas; luzes: pior ${pontos[0]}, meio ${pontos[100]}, melhor ${pontos[199]}; tempo médio ${(partidas.reduce((s, e) => s + e.tempo, 0) / 200).toFixed(0)} s`);
}
