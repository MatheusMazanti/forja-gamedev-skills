// Abre o build no Chromium e prova que o jogo funciona. Uso: npm run teste, que faz antes o build com o gancho window.__jogo.
import { chromium } from 'playwright';
import { preview } from 'vite';

const LIMITE = 60000; // ms até desistir de uma condição. É folga para máquina ocupada: nenhum caso precisa dela para passar
const falhas = [], certo = (ok, caso) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${caso}`); if (!ok) falhas.push(caso); };
const site = await preview({ build: { outDir: 'dist-teste' }, logLevel: 'error' }), url = site.resolvedUrls.local[0];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });

/** Abre o jogo com o relógio na mão do teste. Date, performance.now e requestAnimationFrame só andam com runFor. */
async function abrir(tela, preparar = () => {}) {
  const c = await b.newContext(tela), p = await c.newPage(), erros = [];
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  c.setDefaultTimeout(LIMITE);
  await preparar(p);
  await p.clock.install({ time: 0 }); // antes do goto
  await p.goto(url);
  const andar = (ms) => p.clock.runFor(ms), ler = (f, x) => p.evaluate(f, x);
  /** Para o som, que corre no tempo real, e não no do teste: anda o jogo até a condição valer. */
  const ate = async (f) => { for (const fim = Date.now() + LIMITE; Date.now() < fim; await andar(50)) if (await ler(f)) return true; return false; };
  return { p, erros, andar, ler, ate };
}
const pronto = (p) => p.waitForFunction(() => window.__jogo?.game.scene.isActive('Jogo') && window.__jogo.estado().noChao);
/** Daqui em diante, o tempo só anda com runFor. */
async function parar(p) {
  for (let folga = 100; ; folga *= 5) try { return await p.clock.pauseAt(await p.evaluate(() => Date.now()) + folga); } catch (e) { if (folga > 1000 || !e.message.includes('to the past')) throw e; } // máquina ocupada: entre ler e parar, o relógio passou do ponto
}

{ // teclado, física, câmera, moeda, HUD, som, recomeço e troca de cena
  const { p, erros, andar, ler, ate } = await abrir({ viewport: { width: 1280, height: 720 } });
  await pronto(p); await parar(p);
  certo(await ler(() => __jogo.game.renderer.type) === 2, 'o jogo usa WebGL, e não o Canvas');
  certo(await ler(() => __jogo.game.sound.locked), 'antes do primeiro toque, o som está preso');
  const antes = await ler(() => __jogo.estado()), sobras = await ler(() => __jogo.sobras());
  await p.keyboard.down('KeyD'); await andar(1000);
  const depois = await ler(() => __jogo.estado());
  certo(Math.abs(depois.x - antes.x - 90) < 4, `em 1 s com D, o herói anda 90 px (andou ${(depois.x - antes.x).toFixed(1)})`);
  await andar(700);
  certo((await ler(() => __jogo.estado())).moedas === 1, 'a primeira moeda foi pega');
  await p.keyboard.up('KeyD'); await andar(50);

  // O que está na tela, e não só o que a regra diz.
  const v = await ler(() => { const { heroi, partida, moedas, cameras: { main } } = __jogo.cena('Jogo'); return { x: heroi.x - main.scrollX, y: heroi.y - main.scrollY, longe: Math.abs(heroi.x - partida.x), andou: main.scrollX, sobraram: moedas.filter((m) => m.visible).length, total: moedas.length, hud: __jogo.cena('Hud').children.list.map((o) => o.text ?? '').join(' ') }; });
  const cor = async (x, y) => { await ler(([x, y]) => { window.pixel = null; __jogo.game.renderer.snapshotPixel(x, y, (c) => { window.pixel = c.color.toString(16); }); }, [x, y]); await andar(50); return ler(() => window.pixel); }; // pede, desenha e lê, nesta ordem
  certo(v.longe < 2 && await cor(v.x + 5, v.y + 5) === 'ff6b4a', 'o herói é desenhado onde a regra diz');
  certo(await cor(v.x + 5, v.y + 16) === '4fa34a', 'o chão do mapa aparece debaixo dele');
  certo(v.andou > 5 && Math.abs(v.x - 160) < 2, 'a câmera segue o herói');
  certo(/moedas 1 +vidas 3/.test(v.hud) && v.sobraram === v.total - 1, 'a moeda some, e o HUD conta');
  await p.screenshot({ path: 'dist-teste/jogo.png' });

  await p.keyboard.press('Space'); await andar(50); // aperta e solta sem nenhum quadro no meio
  certo(!(await ler(() => __jogo.estado())).noChao, 'um toque mais curto que um quadro ainda pula');
  certo(await ate(() => !__jogo.game.sound.locked), 'depois da primeira tecla, o som está solto');
  await andar(1000);

  // A troca de cena não pode deixar nada para trás, nem desligar o ouvinte dos outros.
  for (let i = 0; i < 10; i++) { await ler(() => { __jogo.cena('Jogo').scene.restart(); }); await andar(100); } // com chaves: sem elas, o evaluate devolve o jogo inteiro, e copiar isso leva segundos
  await ate(() => !__jogo.game.sound.sounds.length); // o som da moeda acaba
  const mudou = Object.entries(await ler(() => __jogo.sobras())).filter(([nome, n]) => n !== sobras[nome]).map(([nome, n]) => `${nome} foi de ${sobras[nome]} para ${n}`);
  certo(!mudou.length, `reiniciar a cena 10 vezes não deixa ouvinte, imagem nem som, e não tira o de ninguém ${mudou.join(', ')}`);
  certo(await ler(() => __jogo.game.scene.isActive('Hud')), 'o HUD volta depois do restart');

  await ler(() => dispatchEvent(new Event('blur'))); await andar(100);
  const parado = await ler(() => __jogo.estado().x);
  await p.keyboard.down('KeyD'); await andar(500);
  certo(await ler(() => __jogo.game.scene.isActive('Pausa')) && await ler(() => __jogo.estado().x) === parado, 'perder o foco pausa o jogo');
  await p.keyboard.up('KeyD'); await p.keyboard.press('KeyP'); await andar(100); await p.keyboard.down('KeyD'); await andar(500); await p.keyboard.up('KeyD');
  certo(await ler(() => __jogo.estado().x) > parado + 30, 'P tira da pausa');

  await ler(() => { const { sound } = __jogo.game, tocar = sound.play, { partida } = __jogo.cena('Jogo'), m = partida.fase.moedas.at(-1); window.tocou = []; sound.play = (...a) => { const ok = tocar.apply(sound, a); window.tocou.push(`${a[0]} ${ok}`); return ok; }; Object.assign(partida, { x: m.x - 5, y: m.y - 7 }); });
  await andar(50);
  certo((await ler(() => window.tocou)).includes('moeda true'), 'a moeda toca o som');
  await ler(() => { const { partida } = __jogo.cena('Jogo'); Object.assign(partida, { x: partida.fase.fim.x - 5, y: partida.fase.fim.y - 7 }); }); await andar(200);
  const nova = await ler(() => __jogo.estado());
  certo(nova.x < 60 && nova.moedas === 0 && !nova.fim, 'chegar ao fim recomeça a fase');

  await ler(() => { __jogo.cena('Jogo').scene.start('Pausa'); }); await andar(100);
  certo(!(await ler(() => __jogo.game.scene.isActive('Hud'))), 'sair do jogo fecha o HUD');
  certo(!erros.length, `nenhum erro no console${erros.length ? `: ${erros.join(' | ')}` : ''}`);
}

/** O retângulo do jogo, quantos pixels do aparelho cada pixel dele ocupa e quanto da janela ele usa. */
const medir = (p) => p.evaluate(() => { const { game } = __jogo, r = game.canvas.getBoundingClientRect(), vezes = (r.width / game.scale.width) * devicePixelRatio; return { x: r.x, y: r.y, z: r.width / game.scale.width, vezes, inteira: Math.abs(vezes - Math.round(vezes)) < 0.01 && getComputedStyle(game.canvas).imageRendering === 'pixelated', cabe: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, tela: Math.round((100 * r.width * r.height) / innerWidth / innerHeight) }; });

{ // celular deitado, com a barra do navegador: escala, dois dedos ao mesmo tempo e pausa com o dedo na tela
  const { p, andar, ler } = await abrir({ viewport: { width: 750, height: 340 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await pronto(p); await parar(p);
  const q = await medir(p);
  certo(q.inteira && q.cabe && q.tela > 50, `no celular, o jogo cabe inteiro, com ${q.vezes.toFixed(2)} pixels do aparelho por pixel, e usa ${q.tela}% da tela`);
  const dedo = (x, y, id) => ({ x: q.x + x * q.z, y: q.y + y * q.z, id }), cdp = await p.context().newCDPSession(p), toque = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const antes = await ler(() => __jogo.estado().x);
  await toque('touchStart', dedo(78, 154, 1)); await andar(200);
  await toque('touchStart', dedo(78, 154, 1), dedo(290, 154, 2)); await andar(100);
  const e = await ler(() => __jogo.estado());
  certo(e.x > antes + 20 && !e.noChao, 'um dedo anda enquanto o outro pula');
  await p.screenshot({ path: 'dist-teste/celular.png' });
  await toque('touchEnd', dedo(290, 154, 2)); await andar(50); // no touchEnd vai o dedo que sai, e não o que fica
  await toque('touchMove', dedo(28, 154, 1)); await andar(200);
  const vx = () => ler(() => __jogo.cena('Jogo').partida.vx);
  certo(await vx() < 0, 'deslizar o dedo de um botão para o outro troca a direção');
  await toque('touchEnd'); await andar(50);
  certo(await vx() === 0, 'tirar o dedo para o herói');
  await toque('touchStart', dedo(78, 154, 1)); await andar(50);
  await ler(() => dispatchEvent(new Event('blur'))); await andar(100); // chega uma notificação, e a pessoa solta o dedo na tela de pausa
  await toque('touchEnd'); await andar(50);
  await toque('touchStart', dedo(160, 70, 1)); await andar(50); await toque('touchEnd'); await andar(200);
  certo(!(await ler(() => __jogo.game.scene.isActive('Pausa'))) && await vx() === 0, 'soltar o botão durante a pausa não deixa o herói andando');
}

{ // densidade quebrada, como a do Windows a 150%, e janela que muda de tamanho
  const { p, andar } = await abrir({ viewport: { width: 1280, height: 595 }, deviceScaleFactor: 1.5 });
  await pronto(p); await parar(p);
  const pequena = await medir(p);
  await p.setViewportSize({ width: 1536, height: 730 }); await andar(1000);
  const grande = await medir(p);
  certo(pequena.inteira && grande.inteira && grande.cabe && grande.vezes > pequena.vezes, `com densidade 1,5, a escala segue inteira quando a janela cresce (${pequena.vezes.toFixed(2)} e ${grande.vezes.toFixed(2)})`);
}

{ // arquivo que falta, servidor que devolve uma página no lugar dele e servidor que não responde
  for (const [caso, resposta] of [['com 404', { status: 404 }], ['com uma página no lugar', { status: 200, contentType: 'text/html', body: '<!doctype html>' }], ['sem resposta em 20 s', null]]) {
    const { p, andar } = await abrir({}, (p) => p.route('**/blocos.svg', (r) => resposta && r.fulfill(resposta)));
    if (resposta) await p.waitForFunction(() => !document.querySelector('#erro').hidden || window.__jogo?.game.scene.isActive('Jogo')).catch(() => {}); // o aviso, ou o jogo aberto sem ele. Nenhum dos dois: o caso abaixo reprova
    else { await p.waitForFunction(() => window.__jogo?.game.cache.tilemap.exists('fase')); await andar(21000); } // o outro arquivo já chegou
    certo(await p.isVisible('#erro') && /blocos/.test(await p.textContent('#erro')), `${caso}, a tela diz qual arquivo faltou`);
  }
}

await b.close(); await site.close();
if (falhas.length) { console.error(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log('\ntudo certo. Olhe a captura em dist-teste/jogo.png');
