// Joga no Chromium com teclado, dois dedos, celular que gira e quadro de outro site.
// Uso: npm i -D playwright && npx playwright install chromium && node testes/navegador.mjs
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)), FOTOS = join(RAIZ, 'capturas'), falhas = [];
const certo = (ok, caso) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${caso}`); if (!ok) falhas.push(caso); };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wav': 'audio/wav' };
const servidor = createServer((q, r) => {                                  // em uma subpasta, como em um portal: caminho que começa com "/" quebra aqui
  const arquivo = join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace('/jogos/meu-jogo/', '/').replace(/\/$/, '/index.html'));
  if (!q.url.startsWith('/jogos/meu-jogo/') || !existsSync(arquivo)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(readFileSync(arquivo));
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const URL_DO_JOGO = `http://127.0.0.1:${servidor.address().port}/jogos/meu-jogo/`;
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=document-user-activation-required'] });   // o bloqueio de som que a pessoa tem
mkdirSync(FOTOS, { recursive: true });
process.on('uncaughtException', (e) => { console.log(`FALHOU o teste parou: ${e.message.split('\n')[0]}`); process.exit(1); });

async function abrir(opcoes, endereco = `${URL_DO_JOGO}?teste`, preparar = () => {}) {
  const p = await (await navegador.newContext(opcoes)).newPage(), erros = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  await preparar(p); await p.goto(endereco);
  return { p, erros, ler: (f, x) => p.evaluate(f, x), ate: (f) => p.waitForFunction(f, null, { timeout: 8000 }).then(() => true, () => false) };
}
const aberta = (nome) => `window.__jogo?.telas.aberta === '${nome}'`;

