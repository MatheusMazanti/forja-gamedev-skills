#!/usr/bin/env node
// Mede se a skill certa abre. Os pedidos ficam em bancada/ativacao/pedidos.json:
//   { id, pedido, espera: "skill" | null, aceita: ["outra que também serve"], tipo: "direto" | "vizinho" | "nenhum", grupo: "ajuste" | "reserva" }
// Quem escreveu os pedidos não viu as descrições. O grupo "reserva" serve só para medir: ninguém ajusta descrição olhando para ele.
// Uso: node bancada/ativacao.mjs                      confere o conjunto (sem gastar nada; é o que o CI roda)
//   --cego <pasta>                                    escreve o que um juiz às cegas recebe: as descrições e os pedidos embaralhados, sem resposta
//   --corrigir <respostas.json>                       corrige { "p001": "skill" ou null } e mostra os acertos por grupo e por tipo
//   --exportar <pasta> [--grupo reserva] [--amostra n]  monta um plugin com todas as skills e um caso por pedido, para o claude plugin eval (custa dinheiro)
//   --ler <resultado.json> [--anotar "modelo e data"]  mostra os acertos da saída de "claude plugin eval --json" e, com --anotar, guarda em resultados.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { BANCADA, lerArgs, listarSkills } from './comum.mjs';

const { op } = lerArgs(process.argv.slice(2), ['cego', 'corrigir', 'exportar', 'grupo', 'amostra', 'ler', 'anotar']);
const skills = listarSkills().map((s) => {
  const texto = readFileSync(join(s.dir, 'SKILL.md'), 'utf8');
  return { ...s, descricao: /^description: (.*)$/m.exec(texto)[1].replace(/^"|"$/g, '') };
});
const existe = new Set(skills.map((s) => s.nome));
const pedidos = JSON.parse(readFileSync(join(BANCADA, 'ativacao', 'pedidos.json'), 'utf8'));
const certas = (p) => p.espera ? [p.espera, ...(p.aceita ?? [])] : [null];
const plano = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Embaralha sempre do mesmo jeito, para o resultado poder ser repetido. */
function embaralhar(lista) {
  const saida = [...lista]; let a = 20261230;
  for (let i = saida.length - 1; i > 0; i--) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; const j = a % (i + 1); [saida[i], saida[j]] = [saida[j], saida[i]]; }
  return saida;
}

function conferir() {
  const erros = [], vistos = new Map(), de = (nome, tipo) => pedidos.filter((p) => p.tipo === tipo && (tipo === 'vizinho' ? p.parece : p.espera) === nome);
  for (const p of pedidos) {
    const onde = `pedido ${p.id}`, chave = plano(p.pedido ?? '');
    if (!p.id || !chave) erros.push(`${onde}: sem id ou texto`);
    if (vistos.has(chave)) erros.push(`${onde}: repete o ${vistos.get(chave)}`); vistos.set(chave, p.id);
    if (!['ajuste', 'reserva'].includes(p.grupo)) erros.push(`${onde}: grupo inválido`);
    if (!['direto', 'vizinho', 'nenhum'].includes(p.tipo)) erros.push(`${onde}: tipo inválido`);
    if ((p.tipo === 'nenhum') !== (p.espera === null)) erros.push(`${onde}: tipo e resposta discordam`);
    for (const s of [...certas(p).filter(Boolean), ...(p.parece ? [p.parece] : [])]) if (!existe.has(s)) erros.push(`${onde}: cita skill inexistente: ${s}`);
    if (p.tipo === 'vizinho' && (!p.parece || certas(p).includes(p.parece))) erros.push(`${onde}: o vizinho precisa dizer com qual skill se confunde`);
    // Pedido que repete a frase entre aspas da descrição mede cópia, e não entendimento.
    for (const s of p.espera ? skills.filter((x) => x.nome === p.espera) : []) for (const [, frase] of s.descricao.matchAll(/"([^"]+)"/g)) if (plano(frase).split(' ').length >= 4 && chave.includes(plano(frase))) erros.push(`${onde}: copia "${frase}" da descrição de ${s.nome}`);
  }
  if (new Set(pedidos.map((p) => p.id)).size !== pedidos.length) erros.push('há ids repetidos');
  for (const s of skills) {
    if (de(s.nome, 'direto').length < 3) erros.push(`${s.nome}: menos de 3 pedidos diretos`);
    if (!de(s.nome, 'direto').some((p) => p.grupo === 'reserva')) erros.push(`${s.nome}: nenhum pedido direto na reserva`);
    if (!de(s.nome, 'vizinho').length) erros.push(`${s.nome}: nenhum pedido parecido que deveria abrir a vizinha`);
  }
  if (pedidos.filter((p) => p.tipo === 'nenhum').length < 30) erros.push('menos de 30 pedidos que não devem abrir nada');
  const reserva = pedidos.filter((p) => p.grupo === 'reserva').length / pedidos.length;
  if (reserva < 0.25 || reserva > 0.45) erros.push(`a reserva tem ${(reserva * 100).toFixed(0)}% dos pedidos (esperado de 25 a 45%)`);
  console.log(erros.map((e) => `ERRO  ${e}`).join('\n') || `${pedidos.length} pedidos para ${skills.length} skills, ${(reserva * 100).toFixed(0)}% na reserva: conjunto em ordem.`);
  return erros.length ? 1 : 0;
}

