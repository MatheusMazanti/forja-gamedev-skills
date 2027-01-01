#!/usr/bin/env node
// Roda o C# de Godot das skills. demo/godot-csharp/ é um projeto completo:
//   project.godot, <Nome>.csproj e os .cs      compilam com o Godot.NET.Sdk de verdade, do NuGet
//   testes/*.csproj, com *Testes.cs            lógica fora da engine, com dotnet test (NUnit)
//   Testes.cs, que estende SceneTree           roda na engine, sem janela; as mesmas regras de teste.gd
// O idioma do teste é pt-BR: é nele que número em texto quebra (1,5).
// Uso: GODOT_MONO=/caminho/Godot_v4.8-stable_mono_linux.x86_64 node bancada/godot-csharp.mjs <skill>... | --todas  [--mutante [--parte 1/2]]
//   precisa do SDK do .NET 10 (DOTNET=/caminho/dotnet, se ele não for o do PATH) e do Godot com .NET
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, delimiter } from 'node:path';
import { lerArgs, selecionar, parteDe, emParalelo, rodar, pastaTemporaria, apagarPasta, passouNoGodot } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const godot = process.env.GODOT_MONO ?? 'godot-mono', dotnet = process.env.DOTNET ?? 'dotnet';
const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_CLI_UI_LANGUAGE: 'en', MSBUILDDISABLENODEREUSE: '1', UseSharedCompilation: 'false', LC_ALL: 'pt_BR.UTF-8',
  ...(isAbsolute(dotnet) ? { DOTNET_ROOT: dirname(dotnet), PATH: `${dirname(dotnet)}${delimiter}${process.env.PATH}` } : {}) };
const sdk = spawnSync(dotnet, ['--version'], { env, encoding: 'utf8' });
if (sdk.status !== 0 || parseInt(sdk.stdout, 10) < 10) { console.error(`O Godot 4.8 pede o SDK do .NET 10, e achei ${sdk.stdout?.trim() || 'nenhum'}. Defina DOTNET=/caminho/dotnet.`); process.exit(2); }
if (!/mono/.test(spawnSync(godot, ['--version'], { env, encoding: 'utf8' }).stdout ?? '')) { console.error('Godot com .NET não encontrado. Defina GODOT_MONO=/caminho/do/executavel (o pacote "mono").'); process.exit(2); }

const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas', 'mutante']);
const pasta = (s) => join(s.dir, 'demo', 'godot-csharp'), ler = (d) => (existsSync(d) ? readdirSync(d) : []);
const alvo = selecionar(nomes, op, (s) => existsSync(join(pasta(s), 'Testes.cs')));
if (op.mutante) process.exit(await modoMutante('godot-csharp', parteDe(alvo, op.parte), (s) => ['Testes.cs', ...ler(join(pasta(s), 'testes')).filter((f) => f.endsWith('Testes.cs')).map((f) => `testes/${f}`)].map((f) => `demo/godot-csharp/${f}`)));

const res = await emParalelo(alvo, 2, async (s) => {
  const proj = pastaTemporaria('forja-godot-cs-'), dados = join(proj, '.dados');
  cpSync(pasta(s), proj, { recursive: true });
  const e = { ...env, XDG_DATA_HOME: dados, XDG_CONFIG_HOME: dados, XDG_CACHE_HOME: dados };
  const csproj = ler(proj).find((f) => f.endsWith('.csproj')), deFora = ler(join(proj, 'testes')).find((f) => f.endsWith('.csproj'));
  // A ordem importa: sem compilar antes, o --import não registra as classes [GlobalClass].
  const passos = [
    ['compilar', () => rodar(dotnet, ['build', join(proj, csproj), '-v:q', '-nologo', '-warnaserror'], 480000, { env: e }), (r) => r.status === 0],
    ...(deFora ? [['testar fora da engine', () => rodar(dotnet, ['test', join(proj, 'testes', deFora), '-nologo'], 480000, { env: e }), (r) => r.status === 0 && /Passed:\s+[1-9]/.test(r.texto)]] : []),
    ['importar', () => rodar(godot, ['--headless', '--import', '--path', proj], 360000, { env: e }), (r) => r.status === 0 && !/^\s*(SCRIPT )?ERROR:/m.test(r.texto)],
    // O teste do vigia provoca um erro "de propósito". Os outros reprovam.
    ['testar na engine', () => rodar(godot, ['--headless', '--fixed-fps', '60', '--path', proj, '--script', 'res://Testes.cs'], 180000, { env: e }), (r) => passouNoGodot({ ...r, texto: r.texto.replace(/^ERROR: .*de propósito.*$/gm, '') })],
  ];
  let falha = null;
  for (const [nome, fazer, ok] of passos) {
    const r = await fazer();
    if (!ok(r)) { falha = `não passou em "${nome}"\n${r.texto.trim().split('\n').filter((l) => !/^\s+\[\d+\] /.test(l)).slice(-25).map((l) => `        ${l}`).join('\n')}`; break; }
  }
  apagarPasta(proj);
  console.log(`${falha ? 'FALHA' : 'OK   '} ${s.nome}: ${falha ?? passos.map(([n]) => n).join(', ')}`);
  return !falha;
});
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} projetos de Godot com C# passaram.`);
process.exit(falhas ? 1 : 0);
