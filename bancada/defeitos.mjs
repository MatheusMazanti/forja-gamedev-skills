#!/usr/bin/env node
// Confere o registro dos defeitos da avaliação de 27/12/2026 (bancada/defeitos/*.json).
// Cada defeito está corrigido, com teste, ou traz o motivo de não ter sido.
// Uso: node bancada/defeitos.mjs [D01 ...] [--plugin forja-2d]
//   (sem opção)        confere os campos, se os testes existem e as regras de texto
//   --contra <ref>     prova pelo git que cada teste é novo e que cada regra de texto reprovava em <ref>
//   --desfazer         recoloca cada defeito em uma cópia do repositório e exige que o teste reprove pelo motivo certo
//   --gravar           escreve docs/DEFEITOS.md      --conferir  falha se ele estiver desatualizado
import { readFileSync, writeFileSync, readdirSync, existsSync, cpSync, symlinkSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { availableParallelism } from 'node:os';
import { spawnSync } from 'node:child_process';
import { RAIZ, BANCADA, listarSkills, lerArgs, emParalelo, rodar, reprovouPeloCaso, pastaTemporaria, apagarPasta } from './comum.mjs';

const ESPERADOS = [...Array.from({ length: 145 }, (_, i) => `D${String(i + 1).padStart(2, '0')}`), 'G04', 'G05'];
const ESTADOS = { corrigido: 'Corrigido', 'nao-reproduzido': 'Não se repetiu', 'nao-corrigido': 'Não corrigido' };
const EXECUTAVEIS = { script: 'scripts.mjs', godot: 'godot.mjs', demo: 'visual.mjs', bancada: null };
const { nomes, op } = lerArgs(process.argv.slice(2), ['plugin', 'contra'], ['desfazer', 'gravar', 'conferir']);
if (op.contra && spawnSync('git', ['-C', RAIZ, 'rev-parse', '--verify', '--quiet', `${op.contra}^{commit}`]).status !== 0) {
  console.error(`O git não conhece a versão ${op.contra}. Em clone raso, rode antes: git fetch --unshallow`); process.exit(2);
}
const skills = new Map(listarSkills().map((s) => [s.nome, s]));
const erros = [], erro = (d, m) => erros.push(`${d.id ?? '?'}: ${m}`);

const pasta = join(BANCADA, 'defeitos');
let lista = readdirSync(pasta).filter((f) => f.endsWith('.json')).sort()
  .flatMap((f) => JSON.parse(readFileSync(join(pasta, f), 'utf8')).map((d) => ({ ...d, plugin: f.slice(0, -5) })));
for (const id of new Set(lista.map((d) => d.id))) if (lista.filter((d) => d.id === id).length > 1) erros.push(`${id}: registrado mais de uma vez`);
if (!op.plugin && !nomes.length) for (const id of ESPERADOS) if (!lista.some((d) => d.id === id)) erros.push(`${id}: sem registro`);
lista = lista.filter((d) => (!op.plugin || d.plugin === op.plugin) && (!nomes.length || nomes.includes(d.id)));
for (const n of nomes) if (!lista.some((d) => d.id === n)) { console.error(`Código fora do registro${op.plugin ? ` de ${op.plugin}` : ''}: ${n}`); process.exit(2); }
if (!lista.length) { console.error(`Nenhum defeito em ${op.plugin}. Registros: ${readdirSync(pasta).map((f) => f.replace('.json', '')).join(', ')}`); process.exit(2); }

/** Caminho do arquivo de um teste. Começando com "/", conta da raiz do repositório; senão, da pasta da skill. */
const caminho = (d, arquivo) => arquivo.startsWith('/') ? join(RAIZ, arquivo) : join(skills.get(d.skill)?.dir ?? RAIZ, arquivo);
const noGit = (ref, abs) => {
  const r = spawnSync('git', ['-C', RAIZ, 'show', `${ref}:${relative(RAIZ, abs).split(sep).join('/')}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  return r.status === 0 ? r.stdout : null;
};
const regras = (t, texto) => [
  ...(t.tem ?? []).filter((r) => !new RegExp(r, 'su').test(texto)).map((r) => `falta /${r}/`),
  ...(t.naoTem ?? []).filter((r) => new RegExp(r, 'su').test(texto)).map((r) => `ainda tem /${r}/`)];

for (const d of lista) {
  if (!ESPERADOS.includes(d.id)) erro(d, 'código fora da avaliação');
  if (!ESTADOS[d.estado]) erro(d, `estado inválido: ${d.estado}`);
  if (d.skill && !skills.has(d.skill)) erro(d, `skill inexistente: ${d.skill}`);
  if (!d.problema || !['grave', 'médio', 'leve', 'geral'].includes(d.gravidade)) erro(d, 'falta problema ou gravidade');
  if (d.estado !== 'corrigido') { if (!d.motivo) erro(d, 'não corrigido sem motivo'); continue; }
  if (!d.correcao) erro(d, 'falta dizer a correção');
  if (!d.testes?.length) erro(d, 'corrigido sem teste');
  for (const t of d.testes ?? []) {
    const abs = caminho(d, t.arquivo), texto = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
    if (texto === null) { erro(d, `arquivo inexistente: ${t.arquivo}`); continue; }
    const antes = op.contra ? noGit(op.contra, abs) : undefined;
    if (t.tipo === 'texto') {
      if (!t.tem?.length && !t.naoTem?.length) erro(d, 'regra de texto vazia');
      for (const m of regras(t, texto)) erro(d, `${t.arquivo} ${m}`);
      if (op.contra && antes !== null && !regras(t, antes).length) erro(d, `a regra de texto já passava em ${op.contra}: não prova nada`);
    } else if (t.tipo in EXECUTAVEIS) {
      if (!t.caso || !texto.includes(t.caso)) erro(d, `${t.arquivo} não tem o caso "${t.caso}"`);
      else if (op.contra && antes?.includes(t.caso)) erro(d, `o caso "${t.caso}" já existia em ${op.contra}`);
      if (!t.desfazer?.length) erro(d, `o caso "${t.caso}" não diz como recolocar o defeito`);
      for (const x of t.desfazer ?? []) {
        const alvo = caminho(d, x.arquivo), n = existsSync(alvo) ? readFileSync(alvo, 'utf8').split(x.de).length - 1 : 0;
        if (n !== 1) erro(d, `desfazer em ${x.arquivo}: o trecho aparece ${n} vezes, precisa ser 1`);
      }
    } else erro(d, `tipo de teste desconhecido: ${t.tipo}`);
  }
}

if (op.desfazer && !erros.length) {
  const casos = lista.flatMap((d) => (d.testes ?? []).filter((t) => t.tipo in EXECUTAVEIS).map((t) => ({ d, t })));
  const n = Math.min(casos.length, Math.max(2, availableParallelism() - 1));
  const copias = Array.from({ length: n }, () => {
    const dir = pastaTemporaria('forja-defeito-');
    cpSync(RAIZ, dir, { recursive: true, filter: (f) => !/(^|[\\/])(\.git|node_modules|saida)$/.test(f) });
    if (existsSync(join(BANCADA, 'node_modules'))) symlinkSync(join(BANCADA, 'node_modules'), join(dir, 'bancada', 'node_modules'), 'junction');
    return dir;
  });
  const comando = (dir, d, t) => t.tipo === 'bancada' ? ['--test', join(dir, relative(RAIZ, caminho(d, t.arquivo)))]
    : [join(dir, 'bancada', EXECUTAVEIS[t.tipo]), d.skill, ...(t.tipo === 'godot' ? ['--exigir-render'] : [])];
  // Antes de recolocar o defeito, o teste precisa passar. Sem isso, um teste quebrado ou que nem roda contaria como prova.
  const jaPassa = new Map();
  for (const { d, t } of casos) jaPassa.set(comando('', d, t).join(' '), { d, t });
  await emParalelo([...jaPassa], n, async ([chave, { d, t }]) => {
    const dir = copias.pop(), r = await rodar(process.execPath, comando(dir, d, t), 180000);
    copias.push(dir);
    jaPassa.set(chave, r.status === 0);
    if (r.status !== 0) console.log(`FALHA ${/sem tela/.test(r.texto) ? 'precisa de tela: instale xvfb e mesa-vulkan-drivers' : 'o teste não passa nem com o código certo'}: ${d.skill ?? t.arquivo} (${t.tipo})\n${r.texto.trim().split('\n').slice(-8).map((l) => `        ${l}`).join('\n')}`);
  });
  const provados = await emParalelo(casos, n, async ({ d, t }) => {
    if (!jaPassa.get(comando('', d, t).join(' '))) { erro(d, `sem prova: o teste "${t.caso}" não passa nem com o código certo`); return false; }
    const dir = copias.pop(), guardados = new Map();
    try {
      for (const x of t.desfazer) {
        const f = join(dir, relative(RAIZ, caminho(d, x.arquivo))), texto = readFileSync(f, 'utf8');
        if (!guardados.has(f)) guardados.set(f, texto);
        writeFileSync(f, texto.replace(x.de, () => x.para));
      }
      const r = await rodar(process.execPath, comando(dir, d, t), 180000);
      const falhou = r.status !== 0 && r.status !== 2, motivo = reprovouPeloCaso(t.tipo, r.texto, t.caso, readFileSync(caminho(d, t.arquivo), 'utf8'));
      console.log(`${falhou && motivo ? 'OK    reprova com o defeito de volta' : 'FALHA ' + (falhou ? 'reprovou por outro motivo' : r.status === 2 ? 'o teste nem rodou' : 'passou com o defeito de volta')}: ${d.id} ${d.skill ?? 'bancada'} "${t.caso}"`);
      if (!(falhou && motivo)) { erro(d, `o teste "${t.caso}" não pega o defeito`); if (falhou || r.status === 2) console.log(r.texto.trim().split('\n').slice(-12).map((l) => `        ${l}`).join('\n')); }
      return falhou && motivo;
    } finally {
      for (const [f, texto] of guardados) writeFileSync(f, texto);
      copias.push(dir);
    }
  });
  for (const dir of copias) apagarPasta(dir);
  console.log(`\n${provados.filter(Boolean).length}/${casos.length} testes reprovam com o defeito de volta.`);
}

const COMO = { script: 'autoteste do script', godot: 'teste no Godot', demo: 'demo', bancada: 'teste da bancada', texto: 'regra de texto' };
if ((op.gravar || op.conferir) && !op.plugin && !nomes.length) {
  const cel = (s) => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ');
  const conta = (e) => lista.filter((d) => d.estado === e).length;
  const executados = lista.filter((d) => d.testes?.some((t) => t.tipo in EXECUTAVEIS)).length;
  const linhas = ['# Defeitos da avaliação', '', 'Arquivo gerado por `node bancada/defeitos.mjs --gravar` a partir de `bancada/defeitos/`. Não edite à mão.', '',
    `Avaliação de 27/12/2026 sobre a versão \`2c6b6e8\`: ${lista.length} defeitos. ${conta('corrigido')} corrigidos, ${conta('nao-reproduzido')} não se repetiram e ${conta('nao-corrigido')} não foram corrigidos.`, '',
    `Dos corrigidos, ${executados} têm teste que **executa** e reprova quando o defeito volta (\`--desfazer\`). Os outros são erros de texto, e o teste confere só se a frase certa está lá.`, ''];
  for (const p of [...new Set(lista.map((d) => d.plugin))]) {
    linhas.push(`## ${p}`, '', '| Código | Skill | Problema | Situação | Teste |', '|---|---|---|---|---|');
    for (const d of lista.filter((x) => x.plugin === p).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))) {
      const testes = [...new Set((d.testes ?? []).map((t) => COMO[t.tipo]))].join(', ') || 'nenhum';
      linhas.push(`| ${d.id} (${d.gravidade}) | ${d.skill ? `\`${d.skill}\`` : 'bancada'} | ${cel(d.problema)} | **${ESTADOS[d.estado]}.** ${cel(d.estado === 'corrigido' ? d.correcao : d.motivo)} | ${testes} |`);
    }
    linhas.push('');
  }
  const destino = join(RAIZ, 'docs', 'DEFEITOS.md'), novo = linhas.join('\n');
  if (op.gravar) { writeFileSync(destino, novo); console.log('gravado docs/DEFEITOS.md'); }
  else if (!existsSync(destino) || readFileSync(destino, 'utf8') !== novo) erros.push('docs/DEFEITOS.md desatualizado: rode node bancada/defeitos.mjs --gravar');
}

for (const e of erros) console.log(`ERRO  ${e}`);
console.log(`${lista.length} defeitos conferidos, ${erros.length} erro(s).`);
process.exit(erros.length ? 1 : 0);
