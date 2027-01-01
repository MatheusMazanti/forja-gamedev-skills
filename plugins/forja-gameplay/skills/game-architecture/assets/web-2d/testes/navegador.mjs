// Joga no Chromium com teclado, dois dedos, celular que gira e quadro de outro site.
// Uso: npm i -D playwright && npx playwright install chromium && node testes/navegador.mjs
// A máquina pode ser lenta: espere a condição ou conte quadros, e nunca milissegundos. O que dura pouco fica anotado em window.diario.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)), FOTOS = join(RAIZ, 'capturas'), falhas = [], PAROU = new Error('um caso falhou');
const LIMITE = 30000;                                                      // ms até desistir de uma condição. É folga: nenhum caso precisa dela para passar
const dizer = (ok, caso) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${caso}`); if (!ok) falhas.push(caso); };
const certo = (ok, caso) => { dizer(ok, caso); if (!ok) throw PAROU; };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wav': 'audio/wav' };
const PORTAL = '<!doctype html><link rel="icon" href="data:,"><iframe sandbox="allow-scripts" width="0" height="0" src="/jogos/meu-jogo/?teste"></iframe>';   // outro site: o quadro nasce com tamanho zero, e o navegador não deixa o jogo guardar nada
const servidor = createServer((q, r) => {                                  // em uma subpasta, como em um portal: caminho que começa com "/" quebra aqui
  if (q.url === '/portal') return void r.writeHead(200, { 'content-type': 'text/html' }).end(PORTAL);
  const arquivo = join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace('/jogos/meu-jogo/', '/').replace(/\/$/, '/index.html'));
  if (!q.url.startsWith('/jogos/meu-jogo/') || !existsSync(arquivo)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(readFileSync(arquivo));
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const SITE = `http://127.0.0.1:${servidor.address().port}`, URL_DO_JOGO = `${SITE}/jogos/meu-jogo/`;
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=document-user-activation-required'] });   // o bloqueio de som que a pessoa tem
mkdirSync(FOTOS, { recursive: true });

/** Lê a página pelo protocolo do navegador. O evaluate() do Playwright, o click() e o screenshot() contam como gesto da pessoa, e soltariam o som antes do primeiro toque de verdade. */
const semGesto = (cdp) => async (f, x) => {
  const { result, exceptionDetails: erro } = await cdp.send('Runtime.evaluate', { expression: typeof f === 'string' ? f : `(${f})(${JSON.stringify(x)})`, awaitPromise: true, returnByValue: true });
  if (erro) throw new Error(erro.exception?.description ?? erro.text);
  return result.value;
};
/** Como o teste olha uma página, ou o quadro dentro dela. Para dizer que algo não mudou, use quadros(n): em máquina lenta, 300 ms podem não ter quadro nenhum, e o caso passaria sem provar nada. */
const olhar = (ler) => ({
  ler,
  ate: (f) => ler(`new Promise((ok, falhar) => { let vezes = ${LIMITE / 50}; (function ver() { try { if (${typeof f === 'string' ? f : `(${f})()`}) ok(true); else if (vezes--) setTimeout(ver, 50); else ok(false); } catch (e) { falhar(e); } })(); })`).catch(() => false),
  quadros: (n) => ler((falta) => new Promise((ok) => { (function ver() { if (falta--) requestAnimationFrame(ver); else ok(); })(); }), n),
});
/** Abre uma página e segue o roteiro. No primeiro caso que falha, ele para, porque os seguintes dependem desse; as outras páginas seguem. */
async function jogar(opcoes, roteiro, { endereco = `${URL_DO_JOGO}?teste`, preparar = () => {} } = {}) {
  const contexto = await navegador.newContext(opcoes), p = await contexto.newPage(), erros = [];
  p.setDefaultTimeout(LIMITE);
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  const cdp = await contexto.newCDPSession(p);
  try { await preparar(p); await p.goto(endereco); await roteiro({ p, erros, cdp, ...olhar(semGesto(cdp)) }); }
  catch (e) { if (e !== PAROU) dizer(false, `o teste parou: ${e.message.split('\n')[0]}`); if (erros.length) console.log(`       no console: ${erros.join(' | ')}`); }
  await contexto.close();
}
const aberta = (nome) => `window.__jogo?.telas.aberta === '${nome}'`, aviso = (texto) => `document.getElementById('aviso').textContent.includes('${texto}')`;
/** Roda na página. Põe em window.diario, em ordem, cada tela que abre e cada evento do jogo. E toda partida começa sem inimigo e com a estrela longe, para o teste não depender da sorte. */
const anotar = () => {
  const { telas, som, estado } = __jogo, { ir } = telas, { tocar } = som; window.diario = [];
  telas.ir = (nome) => { if (nome === 'jogo') { estado().morcegos = []; Object.assign(estado().estrela, { x: 20, y: 20 }); } diario.push(nome); ir.call(telas, nome);
    if (nome === 'fim') { const hora = performance.now() + 300; performance.now = () => hora; } };   // daqui em diante, a derrota foi sempre há 300 ms: em qualquer máquina, o Enter chega dentro da espera
  som.tocar = (nome) => { diario.push(nome === 'pique' && estado().heroi.espera <= 0 ? 'pique sem recarga' : nome); tocar.call(som, nome); };
};

