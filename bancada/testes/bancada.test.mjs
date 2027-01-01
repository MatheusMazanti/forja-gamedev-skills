// Testes da própria bancada. Uso: node --test bancada/testes/bancada.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { RAIZ, BANCADA, contaComoErro, listarSkills, prepararProjetoGodot, passouNoGodot, metodosDeRender, reprovouPeloCaso, interpretador, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

const msg = (tipo, texto, url) => ({ type: () => tipo, text: () => texto, location: () => ({ url }) });

test('G05: o favicon.ico que o Chromium pede sozinho não reprova a demo', () => {
  const texto = 'Failed to load resource: the server responded with a status of 404 (Not Found)'; // o texto não cita o arquivo
  assert.equal(contaComoErro(msg('error', texto, 'http://127.0.0.1:1/favicon.ico')), false);
  assert.equal(contaComoErro(msg('error', texto, 'http://127.0.0.1:1/plugins/x/demo/textura.png')), true);
  assert.equal(contaComoErro(msg('warning', 'aviso', 'http://127.0.0.1:1/x.js')), false);
});

test('G04: os ajustes de projeto da skill chegam à raiz do projeto de Godot', (t) => {
  const dir = pastaTemporaria('forja-teste-');
  t.after(() => apagarPasta(dir));
  mkdirSync(join(dir, 'demo'));
  writeFileSync(join(dir, 'demo', 'override.cfg'), '[physics]\n3d/physics_engine="Jolt Physics"\n');
  const proj = prepararProjetoGodot(dir);
  t.after(() => apagarPasta(proj));
  assert.ok(existsSync(join(proj, 'override.cfg')), 'G04: override.cfg não foi copiado para a raiz');
  assert.match(readFileSync(join(proj, 'override.cfg'), 'utf8'), /Jolt/);
  assert.ok(existsSync(join(proj, 'project.godot')));
});

test('no Godot, saída 0 não basta: precisa de OK, sem FALHOU e sem erro da engine', () => {
  assert.equal(passouNoGodot({ status: 0, texto: 'medida: 3 px' }), false); // quit() sem conferir nada
  assert.equal(passouNoGodot({ status: 0, texto: 'FALHOU: pulo\nOK' }), false); // um quit(0) depois do quit(1)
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
  const linha = 'assert f(x), "vez liberada"', outroErro = `Traceback:\n    ${linha}\n           ^^^^\nTypeError: faltou um argumento`;
  assert.equal(reprovouPeloCaso('script', outroErro, 'vez liberada', `def testar():\n    ${linha}\n`), false); // o traceback só imprimiu o código-fonte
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

test('o limite de tempo derruba também os filhos do processo', async () => {
  const t0 = Date.now(), filho = `require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'inherit' }).on('spawn', function () { console.log('filho ' + this.pid); }); setTimeout(() => {}, 60000)`;
  const r = await rodar(process.execPath, ['-e', filho], 8000); // tempo de sobra para os dois abrirem
  assert.ok(Date.now() - t0 < 40000, 'a bancada esperou o filho terminar'); // ele dura 60 s
  assert.notEqual(r.status, 0);
  const pid = Number(/filho (\d+)/.exec(r.texto)[1]);
  let vivo = true;
  for (let i = 0; i < 100 && vivo; i++) {
    try { process.kill(pid, 0); vivo = !(process.platform === 'linux' && /\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8'))); } catch { vivo = false; }
    if (vivo) await new Promise((ok) => setTimeout(ok, 100));
  }
  assert.equal(vivo, false, 'o filho continuou rodando');
});

test('opção, código ou versão que não existe para o comando em vez de passar em silêncio', async () => {
  const chamar = (arquivo, ...args) => rodar(process.execPath, [join(BANCADA, arquivo), ...args], 20000);
  const casos = await Promise.all([chamar('defeitos.mjs', 'D01', '--desfaser'), chamar('defeitos.mjs', 'D01', 'D999'), chamar('defeitos.mjs', '--plugin'),
    chamar('defeitos.mjs', '--contra', 'nao-existe-123'), chamar('scripts.mjs', '--toda')]);
  assert.deepEqual(casos.map((r) => r.status), [2, 2, 2, 2, 2]);
});

test('script que o jogo importa carrega no navegador, onde não existe process', async () => {
  const levados = listarSkills().flatMap((s) => existsSync(join(s.dir, 'scripts')) ? readdirSync(join(s.dir, 'scripts')).filter((f) => f.endsWith('.mjs')).map((f) => join(s.dir, 'scripts', f)) : [])
    .filter((f) => { const texto = readFileSync(f, 'utf8'); return /^export /m.test(texto) && !/from 'node:|import\('node:/.test(texto); });
  assert.ok(levados.length >= 8, `só achei ${levados.length}`);
  const r = await rodar(process.execPath, ['--input-type=module', '-e', `const sair = process.exit; delete globalThis.process; let ruim = [];
    for (const f of ${JSON.stringify(levados.map((f) => pathToFileURL(f).href))}) await import(f).catch((e) => ruim.push(f + ': ' + e.message));
    if (ruim.length) { console.error(ruim.join('\\n')); sair(1); }`], 20000);
  assert.equal(r.status, 0, r.texto);
});

test('os acentos dos scripts em Python sobrevivem quando outro programa lê a saída, como no Windows', async () => {
  const script = join(RAIZ, 'plugins/forja-performance/skills/performance-triage/scripts/quadros.py');
  const r = await rodar(process.env.PYTHON ?? 'python3', [script, '--help'], 120000, { env: { ...process.env, PYTHONIOENCODING: 'cp1252', PYTHONUTF8: '0' } });
  assert.equal(r.status, 0, r.texto);
  assert.match(r.texto, /[áéíóúãõç]/, 'a ajuda não tem acento nenhum');
  assert.ok(!r.texto.includes('\ufffd'), `acento estragado: ${r.texto.slice(0, 200)}`);
});

test('script que precisa do Blender não vira aprovado quando o Blender falta', (t) => {
  const dir = pastaTemporaria('forja-bpy-'), arq = join(dir, 'a.py'), antes = process.env.BPY;
  t.after(() => { apagarPasta(dir); if (antes === undefined) delete process.env.BPY; else process.env.BPY = antes; });
  writeFileSync(arq, '#!/usr/bin/env python3\n# precisa: bpy\nprint("ok")\n');
  delete process.env.BPY; assert.equal(interpretador(arq), null);
  process.env.BPY = '/x/python'; assert.equal(interpretador(arq), '/x/python');
  writeFileSync(arq, 'print("ok")\n'); assert.notEqual(interpretador(arq), '/x/python');
  assert.equal(interpretador(join(dir, 'leia.md')), undefined);
});

test('se a bancada for morta à força, o programa que ela abriu também acaba', { skip: process.platform !== 'linux' }, async () => {
  const marca = `61.${process.pid}`, codigo = `import { rodar } from ${JSON.stringify(pathToFileURL(join(BANCADA, 'comum.mjs')).href)}; rodar('sleep', ['${marca}'], 2000, { folga: 1 });`;
  const mae = spawn(process.execPath, ['--input-type=module', '-e', codigo]);
  const vivos = () => spawnSync('pgrep', ['-f', `sleep ${marca}`], { encoding: 'utf8' }).stdout.trim();
  for (let i = 0; i < 100 && !vivos(); i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.ok(vivos(), 'o programa abriu');
  mae.kill('SIGKILL');
  for (let i = 0; i < 100 && vivos(); i++) await new Promise((ok) => setTimeout(ok, 100));
  assert.equal(vivos(), '', 'o programa ficou órfão');
});