/** respostas: { id: "skill" | null }. Só conta os pedidos respondidos. */
function corrigir(respostas) {
  const feitos = pedidos.filter((p) => p.id in respostas), conta = {}, erros = [];
  for (const p of feitos) {
    const r = respostas[p.id]?.split(':').at(-1) ?? null, ok = certas(p).includes(r);
    for (const k of ['todos', p.grupo, p.tipo]) { conta[k] ??= [0, 0]; conta[k][1]++; if (ok) conta[k][0]++; }
    if (!ok) erros.push({ id: p.id, grupo: p.grupo, tipo: p.tipo, pedido: p.pedido, esperava: certas(p).map((x) => x ?? 'nenhuma').join(' ou '), abriu: r ?? 'nenhuma' });
  }
  for (const [k, [a, n]] of Object.entries(conta)) console.log(`${k.padEnd(8)} ${a}/${n} (${(100 * a / n).toFixed(1)}%)`);
  for (const e of erros) console.log(`  ${e.id} [${e.grupo}] esperava ${e.esperava}, abriu ${e.abriu}${e.grupo === 'reserva' ? '' : `: ${e.pedido.slice(0, 110)}`}`); // o texto da reserva não aparece, para não virar ajuste
  if (feitos.length < pedidos.length) console.log(`(${pedidos.length - feitos.length} pedidos sem resposta)`);
  return { conta, erros };
}

const cego = (i) => `p${String(i + 1).padStart(3, '0')}`; // número do pedido no embaralhamento, que é sempre o mesmo
const lerJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
if (op.cego) {
  mkdirSync(op.cego, { recursive: true });
  writeFileSync(join(op.cego, 'skills.txt'), skills.map((s) => `- ${s.plugin}:${s.nome}: ${s.descricao}`).join('\n') + '\n');
  writeFileSync(join(op.cego, 'pedidos.json'), JSON.stringify(embaralhar(pedidos).map(({ pedido }, i) => ({ id: cego(i), pedido })), null, 1)); // o id de verdade traz o nome da resposta
  console.log(`pacote às cegas em ${op.cego}`);
} else if (op.corrigir) {
  const dadas = lerJson(op.corrigir), reais = {};
  embaralhar(pedidos).forEach((p, i) => { if (cego(i) in dadas) reais[p.id] = dadas[cego(i)]; });
  corrigir(reais);
}
else if (op.exportar) {
  if (existsSync(op.exportar)) { console.error(`${op.exportar} já existe. Escolha uma pasta nova.`); process.exit(2); }
  const base = join(op.exportar, 'forja');
  mkdirSync(join(base, '.claude-plugin'), { recursive: true });
  writeFileSync(join(base, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'forja', version: '0.0.0', description: 'Todas as skills juntas, só para medir a ativação.' }));
  for (const s of skills) { // só a descrição importa aqui; o corpo curto deixa cada rodada barata
    mkdirSync(join(base, 'skills', s.nome), { recursive: true });
    writeFileSync(join(base, 'skills', s.nome, 'SKILL.md'), `---\nname: ${s.nome}\ndescription: ${s.descricao}\n---\n\nEnsaio de ativação: esta skill está certa para o pedido. Responda só "pronto" e encerre.\n`);
  }
  let alvo = embaralhar(pedidos.filter((p) => !op.grupo || p.grupo === op.grupo));
  if (op.amostra) alvo = alvo.slice(0, Number(op.amostra));
  for (const p of alvo) { // sem nenhuma instrução extra: uma frase de "ensaio" no pedido fez a mesma skill deixar de abrir
    const dir = join(base, 'evals', p.id);
    mkdirSync(join(dir, 'graders'), { recursive: true });
    writeFileSync(join(dir, 'prompt.md'), `---\nruns: 1\nmax_turns: 6\nallowed_tools: [Skill]\n---\n\n${p.pedido}\n`);
    writeFileSync(join(dir, 'graders', 'abriu.md'), p.espera
      ? `---\ntype: tool_used\ntool: Skill\ninput_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?(?:${certas(p).join('|')})"'\n---\n`
      : '---\ntype: tool_used\ntool: Skill\ninput_match: \'"skill"\\s*:\\s*"forja:\'\nmin: 0\nmax: 0\narm: both\n---\n');
  }
  console.log(`${alvo.length} casos em ${base}\nRode: claude plugin eval ${base} --ablation none --runs 1 -j 4 --trust-plugin --no-publish --max-cost-usd <teto> --model <modelo> --json <saida.json>`);
} else if (op.ler) {
  const r = lerJson(op.ler), porId = new Map(pedidos.map((p) => [p.id, p])), conta = {};
  for (const c of r.cases) {
    const p = porId.get(c.name), ok = c.aggregates.score >= 1;
    for (const k of ['todos', p.grupo, p.tipo]) { conta[k] ??= [0, 0]; conta[k][1]++; if (ok) conta[k][0]++; }
    if (!ok) console.log(`  ${c.name} [${p.grupo}] esperava ${certas(p).map((x) => x ?? 'nenhuma').join(' ou ')}`);
  }
  for (const [k, [a, n]] of Object.entries(conta)) console.log(`${k.padEnd(8)} ${a}/${n} (${(100 * a / n).toFixed(1)}%)`);
  console.log(`custo: US$ ${r.costUsd?.toFixed(2)}${r.partial ? `, parcial: ${r.partialReason}` : ''}`);
  if (op.anotar) {
    const f = join(BANCADA, 'ativacao', 'resultados.json'), antes = existsSync(f) ? lerJson(f) : [];
    writeFileSync(f, JSON.stringify([...antes, { quando: op.anotar, claude: r.claudeVersion, skills: skills.length, acertos: conta, custoUsd: +r.costUsd?.toFixed(2), erraram: r.cases.filter((c) => c.aggregates.score < 1).map((c) => c.name) }], null, 1) + '\n');
  }
} else process.exit(conferir());
