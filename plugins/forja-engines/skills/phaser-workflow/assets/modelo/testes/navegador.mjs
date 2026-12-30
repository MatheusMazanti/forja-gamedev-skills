// Abre o build no Chromium e prova que o jogo funciona. Uso: npm run teste, que faz antes o build com o gancho window.__jogo.
import { chromium } from 'playwright';
import { preview } from 'vite';

const falhas = [], certo = (ok, caso) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${caso}`); if (!ok) falhas.push(caso); };
const site = await preview({ build: { outDir: 'dist-teste' }, logLevel: 'error' }), url = site.resolvedUrls.local[0];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });

/** Abre o jogo com o relógio na mão do teste. Date, performance.now e requestAnimationFrame só andam com runFor. */
async function abrir(tela, preparar = () => {}) {
  const c = await b.newContext(tela), p = await c.newPage(), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  await preparar(p);
  await p.clock.install({ time: 0 }); // antes do goto
  await p.goto(url);
  return { p, erros, andar: (ms) => p.clock.runFor(ms), ler: (f, x) => p.evaluate(f, x) };
}
const pronto = (p) => p.waitForFunction(() => window.__jogo?.game.scene.isActive('Jogo') && window.__jogo.estado().noChao, null, { timeout: 15000 });
const parar = async (p) => p.clock.pauseAt(await p.evaluate(() => Date.now()) + 100); // daqui em diante, o tempo só anda com runFor

{ // teclado, física, câmera, moeda, HUD
  const { p, erros, andar, ler } = await abrir({ viewport: { width: 1280, height: 720 } });
  await pronto(p); await parar(p);
  certo(await ler(() => __jogo.game.renderer.type) === 2, 'o jogo usa WebGL, e não o Canvas');
  certo(await ler(() => __jogo.game.sound.locked), 'antes do primeiro toque, o som está preso');
  const antes = await ler(() => __jogo.estado());
  await p.keyboard.down('KeyD'); await andar(1000);
  const depois = await ler(() => __jogo.estado());
  certo(Math.abs(depois.x - antes.x - 90) < 4, `em 1 s com D, o herói anda 90 px (andou ${(depois.x - antes.x).toFixed(1)})`);
  await andar(500);
  certo((await ler(() => __jogo.estado())).moedas === 1, 'a primeira moeda foi pega');
  await p.keyboard.up('KeyD');
  await p.screenshot({ path: 'dist-teste/jogo.png' });
  await p.keyboard.press('Space'); await andar(50); // aperta e solta sem nenhum quadro no meio
  certo(!(await ler(() => __jogo.estado())).noChao, 'um toque mais curto que um quadro ainda pula');
  certo(!(await ler(() => __jogo.game.sound.locked)), 'depois da primeira tecla, o som está solto');
  await andar(1000);

  // A troca de cena não pode deixar nada para trás.
  const antes10 = await ler(() => __jogo.sobras());
  for (let i = 0; i < 10; i++) { await ler(() => { __jogo.cena('Jogo').scene.restart(); }); await andar(100); } // com chaves: sem elas, o evaluate devolve o jogo inteiro, e copiar isso leva segundos
  const cresceu = Object.entries(await ler(() => __jogo.sobras())).filter(([nome, n]) => n > antes10[nome]).map(([nome, n]) => `${nome} foi de ${antes10[nome]} para ${n}`);
  certo(!cresceu.length, `reiniciar a cena 10 vezes não deixa ouvinte, imagem nem som ${cresceu.join(', ')}`);
  certo(await ler(() => __jogo.game.scene.isActive('Hud')), 'o HUD volta depois do restart');

  await ler(() => dispatchEvent(new Event('blur'))); await andar(100);
  const parado = await ler(() => __jogo.estado().x);
  await p.keyboard.down('KeyD'); await andar(500);
  certo(await ler(() => __jogo.game.scene.isActive('Pausa')) && await ler(() => __jogo.estado().x) === parado, 'perder o foco pausa o jogo');
  await p.keyboard.up('KeyD'); await p.keyboard.press('KeyP'); await andar(100); await p.keyboard.down('KeyD'); await andar(500); await p.keyboard.up('KeyD');
  certo(await ler(() => __jogo.estado().x) > parado + 30, 'P tira da pausa');
  await ler(() => { __jogo.cena('Jogo').scene.start('Pausa'); }); await andar(100);
  certo(!(await ler(() => __jogo.game.scene.isActive('Hud'))), 'sair do jogo fecha o HUD');
  certo(!erros.length, `nenhum erro no console${erros.length ? `: ${erros.join(' | ')}` : ''}`);
}

{ // celular: escala inteira e dois dedos ao mesmo tempo
  const { p, andar, ler } = await abrir({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await pronto(p); await parar(p);
  const q = await ler(() => { const r = __jogo.game.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), z = q.w / 320;
  certo(Number.isInteger(z) && q.x >= 0 && q.y >= 0 && q.w <= 844 && q.h <= 390, `no celular, o jogo cabe inteiro e aumenta ${z}x`);
  const dedo = (x, y, id) => ({ x: q.x + x * z, y: q.y + y * z, id }), cdp = await p.context().newCDPSession(p), toque = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const antes = await ler(() => __jogo.estado().x);
  await toque('touchStart', dedo(78, 154, 1)); await andar(200);
  await toque('touchStart', dedo(78, 154, 1), dedo(290, 154, 2)); await andar(100);
  const e = await ler(() => __jogo.estado());
  certo(e.x > antes + 20 && !e.noChao, 'um dedo anda enquanto o outro pula');
  await p.screenshot({ path: 'dist-teste/celular.png' });
  await toque('touchEnd', dedo(78, 154, 1)); await andar(50);
  await toque('touchMove', dedo(28, 154, 1)); await andar(200);
  certo((await ler(() => __jogo.cena('Jogo').partida.vx)) < 0, 'deslizar o dedo de um botão para o outro troca a direção');
  await toque('touchEnd'); await andar(50);
  certo((await ler(() => __jogo.cena('Jogo').partida.vx)) === 0, 'tirar o dedo para o herói');
}

{ // arquivo que falta, e servidor que devolve uma página no lugar dele
  for (const [caso, resposta] of [['com 404', { status: 404 }], ['com uma página no lugar', { status: 200, contentType: 'text/html', body: '<!doctype html>' }]]) {
    const { p } = await abrir({}, (p) => p.route('**/blocos.svg', (r) => r.fulfill(resposta)));
    await p.waitForSelector('#erro:not([hidden])', { timeout: 15000 }).catch(() => {});
    certo(/blocos/.test(await p.textContent('#erro')), `${caso}, a tela diz qual arquivo faltou`);
  }
}

await b.close(); await site.close();
if (falhas.length) { console.error(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log('\ntudo certo. Olhe a captura em dist-teste/jogo.png');
