#!/usr/bin/env node
// Roda os testes de Godot de cada skill. O teste estende SceneTree, imprime e chama quit(0) ou quit(1).
//   demo/teste.gd         sem janela: lógica, física, som e tempo.
//   demo/teste_render.gd  com janela: pixels e chamadas de desenho. A linha "# render: forward_plus, mobile" escolhe os métodos.
//   demo/api.gd           sem janela: só confere que a API existe. Dá o selo "api", e não o "godot".
//   demo/override.cfg     ajustes de projeto que a skill precisa (motor de física, por exemplo).
//   --mutante estraga o código de cada teste.gd e teste_render.gd em uma cópia e exige que ele reprove: é o teste do teste.
// Uso: GODOT=/caminho/godot node bancada/godot.mjs <skill>... | --todas  [--sem-render | --so-render] [--exigir-render] [--mutante [--parte 1/3]]
//   No Linux sem tela, teste_render.gd usa o Xvfb e o Vulkan por software (pacotes xvfb e mesa-vulkan-drivers).
//   Sem isso ele é PULADO e aparece na contagem; --exigir-render transforma o pulo em falha (usado no CI).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerArgs, selecionar, parteDe, emParalelo, rodar, prepararProjetoGodot, apagarPasta, passouNoGodot, metodosDeRender, comoAbrirJanela } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const godot = process.env.GODOT ?? 'godot';
if (spawnSync(godot, ['--version']).status !== 0) { console.error('Godot não encontrado. Defina GODOT=/caminho/do/executavel.'); process.exit(2); }
const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas', 'sem-render', 'so-render', 'exigir-render', 'mutante']);
const TESTES = ['teste.gd', 'teste_render.gd'];
const tem = (s, f) => existsSync(join(s.dir, 'demo', f));
const alvo = selecionar(nomes, op, (s) => TESTES.some((f) => tem(s, f)) || (!op.mutante && tem(s, 'api.gd')));
if (op.mutante) process.exit(await modoMutante('godot', parteDe(alvo, op.parte), (s) => TESTES.filter((f) => tem(s, f)).map((f) => `demo/${f}`)));
const janela = comoAbrirJanela();

const semJanela = op['so-render'] ? [] : alvo.flatMap((s) => ['teste.gd', 'api.gd'].filter((f) => tem(s, f)).map((f) => ({ s, nome: f === 'api.gd' ? `${s.nome} [só API]` : s.nome, script: f, args: ['--headless'] })));
const comJanela = op['sem-render'] ? [] : alvo.filter((s) => tem(s, 'teste_render.gd')).flatMap((s) =>
  metodosDeRender(readFileSync(join(s.dir, 'demo', 'teste_render.gd'), 'utf8')).map((m) => ({ s, nome: `${s.nome} [${m}]`, script: 'teste_render.gd',
    args: ['--rendering-method', m, '--resolution', '640x360', '--audio-driver', 'Dummy'], janela: true })));

if (!semJanela.length && !comJanela.length) { console.error(`Nenhum teste sobrou: as skills pedidas não têm teste ${op['so-render'] ? 'com' : 'sem'} janela.`); process.exit(2); }

let pulados = 0;
const executar = async (t) => {
  if (t.janela && !janela) {
    pulados++;
    console.log(`${op['exigir-render'] ? 'FALHA' : 'PULOU'} ${t.nome}: sem tela. Instale xvfb e mesa-vulkan-drivers.`);
    return !op['exigir-render'];
  }
  const proj = prepararProjetoGodot(t.s.dir);
  const args = [...t.args, '--path', proj, '--script', `res://demo/${t.script}`];
  // Pasta de dados só deste teste: com a mesma, dois Godots abertos juntos brigam pelo cache de shaders e um deles acusa erro.
  const dados = join(proj, '.dados'), env = { ...process.env, XDG_DATA_HOME: dados, XDG_CONFIG_HOME: dados, XDG_CACHE_HOME: dados, APPDATA: dados, LOCALAPPDATA: dados };
  const r = await (t.janela && janela.cmd ? rodar(janela.cmd, [...janela.args, godot, ...args], 480000, { env }) : rodar(godot, args, 360000, { env }));
  const ok = passouNoGodot(r);
  console.log(`${ok ? 'OK   ' : 'FALHA'} ${t.nome}${ok ? '' : `\n${r.texto.trim().split('\n').slice(-15).map((l) => `        ${l}`).join('\n')}`}`);
  apagarPasta(proj);
  return ok;
};
// O Vulkan por software usa todos os núcleos, então os testes com janela vão de dois em dois (ou um por vez, quando a prova dos mutantes já roda várias bancadas juntas).
const res = [...await emParalelo(semJanela, 4, executar), ...await emParalelo(comJanela, Number(process.env.FORJA_JANELAS ?? 2), executar)];
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas - (op['exigir-render'] ? 0 : pulados)}/${res.length} testes de Godot passaram${pulados ? `, ${pulados} sem tela para rodar` : ''}.`);
process.exit(falhas ? 1 : 0);
