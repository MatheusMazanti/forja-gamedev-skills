#!/usr/bin/env node
// Roda os testes de Godot de cada skill. O teste estende SceneTree, imprime e chama quit(0) ou quit(1).
//   demo/teste.gd         sem janela: lógica, física, som e tempo.
//   demo/teste_render.gd  com janela: pixels e chamadas de desenho. A linha "# render: forward_plus, mobile" escolhe os métodos.
//   demo/override.cfg     ajustes de projeto que a skill precisa (motor de física, por exemplo).
// Uso: GODOT=/caminho/godot node bancada/godot.mjs <skill>... | --todas  [--sem-render | --so-render] [--exigir-render]
//   No Linux sem tela, teste_render.gd usa o Xvfb e o Vulkan por software (pacotes xvfb e mesa-vulkan-drivers).
//   Sem isso ele é PULADO e aparece na contagem; --exigir-render transforma o pulo em falha (usado no CI).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lerArgs, selecionar, emParalelo, rodar, prepararProjetoGodot, apagarPasta, passouNoGodot, metodosDeRender, comoAbrirJanela } from './comum.mjs';

const godot = process.env.GODOT ?? 'godot';
if (spawnSync(godot, ['--version']).status !== 0) { console.error('Godot não encontrado. Defina GODOT=/caminho/do/executavel.'); process.exit(2); }
const { nomes, op } = lerArgs(process.argv.slice(2), [], ['todas', 'sem-render', 'so-render', 'exigir-render']);
const tem = (s, f) => existsSync(join(s.dir, 'demo', f));
const alvo = selecionar(nomes, op, (s) => tem(s, 'teste.gd') || tem(s, 'teste_render.gd'));
const janela = comoAbrirJanela();

const semJanela = op['so-render'] ? [] : alvo.filter((s) => tem(s, 'teste.gd')).map((s) => ({ s, nome: s.nome, script: 'teste.gd', args: ['--headless'] }));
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
  const r = await (t.janela && janela.cmd ? rodar(janela.cmd, [...janela.args, godot, ...args], 90000) : rodar(godot, args, 60000));
  const ok = passouNoGodot(r);
  console.log(`${ok ? 'OK   ' : 'FALHA'} ${t.nome}${ok ? '' : `\n${r.texto.trim().split('\n').slice(-15).map((l) => `        ${l}`).join('\n')}`}`);
  apagarPasta(proj);
  return ok;
};
// O Vulkan por software usa todos os núcleos, então os testes com janela vão de dois em dois.
const res = [...await emParalelo(semJanela, 4, executar), ...await emParalelo(comJanela, 2, executar)];
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas - (op['exigir-render'] ? 0 : pulados)}/${res.length} testes de Godot passaram${pulados ? `, ${pulados} sem tela para rodar` : ''}.`);
process.exit(falhas ? 1 : 0);
