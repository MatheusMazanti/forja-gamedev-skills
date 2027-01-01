// Joga de verdade no Chromium: node testar-navegador.mjs. Constrói, serve em uma subpasta e grava as telas em capturas/.
// Pede o pacote playwright: npm i --no-save playwright@1.66.1 e npx playwright install chromium. Ele também é achado na bancada do repositório.
// CHROMIUM=/caminho usa um navegador já instalado no lugar do que o Playwright baixa.
// A máquina pode ser lenta: espere a condição ou conte quadros, e nunca milissegundos.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const aqui = fileURLToPath(new URL('.', import.meta.url)), fotos = join(aqui, 'capturas'), site = mkdtempSync(join(tmpdir(), 'lusco-'));
const achar = () => { for (const base of [join(aqui, '../../bancada/'), aqui]) try { return createRequire(base)('playwright'); } catch { /* tenta o próximo */ }
  throw new Error('falta o pacote playwright'); };
const { chromium } = achar();
let falhas = 0; const certo = (ok, nome, detalhe = '') => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}${detalhe && ` (${detalhe})`}`); if (!ok) falhas++; };

// Dois builds do mesmo código: o publicado, sem gancho de teste, e o de teste, que deixa avançar a corrida quadro a quadro.
for (const [pasta, mode] of [['publicado', 'production'], ['teste', 'teste']]) await build({ root: aqui, mode, logLevel: 'error',
    build: { outDir: join(site, 'jogos', pasta), emptyOutDir: true } });
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }, perdidos = [];
const servidor = createServer((q, r) => { const f = join(site, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
    if (!existsSync(f)) { perdidos.push(q.url); r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream' });
    r.end(readFileSync(f)); });
await new Promise((ok) => servidor.listen(0, ok)); mkdirSync(fotos, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

async function abrir(pasta, largura, altura, opcoes = {}) {
  const contexto = await b.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR', ...opcoes }), p = await contexto.newPage(), erros = p.erros = [];
  p.setDefaultTimeout(240000);
  // os três avisos são do desenho por software
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console',
    (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|software WebGL|swiftshader/i.test(m.text())) erros.push(m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${servidor.address().port}/jogos/${pasta}/`); return { p, erros, fechar: () => contexto.close() };
}
/** Espera a condição valer na página, e devolve o que ela deu. O limite é folga para máquina ocupada: nenhuma precisa dele para passar. */
const esperar = async (p, condicao, oque) => (await p.waitForFunction(condicao, null, { timeout: 240000 }).catch((e) => { throw new Error(`não aconteceu: ${[oque, ...p.erros].join(' | ')}`, { cause: e }); })).jsonValue();
const quadros = (p, n) => p.evaluate((falta) => new Promise((ok) => { (function ver() { if (falta--) requestAnimationFrame(ver); else ok(); })(); }), n);
/** Fotografa com as transições da página acabadas e o último desenho já na tela. */
const foto = async (p, nome) => { await esperar(p, () => document.getAnimations().every((a) => a.playState !== 'running'), `a página parar para a foto ${nome}`);
  await quadros(p, 2); await p.screenshot({ path: join(fotos, `${nome}.png`) }); };
/** Avança a corrida com o robô, quadro a quadro, e devolve o estado e a conta da placa. */
const jogar = (p, segundos) => p.evaluate((s) => { const j = window.__jogo; j.bot(Math.round(s * 30));
    const { modo, e, nivel } = j.estado(), c = e.carros[0], i = j.cena.renderer.info;
    return { modo, nivel, s: c.s, andou: c.andou, voltas: c.voltas, luz: c.luz, chamadas: i.render.calls, mil: Math.round(i.render.triangles / 1000),
      texturas: i.memory.textures, geometrias: i.memory.geometries }; }, segundos);

