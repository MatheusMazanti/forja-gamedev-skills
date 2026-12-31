#!/usr/bin/env node
// Retenção, conversão e receita por jogador a partir de um arquivo de eventos, com a margem de erro de cada taxa.
// Uso: node metricas.mjs eventos.jsonl [--comissao 0.15] [--ate 2027-02-28]      node metricas.mjs --teste
//   Uma linha por evento: {"dia":"2027-01-10","pessoa":"k3f9","evento":"instalou"}
//   evento: instalou, entrou, compra, reembolso ou anuncio. Os três últimos pedem "valor", sempre na mesma moeda.
//   --comissao vale para compra e reembolso, não para anúncio. --ate é o último dia completo: dia pela metade derruba a conta.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const DIA = 864e5, EVENTOS = ['instalou', 'entrou', 'compra', 'reembolso', 'anuncio'];
const numero = (dia) => { const n = Date.parse(`${dia}T00:00:00Z`) / DIA; if (!Number.isInteger(n)) throw new Error(`dia inválido: ${dia}`); return n; };

/** Intervalo de Wilson, 95%: entre quanto e quanto a taxa de verdade pode estar, com essa quantidade de gente. */
export function margem(sim, total) {
  if (!total) return null;
  const z = 1.96, p = sim / total, d = 1 + (z * z) / total, c = p + (z * z) / (2 * total), r = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  return [Math.max(0, (c - r) / d), Math.min(1, (c + r) / d)];
}

const maximo = (lista, f) => lista.reduce((m, x) => Math.max(m, f(x)), -Infinity); // Math.max(...lista) estoura a pilha com uns 130 mil eventos

export function calcular(eventos, { comissao = 0, ate = null } = {}) {
  if (!(comissao >= 0 && comissao < 1)) throw new Error('comissão entre 0 e 1: 15% é 0.15');
  if (!eventos.length) throw new Error('nenhum evento no arquivo');
  const gente = new Map(), avisos = [], fim = ate ? numero(ate) : maximo(eventos, (e) => numero(e.dia)), ativos = new Map();
  for (const e of eventos) {
    const dia = numero(e.dia); if (!EVENTOS.includes(e.evento)) throw new Error(`evento desconhecido: ${e.evento}`);
    if (['compra', 'reembolso', 'anuncio'].includes(e.evento) && !(e.valor >= 0)) throw new Error(`${e.evento} sem valor, em ${e.dia}`);
    if (dia > fim) continue;
    const p = gente.get(e.pessoa) ?? { primeiro: Infinity, instalou: null, dias: new Set(), rendas: [], pagou: false };
    p.primeiro = Math.min(p.primeiro, dia); if (e.evento === 'instalou') p.instalou = Math.min(p.instalou ?? Infinity, dia);
    if (e.evento !== 'reembolso') { p.dias.add(dia); ativos.set(dia, (ativos.get(dia) ?? new Set()).add(e.pessoa)); } // reembolso chega com a pessoa longe do jogo
    const sinal = { compra: 1 - comissao, reembolso: comissao - 1, anuncio: 1 }[e.evento]; if (sinal) p.rendas.push([dia, e.valor * sinal]);
    if (e.evento === 'compra' && e.valor > 0) p.pagou = true;
    gente.set(e.pessoa, p);
  }
  if (!ativos.size) throw new Error(`nenhum dia com jogador até ${new Date(fim * DIA).toISOString().slice(0, 10)}`);
  const marcou = [...gente.values()].some((p) => p.instalou !== null), novas = [...gente.values()].filter((p) => !marcou || p.instalou !== null).map((p) => ({ ...p, inicio: marcou ? p.instalou : p.primeiro }));
  if (!marcou) avisos.push('sem evento "instalou": quem já jogava antes do primeiro dia entrou na conta como pessoa nova, e a retenção sai alta demais');
  const soma = (p, limite = Infinity) => p.rendas.reduce((s, [d, v]) => s + (d <= limite ? v : 0), 0), total = [...gente.values()].reduce((s, p) => s + soma(p), 0);
  const retencao = {}, porPessoa = {};
  for (const n of [1, 7, 30]) {
    const base = novas.filter((p) => p.inicio + n <= fim);      // quem instalou ontem ainda não teve a chance de voltar no 7º dia
    const voltou = base.filter((p) => p.dias.has(p.inicio + n)).length;
    retencao[`D${n}`] = { voltou, base: base.length, taxa: base.length ? voltou / base.length : null, margem: margem(voltou, base.length) };
    porPessoa[`D${n}`] = base.length ? base.reduce((s, p) => s + soma(p, p.inicio + n), 0) / base.length : null;
  }
  const pagantes = novas.filter((p) => p.pagou).length, diasAtivos = [...ativos.values()].reduce((s, d) => s + d.size, 0), maior = maximo([...gente.values()], (p) => soma(p));
  if (total > 0 && gente.size > 1 && maior / total > 0.3) avisos.push(`uma pessoa só responde por ${Math.round((100 * maior) / total)}% da receita: a média por jogador não descreve ninguém`);
  if (retencao.D1.base < 100) avisos.push(`${retencao.D1.base} pessoa(s) na conta do D1: olhe a margem, e não a taxa`);
  const dias = fim + maximo([...ativos.keys()], (dia) => -dia) + 1; // dia sem ninguém também entra na média
  return { novas: novas.length, dias, dau: diasAtivos / dias, retencao, conversao: { pagantes, base: novas.length, taxa: novas.length ? pagantes / novas.length : null, margem: margem(pagantes, novas.length) },
    receita: total, arpdau: total / diasAtivos, arppu: pagantes ? novas.filter((p) => p.pagou).reduce((s, p) => s + soma(p), 0) / pagantes : null, porPessoa, avisos };
}

