#!/usr/bin/env node
// Roda o autoteste de cada script das skills: `<script> --teste` precisa sair com código 0.
// Uso: node bancada/scripts.mjs <skill>... | --todas
import { spawnSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { lerArgs, selecionar } from './comum.mjs';

const RODAR = { '.py': process.env.PYTHON ?? 'python3', '.mjs': process.execPath };
const scriptsDe = (s) => existsSync(join(s.dir, 'scripts')) ? readdirSync(join(s.dir, 'scripts')).filter((f) => RODAR[extname(f)]).sort() : [];
const { nomes, op } = lerArgs(process.argv.slice(2));
let total = 0, falhas = 0;
for (const s of selecionar(nomes, op, (x) => scriptsDe(x).length)) {
  for (const f of scriptsDe(s)) {
    total++;
    const r = spawnSync(RODAR[extname(f)], [join(s.dir, 'scripts', f), '--teste'], { encoding: 'utf8', timeout: 120000 });
    const ok = r.status === 0;
    if (!ok) falhas++;
    console.log(`${ok ? 'OK   ' : 'FALHA'} ${s.nome}/${f}`);
    if (!ok) console.log(`${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-12).map((l) => `        ${l}`).join('\n'));
  }
}
console.log(`\n${total - falhas}/${total} autotestes de script passaram.`);
process.exit(falhas ? 1 : 0);
