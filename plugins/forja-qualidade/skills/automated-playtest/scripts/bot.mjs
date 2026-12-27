#!/usr/bin/env node
// Joga milhares de partidas sem tela, com bots, e devolve a semente de cada problema encontrado.
// Uso: node bot.mjs ./caminho/jogo.mjs [--partidas 500] [--passos 7200]   |   node bot.mjs --teste
//
// O módulo do jogo exporta:
//   novo(semente) -> estado
//   acoes(estado) -> lista de intenções possíveis agora
//   passo(estado, intencao, dt)
//   fim(estado) -> null | 'vitoria' | 'derrota'
//   conferir(estado) -> null | texto com a regra quebrada     (opcional)
//   resumo(estado) -> texto curto que identifica a situação   (opcional; serve para achar jogo travado)
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const rngDe = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Três jeitos de jogar encontram defeitos diferentes. */
export const BOTS = {
  aleatorio: (r) => (l) => l[Math.floor(r() * l.length)],                                                              // faz o que ninguém pensou
  teimoso: (r) => { let a = null, n = 0; return (l) => { if (n-- <= 0 || !l.includes(a)) { a = l[Math.floor(r() * l.length)]; n = 20 + r() * 60; } return a; }; }, // segura o botão, como gente
  parado: () => (l) => l[0],                                                                                            // a primeira ação deve ser "nada"
};

export function jogar(jogo, bot, semente, { passos = 7200, dt = 1 / 60, travado = 1800 } = {}) {
  const escolher = BOTS[bot](rngDe(semente * 7919 + 1)); let e, i = 0, ultimo = null, igual = 0;
  try {
    e = jogo.novo(semente);
    for (; i < passos; i++) {
      const l = jogo.acoes(e); if (!l?.length) return { tipo: 'travou', motivo: 'nenhuma ação possível', passo: i };
      jogo.passo(e, escolher(l), dt);
      const ruim = jogo.conferir?.(e); if (ruim) return { tipo: 'regra', motivo: ruim, passo: i };
      const f = jogo.fim(e); if (f) return { tipo: f, passo: i };
      if (jogo.resumo) { const s = jogo.resumo(e); igual = s === ultimo ? igual + 1 : 0; ultimo = s; if (igual >= travado && bot !== 'parado') return { tipo: 'travou', motivo: `nada muda há ${(travado * dt).toFixed(0)} s: ${s}`, passo: i }; }
    }
  } catch (err) { return { tipo: 'erro', motivo: err.message, passo: i }; }
  return { tipo: 'tempo', passo: i };
}

export function rodar(jogo, { partidas = 500, ...op } = {}) {
  const r = { total: 0, contagem: {}, problemas: new Map(), naoDeterministico: [] };
  for (const bot of Object.keys(BOTS)) for (let s = 1; s <= partidas; s++) {
    const a = jogar(jogo, bot, s, op); r.total++; r.contagem[bot] ??= {}; r.contagem[bot][a.tipo] = (r.contagem[bot][a.tipo] ?? 0) + 1;
    if (['erro', 'regra', 'travou'].includes(a.tipo)) { const k = `${a.tipo}: ${a.motivo}`; const p = r.problemas.get(k) ?? { vezes: 0, bot, semente: s, passo: a.passo }; p.vezes++; if (a.passo < p.passo) Object.assign(p, { bot, semente: s, passo: a.passo }); r.problemas.set(k, p); } // guarda o caso mais curto
    if (s <= 3) { const b = jogar(jogo, bot, s, op); if (b.tipo !== a.tipo || b.passo !== a.passo) r.naoDeterministico.push(`${bot}/${s}`); }
  }
  return r;
}

export function relatar(r) {
  for (const [b, c] of Object.entries(r.contagem)) console.log(b.padEnd(10), Object.entries(c).map(([k, v]) => `${k} ${v}`).join('  '));
  for (const [k, p] of [...r.problemas].sort((a, b) => b[1].vezes - a[1].vezes)) console.log(`PROBLEMA ${k}\n         ${p.vezes}x; repita com bot=${p.bot} semente=${p.semente}, passo ${p.passo}`);
  if (r.naoDeterministico.length) console.log(`PROBLEMA a mesma semente deu resultados diferentes: ${r.naoDeterministico.join(', ')}`);
  return r.problemas.size + r.naoDeterministico.length;
}

/** Jogo mínimo: corredor com moeda, buraco e saída. 'defeito' injeta um problema para o autoteste. */
export const exemplo = (defeito) => ({
  novo: (s) => ({ x: 0, vida: 3, moedas: 0, buraco: 5 + (s % 4), r: rngDe(s) }),
  acoes: (e) => (defeito === 'semAcao' && e.x > 3 ? [] : ['nada', 'direita', 'direita', 'esquerda', 'pular']),
  passo(e, a) {
    if (a === 'direita') e.x += 0.2; if (a === 'esquerda') e.x = Math.max(0, e.x - 0.1); if (a === 'pular') { e.x += 1.5; e.moedas += e.r() < 0.3 ? 1 : 0; }
    if (Math.abs(e.x - e.buraco) < 0.12) { e.vida -= defeito === 'vida' ? 5 : 1; e.x = 0; } if (defeito === 'erro' && e.moedas > 2) e.inexistente.valor = 1; if (defeito === 'parede') e.x = Math.min(e.x, 4); if (defeito === 'relogio') e.x += (globalThis.__n = (globalThis.__n ?? 0) + 1) % 2 ? 0 : 0.01;
  },
  fim: (e) => (e.x >= 12 ? 'vitoria' : e.vida <= 0 && defeito !== 'vida' ? 'derrota' : null),
  conferir: (e) => (e.vida < 0 ? 'vida negativa' : null), resumo: (e) => (defeito === 'parede' ? `x=${Math.round(e.x / 5)}` : `x=${e.x.toFixed(1)} vida=${e.vida}`),
});
function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, tem = (d, t) => [...rodar(exemplo(d), { partidas: 40, passos: 4000 }).problemas.keys()].some((k) => k.startsWith(t));
  const bom = rodar(exemplo(), { partidas: 60 }); certo(bom.problemas.size === 0 && !bom.naoDeterministico.length, `acusou jogo bom: ${[...bom.problemas.keys()]}`); certo(bom.contagem.aleatorio.vitoria > 0, 'ninguém venceu');
  certo(tem('erro', 'erro'), 'não achou a exceção'); certo(tem('vida', 'regra: vida negativa'), 'não achou a regra quebrada'); certo(tem('semAcao', 'travou'), 'não achou o beco'); certo(tem('parede', 'travou: nada muda'), 'não achou o jogo travado');
  certo(rodar(exemplo('relogio'), { partidas: 5 }).naoDeterministico.length > 0, 'não percebeu a falta de determinismo');
  console.log(`ok: ${bom.total} partidas do jogo de exemplo e 5 defeitos plantados, todos encontrados`);
}
const args = process.argv.slice(2), num = (k, p) => (args.includes(`--${k}`) ? Number(args[args.indexOf(`--${k}`) + 1]) : p);
if (process.argv[1]?.endsWith('bot.mjs')) {
  if (args.includes('--teste')) testar();
  else if (args[0] && !args[0].startsWith('--')) process.exit(relatar(rodar(await import(pathToFileURL(resolve(args[0])).href), { partidas: num('partidas', 500), passos: num('passos', 7200) })) ? 1 : 0);
  else console.log('node bot.mjs ./jogo.mjs [--partidas 500] [--passos 7200] | --teste');
}
