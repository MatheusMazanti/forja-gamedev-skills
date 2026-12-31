// Jogo mínimo no formato que scripts/bot.mjs espera: um corredor com um buraco e uma saída, em duas fases.
// Experimente: node ../scripts/bot.mjs ./jogo.mjs
// trecho: jogo
// jogo.mjs: o estado é um objeto ou uma lista
export const novo = (semente) => ({ fase: semente % 2 ? 'ponte' : 'caverna', x: 0, vida: 3, moedas: 0, buraco: 5 + (semente % 4) });
export const acoes = (e) => ['nada', 'esquerda', 'direita', 'pular']; // a primeira é não fazer nada
export const passo = (e, intencao, dt) => { // devolve o estado novo, ou altera o que recebeu
  const x = Math.max(0, e.x + ({ esquerda: -3, direita: 6, pular: 90 }[intencao] ?? 0) * dt);
  const caiu = Math.abs(x - e.buraco) < 0.06;
  return { ...e, x: caiu ? 0 : x, vida: caiu ? e.vida - 1 : e.vida };
};
export const fim = (e) => (e.x >= 12 ? 'vitoria' : e.vida <= 0 ? 'derrota' : null);
export const conferir = (e) => (e.moedas < 0 ? 'moeda negativa' : Number.isNaN(e.x) ? 'posição NaN' : null);
export const resumo = (e) => `${e.fase} ${Math.round(e.x)} ${e.vida}`;
export const fase = (e) => e.fase; // cada fase precisa de uma vitória
export const bots = { esperto: (sorteio) => (acoes, e) => (Math.abs(e.x - e.buraco) < 0.2 ? 'pular' : 'direita') }; // recebe o estado e sabe jogar
// fim: jogo
