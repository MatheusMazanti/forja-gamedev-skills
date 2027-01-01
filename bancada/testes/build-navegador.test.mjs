// Monta um jogo mínimo com o Vite e roda nele, sem mudar nada, os blocos publicados em agent-build-loop (o gancho),
// automated-playtest (os comandos e testes/build.mjs), threejs-workflow (captura.mjs) e mesh-quantization (o loader).
// Precisa de npm install na bancada e do Chromium do Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { BANCADA, listarSkills, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

const skill = (nome) => readFileSync(join(listarSkills().find((s) => s.nome === nome).dir, 'SKILL.md'), 'utf8');
const lidos = new Set();
const bloco = (texto, lingua, contem) => {
  const achado = [...texto.matchAll(new RegExp('```' + lingua + '[^\\n]*\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]).find((b) => b.includes(contem));
  assert.ok(achado, `não achei o bloco ${lingua} com "${contem}"`);
  lidos.add(achado);
  return achado;
};
let jogo;
const node = (...args) => rodar(process.execPath, args, 120000, { cwd: jogo });   // folga para máquina ocupada: sozinho, o mais demorado leva 16 s, porque espera 15 por um gancho que não existe

before(async () => {
  jogo = pastaTemporaria('forja-vite-');
  symlinkSync(join(BANCADA, 'node_modules'), join(jogo, 'node_modules'), 'junction');
  mkdirSync(join(jogo, 'testes'));
  writeFileSync(join(jogo, 'package.json'), '{"type":"module"}');
  writeFileSync(join(jogo, 'index.html'), '<!doctype html><link rel="icon" href="data:,"><canvas></canvas><script type="module" src="/main.js"></script>');
  writeFileSync(join(jogo, 'main.js'), `
const teclas = new Set(), jogador = { x: 0, noChao: true, vida: 3, pos: { toArray: () => [jogador.x, 0, 0] } };
addEventListener('keydown', (e) => teclas.add(e.code)); addEventListener('keyup', (e) => teclas.delete(e.code));
let seguidos = 0, adiantou = false;
const atualizar = (dt) => { adiantou ||= ++seguidos >= 120; if (teclas.has('KeyD')) jogador.x += 4 * dt; };
const desenhar = () => { document.body.style.background = adiantou ? 'rgb(0,200,0)' : 'rgb(200,0,0)'; }; // verde só com 120 passos de uma vez, como avancar(120) faz: 2 s com a página aberta, em máquina lenta, não contam
const quadro = () => { atualizar(1 / 60); desenhar(); seguidos = 0; requestAnimationFrame(quadro); }; quadro();
${bloco(skill('agent-build-loop'), 'js', 'window.__jogo')}`);
  const playtest = skill('automated-playtest');
  writeFileSync(join(jogo, 'testes', 'build.mjs'), bloco(playtest, 'js', '// testes/build.mjs'));
  for (const linha of bloco(playtest, 'bash', 'npx vite build').split('\n').filter((l) => l.startsWith('npx vite '))) {
    const r = await node(join(BANCADA, 'node_modules', 'vite', 'bin', 'vite.js'), ...linha.split(' ').slice(2));
    assert.equal(r.status, 0, r.texto);
  }
});
after(() => apagarPasta(jogo));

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

test('threejs-workflow: captura.mjs fotografa o jogo 2 s à frente', async (t) => {
  writeFileSync(join(jogo, 'captura.mjs'), bloco(skill('threejs-workflow'), 'js bancada', '// captura.mjs'));
  const { preview } = await import('vite'), site = await preview({ root: jogo, build: { outDir: 'dist-teste' }, logLevel: 'error' });
  const r = await node('captura.mjs', site.resolvedUrls.local[0], 'captura.png');
  await site.close();
  assert.equal(r.status, 0, r.texto);
  const navegador = await createRequire(import.meta.url)('playwright').chromium.launch({ executablePath: process.env.CHROMIUM || undefined }); t.after(() => navegador.close());   // aberto depois de uma falha, ele seguraria o processo para sempre
  const p = await navegador.newPage();
  const cor = await p.evaluate(async (png) => {
    const img = new Image(); img.src = png; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return [img.width, img.height, ...g.getImageData(img.width / 2, img.height - 20, 1, 1).data];
  }, `data:image/png;base64,${readFileSync(join(jogo, 'captura.png')).toString('base64')}`);
  assert.deepEqual(cor.slice(0, 5), [1280, 720, 0, 200, 0], 'a captura não mostra o jogo 2 s à frente');
});

test('mesh-quantization: o loader publicado abre um GLB comprimido com meshopt', async () => {
  const publicado = bloco(skill('mesh-quantization'), 'js bancada', 'GLTFLoader'), glb = join(BANCADA, 'testes', 'arquivos', 'chao-meshopt.glb');
  const abrir = (codigo) => { writeFileSync(join(jogo, 'abrir.mjs'), `import { readFileSync } from 'node:fs';\n${codigo}
const b = readFileSync(${JSON.stringify(glb)}), g = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
let n = 0; g.scene.traverse((o) => { n += o.geometry?.attributes.position.count ?? 0; }); console.log('vértices ' + n);`); return node('abrir.mjs'); };
  const certo = await abrir(publicado), semDecoder = await abrir(publicado.replace(/\.setMeshoptDecoder\(\w+\)/, ''));
  assert.match(certo.texto, /vértices 169/, `o loader não abriu o GLB: ${certo.texto}`);
  assert.match(semDecoder.texto, /setMeshoptDecoder/, 'sem o decoder, o arquivo deveria falhar');
});

test('todo bloco com a origem "bancada" foi lido e executado por um dos testes acima', () => {
  for (const s of listarSkills()) for (const [, codigo] of readFileSync(join(s.dir, 'SKILL.md'), 'utf8').matchAll(/```\w+ bancada\n([\s\S]*?)```/g)) assert.ok(lidos.has(codigo), `${s.nome}: bloco marcado "bancada" que nenhum teste roda:\n${codigo.slice(0, 120)}`);
});
