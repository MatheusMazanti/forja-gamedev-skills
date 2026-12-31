#!/usr/bin/env node
// Prova os mutantes das demos: cada troca registrada em bancada/mutantes/ e bancada/defeitos/ precisa fazer o check certo reprovar.
// (Para Godot e scripts, use godot.mjs --mutante e scripts.mjs --mutante. visual.mjs --mutante é outra coisa: desliga a técnica inteira.)
// Uso: node bancada/estragar.mjs <skill>... | --todas  [--parte 1/3]
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { lerArgs, selecionar, parteDe } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas']);
const alvo = selecionar(nomes, op, (s) => existsSync(join(s.dir, 'demo', 'demo.js')));
process.exit(await modoMutante('demo', parteDe(alvo, op.parte), () => []));
