#!/usr/bin/env node
// Roda demo/teste.gd de cada skill no Godot sem janela. O teste estende SceneTree, imprime e chama quit(0) ou quit(1).
// Uso: GODOT=/caminho/godot node bancada/godot.mjs <skill>... | --todas
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BANCADA, lerArgs, selecionar, emParalelo, rodar } from './comum.mjs';

const godot = process.env.GODOT ?? 'godot';
if (spawnSync(godot, ['--version']).status !== 0) { console.error('Godot não encontrado. Defina GODOT=/caminho/do/executavel.'); process.exit(2); }
const { nomes, op } = lerArgs(process.argv.slice(2));
const alvo = selecionar(nomes, op, (s) => existsSync(join(s.dir, 'demo', 'teste.gd')));
const res = await emParalelo(alvo, 4, async (s) => {
  const proj = mkdtempSync(join(tmpdir(), 'forja-godot-'));
  cpSync(join(BANCADA, 'godot-projeto'), proj, { recursive: true });
  cpSync(join(s.dir, 'demo'), join(proj, 'demo'), { recursive: true });
  const { status, texto } = await rodar(godot, ['--headless', '--path', proj, '--script', 'res://demo/teste.gd'], 60000);
  // O Godot pode sair com 0 mesmo quando o script não compila, então os erros também contam.
  const ok = status === 0 && !/SCRIPT ERROR|SHADER ERROR|Parse Error|Failed to load script/.test(texto);
  console.log(`${ok ? 'OK   ' : 'FALHA'} ${s.nome}${ok ? '' : `\n${texto.trim().split('\n').slice(-15).map((l) => `        ${l}`).join('\n')}`}`);
  rmSync(proj, { recursive: true, force: true });
  return ok;
});
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} testes de Godot passaram.`);
process.exit(falhas ? 1 : 0);
