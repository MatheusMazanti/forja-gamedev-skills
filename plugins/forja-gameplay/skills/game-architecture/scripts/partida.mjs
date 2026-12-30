#!/usr/bin/env node
// Jogo mínimo com as partes separadas (dados, simulação, entrada, visual) e uma partida automática que reprova de verdade.
// Um jogador em um corredor, inimigos vindo dos dois lados. Copie a forma, não o jogo.
// Uso: node partida.mjs --partidas 1000 [--semente 1] [--limite 60]     joga sem tela; sai com código 1 se uma partida falhar
//      node partida.mjs --teste
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

// ---------- dados: números de design, sem lógica ----------
export const DADOS = {
  jogador: { vida: 5, velocidade: 4, alcance: 1.2, recarga: 0.35 },
  inimigos: { lento: { vida: 2, velocidade: 1.5, recarga: 1 }, rapido: { vida: 1, velocidade: 3, recarga: 0.7 } },
  total: 14, intervalo: 0.9, borda: 8, toque: 0.6,
};

// ---------- sim: as regras. Não importa engine, não lê teclado nem relógio ----------
export const novoEstado = ({ semente = 1 } = {}) => ({
  sorte: semente >>> 0, tempo: 0, faltam: DADOS.total, proximo: 0, abatidos: 0, fim: null,
  jogador: { x: 0, vida: DADOS.jogador.vida, espera: 0 }, inimigos: [], eventos: [],
});
const emitir = (e, tipo, dados) => e.eventos.push({ tipo, ...dados });
function sortear(e) { // a sorte mora no estado: salvar e repetir a partida continua possível
  e.sorte = (e.sorte + 0x6d2b79f5) >>> 0;
  let t = Math.imul(e.sorte ^ (e.sorte >>> 15), e.sorte | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function nascer(e, _, dt) {
  e.proximo -= dt;
  if (e.faltam === 0 || e.proximo > 0) return;
  const tipos = Object.keys(DADOS.inimigos), tipo = tipos[Math.floor(sortear(e) * tipos.length)];
  e.inimigos.push({ tipo, x: sortear(e) < 0.5 ? -DADOS.borda : DADOS.borda, vida: DADOS.inimigos[tipo].vida, espera: 0 });
  e.faltam--; e.proximo = DADOS.intervalo * (0.5 + sortear(e));
}
function mover(e, intencao, dt) {
  const j = e.jogador, limitar = (v, m) => Math.max(-m, Math.min(m, v));
  j.x = limitar(j.x + limitar(intencao.andar, 1) * DADOS.jogador.velocidade * dt, DADOS.borda);
  for (const i of e.inimigos) if (Math.abs(j.x - i.x) > DADOS.toque) i.x += Math.sign(j.x - i.x) * DADOS.inimigos[i.tipo].velocidade * dt;
}
function golpear(e, intencao, dt) {
  const j = e.jogador; j.espera -= dt;
  if (!intencao.atacar || j.espera > 0) return;
  j.espera = DADOS.jogador.recarga; emitir(e, 'golpe', { x: j.x });
  const alvo = e.inimigos.find((i) => Math.abs(i.x - j.x) <= DADOS.jogador.alcance);
  if (alvo) { alvo.vida--; emitir(e, 'dano', { alvo: alvo.tipo, x: alvo.x }); }
}
function morder(e, _, dt) {
  for (const i of e.inimigos) {
    i.espera -= dt;
    if (i.vida <= 0 || i.espera > 0 || Math.abs(i.x - e.jogador.x) > DADOS.toque) continue;
    i.espera = DADOS.inimigos[i.tipo].recarga; e.jogador.vida--; emitir(e, 'dano', { alvo: 'jogador', x: e.jogador.x });
  }
}
function remover(e) {
  for (const i of e.inimigos) if (i.vida <= 0) { e.abatidos++; emitir(e, 'morte', { alvo: i.tipo, x: i.x }); }
  e.inimigos = e.inimigos.filter((i) => i.vida > 0);
}
function conferirFim(e) {
  if (e.jogador.vida <= 0) e.fim = 'derrota'; else if (e.abatidos === DADOS.total) e.fim = 'vitoria';
  if (e.fim) emitir(e, 'fim', { resultado: e.fim });
}
// trecho: passo
/** Um passo da simulação. Só acrescenta eventos: quem esvazia a fila é quem escuta. */
export function passo(e, intencao, dt) {
  if (e.fim) return e;
  e.tempo += dt;
  for (const sistema of [nascer, mover, golpear, morder, remover, conferirFim]) sistema(e, intencao, dt);
  return e;
}
// fim: passo

// ---------- entrada: vira intenção. Um bot e um teclado devolvem o mesmo formato ----------
export function bot(e) {
  const j = e.jogador, perto = [...e.inimigos].sort((a, b) => Math.abs(a.x - j.x) - Math.abs(b.x - j.x))[0];
  if (!perto) return { andar: 0, atacar: false };
  return { andar: Math.abs(perto.x - j.x) < 1 ? -Math.sign(perto.x - j.x) : 0, atacar: Math.abs(perto.x - j.x) <= DADOS.jogador.alcance };
}

// ---------- visual: lê o estado e reage aos eventos, sem alterar nada ----------
export function visualDeTexto() {
  const sons = [];
  return { sons, quadro(e, eventos) {
    for (const ev of eventos) sons.push(ev.tipo); // aqui um jogo toca som e solta partícula
    const casas = Array(DADOS.borda * 2 + 1).fill('.'), em = (x) => Math.round(x) + DADOS.borda;
    for (const i of e.inimigos) casas[em(i.x)] = 'i';
    casas[em(e.jogador.x)] = '@'; return casas.join('');
  } };
}

// ---------- ligação ----------
/** Devolve a função que o jogo chama uma vez por quadro, com o tempo real em segundos. */
// trecho: laco
export function criarLaco({ estado, entrada, visual, dt = 1 / 60 }) {
  let acumulado = 0;
  return (decorrido) => {
    acumulado += Math.min(decorrido, 0.25);
    for (; acumulado >= dt - 1e-9; acumulado -= dt) passo(estado, entrada(estado), dt); // nenhum, um ou vários passos
    visual.quadro(estado, estado.eventos.splice(0)); // esvazia a fila uma vez, depois de todos os passos do quadro
  };
}
// fim: laco
/** Uma partida inteira sem tela. Sem visual, é ela que esvazia a fila. */
// trecho: jogar
export function jogar({ semente, limite = 60 }) {
  const e = novoEstado({ semente }), eventos = [];
  for (let i = 0; i < limite * 60 && !e.fim; i++) {
    passo(e, bot(e), 1 / 60);
    eventos.push(...e.eventos.splice(0));
    assert.ok(e.jogador.vida <= DADOS.jogador.vida && Math.abs(e.jogador.x) <= DADOS.borda, `semente ${semente}: regra quebrada em ${e.tempo.toFixed(2)} s`);
  }
  assert.ok(e.fim, `semente ${semente}: a partida não terminou em ${limite} s de jogo`);
  return { estado: e, eventos };
}
// fim: jogar

function testar() {
  const igual = (a, b, m) => assert.ok(isDeepStrictEqual(a, b), m); // a mensagem curta, sem o estado inteiro impresso
  const sozinha = jogar({ semente: 7 }), emitidos = sozinha.eventos.map((ev) => ev.tipo).join(' ');
  igual(jogar({ semente: 7 }).estado, sozinha.estado, 'a mesma semente terminou em outro estado');
  assert.ok(!isDeepStrictEqual(jogar({ semente: 8 }).estado, sozinha.estado), 'a semente não muda nada');
  // O mesmo jogo com tela: a 20 FPS há 3 passos por quadro; a 144, a maioria dos quadros não tem passo.
  for (const fps of [20, 60, 144]) {
    const estado = novoEstado({ semente: 7 }), visual = visualDeTexto(), quadro = criarLaco({ estado, entrada: bot, visual });
    for (let i = 0; i < fps * 60; i++) quadro(1 / fps);
    assert.ok(visual.sons.join(' ') === emitidos, `evento perdido ou repetido a ${fps} FPS: ${visual.sons.length} ouvidos, ${sozinha.eventos.length} emitidos`);
    igual(estado, sozinha.estado, `a ${fps} FPS a partida terminou em outro estado`);
  }
  assert.equal(sozinha.eventos.length, 59, 'as regras mudaram: conte de novo os eventos da partida 7 e corrija o SKILL.md');
  // O erro comum, limpar a fila no começo do passo: quantos eventos o visual ouve até o fim da partida.
  for (const [fps, ouvidos] of [[20, 15], [60, 59], [144, 137]]) {
    const e = novoEstado({ semente: 7 }); let acumulado = 0, n = 0;
    while (!e.fim) { for (acumulado += 1 / fps; acumulado >= 1 / 60 - 1e-9; acumulado -= 1 / 60) { e.eventos.length = 0; passo(e, bot(e), 1 / 60); } n += e.eventos.length; }
    assert.equal(n, ouvidos, `limpando a fila no passo, a ${fps} FPS, eventos ouvidos`);
  }
  // Uma travada de 10 s vira no máximo 0,25 s de jogo. E a 60 FPS cada quadro dá um passo só, mesmo com o relógio em milissegundos quebrados.
  const parado = novoEstado({ semente: 7 }), quadro = criarLaco({ estado: parado, entrada: bot, visual: visualDeTexto() });
  quadro(10); assert.ok(Math.abs(parado.tempo - 0.25) < 1e-9, `uma travada de 10 s virou ${parado.tempo.toFixed(2)} s de jogo em um quadro`);
  for (let i = 1; i <= 300; i++) { const antes = parado.tempo; quadro(((i + 1) * 1000 / 60 - i * 1000 / 60) / 1000); assert.ok(Math.abs(parado.tempo - antes - 1 / 60) < 1e-9, 'a 60 FPS um quadro ficou sem passo ou deu dois'); }
  // Acrescentar um inimigo mexe só nos dados.
  DADOS.inimigos.blindado = { vida: 3, velocidade: 1, recarga: 1.5 };
  try { assert.ok(jogar({ semente: 7 }).eventos.some((ev) => ev.alvo === 'blindado'), 'o inimigo acrescentado só nos dados não apareceu no jogo'); } finally { delete DADOS.inimigos.blindado; }
  // Estado é dado simples: passa por JSON no meio da partida e continua igual.
  let a = novoEstado({ semente: 3 }); for (let i = 0; i < 400; i++) passo(a, bot(a), 1 / 60);
  const b = JSON.parse(JSON.stringify(a)); for (let i = 0; i < 1200; i++) { passo(a, bot(a), 1 / 60); passo(b, bot(b), 1 / 60); }
  igual(b, a, 'o estado salvo em JSON não continua a mesma partida');
  // O comando precisa reprovar quando a partida falha: em 2 s de jogo, nenhuma termina.
  const eu = fileURLToPath(import.meta.url), rodar = (...x) => spawnSync(process.execPath, [eu, '--partidas', '5', ...x], { encoding: 'utf8' });
  assert.equal(rodar().status, 0, 'cinco partidas normais deveriam passar');
  assert.notEqual(rodar('--limite', 'x').status, 0, 'número inválido deveria reprovar');
  assert.notEqual(rodar('--limite', '2').status, 0, 'partida que falhou saiu com código 0: o CI continuaria verde');
  // O exemplo do SKILL.md precisa ser este código, e não um parecido.
  const md = new URL('../SKILL.md', import.meta.url), fonte = readFileSync(eu, 'utf8');
  if (existsSync(md)) for (const [, bloco] of readFileSync(md, 'utf8').matchAll(/```js[^\n]*\n(.*?)```/gs)) assert.ok(fonte.includes(bloco), `o exemplo do SKILL.md não é código que roda aqui:\n${bloco}`);
  console.log(`ok: ${sozinha.eventos.length} eventos, cada um ouvido uma vez a 20, 60 e 144 FPS`);
}

function principal(args) {
  const num = (k, padrao) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : padrao);
  if (args.includes('--teste')) return testar();
  if (!args.includes('--partidas')) return console.log('node partida.mjs --partidas 1000 [--semente 1] [--limite 60]  |  --teste');
  const n = num('--partidas', 100), primeira = num('--semente', 1), limite = num('--limite', 60), t0 = performance.now(), fins = {};
  assert.ok(n >= 1 && limite > 0 && Number.isInteger(primeira), '--partidas, --semente e --limite pedem um número'); // jogar zero partidas não pode dar verde
  let segundos = 0;
  for (let s = primeira; s < primeira + n; s++) { const { estado } = jogar({ semente: s, limite }); segundos += estado.tempo; fins[estado.fim] = (fins[estado.fim] ?? 0) + 1; }
  const t = (performance.now() - t0) / 1000;
  console.log(`${n} partidas em ${t.toFixed(2)} s: ${Math.round(n / t)} por segundo, ${(segundos / n).toFixed(0)} s de jogo cada`, fins);
}
if (process.argv[1]?.endsWith('partida.mjs')) {
  try { principal(process.argv.slice(2)); } catch (erro) { console.error(`FALHOU: ${erro.message}`); process.exit(1); } // só a mensagem, que traz a semente, e o código que o CI entende
}
