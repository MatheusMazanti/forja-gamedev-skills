// Monta o modelo de phaser-workflow com o Vite, joga nele com o Phaser de verdade e confere as medidas que o texto publica.
// Precisa de npm install na bancada (com o phaser) e do Chromium do Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BANCADA, listarSkills, rodar, emParalelo, pastaTemporaria, apagarPasta } from '../comum.mjs';

const SKILL = listarSkills().find((s) => s.nome === 'phaser-workflow').dir, PHASER = join(BANCADA, 'node_modules', 'phaser');
const VITE = join(BANCADA, 'node_modules', 'vite', 'bin', 'vite.js');
let raiz, n = 0;

/** Copia o modelo, estraga se pedirem, faz o build de teste e roda testes/navegador.mjs. */
async function jogar(arquivo, de, para) {
  const dir = join(raiz, `m${n++}`), node = (...args) => rodar(process.execPath, args, 120000, { cwd: dir });
  cpSync(join(SKILL, 'assets', 'modelo'), dir, { recursive: true });
  symlinkSync(join(BANCADA, 'node_modules'), join(dir, 'node_modules'), 'junction');
  if (arquivo) {
    const f = join(dir, arquivo), texto = readFileSync(f, 'utf8');
    assert.equal(texto.split(de).length, 2, `o trecho a estragar aparece uma vez em ${arquivo}: ${de}`);
    writeFileSync(f, texto.replace(de, () => para));
  }
  const build = await node(VITE, 'build', '--mode', 'teste', '--outDir', 'dist-teste', '--logLevel', 'warn');
  assert.equal(build.status, 0, build.texto);
  return { dir, node, ...await node('testes/navegador.mjs') };
}

before(() => { raiz = pastaTemporaria('forja-phaser-'); });
after(() => apagarPasta(raiz));

test('o modelo passa em testes/navegador.mjs, e o build publicado não leva o gancho', async () => {
  const r = await jogar();
  assert.equal(r.status, 0, r.texto);
  assert.equal((r.texto.match(/^ok /gm) ?? []).length, 18, r.texto);
  const publicado = await r.node(VITE, 'build', '--logLevel', 'warn');
  assert.equal(publicado.status, 0, publicado.texto);
  const html = readFileSync(join(r.dir, 'dist', 'index.html'), 'utf8'), js = readFileSync(join(r.dir, 'dist', /src="\.\/([^"]+\.js)"/.exec(html)[1]), 'utf8');
  assert.ok(!js.includes('__jogo'), 'window.__jogo foi parar no build publicado');
});

// O teste do teste: cada estrago reprova pelo caso certo.
const ESTRAGOS = [
  ['src/ponte.mjs', "cena.events.once('shutdown', () => emissor.off(evento, funcao, cena));", '', 'reiniciar a cena 10 vezes não deixa ouvinte'],
  ['src/ponte.mjs', "load.on('addfile', (chave, tipo) => faltam.add(`${tipo} ${chave}`));", "load.on('loaderror', (f) => faltam.add(`${f.type} ${f.key}`));", 'com uma página no lugar, a tela diz qual arquivo faltou'],
  ['src/main.js', 'activePointers: 3, ', '', 'um dedo anda enquanto o outro pula'],
  ['src/main.js', ', snap: tamanho, min: tamanho', '', 'no celular, o jogo cabe inteiro'],
  ['src/main.js', 'type: Phaser.WEBGL', 'type: Phaser.CANVAS', 'o jogo usa WebGL'],
  ['src/entrada.js', "keyboard.addKey(nome).on('down', this.pular, this);", "{ const t = keyboard.addKey(nome); cena.events.on('update', () => { if (t.isDown) this.pular(); }); }", 'um toque mais curto que um quadro ainda pula'],
  ['src/cenas/jogo.js', "this.events.once('shutdown', () => this.scene.stop('Hud'));", '', 'sair do jogo fecha o HUD'],
  ['src/cenas/jogo.js', "ligar(this, this.game.events, 'blur', this.pausar);", '', 'perder o foco pausa o jogo'],
  ['src/cenas/jogo.js', 'delta / 1000', 'delta / 500', 'em 1 s com D, o herói anda 90 px'],
];
test('o teste do modelo reprova quando alguém desfaz cada cuidado', async () => {
  const saidas = await emParalelo(ESTRAGOS, 3, ([arquivo, de, para]) => jogar(arquivo, de, para));
  saidas.forEach((r, i) => assert.ok(r.status !== 0 && r.texto.split('\n').some((l) => l.startsWith('FALHOU') && l.includes(ESTRAGOS[i][3])), `estragar ${ESTRAGOS[i][0]} (${ESTRAGOS[i][1].slice(0, 50)}) não reprovou "${ESTRAGOS[i][3]}":\n${r.texto}`));
});

