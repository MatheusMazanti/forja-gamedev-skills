#!/usr/bin/env node
// Roda o autoteste de cada script das skills: `<script> --teste` precisa sair com código 0.
// Nos .mjs, cada trecho publicado no SKILL.md ("// trecho: nome") precisa ter rodado durante o autoteste.
// Uso: node bancada/scripts.mjs <skill>... | --todas  [--exigir-bpy] [--mutante [--parte 1/2]]  [--arquivo nome.py: só esse script, sem conferir a cobertura]
//   --mutante estraga o código de cada script em uma cópia e exige que o autoteste reprove: é o teste do teste.
//   Script com a linha "# precisa: bpy" roda no Blender: BPY=/caminho/python com o pacote bpy (pip install bpy). Sem isso, aparece como PULADO.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerArgs, selecionar, parteDe, interpretador, emParalelo, rodar, linhasSemRodar, origensPublicadas, pastaTemporaria, apagarPasta } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const { nomes, op } = lerArgs(process.argv.slice(2), ['parte', 'arquivo'], ['todas', 'mutante', 'exigir-bpy']);
const com = (s, f) => interpretador(join(s.dir, 'scripts', f));
const todosDe = (s) => existsSync(join(s.dir, 'scripts')) ? readdirSync(join(s.dir, 'scripts')).filter((f) => com(s, f) !== undefined && (!op.arquivo || f === op.arquivo)).sort() : [];
const scriptsDe = (s) => todosDe(s).filter((f) => com(s, f));
const skills = selecionar(nomes, op, (x) => todosDe(x).length);
const pulados = skills.flatMap((s) => todosDe(s).filter((f) => !com(s, f)).map((f) => `${s.nome}/${f}`));
for (const f of pulados) console.log(`PULADO ${f}: precisa do Blender (pip install bpy, e BPY=/caminho/python)`);
if (pulados.length && op['exigir-bpy']) process.exit(1);
if (op.mutante) process.exit(await modoMutante('script', parteDe(skills, op.parte), (s) => scriptsDe(s).map((f) => `scripts/${f}`)));

// A cobertura junta todos os scripts da skill: um módulo de assets/ pode ser exercitado por um deles.
const res = (await emParalelo(skills, 4, async (s) => {
  const publicados = op.arquivo ? [] : [...origensPublicadas(s.dir)].filter((o) => !o.startsWith('demo/')), relatos = new Map(), notas = [];
  for (const f of scriptsDe(s)) {
    const cobrir = publicados.length && f.endsWith('.mjs') ? pastaTemporaria('forja-cobertura-') : null;
    const r = await rodar(com(s, f), [join(s.dir, 'scripts', f), '--teste'], 180000, cobrir ? { env: { ...process.env, NODE_V8_COVERAGE: cobrir } } : {});
    if (cobrir) {
      for (const c of readdirSync(cobrir)) for (const x of JSON.parse(readFileSync(join(cobrir, c), 'utf8')).result) relatos.set(x.url, [...(relatos.get(x.url) ?? []), x.functions]);
      apagarPasta(cobrir);
    }
    if (r.status !== 0) publicados.length = 0; // teste que não chegou ao fim não diz nada sobre a cobertura
    notas.push({ f, problemas: r.status === 0 ? [] : r.texto.trim().split('\n').slice(-12) });
  }
  for (const o of publicados) {
    const arq = join(s.dir, o), vistos = relatos.get(pathToFileURL(arq).href);
    const ruins = vistos ? linhasSemRodar(readFileSync(arq, 'utf8'), vistos) : [`${o} é publicado como testado, mas nenhum autoteste o carrega`];
    (notas.find((n) => o === `scripts/${n.f}`) ?? notas[0])?.problemas.push(...ruins);
  }
  for (const { f, problemas } of notas) console.log(`${problemas.length ? 'FALHA' : 'OK   '} ${s.nome}/${f}${problemas.map((l) => `\n        ${l}`).join('')}`);
  return notas.map((n) => !n.problemas.length);
})).flat();
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} autotestes de script passaram${pulados.length ? `, e ${pulados.length} não rodaram` : ''}.`);
process.exit(falhas ? 1 : 0);