const pct = (x) => `${(100 * x).toFixed(1).replace('.', ',')}%`, din = (x) => (x === null ? 'sem base ainda' : x.toFixed(3).replace('.', ',')), taxa = (t, a, b) => (t.taxa === null ? 'sem base ainda' : `${pct(t.taxa)}  (${a} de ${b}; margem ${pct(t.margem[0])} a ${pct(t.margem[1])})`);
export function relatorio(r) {
  return [`pessoas novas        ${r.novas}, em ${r.dias} dias; ${r.dau.toFixed(1).replace('.', ',')} jogando por dia`,
    ...Object.entries(r.retencao).map(([d, t]) => `retenção ${d.padEnd(12)}${taxa(t, t.voltou, t.base)}`),
    `conversão            ${taxa(r.conversao, r.conversao.pagantes, r.conversao.base)}`,
    `receita líquida      ${din(r.receita)}`, `ARPDAU               ${din(r.arpdau)}   receita líquida ÷ jogadores-dia`, `ARPPU                ${din(r.arppu)}   receita líquida ÷ quem pagou`,
    ...Object.entries(r.porPessoa).map(([d, v]) => `por pessoa até ${d.padEnd(6)}${din(v)}`), ...r.avisos.map((a) => `aviso: ${a}`)].join('\n');
}

function opcoes(args) {
  try { return parseArgs({ args, allowPositionals: true, options: { teste: { type: 'boolean' }, help: { type: 'boolean' }, comissao: { type: 'string' }, ate: { type: 'string' } } }); }
  catch (e) { throw new Error(`opção errada: ${args.join(' ')}. Veja --help (${e.message})`); }
}

