#!/usr/bin/env node
// Prova um baralho sem jogar: chance de a mão inicial prestar, energia usada por turno, e quando a carta-chave aparece.
// Serve também para as ofertas de roguelike e survivors: a chance de uma melhoria, ou de um par que combina, aparecer na partida.
// Uso:
//   node cartas.mjs baralho.json                    tabela por turno (sai com 1 se a mão morta passa de 10%)
//   node cartas.mjs --exemplo comum|construir       imprime um baralho.json: um ponto de recurso por turno, ou energia fixa e mão que se descarta
//   node cartas.mjs --oferta 60 3 8 [--peso 3]      total de melhorias, quantas a tela mostra, quantas escolhas por partida
//   node cartas.mjs --teste
//
// baralho.json: { "mao": 7, "compra": 1, "energia": "recurso" | "turno" | 3, "descarta": false, "troca": true,
//                 "cartas": [{ "nome": "terra", "recurso": true, "copias": 17 }, { "nome": "lobo", "custo": 2, "copias": 4, "chave": true }] }
//   energia: "recurso" baixa uma carta de recurso por turno; "turno" vale 1, 2, 3...; número é fixa.  troca: refaz uma vez a mão ruim.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const COMUM = { mao: 7, compra: 1, energia: 'recurso', troca: true, cartas: [
  { nome: 'terra', recurso: true, copias: 17 }, { nome: 'custo 1', custo: 1, copias: 4 }, { nome: 'custo 2', custo: 2, copias: 7 }, { nome: 'custo 3', custo: 3, copias: 6 },
  { nome: 'custo 4', custo: 4, copias: 4 }, { nome: 'chave', custo: 5, copias: 2, chave: true }] };
export const CONSTRUIR = { mao: 5, compra: 5, energia: 3, descarta: true, cartas: [{ nome: 'golpe', custo: 1, copias: 5 }, { nome: 'defesa', custo: 1, copias: 4 }, { nome: 'investida', custo: 2, copias: 1, chave: true }] };

/** Sorteio com semente. O estado é um número só: guarde-o no save, e fechar o jogo não muda a próxima carta. */
export const sorteador = (semente) => ({ s: semente >>> 0, proximo() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } });

// trecho: embaralhar
/** Fisher-Yates: toda ordem tem a mesma chance. rng.proximo() devolve de 0 a menos de 1, com semente. */
export function embaralhar(cartas, rng) {
  const c = [...cartas];
  for (let i = c.length - 1; i > 0; i--) { const k = Math.floor(rng.proximo() * (i + 1)); [c[i], c[k]] = [c[k], c[i]]; }
  return c;
}
// fim: embaralhar

/** Chance exata de ter pelo menos "minimo" das "boas" cartas ao ver "vistas" cartas de um baralho de "total". */
export function chance(total, boas, vistas, minimo = 1) {
  const c = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
  let falha = 0;
  for (let k = 0; k < minimo; k++) falha += (c(boas, k) * c(total - boas, vistas - k)) / c(total, vistas);
  return 1 - falha;
}

/** Embaralhar com sort e resposta ao acaso, só para medir o estrago: fração das vezes em que a carta de cima continua em cima. */
export function topoFica(n, vezes, comSort) {
  const rng = sorteador(3), base = Array.from({ length: n }, (_, i) => i); let fica = 0;
  for (let v = 0; v < vezes; v++) fica += (comSort ? [...base].sort(() => rng.proximo() - 0.5) : embaralhar(base, rng))[0] === 0;
  return fica / vezes;
}

/** Gasta o máximo de energia possível com a mão. Devolve os índices jogados. */
function jogada(mao, energia) {
  let melhor = [0, []];
  const busca = (i, resta, usados) => { if (energia - resta > melhor[0]) melhor = [energia - resta, usados]; if (i === mao.length || !resta || melhor[0] === energia) return; if (!mao[i].recurso && mao[i].custo <= resta && mao[i].custo > 0) busca(i + 1, resta - mao[i].custo, [...usados, i]); busca(i + 1, resta, usados); };
  busca(0, energia, []);
  return melhor[1];
}