{ // computador: teclado, pausa, som, fim e recorde
  const { p, erros, ler, ate } = await abrir({ viewport: { width: 1280, height: 720 } });
  certo(await ate(aberta('titulo')) && await ler(() => __jogo.som.ctx === null), 'o título abre, e nenhum som foi criado antes do primeiro gesto');
  await p.screenshot({ path: join(FOTOS, 'titulo.png') });
  await p.mouse.click(20, 700); await p.keyboard.press('Enter');
  certo(await ate(aberta('jogo')), 'Enter começa, mesmo depois de um clique no cenário');
  certo(await ate(() => __jogo.som.ctx?.state === 'running'), 'o primeiro gesto solta o som');
  await ler(() => { __jogo.estado().morcegos = []; });                      // sem inimigo, para o teste não depender da sorte
  await p.keyboard.down('KeyD'); certo(await ate(() => __jogo.estado().heroi.x > 300), 'D anda para a direita'); await p.keyboard.up('KeyD');
  await p.keyboard.press('Space'); certo(await ate(() => __jogo.estado().heroi.espera > 0), 'um toque no espaço dá um pique');
  await ler(() => { const e = __jogo.estado(); Object.assign(e.estrela, { x: e.heroi.x, y: e.heroi.y }); }); certo(await ate(() => document.getElementById('pontos').textContent === '1'), 'pegar a estrela muda o placar');
  await p.screenshot({ path: join(FOTOS, 'jogo.png') });
  await p.keyboard.press('Escape'); const tempo = await ler(() => __jogo.estado().tempo); await p.waitForTimeout(300);
  certo(await ler(aberta('pausa')) && await ler(() => __jogo.estado().tempo) === tempo, 'Esc pausa, e o tempo para');
  await p.keyboard.press('Escape'); await ate(aberta('jogo')); await ler(() => dispatchEvent(new Event('blur')));
  certo(await ler(aberta('pausa')), 'perder o foco pausa');
  await p.keyboard.press('Space'); certo(await ate(aberta('jogo')), 'espaço no botão com foco continua');
  await p.keyboard.down('Space');                                          // perde com o espaço preso, como quem martela o botão
  await ler(() => { const e = __jogo.estado(); e.pontos = 7; e.morcegos.push({ x: e.heroi.x, y: e.heroi.y, ax: 0, ay: 0, vx: 0, vy: 0 }); });
  await ate(aberta('fim')); await p.keyboard.up('Space'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  certo(await ler(aberta('fim')), 'o botão martelado na hora da derrota não pula o resultado');
  await p.waitForTimeout(400); await p.screenshot({ path: join(FOTOS, 'fim.png') });
  await p.reload(); await ate(aberta('titulo'));
  certo(await p.textContent('#titulo [data-recorde]') === '7', 'o recorde continua lá depois de recarregar');
  certo(!erros.length, `nenhum erro no console ${erros.join(' | ')}`);
}

{ // celular: nitidez, dois dedos, pausa com o dedo na tela e rotação
  const { p, erros, ler, ate } = await abrir({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ate(aberta('titulo')); await ler(() => document.body.insertAdjacentHTML('beforeend', '<div style="position: fixed; inset: 0" id="faixa"></div>'));   // como a faixa de toque de input-handling
  await p.tap('#titulo [data-acao="jogar"]').catch(() => {}); const abriu = await ate(aberta('jogo')); await ler(() => document.getElementById('faixa').remove()); await ler(() => { __jogo.estado().morcegos = []; });
  certo(abriu && await ate(() => __jogo.som.ctx?.state === 'running'), 'o primeiro toque solta o som, e o menu fica por cima da faixa de toque');
  const cdp = await p.context().newCDPSession(p), tocar = (type, ...dedos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: dedos.map(([id, x, y]) => ({ id, x, y })) });
  await tocar('touchStart', [1, 100, 600]); await tocar('touchMove', [1, 150, 600]);
  certo(await ate(() => __jogo.estado().heroi.x > 300), 'arrastar no lado esquerdo anda');
  await tocar('touchStart', [1, 150, 600], [2, 300, 600]); certo(await ate(() => __jogo.estado().heroi.espera > 0), 'o segundo dedo, no lado direito, dá um pique');
  await p.screenshot({ path: join(FOTOS, 'celular.png') });
  await tocar('touchEnd', [2, 300, 600]); const b = await p.locator('#placar button').boundingBox();
  await tocar('touchStart', [1, 150, 600], [3, b.x + 20, b.y + 20]); certo(await ate(aberta('pausa')), 'o botão de pausa funciona com o outro dedo na tela'); await tocar('touchEnd', [1, 150, 600], [3, b.x + 20, b.y + 20]);
  const medir = () => ler(() => { const { canvas, l, a } = __jogo.tela; return [canvas.width / innerWidth, canvas.height / innerHeight, Math.min(l, a), document.documentElement.scrollWidth <= innerWidth]; });
  const emPe = await medir(); await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(200); const deitado = await medir();
  certo([emPe, deitado].every(([l, a, lado, cabe]) => l === 2 && a === 2 && Math.abs(lado - 270) < 1e-6 && cabe), `em pé e deitado, 2 pixels por ponto e o mesmo mundo no lado menor (${emPe} e ${deitado})`);
  await p.tap('#pausa button'); await ate(aberta('jogo')); await p.screenshot({ path: join(FOTOS, 'celular-deitado.png') });
  certo(!erros.length, `nenhum erro no console do celular ${erros.join(' | ')}`);
}

{ // onde o jogo costuma ficar branco
  const { p, erros } = await abrir({ viewport: { width: 900, height: 560 } });
  await p.setContent(`<iframe sandbox="allow-scripts" width="0" height="0" src="${URL_DO_JOGO}?teste"></iframe>`);
  const q = p.frames()[1]; const ate = (nome) => q.waitForFunction(aberta(nome)).then(() => true, () => false), abriu = await ate('titulo');
  await p.evaluate(() => Object.assign(document.querySelector('iframe'), { width: 800, height: 450 }));
  if (abriu) await q.click('#titulo button');
  certo(abriu && await ate('jogo') && !erros.length, `abre no quadro de outro site, que nasce com tamanho zero e não deixa guardar ${erros.join(' | ')}`);

  const parou = await abrir({}); await parou.ate(aberta('titulo')); await parou.ler(() => { __jogo.telas.ir('jogo'); __jogo.estado().morcegos = []; });
  await parou.p.addScriptTag({ url: 'data:text/javascript,throw new Error("anúncio")' }); await parou.p.waitForTimeout(100); const seguiu = await parou.ler(aberta('jogo'));
  await parou.ler(() => { __jogo.estado().morcegos = null; });
  certo(seguiu && await parou.ate(() => document.getElementById('aviso').textContent.includes('O jogo parou')), 'erro no meio do jogo aparece na tela, e o erro de um anúncio não o para');
  const faltou = await abrir({}, URL_DO_JOGO, (pg) => pg.route('**/estrela.png', (r) => r.fulfill({ status: 404 })));
  certo(await faltou.ate(() => document.getElementById('aviso').textContent.includes('arte/estrela.png')), 'imagem que faltou aparece pelo nome');
  const semCodigo = await abrir({}, URL_DO_JOGO, (pg) => pg.route('**/laco.js', (r) => r.fulfill({ status: 404 })));
  certo(await semCodigo.ate(() => document.getElementById('aviso').textContent.includes('não carregou')), 'arquivo de código que faltou não deixa a tela muda');
  const doisCliques = await abrir({}, new URL('../index.html', import.meta.url).href);
  certo(await doisCliques.ate(() => document.getElementById('aviso').textContent.includes('http.server')), 'aberto com dois cliques, sem servidor, diz o que fazer');
}

await navegador.close(); servidor.close();
if (falhas.length) { console.error(`${falhas.length} casos falharam`); process.exit(1); }
