#!/usr/bin/env node
// Joga milhares de partidas sem tela, com bots, e devolve a semente de cada problema encontrado.
// Uso: node bot.mjs ./caminho/jogo.mjs [opções]   |   node bot.mjs --teste
//   --partidas 500      partidas por bot
//   --passos 7200       limite de passos por partida (a 1/60 s, são 120 s de jogo)
//   --sem-fim parado    bots que podem chegar ao limite sem terminar, separados por vírgula
//   --sem-vitoria       jogo sem vitória, como sobrevivência: não cobra que algum bot vença
//   --espera 5          segundos sem resposta até dar o jogo como preso em um laço infinito
// Sai com 0 se passou, 1 se achou problema e 2 se não conseguiu usar o módulo.
//
// O módulo do jogo exporta:
//   novo(semente) -> estado, um objeto ou uma lista
//   acoes(estado) -> lista de intenções possíveis agora; a primeira é não fazer nada
//   passo(estado, intencao, dt) -> o estado novo, ou nada se alterou o que recebeu
//   fim(estado) -> null | 'vitoria' | 'derrota'
//   conferir(estado) -> null | texto com a regra quebrada     (opcional)
//   resumo(estado) -> texto curto que identifica a situação   (opcional; serve para achar jogo travado)
//   fase(estado) -> nome da fase desta partida                (opcional; cada fase precisa de uma vitória)
//   bots = { nome: (sorteio) => (acoes, estado) => acao }     (opcional; bots que sabem jogar)
//   busca = { falta, chave, copiar, partidas }                (opcional; liga o bot "procura", que acha o caminho sozinho: veja procurar.mjs)
//
// Guarde tudo no estado como dado. Função e campo privado (#x) não aparecem na comparação das partidas repetidas.
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { botQueProcura } from './procurar.mjs';

const QUADRO_A_QUADRO = 20; // sementes por bot com o estado comparado em todos os passos; nas outras, a cada 60 passos e no fim
/** De quantos em quantos passos comparar. Estado grande é caro de ler: aí o espaço cresce para caber em 100 ms por partida, ou 10 ms depois das primeiras sementes. */
const espaco = (semente, passos, custo) => { const [menor, verba] = semente <= QUADRO_A_QUADRO ? [1, 100] : [60, 10]; return Math.max(menor, Math.ceil(passos * custo / verba)); };
const FUNCOES = ['import', 'novo', 'acoes', 'bot', 'passo', 'conferir', 'fim', 'resumo'];
const rngDe = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Três jeitos de jogar encontram defeitos diferentes. */
export const BOTS = {
  aleatorio: (r) => (l) => l[Math.floor(r() * l.length)],                                                              // faz o que ninguém pensou
  teimoso: (r) => { let a = null, n = 0; return (l) => { if (n-- <= 0 || !l.includes(a)) { a = l[Math.floor(r() * l.length)]; n = 20 + r() * 60; } return a; }; }, // segura o botão, como gente
  parado: () => (l) => l[0],                                                                                            // a primeira ação deve ser "nada"
};

/** Os bots desta rodada. `procura` só existe se o jogo exporta `busca`. vivo: avisa que a busca, que demora, não travou. */
const botsDe = (jogo, vivo) => ({ ...BOTS, ...(jogo.busca && { procura: botQueProcura(jogo, { avisar: vivo }) }), ...jogo.bots });
const sincrono = (v) => { if (typeof v?.then === 'function') throw new Error('a simulação devolveu uma Promise; novo e passo precisam ser síncronos'); return v; };
/** O estado depois do passo. A simulação pode devolver um estado novo ou alterar o que recebeu. Uma lista só é estado se o estado já era uma lista: senão, são os eventos do passo. */
const proximo = (antes, devolvido) => (sincrono(devolvido) && typeof devolvido === 'object' && Array.isArray(devolvido) === Array.isArray(antes) ? devolvido : antes);

