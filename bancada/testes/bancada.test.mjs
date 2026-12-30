// Testes da própria bancada. Uso: node --test bancada/testes/bancada.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { RAIZ, contaComoErro, prepararProjetoGodot, passouNoGodot, metodosDeRender, reprovouPeloCaso } from '../comum.mjs';

const msg = (tipo, texto, url) => ({ type: () => tipo, text: () => texto, location: () => ({ url }) });

test('G05: o favicon.ico que o Chromium pede sozinho não reprova a demo', () => {
  const texto = 'Failed to load resource: the server responded with a status of 404 (Not Found)'; // o texto não cita o arquivo
  assert.equal(contaComoErro(msg('error', texto, 'http://127.0.0.1:1/favicon.ico')), false);
  assert.equal(contaComoErro(msg('error', texto, 'http://127.0.0.1:1/plugins/x/demo/textura.png')), true);
  assert.equal(contaComoErro(msg('warning', 'aviso', 'http://127.0.0.1:1/x.js')), false);
});

test('G04: os ajustes de projeto da skill chegam à raiz do projeto de Godot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'forja-teste-'));
  mkdirSync(join(dir, 'demo'));
  writeFileSync(join(dir, 'demo', 'override.cfg'), '[physics]\n3d/physics_engine="Jolt Physics"\n');
  const proj = prepararProjetoGodot(dir);
  assert.ok(existsSync(join(proj, 'override.cfg')), 'G04: override.cfg não foi copiado para a raiz');
  assert.match(readFileSync(join(proj, 'override.cfg'), 'utf8'), /Jolt/);
  assert.ok(existsSync(join(proj, 'project.godot')));
  rmSync(proj, { recursive: true }); rmSync(dir, { recursive: true });
});

test('erro impresso pela engine reprova o teste de Godot mesmo com saída 0', () => {
  assert.equal(passouNoGodot({ status: 0, texto: 'OK' }), true);
  assert.equal(passouNoGodot({ status: 0, texto: 'ERROR: Instance count must be 0\nOK' }), false);
  assert.equal(passouNoGodot({ status: 0, texto: 'SCRIPT ERROR: Invalid call\nOK' }), false);
  assert.equal(passouNoGodot({ status: 1, texto: 'FALHOU' }), false);
});

test('o caso só conta como reprovado na linha que falhou', () => {
  const saida = 'FALHA normal-maps\n        ✓ relevo certo (5 mm)\n        ✗ canal verde (invertido)';
  assert.equal(reprovouPeloCaso('demo', saida, 'relevo certo'), false);
  assert.equal(reprovouPeloCaso('demo', saida, 'canal verde'), true);
  assert.equal(reprovouPeloCaso('godot', 'chão: gravidade\nFALHOU: pulo', 'gravidade'), false);
  assert.equal(reprovouPeloCaso('script', 'AssertionError: vez liberada', 'vez liberada'), true);
});

test('a linha "# render:" escolhe os métodos', () => {
  assert.deepEqual(metodosDeRender('# render: mobile, gl_compatibility\nextends SceneTree'), ['mobile', 'gl_compatibility']);
  assert.deepEqual(metodosDeRender('extends SceneTree'), ['forward_plus']);
  assert.throws(() => metodosDeRender('# render: metal'), /desconhecido/);
});

test('as peças que a escada visual copia continuam iguais às originais', () => {
  const plugins = join(RAIZ, 'plugins'), copia = readFileSync(join(plugins, 'forja-nucleo/skills/visual-upgrade-ladder/demo/pecas.js'), 'utf8');
  const funcao = (texto, nome) => new RegExp(`export function ${nome}\\([\\s\\S]*?\\n}\\n`).exec(texto)?.[0];
  for (const [nome, origem] of [['comRuido', 'forja-materiais/skills/procedural-noise'], ['direcaoDoSol', 'forja-iluminacao/skills/hdri-sky'], ['grade', 'forja-efeitos/skills/color-grading']]) {
    const original = funcao(readFileSync(join(plugins, origem, 'demo/demo.js'), 'utf8'), nome);
    assert.ok(original, `${nome} não está mais em ${origem}`);
    assert.equal(funcao(copia, nome), original, `copie ${nome} de ${origem} para pecas.js`);
  }
});
