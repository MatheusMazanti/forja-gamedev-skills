#!/usr/bin/env node
// Roda o autoteste de cada script das skills: `<script> --teste` precisa sair com código 0.
// Nos .mjs, cada trecho publicado no SKILL.md ("// trecho: nome") precisa ter rodado durante o autoteste.
// Uso: node bancada/scripts.mjs <skill>... | --todas  [--mutante [--parte 1/2]]
//   --mutante estraga o código de cada script em uma cópia e exige que o autoteste reprove: é o teste do teste.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerArgs, selecionar, parteDe, emParalelo, rodar, faixasDosTrechos, linhasSemRodar, pastaTemporaria, apagarPasta } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const RODAR = { '.py': process.env.PYTHON ?? 'python3', '.mjs': process.execPath };
const scriptsDe = (s) => existsSync(join(s.dir, 'scripts')) ? readdirSync(join(s.dir, 'scripts')).filter((f) => RODAR[extname(f)]).sort() : [];
const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas', 'mutante']);
const skills = selecionar(nomes, op, (x) => scriptsDe(x).length);
if (op.mutante) process.exit(await modoMutante('script', parteDe(skills, op.parte), (s) => scriptsDe(s).map((f) => `scripts/${f}`)));

const res = await emParalelo(skills.flatMap((s) => scriptsDe(s).map((f) => ({ s, f }))), 4, async ({ s, f }) => {
  const arq = join(s.dir, 'scripts', f), texto = readFileSync(arq, 'utf8');
  const cobrir = extname(f) === '.mjs' && Object.keys(faixasDosTrechos(texto)).length ? pastaTemporaria('forja-cobertura-') : null;
  const r = await rodar(RODAR[extname(f)], [arq, '--teste'], 60000, cobrir ? { env: { ...process.env, NODE_V8_COVERAGE: cobrir } } : {});
  const problemas = r.status === 0 ? [] : r.texto.trim().split('\n').slice(-12);
  if (cobrir) {
    if (r.status === 0) problemas.push(...linhasSemRodar(texto, readdirSync(cobrir).flatMap((c) => JSON.parse(readFileSync(join(cobrir, c), 'utf8')).result.filter((x) => x.url === pathToFileURL(arq).href).map((x) => x.functions))));
    apagarPasta(cobrir);
  }
  console.log(`${problemas.length ? 'FALHA' : 'OK   '} ${s.nome}/${f}${problemas.map((l) => `\n        ${l}`).join('')}`);
  return !problemas.length;
});
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} autotestes de script passaram.`);
process.exit(falhas ? 1 : 0);