// Computador: teclado, pausa, som, fim e recorde.
await jogar({ viewport: { width: 1280, height: 720 } }, async ({ p, erros, cdp, ler, ate, quadros }) => {
  certo(await ate(aberta('titulo')) && await ler(() => __jogo.som.ctx === null), 'o título abre, e nenhum som foi criado antes do primeiro gesto');
  writeFileSync(join(FOTOS, 'titulo.png'), (await cdp.send('Page.captureScreenshot')).data, 'base64'); await ler(anotar);
  certo(!await ler(() => navigator.userActivation.hasBeenActive), 'até aqui, o navegador não viu gesto nenhum, e o som está preso de verdade');
  await p.mouse.click(20, 700); await p.keyboard.press('Enter');
  certo(await ate(aberta('jogo')), 'Enter começa, mesmo depois de um clique no cenário');
  certo(await ate(() => __jogo.som.ctx?.state === 'running'), 'o primeiro gesto solta o som');
  await p.keyboard.down('KeyD'); certo(await ate(() => __jogo.estado().heroi.x > 300), 'D anda para a direita'); await p.keyboard.up('KeyD');
  await p.keyboard.press('Space'); certo(await ate(() => diario.includes('pique')), 'um toque no espaço dá um pique');
  await ler(() => { const e = __jogo.estado(); Object.assign(e.estrela, { x: e.heroi.x, y: e.heroi.y }); }); certo(await ate(() => document.getElementById('pontos').textContent === '1'), 'pegar a estrela muda o placar');
  await p.screenshot({ path: join(FOTOS, 'jogo.png') });
  await p.keyboard.press('Escape'); const pausou = await ate(aberta('pausa')), tempo = await ler(() => __jogo.estado().tempo); await quadros(12);
  certo(pausou && await ler(() => __jogo.estado().tempo) === tempo, 'Esc pausa, e o tempo para');
  await p.keyboard.press('Escape');
  certo(await ate(aberta('jogo')) && await ler(() => { dispatchEvent(new Event('blur')); return __jogo.telas.aberta === 'pausa'; }), 'perder o foco pausa');
  await p.keyboard.press('Space'); certo(await ate(aberta('jogo')), 'espaço no botão com foco continua');
  await p.keyboard.down('Space');                                          // perde com o espaço preso, como quem martela o botão
  await ler(() => { const e = __jogo.estado(); e.pontos = 7; e.morcegos.push({ x: e.heroi.x, y: e.heroi.y, ax: 0, ay: 0, vx: 0, vy: 0 }); });
  const perdeu = await ate(aberta('fim'));
  await p.keyboard.up('Space'); await p.keyboard.press('Enter');
  certo(perdeu && await ler(() => diario.at(-1)) === 'fim', 'o botão martelado na hora da derrota não pula o resultado');
  await quadros(24); await p.screenshot({ path: join(FOTOS, 'fim.png') });
  await p.reload();
  certo(await ate(aberta('titulo')) && await p.textContent('#titulo [data-recorde]') === '7', 'o recorde continua lá depois de recarregar');
  certo(!erros.length, `nenhum erro no console ${erros.join(' | ')}`);
});

