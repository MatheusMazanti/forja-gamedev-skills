// Monta um jogo mínimo com o Vite e roda nele, sem mudar nada, os trechos publicados em agent-build-loop (o gancho) e
// automated-playtest (os comandos e testes/build.mjs). Precisa de npm install na bancada e do Chromium do Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BANCADA, listarSkills, rodar } from '../comum.mjs';

const skill = (nome) => readFileSync(join(listarSkills().find((s) => s.nome === nome).dir, 'SKILL.md'), 'utf8');
const bloco = (texto, lingua, contem) => {
  const achado = [...texto.matchAll(new RegExp('```' + lingua + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]).find((b) => b.includes(contem));
  assert.ok(achado, `não achei o bloco ${lingua} com "${contem}"`);
  return achado;
};
let jogo;
const node = (...args) => rodar(process.execPath, args, 60000, { cwd: jogo });

before(async () => {
  jogo = mkdtempSync(join(tmpdir(), 'forja-vite-'));
  symlinkSync(join(BANCADA, 'node_modules'), join(jogo, 'node_modules'), 'junction');
  mkdirSync(join(jogo, 'testes'));
  writeFileSync(join(jogo, 'package.json'), '{"type":"module"}');
  writeFileSync(join(jogo, 'index.html'), '<!doctype html><link rel="icon" href="data:,"><canvas></canvas><script type="module" src="/main.js"></script>');
  writeFileSync(join(jogo, 'main.js'), `
const teclas = new Set(), jogador = { x: 0, noChao: true, vida: 3, pos: { toArray: () => [jogador.x, 0, 0] } };
addEventListener('keydown', (e) => teclas.add(e.code)); addEventListener('keyup', (e) => teclas.delete(e.code));
const atualizar = (dt) => { if (teclas.has('KeyD')) jogador.x += 4 * dt; }, desenhar = () => {};
const quadro = () => { atualizar(1 / 60); desenhar(); requestAnimationFrame(quadro); }; quadro();
${bloco(skill('agent-build-loop'), 'js', 'window.__jogo')}`);
  const playtest = skill('automated-playtest');
  writeFileSync(join(jogo, 'testes', 'build.mjs'), bloco(playtest, 'js', '// testes/build.mjs'));
  for (const linha of bloco(playtest, 'bash', 'npx vite build').split('\n').filter((l) => l.startsWith('npx vite '))) {
    const r = await node(join(BANCADA, 'node_modules', 'vite', 'bin', 'vite.js'), ...linha.split(' ').slice(2));
    assert.equal(r.status, 0, r.texto);
  }
});
after(() => rmSync(jogo, { recursive: true, force: true }));

test('D24: o gancho window.__jogo existe no build de teste e some do publicado', async () => {
  const [teste, publicado] = await Promise.all([node('testes/build.mjs', 'dist-teste'), node('testes/build.mjs', 'dist', '--publicado')]);
  assert.equal(teste.status, 0, teste.texto);
  assert.equal(publicado.status, 0, publicado.texto);
});

test('D137: o teste do build reprova quando os dois builds são trocados', async () => {
  const [semGancho, vazou] = await Promise.all([node('testes/build.mjs', 'dist'), node('testes/build.mjs', 'dist-teste', '--publicado')]);
  assert.match(semGancho.texto, /sem window\.__jogo/);
  assert.match(vazou.texto, /foi parar no build publicado/);
  assert.ok(semGancho.status === 1 && vazou.status === 1);
});
