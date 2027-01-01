// Joga no Chromium o que "vite build --mode teste" gerou em dist-teste, dentro de uma subpasta, como em um portal.
// Uso: npm run teste   |   node testes/navegador.mjs imagem   (um bloco só: regra, imagem, celular ou quebra)
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RAIZ = fileURLToPath(new URL('../dist-teste/', import.meta.url)), FOTOS = fileURLToPath(new URL('../capturas/', import.meta.url)), falhas = [];
const certo = (ok, caso) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${caso}`); if (!ok) falhas.push(caso); };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const servidor = createServer((q, r) => {
  const arquivo = join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace('/jogos/meu-jogo/', '/').replace(/\/$/, '/index.html'));
  if (!q.url.startsWith('/jogos/meu-jogo/') || !existsSync(arquivo)) return void r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(readFileSync(arquivo));
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const URL_DO_JOGO = `http://127.0.0.1:${servidor.address().port}/jogos/meu-jogo/`;
// Desenho por software: a imagem é a mesma, e o tempo de quadro não vale como medida. O som obedece ao bloqueio que a pessoa tem.
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });
mkdirSync(FOTOS, { recursive: true });
process.on('uncaughtException', (e) => { console.log(`FALHOU o teste parou: ${e.message.split('\n')[0]}`); process.exit(1); });