const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
/** Resume o estado inteiro em um número: mudou qualquer valor, em qualquer profundidade, muda o número. */
export function impressao(raiz) {
  let h = 17;
  const vistos = new Map(), mistura = (n) => { h = Math.imul(h ^ n, 0x9e3779b1); h ^= h >>> 15; };
  const texto = (s) => { mistura(s.length); for (let i = 0; i < s.length; i++) mistura(s.charCodeAt(i)); };
  const ver = (v) => {
    if (typeof v === 'number') { f64[0] = v; if (v !== v) mistura(6); else { mistura(u32[0]); mistura(u32[1]); } return; }
    if (typeof v === 'string') return texto(v);
    if (typeof v === 'bigint') return texto(`${v}n`);
    if (v === null || typeof v !== 'object') return mistura([null, undefined, false, true].indexOf(v) + 2);
    if (vistos.has(v)) return mistura(vistos.get(v)); // referência repetida ou em círculo
    vistos.set(v, vistos.size);
    if (v instanceof Date) return ver(+v);
    if (v instanceof Map || v instanceof Set) { mistura(v.size); for (const x of v) ver(x); return; }
    if (Array.isArray(v) || (ArrayBuffer.isView(v) && v.length >= 0)) { mistura(v.length); for (let i = 0; i < v.length; i++) ver(v[i]); return; }
    for (const k of Object.keys(v)) { texto(k); ver(v[k]); }
    mistura(7);
  };
  ver(raiz);
  return h;
}

/** Quantos milissegundos custa ler este estado uma vez, medido por `ms`. */
function custoDe(e, ms) { const t = performance.now(); let n = 0; do { impressao(e); n++; } while (performance.now() - t < ms); return (performance.now() - t) / n; }

/** Caminho e valores do primeiro campo diferente entre dois estados. */
function ondeDifere(a, b, onde = 'estado', vistos = new Set()) {
  if (Object.is(a, b) || typeof a === 'function' || vistos.has(a)) return null;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return { onde, valores: `${a} e ${b}` };
  vistos.add(a);
  const [x, y] = [a, b].map((v) => (v instanceof Map || v instanceof Set ? [...v] : v));
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const r = ondeDifere(x[k], y[k], `${onde}.${k}`, vistos); if (r) return r; }
  return null;
}

/** Joga uma partida. `marcas` guarda a impressão do estado a cada `cada` passos, a partir do passo `desde`, e no fim. */
export function jogar(jogo, bot, semente, { passos = 7200, dt = 1 / 60, travado = 1800, cada = 60, desde = 0, avisar = () => {} } = {}) {
  let e, fase = '', i = 0, ultimo = null, igual = 0;
  const marcas = [], sair = (tipo, motivo) => { marcas.push(impressao(e)); return { tipo, motivo, passo: i, fase, marcas, estado: e }; };
  try {
    const escolher = botsDe(jogo, () => avisar(3, semente, i))[bot](rngDe(semente * 7919 + 1));
    avisar(1, semente, 0); e = sincrono(jogo.novo(semente)); fase = String(jogo.fase?.(e) ?? '');
    for (; i < passos; i++) {
      avisar(2, semente, i); const l = jogo.acoes(e); if (!l?.length) return sair('travou', 'nenhuma ação possível');
      avisar(3, semente, i); const acao = escolher(l, e);
      avisar(4, semente, i); e = proximo(e, jogo.passo(e, acao, dt));
      if (i >= desde && (i - desde) % cada === 0) marcas.push(impressao(e));
      avisar(5, semente, i); const ruim = jogo.conferir?.(e); if (ruim) return sair('regra', ruim);
      avisar(6, semente, i); const f = jogo.fim(e); if (f) return sair(f);
      avisar(7, semente, i); if (jogo.resumo) { const s = jogo.resumo(e); igual = s === ultimo ? igual + 1 : 0; ultimo = s; if (igual >= travado && bot !== 'parado') return sair('travou', `nada muda há ${(travado * dt).toFixed(0)} s: ${s}`); }
    }
  } catch (err) { return sair('erro', err?.message ?? String(err)); }
  return sair('tempo');
}

