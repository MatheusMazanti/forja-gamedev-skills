#!/usr/bin/env node
// Simula um idle de geradores (custo que multiplica, renda que soma) com reinício por prestígio, e diz quando a espera vira muro
// e se vale a pena reiniciar. Para loja em que cada compra MULTIPLICA a renda, use economia.py de economy-progression.
// Uso:
//   node idle.mjs jogo.json [--minutos 180]      (sai com 1 se reiniciar nunca compensa)
//   node idle.mjs --exemplo > jogo.json
//   node idle.mjs --teste
//
// jogo.json: { "clique": 1, "geradores": { "horta": { "custo": 10, "cresce": 1.15, "rende": 0.2 } }, "marcos": { "25": 2 },
//              "prestigio": { "divide": 100000, "expoente": 0.5, "bonus": 0.1 } }
//   clique: renda por segundo de quem joga com a mão.  rende: por segundo, cada unidade.  marcos: ao ter 25, aquele gerador rende × 2.
//   prestigio: pontos = (total ganho na corrida ÷ divide) ^ expoente; cada ponto soma "bonus" ao multiplicador da próxima corrida.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const EXEMPLO = {
  clique: 1, marcos: { 25: 2, 50: 2, 100: 2 }, prestigio: { divide: 100000, expoente: 0.5, bonus: 0.1 },
  geradores: { horta: { custo: 10, cresce: 1.15, rende: 0.2 }, moinho: { custo: 120, cresce: 1.15, rende: 1.6 }, padaria: { custo: 1500, cresce: 1.15, rende: 12 }, fábrica: { custo: 20000, cresce: 1.15, rende: 90 } } };

// trecho: compra
/** Preço de n unidades de uma vez, para quem já tem algumas. Sem laço: comprar 1.000 custa o mesmo que comprar 1. */
export const custoDe = (g, tem, n = 1) => g.custo * g.cresce ** tem * (g.cresce === 1 ? n : (g.cresce ** n - 1) / (g.cresce - 1));

/** Quantas cabem no saldo: é o botão "comprar máximo". O logaritmo erra por um perto da borda, e o ajuste conserta. */
export function maximo(g, tem, saldo) {
  let n = Math.floor(g.cresce === 1 ? saldo / g.custo : Math.log(1 + (saldo * (g.cresce - 1)) / (g.custo * g.cresce ** tem)) / Math.log(g.cresce));
  for (let i = 0; i < 2 && custoDe(g, tem, n + 1) <= saldo; i++) n++; // duas voltas bastam. Sem o limite, um saldo acima de 2^53 trava o jogo: n + 1 passa a ser n
  for (let i = 0; i < 2 && n > 0 && custoDe(g, tem, n) > saldo; i++) n--;
  return n;
}
// fim: compra

// trecho: fora
/** O que rendeu com o jogo fechado. estado.visto e agora são Date.now(). Uma conta só, e não um laço de segundos. */
export function enquantoFora(estado, agora, teto = 8 * 3600) {
  const passou = Math.max(0, (agora - estado.visto) / 1000); // relógio do aparelho voltou para trás: rende zero, nunca negativo
  const conta = Math.min(passou, teto), ganho = estado.renda * conta;
  return { estado: { ...estado, saldo: estado.saldo + ganho, total: estado.total + ganho, visto: agora }, ganho, cortado: passou - conta }; // mostre os dois: o ganho e o que o teto cortou
}
// fim: fora

export const pontos = (p, total) => Math.floor((total / p.divide) ** p.expoente);
const vezes = (marcos, n) => Object.entries(marcos ?? {}).reduce((m, [quando, x]) => (n >= Number(quando) ? m * x : m), 1);
export const renda = (j, tem, mult = 1) => (j.clique + Object.entries(j.geradores).reduce((s, [k, g]) => s + g.rende * tem[k] * vezes(j.marcos, tem[k]), 0)) * mult;