const ESPERA = { timeout: 60000 };                                          // folga para máquina ocupada: nada aqui espera o relógio
async function abrir(opcoes = {}, preparar = () => {}, endereco = URL_DO_JOGO) {
  const p = await (await navegador.newContext({ viewport: { width: 480, height: 270 }, ...opcoes })).newPage(), erros = [];
  p.setDefaultTimeout(ESPERA.timeout);
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|software WebGL|swiftshader/i.test(m.text())) erros.push(m.text().slice(0, 300)); }); // erro de shader aparece aqui
  await preparar(p); await p.goto(endereco);
  // O evaluate() do Playwright e o click() contam como gesto da pessoa, e soltariam o som antes do primeiro toque de verdade. Pelo protocolo, não.
  const cdp = await p.context().newCDPSession(p), semGesto = async (expressao) => (await cdp.send('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true })).result.value;
  const antesDoGesto = (condicao) => semGesto(`new Promise((ok) => { let vezes = ${ESPERA.timeout / 50}; (function ver() { if (${condicao}) ok(true); else if (vezes--) setTimeout(ver, 50); else ok(false); })(); })`);
  return { p, erros, cdp, semGesto, antesDoGesto, ler: (f, x) => p.evaluate(f, x) };
}
const pronto = (p) => p.waitForFunction(() => window.__jogo?.telas.aberta === 'titulo', null, { ...ESPERA, polling: 100 }); // polling: em quadro de tamanho zero, requestAnimationFrame não roda
/** Funções que o teste usa dentro da página. */
const ajudantes = () => {
  const j = window.__jogo; j.parar();                                       // daqui em diante, o tempo só anda com avancar()
  window.comecar = () => { j.telas.ir('titulo'); document.querySelector('#titulo [data-acao="jogar"]').click(); const e = j.estado(); e.proxima = 1e9; e.luz = { x: 0, z: -9 }; return e; }; // sem pedra, para não depender da sorte
  window.por = (x, z) => { const h = j.estado().heroi; Object.assign(h, { x, z, ax: x, az: z, vx: 0, vz: 0 }); j.cena.cortar(); j.avancar(1); };
  /** Cor média, de 0 a 255, de um quadrado de n pixels em volta de um ponto do mundo. */
  window.cor = (x, y, z, n = 5) => {
    j.avancar(1, 0); const { camera, renderer } = j.cena, gl = renderer.getContext(), v = j.cena.foco.clone().set(x, y, z).project(camera), px = new Uint8Array(n * n * 4), soma = [0, 0, 0];
    gl.readPixels(Math.round((v.x / 2 + 0.5) * gl.drawingBufferWidth - n / 2), Math.round((v.y / 2 + 0.5) * gl.drawingBufferHeight - n / 2), n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
    px.forEach((c, i) => { if (i % 4 < 3) soma[i % 4] += c / n / n; }); return soma;
  };
  window.memoria = () => { const { memory, programs } = j.cena.renderer.info; return { texturas: memory.textures, malhas: memory.geometries, shaders: programs.length }; };
};
const soma = (c) => c[0] + c[1] + c[2], NO_TITULO = "window.__jogo?.telas.aberta === 'titulo'";

const BLOCOS = {
  async regra() { // teclado, passo fixo, sombra, pausa, contexto perdido e recorde
    const { p, erros, ler, semGesto, antesDoGesto } = await abrir(); await antesDoGesto(NO_TITULO); await semGesto(`(${ajudantes})()`);
    certo(await semGesto('__jogo.som.ctx === null && !navigator.userActivation.hasBeenActive'), 'o título abre, e nenhum som foi criado antes do primeiro gesto');
    await p.mouse.click(5, 260); await p.keyboard.press('Enter');
    certo(await ler(() => __jogo.telas.aberta) === 'jogo', 'Enter começa, mesmo depois de um clique no cenário');
    await p.waitForFunction(() => __jogo.som.ctx?.state === 'running', null, ESPERA); certo(true, 'o primeiro gesto solta o som');

    const andou = [];
    for (const fps of [30, 60, 144]) { await ler(() => { comecar(); }); await p.keyboard.down('KeyD'); andou.push(await ler((n) => { __jogo.avancar(n, 1 / n); return __jogo.estado().heroi.x; }, fps)); await p.keyboard.up('KeyD'); }
    certo(andou.every((x) => Math.abs(x - 5.6) < 0.15), `em 1 s com D, anda o mesmo a 30, 60 e 144 quadros por segundo (${andou.map((x) => x.toFixed(2)).join(', ')} m)`);
    await ler(() => { comecar(); }); await p.keyboard.down('KeyD');
    const meio = await ler(() => { __jogo.avancar(60); __jogo.avancar(1, 1.5 / 60); const { heroi: h } = __jogo.estado(); return (__jogo.cena.mundo.heroi.position.x - h.ax) / (h.x - h.ax); }); await p.keyboard.up('KeyD');
    certo(Math.abs(meio - 0.5) < 0.01, `entre dois passos, o herói é desenhado no meio do caminho (${meio.toFixed(2)})`);
    await p.keyboard.press('Space'); certo(await ler(() => { __jogo.avancar(6); return __jogo.estado().heroi.y; }) > 0.3, 'um toque no espaço pula');
    certo(await ler(() => { const e = comecar(); Object.assign(e.luz, { x: e.heroi.x, z: e.heroi.z }); __jogo.avancar(1); return document.getElementById('pontos').textContent; }) === '1', 'pegar a luz muda o placar');

    const sombra = await ler(() => { comecar(); por(2, 4); __jogo.cena.mundo.capim.visible = false; const s = __jogo.cena.ceu.sol.position.clone().sub(__jogo.cena.ceu.sol.target.position).normalize(), k = 0.7 / s.y;
      const chao = () => cor(2 - s.x * k, 0, 4 - s.z * k, 3), com = chao(); __jogo.cena.mundo.heroi.traverse((o) => { o.castShadow = false; }); const sem = chao(); __jogo.cena.mundo.heroi.traverse((o) => { o.castShadow = true; }); __jogo.cena.mundo.capim.visible = true; return [com, sem]; });
    certo(soma(sombra[0]) < soma(sombra[1]) * 0.75, `o herói faz sombra no chão (luz de ${soma(sombra[1]).toFixed(0)} cai para ${soma(sombra[0]).toFixed(0)})`);
    const longe = await ler(() => { let pior = 0; for (const [x, z] of [[-12, 6.5], [12, -6.5], [0, 13]]) { por(x, z); const v = __jogo.cena.mundo.heroi.position.clone().project(__jogo.cena.ceu.sol.shadow.camera); pior = Math.max(pior, Math.abs(v.x), Math.abs(v.y)); } return pior; });
    certo(longe < 0.1, `na beira da ilha, o mapa de sombra continua em volta do herói (a ${(longe * 100).toFixed(0)}% do meio)`);

    await p.keyboard.press('Escape'); const parado = await ler(() => { const a = __jogo.estado().tempo; __jogo.avancar(30); return [__jogo.telas.aberta, __jogo.estado().tempo === a]; });
    certo(parado.join() === 'pausa,true', 'Esc pausa, e o tempo para');
    await p.keyboard.press('Space'); await ler(() => dispatchEvent(new Event('blur'))); certo(await ler(() => __jogo.telas.aberta) === 'pausa', 'perder o foco pausa');
    const ceu = await ler(() => { document.querySelector('#pausa button').click(); por(0, 0); return cor(9, 6, -40, 9); }), tirar = () => ler(() => { window.wgl ??= __jogo.cena.renderer.getContext().getExtension('WEBGL_lose_context'); wgl.loseContext(); });
    await tirar(); await p.waitForFunction(() => __jogo.telas.aberta === 'pausa', null, ESPERA).catch(() => {});
    certo(await ler(() => __jogo.telas.aberta) === 'pausa', 'perder o contexto WebGL pausa');
    await ler(() => { __jogo.cena.renderer.domElement.addEventListener('webglcontextrestored', () => { window.voltou = true; }); wgl.restoreContext(); });
    await p.waitForFunction(() => window.voltou, null, ESPERA).catch(() => {}); const volta = await ler(() => cor(9, 6, -40, 9));
    certo(soma(ceu) > 300 && Math.abs(soma(volta) - soma(ceu)) < 12, `quando o contexto volta, o céu volta junto (luz ${soma(ceu).toFixed(0)} e ${soma(volta).toFixed(0)})`);

    const fim = await ler(() => { const e = comecar(); e.pontos = 7; e.pedras.push({ x: e.heroi.x, z: e.heroi.z, ax: 0, az: 0, vx: 1, vz: 0 }); __jogo.avancar(1); return __jogo.telas.aberta; });
    await p.reload(); await pronto(p); certo(fim === 'fim' && await p.textContent('#titulo [data-recorde]') === '7', 'a pedra acaba a partida, e o recorde continua lá depois de recarregar');
    await ler(() => __jogo.avancar(1)); // o erro do primeiro quadro chega antes da resposta
    certo(!erros.length, `nenhum erro nem aviso no console ${erros.join(' | ')}`);
  },

  async imagem() { // níveis de qualidade, memória e troca automática
    const { p, erros, ler } = await abrir(); await pronto(p); await ler(ajudantes);
    const [antes, depois, dez] = await ler(() => {
      const { cena } = __jogo, usar = (n) => { cena.qualidade(n); __jogo.avancar(1); __jogo.avancar(1); }; comecar(); usar(0); usar(1); usar(2); const antes = memoria();
      for (const n of [0, 1, 0, 2]) usar(n); const depois = memoria();
      for (let i = 0; i < 10; i++) { comecar(); __jogo.avancar(1); } return [antes, depois, memoria()];
    });
    const conta = (m) => `${m.texturas} texturas, ${m.malhas} malhas e ${m.shaders} shaders`;
    certo(conta(antes) === conta(depois), `trocar a qualidade 4 vezes não deixa sobra na placa (de ${conta(antes)} para ${conta(depois)})`);
    certo(conta(antes) === conta(dez), `recomeçar 10 vezes não deixa sobra na placa (${conta(dez)})`);

    const niveis = await ler(() => { const e = comecar(); Object.assign(e.luz, { x: 2, z: 0 }); __jogo.cena.mundo.clarao.visible = false; return [0, 1, 2].map((n) => { __jogo.cena.qualidade(n); por(0, 3); return { halo: cor(2.55, 0.9, 0, 3), chao: cor(-1, 0, 4, 21), arvore: cor(-6, 2, -14, 9) }; }); });
    await ler(() => { __jogo.cena.mundo.clarao.visible = true; });
    certo(soma(niveis[2].halo) > soma(niveis[0].halo) + 25, `a luz ganha halo no nível alto (${niveis.map((n) => soma(n.halo).toFixed(0)).join(', ')})`);
    const muda = Math.max(...['chao', 'arvore'].flatMap((q) => [1, 2].flatMap((n) => niveis[n][q].map((c, i) => Math.abs(c - niveis[0][q][i])))));
    certo(muda < 8, `a cor do chão e da névoa não muda de um nível para o outro (no máximo ${muda.toFixed(1)} de 255)`);

    const auto = await ler(() => { let agora = performance.now(); const { cena, quadro, automatica } = __jogo, rodar = (n, ms) => { for (let i = 0; i < n; i++) quadro(agora += ms); }, desenhar = cena.imagem.desenhar; cena.imagem.desenhar = () => {};
      Object.assign(automatica, { nivel: 2, maximo: 2 }); cena.qualidade(2); comecar(); rodar(1, 16); rodar(90, 50); const lento = [cena.nivel, document.querySelector('[data-imagem]').textContent, __jogo.guarda.dados.nivel];
      document.querySelector('#titulo [data-acao="imagem"]').click(); document.querySelector('#titulo [data-acao="imagem"]').click(); const escolhida = cena.nivel; Object.assign(automatica, { nivel: 2, maximo: 2 }); rodar(200, 50); cena.imagem.desenhar = desenhar; return { lento, escolhida, ficou: cena.nivel }; });
    certo(auto.lento.join() === '0,auto (baixa),0', `a 20 quadros por segundo, a imagem desce sozinha até a leve, e a próxima visita começa nela (${auto.lento})`);
    certo(auto.escolhida === 1 && auto.ficou === 1, 'o nível que a pessoa escolhe não muda sozinho');
    await ler(() => { __jogo.cena.qualidade(2); const e = comecar(); Object.assign(e.luz, { x: 2.6, z: -1 }); e.pedras.push({ x: -4, z: -3, ax: -4, az: -3, vx: 1, vz: 0.6 }); __jogo.avancar(20); }); await p.screenshot({ path: join(FOTOS, 'computador.png') });
    certo(!erros.length, `nenhum erro nem aviso no console ${erros.join(' | ')}`);
  },

  async celular() { // nitidez, dois dedos, pausa com o dedo na tela e rotação
    const { p, erros, ler, cdp, semGesto, antesDoGesto } = await abrir({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); await antesDoGesto(NO_TITULO); await semGesto(`(${ajudantes})()`);
    certo(await semGesto('__jogo.cena.nivel') === 0, 'no celular, começa no nível leve, e sobe se couber');
    const por = (type, ...dedos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: dedos.map(([id, x, y]) => ({ id, x, y })) });
    const botao = await semGesto(`(() => { const r = document.querySelector('#titulo [data-acao="jogar"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await por('touchStart', [1, ...botao]); await por('touchEnd'); const comecou = await antesDoGesto("__jogo.telas.aberta === 'jogo'"); // o clique imitado chega depois do toque
    certo(comecou && await antesDoGesto("__jogo.som.ctx?.state === 'running'"), 'o primeiro toque começa a partida e solta o som'); await ler(() => { comecar(); });
    const tocar = async (type, ...dedos) => {
      await por(type, ...dedos);
      await ler(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); // quando o navegador toma o dedo para rolar a página, o pointercancel chega depois da resposta: em dois quadros, já chegou
    };
    await tocar('touchStart', [1, 100, 600]); await tocar('touchMove', [1, 150, 600]);
    certo(await ler(() => { __jogo.avancar(30); return __jogo.estado().heroi.x; }) > 1.5, 'arrastar no lado esquerdo anda');
    await tocar('touchStart', [1, 150, 600], [2, 300, 600]); certo(await ler(() => { __jogo.avancar(6); return __jogo.estado().heroi.y; }) > 0.3, 'o segundo dedo, no lado direito, pula'); await tocar('touchEnd', [2, 300, 600]);
    const b = await p.locator('#placar button').boundingBox(); await tocar('touchStart', [1, 150, 600], [3, b.x + 20, b.y + 20]);
    certo(await ler(() => __jogo.telas.aberta) === 'pausa', 'o botão de pausa funciona com o outro dedo na tela'); await tocar('touchEnd', [1, 150, 600], [3, b.x + 20, b.y + 20]);
    await ler(() => { document.querySelector('#pausa button').click(); __jogo.avancar(2); }); await p.screenshot({ path: join(FOTOS, 'celular.png') });
    const medir = () => ler(() => { __jogo.cena.qualidade(2); __jogo.avancar(1, 0); const { renderer: { domElement: c }, camera, imagem } = __jogo.cena, v = (x) => __jogo.cena.foco.clone().add({ x, y: 0, z: 0 }).project(camera);
      return { densidade: c.width / innerWidth, brilho: imagem.composer.passes.find((x) => x.renderTargetBright).renderTargetBright.width / c.width, cabe: Math.abs(v(4).x) < 1 && document.documentElement.scrollWidth <= innerWidth, estica: Math.abs((v(1).x - v(0).x) * c.width / ((v(0).clone().y - __jogo.cena.foco.clone().add({ x: 0, y: -1, z: 0 }).project(camera).y) * c.height)) }; });
    const emPe = await medir(); await p.setViewportSize({ width: 844, height: 390 }); await p.waitForFunction(() => innerWidth > innerHeight, null, ESPERA); const deitado = await medir();
    certo([emPe, deitado].every((m) => Math.abs(m.densidade - 2) < 0.01), `no nível alto, o canvas para em 2 pixels por ponto, e não em 3 (${emPe.densidade} e ${deitado.densidade.toFixed(2)})`);
    certo([emPe, deitado].every((m) => Math.abs(m.brilho - 0.5) < 0.01), `o brilho trabalha na metade da tela, e não na tela multiplicada duas vezes pela densidade (${emPe.brilho.toFixed(2)})`);
    const milhoes = await ler(() => { const { imagem, renderer: { domElement: c } } = __jogo.cena; imagem.medir(3840, 2160); __jogo.cena.l = 0; return c.width * c.height / 1e6; }); // l = 0: o próximo quadro volta ao tamanho da tela
    certo(milhoes < 8.4, `em monitor 4K, nenhum nível passa do teto de pixels (${milhoes.toFixed(1)} milhões)`);
    certo([emPe, deitado].every((m) => m.cabe), 'em pé e deitado, cabem 4 m para cada lado do herói'); certo(Math.abs(emPe.estica / deitado.estica - 1) < 0.1, `girar o celular não estica nada (${emPe.estica.toFixed(2)} e ${deitado.estica.toFixed(2)})`);
    certo(!erros.length, `nenhum erro nem aviso no console do celular ${erros.join(' | ')}`);
  },

  async quebra() { // onde o jogo costuma ficar branco
    const semWebgl = await abrir({}, (p) => p.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }));
    await semWebgl.p.waitForFunction(() => document.getElementById('aviso').textContent.includes('WebGL'), null, ESPERA).catch(() => {}); certo((await semWebgl.p.textContent('#aviso')).includes('não abriu o WebGL'), 'sem WebGL, a tela diz o motivo');
    const parou = await abrir(); await pronto(parou.p);
    await parou.ler(() => { addEventListener('error', () => { window.errou = true; }); document.head.append(Object.assign(document.createElement('script'), { src: 'data:text/javascript,throw new Error("anúncio")' })); });
    const errou = await parou.p.waitForFunction(() => window.errou, null, ESPERA).then(() => true, () => false); // o jogo escuta antes do teste: quando este vê o erro, ele já decidiu
    await parou.ler(async () => { for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame); }); // e o jogo que só para um pouco depois também aparece
    certo(errou && await parou.ler(() => __jogo.telas.aberta) === 'titulo', 'o erro de um anúncio na página não para o jogo'); await parou.ler(() => { __jogo.telas.ir('jogo'); __jogo.estado().pedras = null; });
    await parou.p.waitForFunction(() => document.getElementById('aviso').textContent.includes('O jogo parou'), null, ESPERA).catch(() => {}); certo((await parou.p.textContent('#aviso')).includes('O jogo parou'), 'erro no meio do jogo aparece na tela');
    const portal = `<!doctype html><link rel="icon" href="data:,"><iframe sandbox="allow-scripts" width="0" height="0" src="${URL_DO_JOGO}"></iframe>`;
    const { p, erros } = await abrir({}, (p) => p.route('**/portal', (r) => r.fulfill({ contentType: 'text/html', body: portal })), new URL('/portal', URL_DO_JOGO).href); const q = p.frames()[1];
    const abriu = await pronto(q).then(() => true, () => false); if (abriu) await q.evaluate(() => __jogo.avancar(2)); // o Chromium não chama o laço em tamanho zero; outro navegador pode chamar
    await p.evaluate(() => Object.assign(document.querySelector('iframe'), { width: 400, height: 225 }));
    if (abriu) {
      await q.evaluate(() => { __jogo.parar(); addEventListener('pointermove', () => { window.sentiu = true; }); });
      const fim = Date.now() + ESPERA.timeout;                              // enquanto a imagem nova do quadro não chega à tela, o mouse cai na página de fora
      for (let i = 0; Date.now() < fim && !await q.evaluate(() => window.sentiu); i++) await p.mouse.move(100 + i % 9, 100);
      await q.click('#titulo button');
    }
    certo(abriu && await q.evaluate(() => __jogo.telas.aberta) === 'jogo' && !erros.length, `abre no quadro de outro site, que nasce com tamanho zero e não deixa guardar ${erros.join(' | ')}`);
  },
};

const pedidos = process.argv.slice(2);
for (const [nome, bloco] of Object.entries(BLOCOS)) if (!pedidos.length || pedidos.includes(nome)) await bloco();
await navegador.close(); servidor.close();
if (falhas.length) { console.error(`${falhas.length} casos falharam`); process.exit(1); }