/** Joga a mesma semente outra vez. Devolve null se tudo se repetiu, ou o passo e o campo que mudaram. */
export function repetir(jogo, bot, semente, op, a) {
  const b = jogar(jogo, bot, semente, op), k = a.marcas.findIndex((m, i) => m !== b.marcas[i]), desde = op.desde ?? 0;
  if (k < 0 && a.tipo === b.tipo && a.passo === b.passo) return null;
  if (op.cada > 1) { // só se sabe entre quais marcas mudou: divide esse trecho em 20 e repete, até chegar ao passo. Ler o estado em todos os passos levaria minutos com um mapa de objetos
    const ate = desde + (k < 0 ? a.marcas.length - 1 : k) * op.cada, q = { ...op, cada: Math.ceil(op.cada / 20), desde: Math.max(0, ate - op.cada), passos: Math.min(op.passos ?? 7200, ate + 1) };
    const r = repetir(jogo, bot, semente, q, jogar(jogo, bot, semente, q));
    if (r) return r;
  }
  const passo = Math.min(a.passo, b.passo, op.cada === 1 && k >= 0 ? desde + k : Infinity), ate = { ...op, passos: passo + 1, cada: Infinity };
  return { passo, ...ondeDifere(jogar(jogo, bot, semente, ate).estado, jogar(jogo, bot, semente, ate).estado) };
}

/** Roda em outra thread: um laço infinito no jogo prende só ela, e quem espera pode encerrá-la. */
async function trabalhar({ alvo, bot, partidas, op, sinal }) {
  const avisar = (funcao, semente, passo) => { Atomics.store(sinal, 0, funcao); Atomics.store(sinal, 1, semente); Atomics.store(sinal, 2, passo); Atomics.add(sinal, 3, 1); };
  const jogo = alvo.exemplo ? exemplo(...alvo.exemplo) : await import(alvo);
  if (!bot) return parentPort.postMessage({ falta: ['novo', 'acoes', 'passo', 'fim'].filter((f) => typeof jogo[f] !== 'function'), bots: Object.keys(botsDe(jogo)) });
  if (bot === 'procura') partidas = Math.min(partidas, jogo.busca?.partidas ?? 20); // cada uma é planejada duas vezes, e o plano custa
  let custo = 0;
  try { avisar(1, 1, 0); custo = custoDe(jogo.novo(1), 10); } catch { /* o erro aparece na primeira partida, com a semente */ }
  for (let s = 1, mudaram = 0; s <= partidas; s++) {
    const o = { ...op, avisar, cada: espaco(s, op.passos ?? 7200, custo) }, a = jogar(jogo, bot, s, o);
    custo = custoDe(a.estado, 0.2); // o estado pode crescer durante a partida
    const mudou = mudaram < 20 ? repetir(jogo, bot, s, o, a) : null; // 20 casos já provam; achar o começo de cada um é lento
    if (mudou) mudaram++;
    parentPort.postMessage({ semente: s, tipo: a.tipo, motivo: a.motivo, passo: a.passo, fase: a.fase, mudou });
  }
}

/** Abre a thread, entrega cada mensagem a `ver` e devolve onde o jogo ficou preso ou quebrou, ou null. */
function emThread(dados, espera, ver) {
  return new Promise((ok) => {
    const sinal = new Int32Array(new SharedArrayBuffer(16)), w = new Worker(new URL(import.meta.url), { workerData: { ...dados, sinal } });
    let conta = -1, desde = Date.now(), falha = null;
    const onde = () => ({ funcao: FUNCOES[sinal[0]], semente: sinal[1], passo: sinal[2] });
    const vigia = setInterval(() => {
      if (Atomics.load(sinal, 3) !== conta) { conta = Atomics.load(sinal, 3); desde = Date.now(); return; }
      if (!conta && Date.now() - desde < 20000) return; // o módulo ainda está abrindo, o que demora em máquina ocupada
      if (Date.now() - desde > espera * 1000) { falha = { ...onde(), preso: conta ? espera : 20 }; w.terminate(); }
    }, 100);
    w.on('message', ver);
    w.on('error', (err) => { falha = { ...onde(), motivo: err?.message ?? String(err) }; });
    w.on('exit', () => { clearInterval(vigia); ok(falha); });
  });
}

