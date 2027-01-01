#!/usr/bin/env node
// Prova o Luau das skills sem o Roblox Studio. Em cada assets/<projeto>/ que tenha testes/rodar.luau:
//   1. roda os testes da lógica no binário do Luau
//   2. roda o Script do servidor inteiro contra serviços falsos (bancada/luau/roblox-falso.luau)
//   3. monta o projeto com o Rojo e confere os tipos com o luau-lsp, contra os nomes de verdade da API do Roblox
// O que isto NÃO prova: como o código se comporta no Studio e no jogo publicado.
// Uso: node bancada/luau.mjs <skill>... | --todas  [--exigir-tipos] [--mutante [--parte 1/2]]
//   LUAU=/caminho/luau                                  github.com/luau-lang/luau/releases
//   ROJO=... LUAU_LSP=... ROBLOX_TIPOS=globalTypes.d.luau   passo 3; sem eles, aparece como PULADO
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { BANCADA, lerArgs, selecionar, parteDe, emParalelo, rodar, pastaTemporaria, apagarPasta } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const luau = process.env.LUAU ?? 'luau', { ROJO, LUAU_LSP, ROBLOX_TIPOS } = process.env;
const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas', 'mutante', 'exigir-tipos']);
if (spawnSync(luau, ['--help']).status !== 0) { console.error('Luau não encontrado. Baixe de github.com/luau-lang/luau/releases e defina LUAU=/caminho/luau.'); process.exit(2); }
const comTipos = Boolean(ROJO && LUAU_LSP && ROBLOX_TIPOS);
if (!comTipos && op['exigir-tipos']) { console.error('Faltam ROJO, LUAU_LSP e ROBLOX_TIPOS.'); process.exit(2); }

const projetos = (s) => existsSync(join(s.dir, 'assets')) ? readdirSync(join(s.dir, 'assets')).filter((p) => existsSync(join(s.dir, 'assets', p, 'testes', 'rodar.luau'))) : [];
const alvo = selecionar(nomes, op, (s) => projetos(s).length);
if (op.mutante) process.exit(await modoMutante('luau', parteDe(alvo, op.parte), (s) => projetos(s).map((p) => `assets/${p}/testes/rodar.luau`)));

const res = (await emParalelo(alvo.flatMap((s) => projetos(s).map((p) => ({ s, p, dir: join(s.dir, 'assets', p) }))), 3, async ({ s, p, dir }) => {
  const problemas = [], notas = [], obra = pastaTemporaria('forja-luau-'), ultimas = (r) => r.texto.trim().split('\n').slice(-12);
  const testes = await rodar(luau, [join('testes', 'rodar.luau')], 180000, { cwd: dir });
  const [, passaram, total] = /^(\d+)\/(\d+) testes de Luau passaram/m.exec(testes.texto) ?? [];
  if (testes.status !== 0 || !Number(total) || passaram !== total) problemas.push(...ultimas(testes)); else notas.push(`${total} testes`);

  const fontes = readdirSync(join(dir, 'src'), { recursive: true }).map((f) => join(dir, 'src', String(f))).filter((f) => f.endsWith('.luau')).sort();
  if (fontes.some((f) => f.endsWith('.server.luau'))) {
    const tabela = fontes.map((f) => `["${relative(join(dir, 'src'), f).split(sep).join('/').slice(0, -5)}"] = [====[${readFileSync(f, 'utf8')}]====],`).join('\n');
    writeFileSync(join(obra, 'ligacao.luau'), `local FONTES = {\n${tabela}\n}\n${readFileSync(join(BANCADA, 'luau', 'roblox-falso.luau'), 'utf8')}`);
    const ligacao = await rodar(luau, [join(obra, 'ligacao.luau')], 180000);
    if (ligacao.status !== 0 || !/^a ligação com os serviços falsos passou/m.test(ligacao.texto)) problemas.push(...ultimas(ligacao)); else notas.push('servidor contra serviços falsos');
  }
  if (comTipos) {
    const mapa = join(obra, 'sourcemap.json');
    const passos = [[ROJO, ['build', dir, '-o', join(obra, 'jogo.rbxl')]], [ROJO, ['sourcemap', dir, '-o', mapa, '--include-non-scripts']], [LUAU_LSP, ['analyze', `--definitions=${ROBLOX_TIPOS}`, `--sourcemap=${mapa}`, join(dir, 'src')]]];
    for (const [cmd, args] of passos) {
      const r = await rodar(cmd, args, 360000, { cwd: dir }), avisos = r.texto.split('\n').filter((l) => /^\S.*\(\d+,\d+\): /.test(l)); // só as linhas do analisador, e não as de registro
      if (r.status !== 0 || avisos.length) { problemas.push(...(avisos.length ? avisos : ultimas(r))); break; }
    }
    if (!problemas.length) notas.push('monta no Rojo e os tipos batem');
  }
  apagarPasta(obra);
  console.log(`${problemas.length ? 'FALHA' : 'OK   '} ${s.nome}/${p}${problemas.length ? problemas.map((l) => `\n        ${l}`).join('') : `: ${notas.join(', ')}`}`);
  return !problemas.length;
}));
if (!comTipos) console.log('PULADO conferência de tipos: defina ROJO, LUAU_LSP e ROBLOX_TIPOS');
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} projetos de Luau passaram.`);
process.exit(falhas ? 1 : 0);