try {
  { // O build publicado, como a pessoa abre: laço de verdade, teclado de verdade.
    const { p, erros, fechar } = await abrir('publicado', 640, 360); // o foco chega ao botão uma tarefa depois do título, e é ele que o Enter aperta
    await esperar(p, () => document.body.dataset.modo === 'titulo' && document.activeElement?.dataset.acao === 'correr', 'o título abrir com o foco em Correr');
    certo(await p.evaluate(() => window.__jogo === undefined), 'o build publicado sai sem o gancho de teste');
    await p.keyboard.press('Enter'); await p.keyboard.down('ArrowUp');
    const kmh = await esperar(p, () => { const v = +document.getElementById('kmh').textContent; return v > 20 && v; }, 'Enter começar a corrida e a seta para cima fazer o carro andar');
    certo(kmh > 20, 'Enter começa a corrida e a seta para cima faz o carro andar', `${kmh} km/h`);
    await p.keyboard.up('ArrowUp'); await p.keyboard.press('Escape'); await esperar(p, () => document.body.dataset.modo === 'pausa', 'Esc pausar');
    certo(await p.isVisible('#pausa'), 'Esc pausa'); await quadros(p, 2); // um erro no desenho da pausa ainda viria
    certo(!erros.length, 'console limpo no build publicado', erros.join(' | ')); await fechar();
  }
  const PLACA = { baixa: [150, 600], alta: [280, 1300] }; // teto de chamadas e de milhares de triângulos, com sombra e espelho dentro da conta
  for (const [tela, largura, altura, qualidade, extra] of [['computador', 1280, 720, 'alta', {}],
      ['celular', 844, 390, 'baixa', { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]) {
    const { p, erros, fechar } = await abrir('teste', largura, altura, extra); await esperar(p, () => !!window.__jogo, 'o jogo abrir');
    await p.evaluate((q) => { const j = window.__jogo; j.opcoes.imagem = q; j.cena.qualidade({ baixa: 0, media: 1, alta: 2 }[q]); j.telas.traduzir(); j.quadro(1 / 30);
        j.quadro(1 / 30); }, qualidade); await foto(p, `${tela}-titulo`);
    await p.evaluate(() => window.__jogo.agir('correr')); let pior = { chamadas: 0, mil: 0 }, r;
    for (const [nome, s] of [['largada', 7], ['poca', 9.7], ['grampo', 10], ['curva', 5.8], ['reta', 19.6]]) { r = await jogar(p, s);
      pior = { chamadas: Math.max(pior.chamadas, r.chamadas), mil: Math.max(pior.mil, r.mil) }; await foto(p, `${tela}-${nome}`); }
    certo(r.andou > 1500, `${tela}: o robô anda quase uma volta`, `${r.andou.toFixed(0)} m`);
    const [chamadas, mil] = PLACA[qualidade], conta = `${pior.chamadas} chamadas e ${pior.mil} mil triângulos no pior quadro, com sombra${qualidade === 'baixa' ? '' : ' e espelho'}`;
    certo(pior.chamadas <= chamadas && pior.mil <= mil, `${tela}: cabe no orçamento da qualidade ${qualidade}`, conta);
    if (tela === 'celular') { // dois dedos de verdade: um vira, outro derrapa
      const cdp = await p.context().newCDPSession(p), mao = await p.locator('#mao').boundingBox(), dedos = [{ x: 120, y: 300, id: 1 }, { x: mao.x + 40, y: mao.y + 40, id: 2 }];
      await p.evaluate(() => { for (const t of ['pointermove', 'pointercancel']) addEventListener(t, () => { window.__moveu = true; }); });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...dedos[0], x: 175 }, dedos[1]] }); // o navegador responde antes de a página receber o toque
      await esperar(p, () => window.__moveu, 'a página receber os dois dedos');
      const lido = await p.evaluate(() => window.__jogo.entrada.ler(1 / 60));
      certo(lido.gas === 1 && lido.mao === true && lido.direcao > 0.6, 'celular: um polegar vira, o outro derrapa e o gás é sozinho', `direção ${lido.direcao.toFixed(2)}`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.setViewportSize({ width: 390, height: 844 });
      await esperar(p, () => !window.__jogo.entrada.dedos.size && innerWidth === 390 && window.__jogo.cena.camera.aspect === innerWidth / innerHeight, 'soltar os dedos e girar o celular');
      await jogar(p, 0.1); await foto(p, 'celular-em-pe');
      const cobre = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(),
          bate = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
          const l = ['#mao', '#freio', '#volante', '#velocidade', '#mapa', '#tempo', '#lugar', '#pausar'].map((s) => [s, r(s)]);
          return l.flatMap(([a, x], i) => l.slice(i + 1).filter(([, y]) => bate(x, y)).map(([c]) => a + c)); });
      certo(!cobre.length, 'celular em pé: nada do painel fica em cima de outra coisa', cobre.join(' '));
    } else {
      await p.evaluate(() => window.__jogo.agir('pausa')); await p.evaluate(() => window.__jogo.quadro(1 / 60)); await foto(p, 'computador-pausa');
      await p.evaluate(() => { const j = window.__jogo; j.agir('continuar'); j.agir('idioma'); });
      const antes = await jogar(p, 0.1); for (let i = 0; i < 4;
        i++) await p.evaluate((q) => { const { cena, quadro } = window.__jogo; cena.qualidade(q); quadro(1 / 60); }, [0, 1, 0, 2][i]); const depois = await jogar(p, 0.1);
      const lixo = `${antes.texturas} texturas e ${antes.geometrias} malhas antes, ${depois.texturas} e ${depois.geometrias} depois`;
      certo(depois.texturas <= antes.texturas && depois.geometrias <= antes.geometrias + 1, 'trocar de qualidade quatro vezes não deixa lixo na placa', lixo);
      const [tela2, alvo, brilho] = await p.evaluate(() => { const { cena, quadro } = window.__jogo, denso = (value) => { Object.defineProperty(window, 'devicePixelRatio', { value, configurable: true });
          cena.qualidade(2); quadro(1 / 60); };
          denso(2); const c = cena.imagem.composer, r = [cena.renderer.domElement.width, c.renderTarget2.width, c.passes.find((q) => q.renderTargetBright).renderTargetBright.width]; denso(1); return r; });
      certo(tela2 > largura && alvo === tela2 && brilho === tela2 / 2, 'em tela de densidade 2, os passes têm o tamanho da tela, e o brilho a metade', `${tela2}, ${alvo} e ${brilho} pixels de largura`);
      r = await p.evaluate(() => { const j = window.__jogo; j.bot(30 * 110); const salvo = JSON.parse(localStorage.getItem('lusco-fusco'));
          return { modo: j.estado().modo, voltas: j.estado().e.carros[0].voltas, tempo: salvo.volta?.tempo, pontos: salvo.volta?.traco.length,
            titulo: document.getElementById('resultado').textContent }; });
      certo(r.modo === 'fim' && r.voltas.length === 3 && r.tempo === Math.min(...r.voltas) && r.pontos > 400,
        'a corrida termina, mostra o resultado e guarda a melhor volta com o fantasma', `"${r.titulo}", ${r.tempo?.toFixed(2)} s`); await foto(p, 'computador-final');
    }
    certo(!erros.length, `${tela}: console limpo`, erros.slice(0, 3).join(' | ')); await fechar();
  }
  certo(!perdidos.filter((u) => u.startsWith('/jogos/')).length, 'na subpasta, nenhum arquivo falta', perdidos.join(' '));
} finally { await b.close(); servidor.close(); rmSync(site, { recursive: true, force: true }); }
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.'); process.exitCode = falhas ? 1 : 0;