/** alvo: endereço file:// do módulo do jogo. */
export async function rodar(alvo, { partidas = 500, semFim = ['parado'], semVitoria = false, espera = 5, andamento = false, ...op } = {}) {
  const r = { total: 0, contagem: {}, problemas: new Map(), invalido: null }, fases = new Map();
  const problema = (texto, bot, semente, passo, detalhe = '') => {
    const p = r.problemas.get(texto) ?? { vezes: 0, passo: Infinity }; p.vezes++;
    if (passo < p.passo) Object.assign(p, { bot, semente, passo, detalhe }); // guarda o caso mais curto
    r.problemas.set(texto, p);
  };
  const emTexto = (f) => (f.preso ? `preso em ${f.funcao}: não voltou em ${f.preso} s, laço infinito` : `erro: ${f.motivo}`);
  let bots = [], completo = true;
  const quebrou = await emThread({ alvo }, espera, (m) => { bots = m.bots; if (m.falta.length) r.invalido = `não exporta ${m.falta.join(', ')}`; });
  if (quebrou) r.invalido = emTexto(quebrou);
  if (r.invalido) return r;
  const relogio = andamento && setInterval(() => console.error(`... ${r.total} de ${bots.length * partidas} partidas`), 10000);
  await Promise.all(bots.map(async (bot) => {
    const c = (r.contagem[bot] = {});
    const f = await emThread({ alvo, bot, partidas, op }, espera, ({ semente, tipo, motivo, passo, fase, mudou }) => {
      r.total++; c[tipo] = (c[tipo] ?? 0) + 1; fases.set(fase, (fases.get(fase) ?? 0) + (tipo === 'vitoria' ? 1 : 0));
      if (['erro', 'regra', 'travou'].includes(tipo)) problema(`${tipo}: ${motivo}`, bot, semente, passo);
      if (tipo === 'tempo' && !semFim.includes(bot)) problema(`partida sem fim: ${passo} passos sem vitória nem derrota`, bot, semente, passo, 'beco sem saída, ou limite curto: veja --passos e --sem-fim');
      if (mudou) problema(`a mesma semente não se repete: ${(mudou.onde ?? 'o desfecho').replace(/\.\d+/g, '[n]')}`, bot, semente, mudou.passo, mudou.valores ?? '');
    });
    if (f) { completo = false; problema(emTexto(f), bot, f.semente, f.passo, 'as partidas seguintes deste bot não rodaram'); }
  }));
  clearInterval(relogio);
  if (completo && !semVitoria) for (const [fase, vitorias] of fases) if (!vitorias) problema(`nenhum bot venceu${fase ? ` a fase ${fase}` : ''}`, null, null, 0, 'fase impossível, ou falta um bot que saiba jogar: exporte em bots');
  return r;
}

export function relatar(r) {
  for (const [b, c] of Object.entries(r.contagem)) console.log(b.padEnd(10), Object.entries(c).map(([k, v]) => `${k === 'tempo' ? 'sem fim' : k} ${v}`).join('  '));
  for (const [k, p] of [...r.problemas].sort((a, b) => b[1].vezes - a[1].vezes)) console.log(`PROBLEMA ${k}\n         ${[p.bot && `${p.vezes}x; repita com bot=${p.bot} semente=${p.semente}, passo ${p.passo}`, p.detalhe].filter(Boolean).join('; ')}`);
  return r.problemas.size;
}