export function simular(b, { partidas = 20000, turnos = 6, semente = 1 } = {}) {
  const rng = sorteador(semente), todas = b.cartas.flatMap((c) => Array.from({ length: c.copias }, () => c));
  const t = Array.from({ length: turnos }, () => ({ joga: 0, usada: 0, havia: 0, viu: 0 })); let morta = 0, trocou = 0;
  const ruim = (mao) => { const r = mao.filter((c) => c.recurso).length; return b.energia === 'recurso' ? r < 2 || r > mao.length - 2 : !mao.some((c) => c.custo <= (b.energia === 'turno' ? 2 : b.energia)); };
  for (let p = 0; p < partidas; p++) {
    let monte = embaralhar(todas, rng), mao = monte.splice(0, b.mao), descarte = [], recursos = 0, viu = false;
    if (b.troca && ruim(mao)) { trocou++; monte = embaralhar(todas, rng); mao = monte.splice(0, b.mao); }
    morta += ruim(mao);
    for (let k = 0; k < turnos; k++) {
      if (k > 0) for (let n = 0; n < b.compra; n++) { if (!monte.length) { monte = embaralhar(descarte, rng); descarte = []; } if (monte.length) mao.push(monte.shift()); }
      viu ||= mao.some((c) => c.chave);
      const r = mao.findIndex((c) => c.recurso); if (r >= 0) { recursos++; mao.splice(r, 1); }
      const energia = b.energia === 'recurso' ? recursos : b.energia === 'turno' ? k + 1 : b.energia, usa = jogada(mao, energia);
      t[k].joga += usa.length > 0; t[k].usada += usa.reduce((s, i) => s + mao[i].custo, 0); t[k].havia += b.energia === 'recurso' ? k + 1 : energia; t[k].viu += viu;
      descarte.push(...usa.map((i) => mao[i])); mao = mao.filter((_, i) => !usa.includes(i)); if (b.descarta) { descarte.push(...mao); mao = []; }
    }
  }
  return { total: todas.length, morta: morta / partidas, trocou: trocou / partidas, turnos: t.map((x) => ({ joga: x.joga / partidas, usada: x.usada / x.havia, viu: x.viu / partidas })) };
}

/** Chance de uma melhoria, e de um par, aparecer entre as ofertas da partida. peso: quantas vezes mais as do par são sorteadas. */
export function ofertas(total, mostra, vezes, peso = 1, partidas = 20000) {
  if (![total, mostra, vezes].every((x) => Number.isInteger(x) && x > 0) || mostra > total || !(peso > 0)) throw new Error('diga três números inteiros: melhorias no jogo, quantas a tela mostra e quantas escolhas por partida, como em --oferta 60 3 8');
  const rng = sorteador(9); let uma = 0, par = 0;
  for (let p = 0; p < partidas; p++) {
    let a = false, b = false;
    for (let v = 0; v < vezes; v++) {
      const fora = new Set(); let soma = total - 2 + 2 * peso;
      for (let m = 0; m < mostra; m++) { let x = rng.proximo() * soma, i = -1; while (x >= 0 && i < total - 1) { i++; if (!fora.has(i)) x -= i < 2 ? peso : 1; } fora.add(i); soma -= i < 2 ? peso : 1; }
      a ||= fora.has(0); b ||= fora.has(1);
    }
    uma += a; par += a && b;
  }
  return { uma: uma / partidas, par: par / partidas };
}

