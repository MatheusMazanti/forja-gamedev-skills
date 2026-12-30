#!/usr/bin/env node
// Roda o autoteste de cada script das skills: `<script> --teste` precisa sair com código 0.
// Uso: node bancada/scripts.mjs <skill>... | --todas
import { readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { lerArgs, selecionar, emParalelo, rodar } from './comum.mjs';

const RODAR = { '.py': process.env.PYTHON ?? 'python3', '.mjs': process.execPath };
const scriptsDe = (s) => existsSync(join(s.dir, 'scripts')) ? readdirSync(join(s.dir, 'scripts')).filter((f) => RODAR[extname(f)]).sort() : [];
const { nomes, op } = lerArgs(process.argv.slice(2), [], ['todas']);
const alvo = selecionar(nomes, op, (x) => scriptsDe(x).length).flatMap((s) => scriptsDe(s).map((f) => ({ s, f })));
const res = await emParalelo(alvo, 4, async ({ s, f }) => {
  const r = await rodar(RODAR[extname(f)], [join(s.dir, 'scripts', f), '--teste'], 60000);
  const ok = r.status === 0;
  console.log(`${ok ? 'OK   ' : 'FALHA'} ${s.nome}/${f}${ok ? '' : `\n${r.texto.trim().split('\n').slice(-12).map((l) => `        ${l}`).join('\n')}`}`);
  return ok;
});
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} autotestes de script passaram.`);
process.exit(falhas ? 1 : 0);