/** Jogo mínimo: corredor com moeda, buraco e saída, em duas fases. Os modos plantam um problema para o autoteste. */
export function exemplo(...modos) {
  const tem = (m) => modos.includes(m), parados = { aleatorio: BOTS.parado, teimoso: BOTS.parado }, sorteio = (e) => (e.sorte = (e.sorte * 16807) % 2147483647) / 2147483647;
  const mover = (e, a) => {
    e.tempo++;
    if (tem('lento')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1); // 1 ms por passo
    if (e.atolado) return;
    if (a === 'direita') e.x += 0.2;
    if (a === 'esquerda') e.x = Math.max(0, e.x - 0.1);
    if (a === 'pular') { e.x += 1.5; if (sorteio(e) < 0.3) e.moedas++; }
    if (Math.abs(e.x - e.buraco) < 0.12) { e.vida -= tem('vida') ? 5 : 1; e.x = 0; }
    if (tem('erro') && e.moedas > 2) e.inexistente.valor = 1;
    if (tem('parede')) e.x = Math.min(e.x, 4);
    if (tem('impossivel') && e.fase === 'caverna') e.x = Math.min(e.x, 10);
    if (tem('atoleiro') && e.x > 9 && e.x < 9.3) e.atolado = true;
    if (tem('laco') && e.x > 6) while (e.x > 6) e.voltas = (e.voltas ?? 0) + 1;
    if (tem('sorteDeFora')) e.inimigos[0].x = Math.random();
    if (tem('sorteTardia') && e.tempo > 100) e.brilho = Math.random();
    if (tem('sorteRara')) e.brilho = e.semente === 33 && e.tempo > 100 && e.tempo < 300 ? Math.random() : 0;
  };
  return {
    novo: (s) => ({ semente: s, fase: s % 2 ? 'ponte' : 'caverna', x: 0, vida: 3, moedas: 0, tempo: 0, buraco: 5 + (s % 4), sorte: s * 7919 + 1, inimigos: [{ x: 9 }], ...(tem('mapa') && { mapa: new Array(40000).fill(0) }) }),
    acoes: (e) => (tem('semAcao') && e.x > 3 ? [] : ['nada', 'direita', 'direita', 'esquerda', 'pular']),
    passo: tem('imutavel') ? (e, a) => { const n = { ...e, inimigos: e.inimigos.map((i) => ({ ...i })) }; mover(n, a); return Object.freeze(n); } : mover,
    fim: (e) => (e.x >= 12 ? 'vitoria' : e.vida <= 0 && !tem('vida') ? 'derrota' : null),
    conferir: (e) => (e.vida < 0 ? 'vida negativa' : null),
    resumo: (e) => (tem('parede') ? `x=${Math.round(e.x / 5)}` : `x=${e.x.toFixed(1)} vida=${e.vida} tempo=${e.tempo}`),
    fase: (e) => e.fase,
    ...(tem('busca') && { busca: { falta: (e) => (12 - e.x) / 0.2, chave: (e) => `${Math.round(e.x * 10)} ${e.vida}${tem('lento') ? e.tempo : ''}`, partidas: 4, limite: tem('lento') ? 3000 : undefined } }),
    ...(tem('fracos') && { bots: parados }),
    ...(tem('esperto') && { bots: { ...parados, esperto: () => (l, e) => (Math.abs(e.x + 0.2 - e.buraco) < 0.12 ? 'pular' : 'direita') } }),
  };
}

