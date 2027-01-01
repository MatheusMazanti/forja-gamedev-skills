#!/usr/bin/env node
// Confere o registro dos defeitos da avaliação de 27/12/2026 (D e G) e dos achados depois dela (N), em bancada/defeitos/*.json.
// Cada defeito está corrigido, com teste, ou traz o motivo de não ter sido.
// Uso: node bancada/defeitos.mjs [D01 ...] [--plugin forja-2d]
//   (sem opção)        confere os campos, se os testes existem e as regras de texto
//   --contra <ref>     prova pelo git que cada teste é novo e que cada regra de texto reprovava em <ref>
//   --desfazer         recoloca cada defeito em uma cópia do repositório e exige que o teste reprove pelo motivo certo
//   --gravar           escreve docs/DEFEITOS.md      --conferir  falha se ele estiver desatualizado
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ, listarSkills, lerArgs } from './comum.mjs';
import { EXECUTAVEIS, caminho, conferirMutante, lerDefeitos, lerMutantes, provar } from './mutacao.mjs';

const ESPERADOS = [...Array.from({ length: 145 }, (_, i) => `D${String(i + 1).padStart(2, '0')}`), 'G01', 'G02', 'G03', 'G04', 'G05', 'G07', 'G08', 'G09', 'G10'];
const ESTADOS = { corrigido: 'Corrigido', 'nao-reproduzido': 'Não se repetiu', 'nao-corrigido': 'Não corrigido' };
const { nomes, op } = lerArgs(process.argv.slice(2), ['plugin', 'contra'], ['desfazer', 'gravar', 'conferir']);
if (op.contra && spawnSync('git', ['-C', RAIZ, 'rev-parse', '--verify', '--quiet', `${op.contra}^{commit}`]).status !== 0) {
  console.error(`O git não conhece a versão ${op.contra}. Em clone raso, rode antes: git fetch --unshallow`); process.exit(2);
}
const skills = new Map(listarSkills().map((s) => [s.nome, s]));
const erros = [], erro = (d, m) => erros.push(`${d.id ?? '?'}: ${m}`);

let lista = lerDefeitos();
for (const id of new Set(lista.map((d) => d.id))) if (lista.filter((d) => d.id === id).length > 1) erros.push(`${id}: registrado mais de uma vez`);
if (!op.plugin && !nomes.length) for (const id of ESPERADOS) if (!lista.some((d) => d.id === id)) erros.push(`${id}: sem registro`);
lista = lista.filter((d) => (!op.plugin || d.plugin === op.plugin) && (!nomes.length || nomes.includes(d.id)));
for (const n of nomes) if (!lista.some((d) => d.id === n)) { console.error(`Código fora do registro${op.plugin ? ` de ${op.plugin}` : ''}: ${n}`); process.exit(2); }
if (!lista.length) { console.error(`Nenhum defeito em ${op.plugin}. Registros: ${[...new Set(lerDefeitos().map((d) => d.plugin))].join(', ')}`); process.exit(2); }

const noGit = (ref, abs) => {
  const r = spawnSync('git', ['-C', RAIZ, 'show', `${ref}:${relative(RAIZ, abs).split(sep).join('/')}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  return r.status === 0 ? r.stdout : null;
};
const regras = (t, texto) => [
  ...(t.tem ?? []).filter((r) => !new RegExp(r, 'su').test(texto)).map((r) => `falta /${r}/`),
  ...(t.naoTem ?? []).filter((r) => new RegExp(r, 'su').test(texto)).map((r) => `ainda tem /${r}/`)];

for (const d of lista) {
  if (!ESPERADOS.includes(d.id) && !/^N\d{2,3}$/.test(d.id)) erro(d, 'código fora da avaliação (defeito achado depois usa N01, N02...)');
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
      if (op.contra && antes?.includes(t.caso)) erro(d, `o caso "${t.caso}" já existia em ${op.contra}`);
      for (const p of conferirMutante({ ...t, skill: d.skill })) erro(d, p);
    } else erro(d, `tipo de teste desconhecido: ${t.tipo}`);
  }
}

if (!op.plugin && !nomes.length) for (const m of lerMutantes()) for (const p of conferirMutante(m)) erros.push(`bancada/mutantes/${m.plugin}.json, ${m.skill} "${m.caso}": ${p}`);

if (op.desfazer && !erros.length) {
  const casos = lista.flatMap((d) => (d.testes ?? []).filter((t) => t.tipo in EXECUTAVEIS).map((t) => ({ ...t, id: d.id, skill: d.skill })));
  for (const { caso, erro: e } of await provar(casos)) erro(caso, e);
}

const COMO = { script: 'autoteste do script', godot: 'teste no Godot', demo: 'demo', unity: 'teste da lógica em C#', unreal: 'teste da lógica em C++', luau: 'teste da lógica em Luau', 'godot-csharp': 'teste em C# no Godot', bancada: 'teste da bancada', texto: 'regra de texto' };
if ((op.gravar || op.conferir) && !op.plugin && !nomes.length) {
  const cel = (s) => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ');
  const novos = lista.filter((d) => d.id.startsWith('N')).length, conta = (e) => lista.filter((d) => d.estado === e && !d.id.startsWith('N')).length;
  const executados = lista.filter((d) => d.testes?.some((t) => t.tipo in EXECUTAVEIS)).length;
  const linhas = ['# Defeitos da avaliação', '', 'Arquivo gerado por `node bancada/defeitos.mjs --gravar` a partir de `bancada/defeitos/`. Não edite à mão.', '',
    `Avaliação de 27/12/2026 sobre a versão \`2c6b6e8\`: ${lista.length - novos} defeitos (os códigos G são do repositório, e não de uma skill). ${conta('corrigido')} corrigidos, ${conta('nao-reproduzido')} não se repetiram e ${conta('nao-corrigido')} não foram corrigidos.${novos ? ` Os códigos N são defeitos achados e corrigidos depois dela: ${novos}.` : ''}`, '',
    `Dos corrigidos, ${executados} têm teste que **executa** e reprova quando o defeito volta (\`--desfazer\`). Nos outros, o teste confere só se a frase ou a linha de código certa está no arquivo.`, ''];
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