// As medidas do texto, direto no Phaser instalado.
let navegador, servidor, pagina;
before(async () => {
  servidor = createServer((q, r) => {
    if (q.url === '/phaser.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(readFileSync(join(PHASER, 'dist', 'phaser.esm.js'))); return; }
    r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><link rel="icon" href="data:,"><div id="jogo"></div>'); // como o Vite: página com 200 para o que falta
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => servidor.once('listening', ok));
  navegador = await createRequire(import.meta.url)('playwright').chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  pagina = await navegador.newPage();
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/`);
  await pagina.evaluate(async () => {
    window.Phaser = (await import('/phaser.js')).default;
    /** Cria um jogo com uma cena, para o laço e devolve { g, s, andar(quadros, ms) }. */
    window.criar = (extra = {}, preload = () => {}) => new Promise((ok) => {
      const g = new Phaser.Game({ type: Phaser.WEBGL, width: 320, height: 180, parent: 'jogo', banner: false, audio: { noAudio: true }, physics: { default: 'arcade' }, ...extra, scene: { preload, create() {
        if (this.pronta) return; this.pronta = true;
        this.make.graphics().fillStyle(0xffffff).fillRect(0, 0, 16, 16).generateTexture('q', 16, 16);
        setTimeout(() => { g.loop.sleep(); let t = g.loop.lastTime; ok({ g, s: this, andar: (n, ms = 1000 / 60) => { for (let i = 0; i < n; i++) g.step(t += ms, ms); } }); });
      } } });
    });
    window.cor = (g, andar, x, y) => new Promise((ok) => { g.renderer.snapshotPixel(x, y, (c) => ok(c.red)); andar(1); });
  });
});
after(async () => { await navegador?.close(); servidor?.close(); });
const medir = (f) => pagina.evaluate(f);

test('as regras de versão do conferidor batem com o Phaser instalado', async () => {
  const { SUMIU, NOVO } = await import(pathToFileURL(join(SKILL, 'scripts', 'conferir_phaser.mjs')).href);
  const existe = (lista) => pagina.evaluate((l) => l.map((api) => api.split('.').reduce((o, k) => o?.[k], Phaser) !== undefined), lista);
  const antigas = SUMIU.map((r) => r.api).filter(Boolean), novas = NOVO.map((r) => r.api);
  assert.deepEqual((await existe(antigas)).map((x, i) => x && antigas[i]).filter(Boolean), [], 'o conferidor diz que sumiu, e existe');
  assert.deepEqual((await existe(novas)).map((x, i) => !x && novas[i]).filter(Boolean), [], 'o conferidor diz que é novo, e não existe');
});

test('o que falha em silêncio na passagem do 3 para o 4', async () => {
  const r = await medir(async () => {
    const { g, s, andar } = await criar(), saida = {}, grupo = s.add.group([s.add.image(300, 170, 'q')]);
    saida.entries = grupo.children.entries.length; saida.pi2 = typeof Phaser.Math.PI2; saida.tau = Phaser.Math.TAU === Math.PI * 2; saida.tint = s.add.image(300, 170, 'q').setTintFill(1);
    s.add.image(40, 40, 'q').setMask(s.make.graphics().fillRect(200, 0, 4, 4).createGeometryMask()); andar(1); saida.mascara = await cor(g, andar, 40, 40);
    const a = s.add.renderTexture(100, 0, 64, 64).setOrigin(0).draw('q', 32, 32); andar(1); saida.semRender = await cor(g, andar, 132, 32);
    a.render(); andar(1); saida.centro = await cor(g, andar, 126, 26); saida.canto = await cor(g, andar, 145, 45); g.destroy(true); return saida;
  });
  assert.deepEqual(r, { entries: 0, pi2: 'undefined', tau: true, tint: undefined, mascara: 255, semRender: 0, centro: 255, canto: 0 });
});

test('arquivo trocado por página conta como carregado, sem loaderror', async () => {
  const r = await medir(async () => {
    const saida = { erros: 0 };
    const { g, s } = await criar({}, function () { this.load.image('x', 'x.png'); this.load.on('loaderror', () => { saida.erros++; }); this.load.on('complete', (_, certos, ruins) => Object.assign(saida, { certos, ruins })); });
    saida.existe = s.textures.exists('x'); g.destroy(true); return saida;
  });
  assert.deepEqual(r, { erros: 0, certos: 1, ruins: 0, existe: false });
});

test('Arcade: a queda atravessa o bloco acima de tileBias x 60 px/s, e killAndHide deixa o corpo ligado', async () => {
  const r = await medir(async () => {
    const { g, s, andar } = await criar(), saida = {}, mapa = s.make.tilemap({ data: Array.from({ length: 12 }, (_, y) => Array(20).fill(y === 11 ? 0 : -1)), tileWidth: 16, tileHeight: 16 });
    const chao = mapa.createLayer(0, mapa.addTilesetImage('q')); chao.setCollision(0);
    const passaram = (bias, v) => { let total = 0; s.physics.world.TILE_BIAS = bias; for (let i = 0; i < 40; i++) { const c = s.physics.add.image(100, 20 + i * 0.8, 'q'); s.physics.add.collider(c, chao); c.setVelocityY(v); andar(16); if (c.body.bottom > 177) total++; c.destroy(); } return total; };
    saida.no960 = passaram(16, 960); saida.no1200 = passaram(16, 1200) > 0; saida.bias20 = passaram(20, 1200);
    let acertos = 0; const alvo = s.physics.add.staticImage(300, 40, 'q'), tiros = s.physics.add.group({ defaultKey: 'q' }); s.physics.add.overlap(tiros, alvo, () => acertos++);
    const t = tiros.get(300, 40); andar(1); acertos = 0; tiros.killAndHide(t); andar(5); saida.escondido = acertos; t.disableBody(true, true); acertos = 0; andar(5); saida.desligado = acertos; g.destroy(true); return saida;
  });
  assert.deepEqual(r, { no960: 0, no1200: true, bias20: 0, escondido: 5, desligado: 0 });
});

test('o relógio: começo em câmera lenta, e tween que ignora o passo', async () => {
  const r = await medir(async () => {
    const tres = async (smoothStep) => { const { g, s } = await criar({ fps: { smoothStep } }); let soma = 0, t = performance.now(); s.events.on('update', (_, d) => { soma += d; }); g.loop.focus(); g.loop.lastTime = t; for (let i = 0; i < 60; i++) g.loop.step(t += 50); g.destroy(true); return Math.round(soma / 100) / 10; };
    const saida = { com: await tres(true), sem: await tres(false) }, { g, s, andar } = await criar(), alvo = { x: 0 };
    s.tweens.add({ targets: alvo, x: 100, duration: 1000 }); andar(60); saida.tween = alvo.x < 50; g.destroy(true); return saida;
  });
  assert.deepEqual(r, { com: 1, sem: 3, tween: true });
});