async function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  const com = (modos, op) => rodar({ exemplo: [modos].flat() }, { partidas: 30, passos: 1500, ...op });
  const tem = (r, t) => [...r.problemas.keys()].some((k) => k.startsWith(t));
  const bom = await com('');
  certo(!bom.problemas.size && bom.total === 90, `acusou jogo bom: ${[...bom.problemas.keys()]}`); certo(bom.contagem.aleatorio.vitoria > 0, 'ninguém venceu o jogo de exemplo');

  certo(tem(await com('vida'), 'regra: vida negativa'), 'não achou a regra quebrada');
  const imutavel = await com('imutavel');
  certo(JSON.stringify(imutavel.contagem) === JSON.stringify(bom.contagem), `simulação que devolve estado novo não avançou: ${JSON.stringify(imutavel.contagem)}`);
  certo(tem(await com(['imutavel', 'vida']), 'regra: vida negativa'), 'regra quebrada em simulação imutável passou sem aviso');

  certo(tem(await com('erro'), 'erro'), 'não achou a exceção');
  certo(tem(await com('semAcao'), 'travou'), 'não achou o beco'); certo(tem(await com('parede', { passos: 2500 }), 'travou: nada muda'), 'não achou o jogo travado');

  // Uma cena parada de 29 s ainda é jogo; com 31 s, travou. Fala do prazo de fábrica: 30 s a 60 passos por segundo.
  for (const segundos of [29, 31]) {
    const cena = { novo: () => ({ t: 0 }), acoes: () => ['nada'], passo: (e) => { e.t++; }, fim: (e) => (e.t > segundos * 60 + 60 ? 'vitoria' : null), resumo: (e) => (e.t > segundos * 60 ? `andou ${e.t}` : 'cena') };
    const p = jogar(cena, 'aleatorio', 1); certo(segundos < 30 ? p.tipo === 'vitoria' : p.motivo === 'nada muda há 30 s: cena', `uma cena parada de ${segundos} s deu ${p.tipo}: ${p.motivo ?? 'sem aviso'}`);
  }

  const atolado = await com('atoleiro');
  certo(atolado.contagem.aleatorio.vitoria > 0 && tem(atolado, 'partida sem fim'), 'partida que nunca termina passou sem aviso');
  const todos = Object.keys(BOTS), impossivel = await com('impossivel', { semFim: todos });
  certo(tem(impossivel, 'nenhum bot venceu a fase caverna') && !tem(impossivel, 'nenhum bot venceu a fase ponte'), 'fase impossível de vencer passou sem aviso');
  certo(tem(await com('fracos', { semFim: todos }), 'nenhum bot venceu'), 'vitória sem ninguém vencer');
  const esperto = await com('esperto', { semFim: todos }); certo(!esperto.problemas.size && esperto.contagem.esperto.vitoria === 30, 'o bot exportado pelo jogo não recebeu o estado');

  // O jogo de exemplo que o SKILL.md publica: todas as funções do formato, e um bot que sabe jogar.
  const publicado = await rodar(new URL('../assets/jogo.mjs', import.meta.url).href, { partidas: 40 });
  certo(!publicado.invalido && !publicado.problemas.size, `o jogo de exemplo do SKILL.md não passa no bot: ${publicado.invalido ?? [...publicado.problemas.keys()]}`);
  certo(publicado.contagem.esperto.vitoria === 40 && publicado.contagem.teimoso.derrota > 0, `o bot esperto do SKILL.md não joga melhor que os outros: ${JSON.stringify(publicado.contagem)}`);
  const modelo = await import(new URL('../assets/jogo.mjs', import.meta.url)); // e as regras de conferir() dele acusam um estado ruim
  for (const [campo, valor, motivo] of [['moedas', -1, 'moeda negativa'], ['x', NaN, 'posição NaN']]) {
    const p = jogar({ ...modelo, novo: (s) => ({ ...modelo.novo(s), [campo]: valor }) }, 'esperto', 1); certo(p.tipo === 'regra' && p.motivo === motivo, `conferir() do SKILL.md não acusou ${motivo}: ${p.tipo} ${p.motivo ?? ''}`);
  }

  // O jogo em que andar para a direita não basta: só quem procura o caminho vence. E a fase sem saída aparece com o motivo.
  const [dificil, semSaida, lento] = await Promise.all([
    rodar(new URL('../assets/plataforma.mjs', import.meta.url).href, { partidas: 40, passos: 3600, semFim: todos }),
    com(['busca', 'impossivel'], { semFim: todos }), com(['busca', 'impossivel', 'lento'], { partidas: 2, passos: 60, semFim: todos, espera: 2 })]);
  certo(!dificil.problemas.size && dificil.contagem.procura?.vitoria === 20 && !dificil.contagem.teimoso.vitoria, `o bot que procura não venceu o jogo de plataforma do SKILL.md: ${JSON.stringify(dificil.contagem)}`);
  certo(tem(semSaida, 'erro: testou tudo e não achou caminho') && semSaida.contagem.procura.vitoria === 2, `fase sem saída não apareceu com o motivo: ${[...semSaida.problemas.keys()]}`);
  certo(tem(lento, 'erro: chegou ao limite') && !tem(lento, 'preso em bot'), `a busca demorada foi dada como laço infinito: ${[...lento.problemas.keys()]}`);

  const preso = await Promise.race([com('laco', { espera: 2 }), new Promise((ok) => { setTimeout(ok, 60000, null).unref(); })]);
  certo(preso && tem(preso, 'preso em passo'), 'laço infinito dentro de passo prendeu o script');

  const solto = await com('sorteDeFora', { partidas: 5 }), achado = [...solto.problemas].find(([k]) => k.includes('estado.inimigos[n].x'));
  certo(solto.contagem.aleatorio.vitoria > 0 && achado?.[1].passo === 0, 'Math.random na posição passou sem aviso');
  const raro = await com('sorteRara', { partidas: 40, semFim: Object.keys(BOTS) }); certo([...raro.problemas.keys()].some((k) => k.includes('estado.brilho')), 'Math.random que some antes do fim da partida passou sem aviso');
  const a = { p: [{ x: 1, y: 2 }], m: new Map([['k', 1]]), v: new Float32Array(2) }, b = structuredClone(a); certo(impressao(a) === impressao(b), 'estados iguais com impressões diferentes');
  b.v[1] = 1; certo(impressao(a) !== impressao(b), 'não viu mudança em Float32Array'); b.v[1] = 0; b.p[0].x = -1; b.p[0].y = -2; certo(impressao(a) !== impressao(b), 'dois sinais trocados se anularam');

  // Um mapa de 200x200 no estado: comparar tudo a cada passo levaria mais de um minuto. Conta o tempo de processador, e não o do relógio, para não reprovar em máquina ocupada.
  const limite = (p) => { const c0 = process.cpuUsage(); return Promise.race([p, new Promise((ok) => { setInterval(() => { const c = process.cpuUsage(c0); if (c.user + c.system > 15e6) ok(null); }, 200).unref(); })]); }, pesado = await limite(com('mapa', { passos: 7200, semFim: Object.keys(BOTS) }));
  certo(pesado?.total === 90 && !pesado.problemas.size, 'estado com um mapa grande deixou a rodada lenta demais');
  const foraNoMapa = await limite(com(['mapa', 'sorteTardia'], { partidas: 5, semFim: Object.keys(BOTS) })), campo = [...foraNoMapa?.problemas ?? []].find(([k]) => k.includes('estado.brilho'));
  certo(campo?.[1].passo === 100, `Math.random em estado com mapa grande sem o passo certo: ${campo?.[1].passo}`);

  // Achar o passo exato não pode reler o estado a cada passo de um trecho longo: com um mapa de objetos, cada leitura custa milissegundos.
  let leituras = 0;
  const tardio = exemplo('sorteTardia'), contado = { ...tardio, novo: (s) => Object.defineProperty(tardio.novo(s), 'contador', { enumerable: true, get: () => leituras++ && 0 }) };
  const trecho = { passos: 7200, cada: 5000 }, onde = repetir(contado, 'parado', 1, trecho, jogar(contado, 'parado', 1, trecho));
  certo(onde?.passo === 100 && onde.onde === 'estado.brilho' && leituras < 300, `achar o passo do Math.random releu o estado vezes demais: ${leituras} leituras, passo ${onde?.passo}, ${onde?.onde}`);

  const pasta = mkdtempSync(join(tmpdir(), 'forja-bot-')), arq = join(pasta, 'jogo.mjs'); // o código de saída é o que o CI enxerga
  try {
    const sair = (texto) => { writeFileSync(arq, texto); return spawnSync(process.execPath, [process.argv[1], arq, '--partidas', '3', '--passos', '300'], { encoding: 'utf8' }).status; };
    const jogo = (saida) => `export const novo = () => ({ x: 0 }); export const acoes = () => ['nada', 'direita']; export const passo = (e, a) => ({ x: Math.min(5, e.x + (a === 'direita' ? 1 : 0)) }); export const fim = (e) => (e.x >= ${saida} ? 'vitoria' : null);`;
    certo(sair(jogo(3)) === 0, 'jogo bom não saiu com 0'); certo(sair(jogo(9)) === 1, 'jogo impossível não saiu com 1'); const lista = (passo) => `export const novo = () => [0, 0]; export const acoes = () => ['nada', 'direita']; export const passo = ${passo}; export const fim = (e) => (e[0] > 9 ? 'vitoria' : null);`;
    certo(sair(lista('(e) => { e[0]++; }')) === 0 && sair(lista('(e) => [e[0] + 1, e[1]]')) === 0, 'jogo com o estado em uma lista não avançou');
    certo(sair('export const novo = 1;') === 2, 'módulo incompleto não saiu com 2');
  } finally { rmSync(pasta, { recursive: true, force: true }); }
  console.log(`ok: ${bom.total} partidas do jogo de exemplo e 11 defeitos plantados, todos encontrados`);
}

if (!isMainThread) { if (workerData?.alvo) await trabalhar(workerData); } else if (process.argv[1]?.endsWith('bot.mjs')) {
  const args = process.argv.slice(2), valor = (k, p) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : p);
  if (args.includes('--teste')) await testar().then(() => process.exit(0), (e) => { console.error(`FALHOU: ${e.message}`); process.exit(1); });
  else if (args[0] && !args[0].startsWith('--')) {
    const r = await rodar(pathToFileURL(resolve(args[0])).href, { partidas: +valor('partidas', 500), passos: +valor('passos', 7200), semFim: valor('sem-fim', 'parado').split(','), semVitoria: args.includes('--sem-vitoria'), espera: +valor('espera', 5), andamento: true });
    if (r.invalido) { console.error(`Não deu para usar ${args[0]}: ${r.invalido}. O que o módulo exporta está no começo deste arquivo.`); process.exit(2); }
    process.exit(relatar(r) ? 1 : 0);
  } else console.log('node bot.mjs ./jogo.mjs [--partidas 500] [--passos 7200] [--sem-fim parado] [--sem-vitoria] [--espera 5] | --teste');
}