const pct = (x) => `${(x * 100).toFixed(0)}%`;
export function conferir(b) {
  const faltam = ['mao', 'compra', 'energia', 'cartas'].filter((c) => b[c] === undefined); if (faltam.length) throw new Error(`falta "${faltam.join('", "')}" no arquivo: compare com o que sai de --exemplo`);
  const r = simular(b), linhas = [`${r.total} cartas; mão inicial morta: ${pct(r.morta)}${b.troca ? `, já com uma troca (usada em ${pct(r.trocou)} das partidas)` : ''}`, 'turno  joga algo  energia usada  viu a chave'], erros = [], avisos = [];
  r.turnos.forEach((t, i) => linhas.push(`${String(i + 1).padStart(5)}${pct(t.joga).padStart(11)}${pct(t.usada).padStart(15)}${pct(t.viu).padStart(13)}`));
  if (r.morta > 0.1) erros.push(`${pct(r.morta)} das mãos iniciais não deixam jogar: mexa na quantidade de recurso ou nos custos baixos`);
  const parado = r.turnos.findIndex((t, i) => i > 0 && t.joga < 0.8); if (parado > 0) avisos.push(`no turno ${parado + 1}, ${pct(1 - r.turnos[parado].joga)} das partidas passam a vez sem jogar`);
  const sobra = r.turnos.findIndex((t, i) => i > 1 && t.usada < 0.6); if (sobra > 0) avisos.push(`no turno ${sobra + 1}, só ${pct(r.turnos[sobra].usada)} da energia tem uso: a mão acabou, ou faltam cartas caras`);
  if (r.turnos.every((t) => t.usada > 0.99) && b.energia !== 'recurso') avisos.push('a mão gasta toda a energia em todo turno: confira se a escolha é de qual carta, e não só jogar tudo');
  return { texto: [...linhas, ...erros.map((x) => `ERRO  ${x}`), ...avisos.map((x) => `AVISO ${x}`)].join('\n'), erros, avisos, codigo: erros.length ? 1 : 0 };
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, perto = (a, b, f, m) => certo(Math.abs(a - b) <= f, `${m}: ${a}, e o esperado é ${b}`);
  // Embaralhar: não perde carta, não mexe na lista original, e cada carta cai em cada posição com a mesma frequência.
  const base = [0, 1, 2, 3, 4], rng = sorteador(1), conta = base.map(() => base.map(() => 0));
  for (let v = 0; v < 50000; v++) embaralhar(base, rng).forEach((c, i) => conta[c][i]++);
  certo(base.join() === '0,1,2,3,4' && [...embaralhar(base, rng)].sort().join() === '0,1,2,3,4', 'embaralhar perdeu carta ou mexeu no baralho original');
  for (const l of conta) for (const n of l) perto(n / 50000, 0.2, 0.01, 'uma carta cai mais em uma posição do que em outra');
  const a = sorteador(5); a.proximo(); const b = sorteador(a.s); certo(a.proximo() === b.proximo(), 'o sorteio salvo não continua de onde parou');
  // Chance exata, conferida com contas feitas à mão: 2 de 4 cartas, tirar 2, vir pelo menos uma = 1 − (2/4 × 1/3).
  perto(chance(4, 2, 2), 5 / 6, 1e-12, 'chance de pelo menos uma'); perto(chance(4, 2, 2, 2), 1 / 6, 1e-12, 'chance de vir as duas'); perto(chance(40, 0, 7), 0, 1e-12, 'carta que não existe'); perto(chance(10, 10, 3, 3), 1, 1e-12, 'baralho todo bom');
  // A simulação contra a conta exata, sem troca de mão.
  const s = simular({ ...COMUM, troca: false }); s.turnos.forEach((t, i) => perto(t.viu, chance(40, 2, 7 + i), 0.012, `chance de ver a chave no turno ${i + 1}`));
  perto(s.morta, 1 - chance(40, 17, 7, 2) + chance(40, 17, 7, 6), 0.01, 'mãos com recurso de menos ou de mais'); certo(simular(COMUM).morta < s.morta / 3, 'a troca de mão não ajudou');
  certo(simular(COMUM).turnos[0].joga < 0.6 && Math.abs(s.turnos[0].joga - (() => { let p = 0; for (let k = 1; k <= 6; k++) p += (chance(40, 17, 7, k) - chance(40, 17, 7, k + 1)) * chance(23, 4, 7 - k); return p; })()) < 0.012, 'a chance de jogar no turno 1 não é a de ter um recurso e uma carta de custo 1');
  const c = simular(CONSTRUIR); perto(c.turnos[0].viu, 0.5, 0.012, 'metade do baralho na mão'); certo(c.turnos[1].viu === 1, 'baralho de 10 com mão de 5 passa inteiro em 2 turnos');
  certo(simular({ mao: 1, compra: 1, energia: 'turno', cartas: [{ nome: 'x', custo: 2, copias: 9 }] }).turnos.map((t) => t.joga).slice(0, 3).join() === '0,1,1', 'carta de custo 2 não esperou o turno 2');
  const mana = simular({ mao: 3, compra: 0, energia: 5, cartas: [{ nome: 'a', custo: 4, copias: 1 }, { nome: 'b', custo: 3, copias: 1 }, { nome: 'c', custo: 2, copias: 1 }] }, { turnos: 1 }); certo(mana.turnos[0].usada === 1, 'não achou a combinação 3 + 2 que gasta toda a energia');
  // Ofertas contra a conta exata: 1 − (1 − mostra/total)^vezes. O par usa inclusão e exclusão.
  for (const [n, m, v] of [[12, 3, 8], [60, 3, 8]]) { const r = ofertas(n, m, v), nada = (1 - m / n) ** v, sem2 = (((n - m) * (n - m - 1)) / (n * (n - 1))) ** v; perto(r.uma, 1 - nada, 0.012, `chance de uma melhoria em ${n}`); perto(r.par, 1 - 2 * nada + sem2, 0.012, `chance do par em ${n}`); }
  certo(ofertas(60, 3, 8, 3).par > 3 * ofertas(60, 3, 8).par, 'o peso não aumentou a chance do par');
  const seca = { ...COMUM, troca: false, cartas: COMUM.cartas.map((x) => (x.recurso ? { ...x, copias: 8 } : x)) }; certo(conferir(COMUM).codigo === 0 && conferir(seca).codigo === 1, 'baralho sem recurso bastante passou sem erro');
  const erro = (f) => { try { f(); } catch (x) { return x.message; } return ''; };
  certo(erro(() => conferir({ id: 'golpe', custo: 1 })).startsWith('falta "mao", "compra", "energia", "cartas" no arquivo'), 'uma carta no lugar do baralho, e sem dizer o que falta');
  certo([[60], [60, 3], [3, 8, 60], [60, NaN, 8]].every((x) => erro(() => ofertas(...x)).includes('três números')), 'oferta com número faltando respondeu mesmo assim');
  // Os números das fichas saem daqui.
  const ficha = (nome) => { const f = fileURLToPath(new URL(`../references/${nome}.md`, import.meta.url)); return existsSync(f) ? readFileSync(f, 'utf8') : ''; }, cartas = ficha('cartas'), rogue = ficha('roguelike'), num = (x) => `${(x * 100).toFixed(1).replace('.', ',')}%`;
  if (cartas) {
    certo(cartas.includes(conferir(COMUM).texto), `a ficha não traz a saída do exemplo:\n${conferir(COMUM).texto}`);
    const dito = `${num(topoFica(40, 50000, true))} das vezes, contra ${num(topoFica(40, 50000, false))}`; certo(cartas.includes(dito), `a ficha não traz o vício do sort: ${dito}`);
    for (const [n, v] of [[30, 6], [40, 10], [60, 10]]) { const linha = `| ${n} cartas, ${v} vistas | ${[1, 2, 3, 4].map((k) => pct(chance(n, k, v))).join(' | ')} |`; certo(cartas.includes(linha), `a ficha não traz a chance por cópias: ${linha}`); }
  }
  if (rogue) for (const [n, p] of [[12, 1], [30, 1], [60, 1], [60, 3]]) { const r = ofertas(n, 3, 8, p), linha = `| ${n}${p > 1 ? `, com peso ${p} para o que combina` : ''} | ${pct(r.uma)} | ${pct(r.par)} |`; certo(rogue.includes(linha), `a ficha não traz a chance das ofertas: ${linha}`); }
  console.log('ok: embaralhar sem vício, chance exata igual à simulada, energia por turno, troca de mão e ofertas');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('cartas.mjs')) {
  const [op, ...resto] = argv.slice(2), i = argv.indexOf('--peso');
  if (op === '--teste') testar();
  else if (op === '--exemplo') console.log(JSON.stringify(resto[0] === 'construir' ? CONSTRUIR : COMUM, null, 1));
  else if (op === '--oferta') try { const r = ofertas(...resto.slice(0, 3).map(Number), i > 0 ? Number(argv[i + 1]) : 1); console.log(`uma melhoria específica aparece em ${pct(r.uma)} das partidas; as duas de um par, em ${pct(r.par)}`); } catch (e) { console.log(`ERRO  ${e.message}`); process.exitCode = 2; }
  else if (!op || op === '--help') console.log('node cartas.mjs baralho.json | --oferta 60 3 8 [--peso 3] | --exemplo comum | --exemplo construir | --teste');
  else { let r; try { r = conferir(JSON.parse(readFileSync(op, 'utf8'))); } catch (e) { r = { texto: `ERRO  ${e.message}`, codigo: 1 }; } console.log(r.texto); process.exitCode = r.codigo; }
}