/** Joga como quem presta atenção: compra o que se paga antes, contando a espera até poder comprar. Salta de compra em compra. */
export function simular(j, minutos = 180, mult = 1) {
  const tem = Object.fromEntries(Object.keys(j.geradores).map((k) => [k, 0])), compras = []; let t = 0, saldo = 0, total = 0;
  for (;;) {
    const r = renda(j, tem, mult), op = Object.entries(j.geradores).map(([k, g]) => {
      const custo = custoDe(g, tem[k]), ganha = renda(j, { ...tem, [k]: tem[k] + 1 }, mult) - r, espera = Math.max(0, custo - saldo) / r;
      return { k, custo, espera, paga: espera + custo / ganha };
    }).sort((a, b) => a.paga - b.paga)[0];
    if (t + op.espera > minutos * 60) { total += r * (minutos * 60 - t); return { compras, total, tem, renda: r }; }
    t += op.espera; saldo += r * op.espera - op.custo; total += r * op.espera; tem[op.k]++;
    compras.push({ t, k: op.k, n: tem[op.k], espera: op.espera, total, renda: renda(j, tem, mult) });
    if (compras.length > 200000) throw new Error('mais de 200 mil compras: o custo não está crescendo');
  }
}

/** Total ganho até o segundo t, e o segundo em que se chega a um total. A renda é constante entre duas compras. */
export function totalEm(s, t, inicial) { const c = s.compras.filter((x) => x.t <= t).at(-1); return c ? c.total + c.renda * (t - c.t) : inicial * t; }
export function quandoChega(s, alvo, inicial) { const c = s.compras.filter((x) => x.total <= alvo).at(-1); return c ? c.t + (alvo - c.total) / c.renda : alvo / inicial; }