// Celular: nitidez, dois dedos, pausa com o dedo na tela e rotação.
await jogar({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, async ({ p, erros, cdp, ler, ate, quadros }) => {
  const tocar = (type, ...dedos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: dedos.map(([id, x, y]) => ({ id, x, y })) }), meio = (s) => ler(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await ate(aberta('titulo')); await ler(anotar); await ler(() => document.body.insertAdjacentHTML('beforeend', '<div style="position: fixed; inset: 0" id="faixa"></div>'));   // como a faixa de toque de input-handling
  await tocar('touchStart', [1, ...await meio('#titulo [data-acao="jogar"]')]); await tocar('touchEnd');
  certo(await ate(aberta('jogo')) && await ate(() => __jogo.som.ctx?.state === 'running'), 'o primeiro toque solta o som, e o menu fica por cima da faixa de toque');
  await ler(() => document.getElementById('faixa').remove());
  await tocar('touchStart', [1, 100, 600]); await tocar('touchMove', [1, 150, 600]);
  certo(await ate(() => __jogo.estado().heroi.x > 300), 'arrastar no lado esquerdo anda');
  await tocar('touchStart', [1, 150, 600], [2, 300, 600]); certo(await ate(() => diario.includes('pique')), 'o segundo dedo, no lado direito, dá um pique');
  await p.screenshot({ path: join(FOTOS, 'celular.png') });
  await tocar('touchEnd', [2, 300, 600]); const b = await p.locator('#placar button').boundingBox();
  await tocar('touchStart', [1, 150, 600], [3, b.x + 20, b.y + 20]); certo(await ate(aberta('pausa')), 'o botão de pausa funciona com o outro dedo na tela'); await tocar('touchEnd', [1, 150, 600], [3, b.x + 20, b.y + 20]);
  const medir = () => ler(() => { const { canvas, l, a } = __jogo.tela; return [canvas.width / innerWidth, canvas.height / innerHeight, Math.min(l, a), document.documentElement.scrollWidth <= innerWidth]; });
  const emPe = await medir(); await p.setViewportSize({ width: 844, height: 390 }); await ate(() => innerWidth === 844 && innerHeight === 390); await quadros(2); const deitado = await medir();   // o jogo mede a tela no começo de cada quadro
  certo([emPe, deitado].every(([l, a, lado, cabe]) => l === 2 && a === 2 && Math.abs(lado - 270) < 1e-6 && cabe), `em pé e deitado, 2 pixels por ponto e o mesmo mundo no lado menor (${emPe} e ${deitado})`);
  await p.tap('#pausa button'); await ate(aberta('jogo')); await p.screenshot({ path: join(FOTOS, 'celular-deitado.png') });
  certo(!erros.length, `nenhum erro no console do celular ${erros.join(' | ')}`);
});

// Onde o jogo costuma ficar branco, uma página para cada caso.
let abriu;                                                                 // no quadro, quem avisa que o título abriu é a página, pelo console: ler() e ate() valem como gesto da pessoa, e antes do título esconderiam o erro de focar sem gesto
await jogar({ viewport: { width: 900, height: 560 } }, async ({ p, erros }) => {
  const titulo = await abriu, q = p.frames()[1], { ler, ate, quadros } = olhar((f, x) => q.evaluate(f, x));
  await p.evaluate(() => Object.assign(document.querySelector('iframe'), { width: 800, height: 450 }));
  if (titulo) {                                                            // o jogo já responde, mas a imagem do quadro pode não ter chegado à tela, e o clique cairia na página de fora: o mouse passeia até o quadro o sentir
    await ler(() => addEventListener('pointermove', () => { window.sentiu = true; }));
    for (let i = 0; i < 1000 && !await ler(() => window.sentiu); i++) await p.mouse.move(100 + i % 2, 100);
    await q.click('#titulo button');
  }
  const comecou = titulo && await ate(aberta('jogo')); if (comecou) await quadros(6);
  certo(comecou && !erros.length, `abre no quadro de outro site, que nasce com tamanho zero e não deixa guardar ${erros.join(' | ')}`);
}, { endereco: `${SITE}/portal`, async preparar(p) {
  abriu = p.waitForEvent('console', { predicate: (m) => m.text() === 'tela: titulo', timeout: LIMITE }).then(() => true, () => false);
  await p.addInitScript(() => new MutationObserver(() => console.log(`tela: ${document.body.dataset.tela}`)).observe(document, { subtree: true, attributeFilter: ['data-tela'] }));
} });

await jogar({}, async ({ p, ler, ate }) => {
  await ate(aberta('titulo')); await ler(anotar); await ler(() => { __jogo.telas.ir('jogo'); addEventListener('error', () => { window.deuErro = true; }); });
  await p.addScriptTag({ url: 'data:text/javascript,throw new Error("anúncio")' }); const seguiu = await ate(() => window.deuErro) && await ler(aberta('jogo'));
  await ler(() => { __jogo.estado().morcegos = null; });
  certo(seguiu && await ate(aviso('O jogo parou')), 'erro no meio do jogo aparece na tela, e o erro de um anúncio não o para');
});
const semArquivo = (nome) => ({ endereco: URL_DO_JOGO, preparar: (p) => p.route(`**/${nome}`, (r) => r.fulfill({ status: 404 })) });
await jogar({}, async ({ ate }) => certo(await ate(aviso('arte/estrela.png')), 'imagem que faltou aparece pelo nome'), semArquivo('estrela.png'));
await jogar({}, async ({ ate }) => certo(await ate(aviso('não carregou')), 'arquivo de código que faltou não deixa a tela muda'), semArquivo('laco.js'));
await jogar({}, async ({ ate }) => certo(await ate(aviso('http.server')), 'aberto com dois cliques, sem servidor, diz o que fazer'), { endereco: new URL('../index.html', import.meta.url).href });

await navegador.close(); servidor.close();
if (falhas.length) { console.error(`${falhas.length} casos falharam`); process.exit(1); }