function teste() {
  const erros = [], ver = (ok, msg) => { if (!ok) erros.push(msg); }, perto = (a, b) => Math.abs(a - b) < 1e-9, d = (n) => new Date(Date.parse('2027-01-01') + n * DIA).toISOString().slice(0, 10), ev = [];
  // 10 pessoas instalam no dia 0: 4 voltam no dia 1 e 2 no dia 7. Outras 10 instalam no dia 7, o último, e ainda não podiam ter voltado.
  for (let i = 0; i < 10; i++) { ev.push({ dia: d(0), pessoa: `a${i}`, evento: 'instalou' }, { dia: d(0), pessoa: `a${i}`, evento: 'entrou' }, { dia: d(7), pessoa: `b${i}`, evento: 'instalou' }); if (i < 4) ev.push({ dia: d(1), pessoa: `a${i}`, evento: 'entrou' }); if (i < 2) ev.push({ dia: d(7), pessoa: `a${i}`, evento: 'entrou' }); }
  ev.push({ dia: d(0), pessoa: 'a0', evento: 'compra', valor: 20 }, { dia: d(0), pessoa: 'a1', evento: 'compra', valor: 10 }, { dia: d(3), pessoa: 'a1', evento: 'reembolso', valor: 10 }, { dia: d(1), pessoa: 'a2', evento: 'anuncio', valor: 0.4 });
  const r = calcular(ev, { comissao: 0.15 });
  ver(r.retencao.D1.voltou === 4 && r.retencao.D1.base === 10, `quem instalou no último dia não entra na conta do D1: ${r.retencao.D1.voltou} de ${r.retencao.D1.base}`);
  ver(r.retencao.D7.taxa === 0.2 && r.retencao.D30.taxa === null, 'D7 deveria ser 20%, e D30 ainda não existe');
  ver(r.dias === 8 && r.dau === 26 / 8, `dia sem ninguém também entra na média: ${r.dau}`);
  ver(perto(r.receita, 17.4), `receita líquida deveria descontar comissão e reembolso: ${r.receita}`);
  ver(perto(r.arpdau, 17.4 / 26), `ARPDAU divide por jogadores-dia: ${r.arpdau}`);           // 10 no dia 0, 4 no dia 1, 12 no dia 7; o reembolso não conta como presença
  ver(r.conversao.pagantes === 2 && r.conversao.base === 20 && perto(r.porPessoa.D1, (17 + 8.5 + 0.4) / 10), `por pessoa até D1: ${r.porPessoa.D1}`);
  const [a, b] = margem(4, 10); ver(a > 0.16 && a < 0.18 && b > 0.68 && b < 0.7, `margem de 4 em 10 vai de 17% a 69%: ${a} a ${b}`);
  ver(r.avisos.some((x) => x.includes('uma pessoa só')) && r.avisos.some((x) => x.includes('olhe a margem')), 'pouca gente e um pagante só deveriam gerar aviso');
  ver(calcular(ev, { ate: d(6) }).retencao.D7.base === 0, '--ate deveria cortar os dias seguintes');
  ver(calcular(ev.filter((e) => e.evento !== 'instalou')).avisos.some((x) => x.includes('instalou')), 'sem o evento instalou, o jogador antigo vira novo e ninguém avisa');
  for (const ruim of [{ dia: d(0), pessoa: 'x', evento: 'compra' }, { dia: '10/01/2027', pessoa: 'x', evento: 'entrou' }, { dia: d(0), pessoa: 'x', evento: 'pagou' }]) { let caiu = false; try { calcular([ruim]); } catch { caiu = true; } ver(caiu, `evento torto passou calado: ${JSON.stringify(ruim)}`); }
  const cai = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } }, muita = Array.from({ length: 200000 }, (_, i) => ({ dia: d(i % 3), pessoa: `p${i}`, evento: 'entrou' }));
  ver(!cai(() => calcular(muita)), `arquivo grande derruba o programa: ${cai(() => calcular(muita))}`);
  ver(cai(() => calcular(ev, { ate: '2026-01-01' })).includes('nenhum dia com jogador') && cai(() => calcular([{ dia: d(0), pessoa: 'x', evento: 'reembolso', valor: 1 }])).includes('nenhum dia com jogador'), 'sem nenhum dia de jogo, a conta sai com NaN');
  ver([['--desde', '2027-01-01'], ['a.jsonl', '--comissao']].every((x) => cai(() => opcoes(x)).includes('--help')), 'opção errada precisa dizer onde está a ajuda');
  ver(relatorio(r).includes('40,0%  (4 de 10; margem 16,8% a 68,7%)'), 'o relatório deveria trazer a margem ao lado da taxa');
  if (erros.length) { console.error(erros.map((e) => `FALHOU ${e}`).join('\n')); process.exit(1); }
  console.log('OK: retenção, conversão, ARPDAU e margens conferem com a conta feita à mão');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ler = (l, i) => { if (!l.trim()) return null; try { return JSON.parse(l); } catch { throw new Error(`a linha ${i + 1} não é JSON`); } };
  try {
    const { values: op, positionals: [arquivo] } = opcoes(process.argv.slice(2));
    if (op.teste) teste();
    else if (op.help || !arquivo) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); if (!op.help) process.exitCode = 2; }
    else console.log(relatorio(calcular(readFileSync(arquivo, 'utf8').split('\n').map(ler).filter(Boolean), { comissao: Number(op.comissao ?? 0), ate: op.ate ?? null })));
  } catch (e) { console.error(`erro: ${e.message}`); process.exit(1); }
}