export function conferir(j, minutos = 180) {
  const faltam = ['clique', 'geradores'].filter((c) => j[c] === undefined); if (faltam.length) throw new Error(`falta "${faltam.join('", "')}" no arquivo: compare com o que sai de --exemplo`);
  const s = simular(j, minutos), linhas = [], erros = [], avisos = [], min = (x) => (x / 60).toFixed(x < 600 ? 1 : 0);
  for (const k of Object.keys(j.geradores)) { const c = s.compras.find((x) => x.k === k); linhas.push(c ? `${k}: primeira aos ${min(c.t)} min, ${s.tem[k]} no fim` : `${k}: nunca é comprado em ${minutos} min`); if (!c) avisos.push(`'${k}' não aparece em ${minutos} min: barateie ou guarde para depois do reinício`); }
  linhas.push('trecho       compras  maior espera');
  const esperas = [], n = minutos / 6;
  for (let a = 0; a < 6; a++) { const c = s.compras.filter((x) => x.t >= a * n * 60 && x.t < (a + 1) * n * 60); esperas.push(Math.round(Math.max(0, ...c.map((x) => x.espera)))); linhas.push(`${`${(a * n).toFixed(0)} a ${((a + 1) * n).toFixed(0)} min`.padEnd(13)}${String(c.length).padStart(7)}${`${esperas[a]} s`.padStart(14)}`); }
  if (!s.compras.length || s.compras[0].t > 30) avisos.push(`a primeira compra só vem aos ${s.compras.length ? s.compras[0].t.toFixed(0) : '?'} s: o idle precisa dela em segundos`);
  if (j.prestigio) {
    const p = j.prestigio, momentos = Array.from({ length: Math.floor(minutos / 5) }, (_, i) => (i + 1) * 5).map((m) => ({ m, pts: pontos(p, totalEm(s, m * 60, j.clique)) }));
    const melhor = momentos.reduce((a, b) => (b.pts / b.m > a.pts / a.m ? b : a)), primeiro = momentos.find((x) => x.pts >= 1);
    if (!melhor.pts) erros.push(`em ${minutos} min não se ganha nenhum ponto de prestígio: baixe "divide"`);
    else {
      const mult = 1 + p.bonus * melhor.pts, alvo = totalEm(s, melhor.m * 60, j.clique), volta = quandoChega(simular(j, minutos, mult), alvo, j.clique * mult) / 60, parte = volta / melhor.m;
      linhas.push(`reiniciar: primeiro ponto aos ${primeiro.m} min; o melhor momento é aos ${melhor.m} min, com ${melhor.pts} pontos (renda × ${mult.toFixed(1)})`, `a corrida seguinte chega ao mesmo total em ${volta.toFixed(0)} min, ou ${(parte * 100).toFixed(0)}% do tempo`);
      if (melhor.m === momentos.at(-1).m) erros.push(`em ${minutos} min, esperar sempre rende mais pontos por minuto: não há hora de reiniciar`);
      if (parte > 0.7) avisos.push('a corrida seguinte quase não é mais rápida: reiniciar parece castigo');
      if (parte < 0.15) avisos.push('a corrida seguinte acaba num instante: a anterior perde o sentido');
    }
  }
  if (s.total > Number.MAX_SAFE_INTEGER) avisos.push('o total passou de 9 quatrilhões: o número comum já não guarda a unidade. Compare com folga e mostre em notação curta');
  return { texto: [...linhas, ...erros.map((x) => `ERRO  ${x}`), ...avisos.map((x) => `AVISO ${x}`)].join('\n'), erros, avisos, esperas, codigo: erros.length ? 1 : 0 };
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, copia = (x) => JSON.parse(JSON.stringify(x)), g = EXEMPLO.geradores.moinho;
  // As contas sem laço, contra o laço de verdade.
  for (const x of [g, { custo: 7, cresce: 1.07 }, { custo: 5, cresce: 1 }]) for (const tem of [0, 3, 40]) for (const n of [1, 10, 100]) {
    let soma = 0; for (let i = 0; i < n; i++) soma += x.custo * x.cresce ** (tem + i);
    certo(Math.abs(custoDe(x, tem, n) / soma - 1) < 1e-9, `o preço de ${n} unidades difere da soma uma a uma`);
    certo(maximo(x, tem, soma * (1 + 1e-9)) === n && maximo(x, tem, soma * (1 - 1e-6)) === n - 1, `"comprar máximo" errou na borda de ${n}`);
  }
  for (const x of [g, { custo: 7, cresce: 1.07 }]) for (let n = 1; n <= 300; n++) { const preco = custoDe(x, 3, n); certo(maximo(x, 3, preco) === n && maximo(x, 3, preco * (1 - 2e-16)) === n - 1, `"comprar máximo" errou na borda de ${n}, com o preço exato`); }
  certo(maximo(g, 0, 119) === 0 && maximo(g, 0, 120) === 1, 'comprou sem ter o dinheiro');
  for (const saldo of [1e17, 1e300]) { let lidas = 0; const caro = { cresce: 1, get custo() { if (++lidas > 100) throw new Error('"comprar máximo" travou com o saldo além da precisão do número'); return 5; } }; certo(Math.abs(maximo(caro, 0, saldo) / (saldo / 5) - 1) < 1e-9, `"comprar máximo" errou com saldo de ${saldo}`); }
  let sem = ''; try { conferir({ saldo: 812.5, tem: { horta: 31 } }); } catch (x) { sem = x.message; } certo(sem.startsWith('falta "clique", "geradores" no arquivo'), `o save no lugar da curva, e sem dizer o que falta: ${sem}`);
  // Fora do jogo: 1 h rende 1 h, o teto corta, e relógio que volta não tira dinheiro.
  const e = { saldo: 5, total: 50, renda: 2, visto: 1e12 }, h = 3600e3, fora = (ms) => enquantoFora(e, e.visto + ms);
  certo(fora(h).ganho === 7200 && fora(h).estado.saldo === 7205 && fora(h).estado.total === 7250 && fora(h).cortado === 0, 'uma hora fora não rendeu uma hora');
  certo(fora(10 * h).ganho === 57600 && fora(10 * h).cortado === 7200, 'o teto de 8 h não cortou, ou não disse quanto');
  certo(fora(-h).ganho === 0 && fora(-h).estado.visto === e.visto - h, 'relógio que voltou para trás mexeu no dinheiro ou travou o jogo');
  certo(enquantoFora(fora(h).estado, e.visto + h).ganho === 0, 'abrir duas vezes pagou a mesma hora duas vezes');
  // A simulação por saltos contra a feita a cada centésimo de segundo.
  const s = simular(EXEMPLO, 20), tem = { horta: 0, moinho: 0, padaria: 0, fábrica: 0 }; let saldo = 0, total = 0, k = 0;
  for (let t = 0; t < 1200; t += 0.01) { const r = renda(EXEMPLO, tem); saldo += r * 0.01; total += r * 0.01; while (s.compras[k] && s.compras[k].t <= t + 0.01) { const c = s.compras[k++]; saldo -= custoDe(EXEMPLO.geradores[c.k], tem[c.k]++); certo(saldo > -0.02 * r, `comprou ${c.k} aos ${t.toFixed(0)} s sem ter dinheiro: ${saldo.toFixed(1)}`); } }
  certo(Math.abs(total / s.total - 1) < 0.001, `o total por saltos difere do contado passo a passo: ${s.total.toFixed(0)} e ${total.toFixed(0)}`);
  certo(renda(EXEMPLO, { horta: 25, moinho: 0, padaria: 0, fábrica: 0 }) === 1 + 25 * 0.2 * 2 && renda(EXEMPLO, { horta: 50, moinho: 0, padaria: 0, fábrica: 0 }) === 1 + 50 * 0.2 * 4, 'o marco de 25 não dobrou, ou o de 50 não somou com ele');
  certo(pontos({ divide: 100, expoente: 0.5 }, 900) === 3 && pontos({ divide: 100, expoente: 0.5 }, 99) === 0, 'a conta dos pontos de prestígio mudou');
  // Reinício: expoente 1 não tem hora certa, expoente baixo parece castigo.
  const com = (expoente) => { const j = copia(EXEMPLO); j.prestigio.expoente = expoente; return conferir(j); }, meio = com(0.5);
  certo(!meio.erros.length && !meio.avisos.length, `acusou o exemplo: ${meio.erros} ${meio.avisos}`);
  certo(com(1).erros.some((x) => x.includes('não há hora de reiniciar')), 'prestígio que nunca compensa passou sem erro');
  certo(com(0.3).avisos.some((x) => x.includes('parece castigo')), 'reinício fraco demais passou sem aviso');
  const caro = copia(EXEMPLO); caro.geradores.fábrica.custo = 1e9; certo(conferir(caro).avisos.some((x) => x.includes("'fábrica' não aparece")), 'gerador que nunca é comprado passou sem aviso');
  const f = fileURLToPath(new URL('../references/idle.md', import.meta.url));
  if (existsSync(f)) {
    const ficha = readFileSync(f, 'utf8'), espera = `de ${meio.esperas[1]} s na segunda meia hora para ${meio.esperas[5]} s na sexta`; certo(ficha.includes(espera), `a ficha não traz a espera medida: ${espera}`);
    for (const x of [0.3, 0.5, 0.7, 1]) { const t = com(x).texto, linha = `| ${String(x).replace('.', ',')} | ${t.match(/melhor momento é aos (\d+)/)[1]} min | ${t.match(/ou (\d+)% do tempo/)[1]}% |`; certo(ficha.includes(linha), `a ficha não traz o efeito do expoente: ${linha}`); }
  }
  console.log('ok: comprar máximo, renda fora do jogo, relógio para trás, marcos, saltos iguais ao passo a passo e hora de reiniciar');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('idle.mjs')) {
  const op = argv[2], i = argv.indexOf('--minutos');
  if (op === '--teste') testar();
  else if (op === '--exemplo') console.log(JSON.stringify(EXEMPLO, null, 1));
  else if (!op || op === '--help') console.log('node idle.mjs jogo.json [--minutos 180] | --exemplo | --teste');
  else { let r; try { r = conferir(JSON.parse(readFileSync(op, 'utf8')), i > 0 ? Number(argv[i + 1]) : 180); } catch (e) { r = { texto: `ERRO  ${e.message}`, codigo: 1 }; } console.log(r.texto); process.exitCode = r.codigo; }
}
