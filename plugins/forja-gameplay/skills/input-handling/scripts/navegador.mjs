#!/usr/bin/env node
// Abre o Chromium e aperta tecla, dedo e mouse de verdade, só com o Node. Testa com isso a entrada.mjs e o assets/laco.mjs.
// Uso: node navegador.mjs --teste          (acha o Chrome instalado; CHROMIUM=/caminho escolhe outro)
//      import { abrir } from './navegador.mjs'
//      const p = await abrir('http://localhost:8080'); await p.dedos([1, 80, 300], [2, 700, 300]); await p.ler('jogador.x'); await p.fechar();
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** O Chromium do Playwright, se houver, e depois o Chrome ou o Edge do sistema. */
function acharNavegador() {
  const casa = homedir(), { CHROMIUM, PLAYWRIGHT_BROWSERS_PATH, LOCALAPPDATA = '', PROGRAMFILES = 'C:/Program Files' } = process.env;
  if (CHROMIUM) return CHROMIUM;
  const pasta = [PLAYWRIGHT_BROWSERS_PATH, join(casa, '.cache/ms-playwright'), join(casa, 'Library/Caches/ms-playwright'), join(LOCALAPPDATA, 'ms-playwright')].find((p) => p && existsSync(p));
  const baixados = pasta ? readdirSync(pasta).filter((p) => p.startsWith('chromium_headless_shell-')).flatMap((p) => readdirSync(join(pasta, p)).filter((d) => d.startsWith('chrome')).map((d) => join(pasta, p, d, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell'))) : [];
  const achado = [...baixados, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    `${PROGRAMFILES}/Google/Chrome/Application/chrome.exe`, `${PROGRAMFILES} (x86)/Microsoft/Edge/Application/msedge.exe`].find((c) => c && existsSync(c));
  if (!achado) throw new Error('falta o Chromium: instale o Chrome, ou aponte CHROMIUM=/caminho/do/chrome');
  return achado;
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
/** Servidor de uma pasta. O endereço "/" devolve o html dado; para mais de uma página, passe { '/': html, '/outra': html }. */
export async function servir(raiz, html) {
  const paginas = typeof html === 'string' ? { '/': html } : html;
  const servidor = createServer((q, r) => {
    const caminho = normalize(join(raiz, decodeURIComponent(q.url.split('?')[0])));
    if (paginas[q.url]) return void r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(paginas[q.url]);
    if (q.url === '/favicon.ico') return void r.writeHead(204).end();                                             // o Chrome completo pede sozinho, e o 404 viraria erro no console
    if (!caminho.startsWith(raiz + sep) || !existsSync(caminho)) return void r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TIPOS[extname(caminho)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(readFileSync(caminho));
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, raiz, fechar: () => servidor.close() };
}

const TECLAS = { Space: [' ', 32, ' '], Enter: ['Enter', 13, '\r'], Escape: ['Escape', 27], Tab: ['Tab', 9], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40] };
/** Abre a página como um celular (largura e altura em pixels de CSS). Os eventos saem do próprio navegador, com o comportamento padrão que eles têm. */
export async function abrir(url, { largura = 800, altura = 400 } = {}) {
  const perfil = mkdtempSync(join(tmpdir(), 'forja-navegador-'));
  const args = ['--headless', '--remote-debugging-pipe', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-gpu', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'];   // no Linux, o Chromium baixado não abre com o sandbox em muita máquina. Abra só o seu jogo
  const chrome = spawn(acharNavegador(), args, { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }), [, , , vai, vem] = chrome.stdio;
  const esperas = new Map(), erros = [], avisos = []; let n = 0, dentro = null, resto = '', sessao, principal, carregou, caiu;
  process.on('exit', () => chrome.kill('SIGKILL'));                    // o teste caiu no meio: não deixa um Chromium para trás
  vai.on('error', () => {});                                            // o navegador fechou antes da resposta: quem espera recebe o erro abaixo
  for (const fim of ['exit', 'error']) chrome.on(fim, () => { caiu = new Error(`o navegador fechou, ou não abriu: ${chrome.spawnfile}`); for (const [, falhar] of esperas.values()) falhar(caiu); });
  vem.setEncoding('utf8').on('data', (d) => {
    const partes = (resto + d).split('\0'); resto = partes.pop();
    for (const m of partes.map((x) => JSON.parse(x))) {
      if (m.id) { const [ok, falhar] = esperas.get(m.id); esperas.delete(m.id); if (m.error) falhar(new Error(m.error.message)); else ok(m.result); }
      if (m.method === 'Page.loadEventFired') carregou();
      if (m.method === 'Log.entryAdded') avisos.push(m.params.entry.text);   // o que o próprio navegador escreve no console
      if (m.method === 'Target.attachedToTarget' && sessao) for (const x of ['Runtime.enable', 'Log.enable', 'Runtime.runIfWaitingForDebugger']) pedir(x, {}, m.params.sessionId).catch(() => {});   // o <iframe> que o Chrome põe em outro processo
      if (m.method === 'Runtime.executionContextCreated' && m.params.context.auxData.frameId !== principal) dentro = [m.params.context.id, m.sessionId];
      if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    }
  });
  const pedir = (method, params = {}, sessionId = sessao) => new Promise((ok, falhar) => { if (caiu) return void falhar(caiu); esperas.set(++n, [ok, falhar]); vai.write(`${JSON.stringify({ id: n, method, params, sessionId })}\0`); });
  const { targetId } = await pedir('Target.createTarget', { url: 'about:blank' });
  sessao = (await pedir('Target.attachToTarget', { targetId, flatten: true })).sessionId; principal = targetId;
  for (const x of ['Page', 'Runtime', 'Log', 'Profiler']) await pedir(`${x}.enable`);
  await pedir('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  await pedir('Profiler.startPreciseCoverage', { callCount: true, detailed: true });

  const p = {
    erros, avisos, pedir,
    /** Gira ou muda o tamanho da tela, com a página aberta. */
    tela: (width, height) => pedir('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }),
    async ler(codigo, [contextId, sessionId] = []) {
      const r = await pedir('Runtime.evaluate', { expression: codigo, awaitPromise: true, returnByValue: true, contextId }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    /** Espera a condição valer na página, olhando a cada quadro. Devolve false se não aconteceu em `ms`. O <iframe> escondido ou fora da tela não tem quadros: sem o setTimeout, a espera não acabaria. */
    ate: (condicao, ms = 5000, onde = []) => p.ler(`(async () => {
      const fim = performance.now() + ${ms}, quadro = () => new Promise((ok) => { const semQuadro = setTimeout(ok, 5000); requestAnimationFrame(() => { clearTimeout(semQuadro); ok(); }); });
      for (;;) { if (${condicao}) return true; if (performance.now() > fim) return false; await quadro(); }
    })()`, onde),
    /** ler e ate dentro do <iframe> da página, como o quadro de um portal. */
    quadro: { ler: (codigo) => p.ler(codigo, dentro), ate: (condicao, ms) => p.ate(condicao, ms, dentro) },
    async descer(code, repetida = false) { const [key, windowsVirtualKeyCode, text] = TECLAS[code] ?? [code.slice(3).toLowerCase(), code.charCodeAt(3), code.slice(3).toLowerCase()]; await pedir('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', code, key, text, windowsVirtualKeyCode, autoRepeat: repetida }); },
    async subir(code) { const [key, windowsVirtualKeyCode] = TECLAS[code] ?? [code.slice(3).toLowerCase(), code.charCodeAt(3)]; await pedir('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode }); },
    async tecla(code) { await p.descer(code); await p.subir(code); },
    async clicar(x, y) { for (const type of ['mousePressed', 'mouseReleased']) await pedir('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); },
    doisQuadros: () => p.ler('new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))'),
    /** Os dedos que estão na tela agora, cada um [número, x, y]. Quem sumiu da lista levantou. Sem argumentos, todos levantam. */
    async dedos(...lista) {
      const enviar = (type, pontos) => pedir('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([id, x, y]) => ({ id, x, y })) }), ficou = (id) => lista.some((d) => d[0] === id);
      const sairam = p.naTela.filter(([id]) => !ficou(id)), novo = lista.some(([id]) => !p.naTela.some((d) => d[0] === id)); p.naTela = lista;
      if (sairam.length) await enviar('touchEnd', sairam);
      if (lista.length) await enviar(novo ? 'touchStart' : 'touchMove', lista);
      await p.doisQuadros();                                                                                 // o navegador entrega o pointermove junto com o quadro
    },
    /** O sistema tomou o toque: chamada, gesto de voltar, notificação puxada. */
    async cancelarDedos() { p.naTela = []; await pedir('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await p.doisQuadros(); },   // o Chromium responde antes de a página receber o pointercancel
    naTela: [],
    async fechar(site) {
      // A bancada cobra que cada linha publicada tenha rodado. Quem rodou foi o Chromium, então a conta dele vai para a mesma pasta da do Node.
      const { result } = await pedir('Profiler.takePreciseCoverage'), pasta = process.env.NODE_V8_COVERAGE;
      if (pasta && site) writeFileSync(join(pasta, `chromium-${process.pid}-${chrome.pid}.json`), JSON.stringify({ result: result.filter((x) => x.url.startsWith(site.url) && x.url !== site.url).map((x) => ({ ...x, url: pathToFileURL(join(site.raiz, new URL(x.url).pathname)).href })) }));
      const saiu = new Promise((ok) => chrome.on('exit', ok)); sessao = undefined; pedir('Browser.close').catch(() => {}); await saiu;
      try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10 }); } catch { /* outro processo do navegador ainda gravava nele: sobra na pasta temporária, e não é defeito do jogo */ }
    },
  };
  await p.tela(largura, altura); await pedir('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await new Promise((ok, falhar) => { carregou = ok; pedir('Page.navigate', { url }).then((r) => r.errorText && falhar(new Error(r.errorText)), falhar); });
  return p;
}

/** Um Entrada e um personagem, passo a passo, sem navegador. saiu: passos desde que ele deixou a borda; caindo: passos até o chão. */
async function testarMemorias(certo) {
  const { Entrada } = await import('./entrada.mjs'), { passo, novoPersonagem, moverEmBlocos } = await import('../../character-controller/scripts/plataforma.mjs');
  const DT = 1 / 60, pular = (perguntar, { chao, apertaNo, y = -32 }) => {
    const entrada = new Entrada(7, { livre: () => true }), p = novoPersonagem(0, y), mover = moverEmBlocos([{ x: -100, y: 0, l: 2000, a: 50 }], 16, 32); let pulos = 0;
    for (let k = 0, foi = false; k < 60; k++) {
      if (k === chao) p.x = 5000;                                       // o chão acabou
      if (k === apertaNo) { entrada.apertar('Space'); entrada.seguradas.clear(); }
      passo(p, { direcao: 0, apertou: perguntar(entrada, p), segura: true }, DT, mover); entrada.fimDoPasso();
      pulos += p.pulando && !foi; foi = p.pulando;
    }
    return pulos;
  };
  const semOlhar = (e) => e.consumir('pular'), olhando = (e, p) => p.noChao && e.consumir('pular');
  let pousa = 0; { const p = novoPersonagem(0, -60), mover = moverEmBlocos([{ x: -100, y: 0, l: 2000, a: 50 }], 16, 32); while (!p.noChao) { passo(p, { direcao: 0, apertou: false, segura: false }, DT, mover); pousa++; } }
  const cedo = (n) => pular(semOlhar, { y: -60, apertaNo: pousa - n });
  certo(cedo(6) === 1 && cedo(9) === 0, `as duas memórias se somaram, ou nenhuma valeu: 6 passos antes de pousar deu ${cedo(6)} pulo, e 9 passos antes, ${cedo(9)}`);
  certo(pular(semOlhar, { chao: 10, apertaNo: 13 }) === 1, 'perguntar em todo passo deveria deixar pular 3 passos depois da borda');
  certo(pular(olhando, { chao: 10, apertaNo: 13 }) === 0, 'perguntar só no chão deveria perder o pulo da borda: se mudou, corrija o texto');
}

/** Uma pessoa com o teclado, depois com o dedo, depois com o controle, na página de assets/laco.mjs. */
async function jogar(p, certo) {
  const pulos = () => p.ler('jogo.pulos'), segura = (acao) => p.ler(`jogo.entrada.segura('${acao}')`);
  /** Para provar que algo não aconteceu: espera passos do jogo, e não milissegundos, que em máquina lenta acabam antes de o jogo andar. */
  const passos = async (n) => certo(await p.ate(`jogo.entrada.agora >= ${await p.ler('jogo.entrada.agora') + n}`, 20000), 'o jogo parou de andar');
  // pulando só apaga no passo depois do pouso: antes dele, o pulo seguinte se emendaria neste, e jogo.pulos não o contaria
  const noChao = () => p.ate('jogo.jogador.noChao && !jogo.jogador.pulando && !jogo.jogador.vx'), anda = (sinal) => p.ate(`Math.sign(jogo.jogador.vx) === ${sinal}`);
  certo(await p.ate('window.jogo?.jogador.noChao', 20000), 'a página não abriu');

  // Teclado: no jogo, a tecla é do jogo; com o foco em um botão ou em um campo, é da página.
  await p.descer('Space'); certo(await p.ate('jogo.pulos === 1'), 'o Espaço não pulou'); await p.subir('Space');
  await p.descer('KeyD'); certo(await anda(1), 'o D não andou');
  await p.descer('KeyS'); const lado = await p.ler('jogo.entrada.lado()'), diagonal = await p.ler('Math.hypot(...jogo.entrada.direcao())'); await p.subir('KeyS'); await p.subir('KeyD');
  certo(lado === 1 && Math.abs(diagonal - 1) < 1e-9, `com D e S, a corrida de lado deveria ser cheia, e a diagonal vista de cima, normalizada: ${lado} e ${diagonal}`); await noChao();
  certo(await p.ler('scrollY') === 0, 'o Espaço rolou a página');
  await p.ler('window.cliques = 0, menu.onclick = () => { cliques++; }, menu.focus()');
  await p.tecla('Space'); await p.tecla('Enter'); await p.ler('menu.blur()'); await passos(18);   // 0,3 s de jogo: a memória do botão é de 7, e o pulo atrasado também aparece
  certo(await p.ler('cliques') === 2 && await pulos() === 1, `com o foco em um botão, Espaço e Enter deveriam clicar, e não pular: ${await p.ler('cliques')} cliques, ${await pulos()} pulos`);
  await p.ler('campo.focus()'); for (const t of ['KeyD', 'Space', 'KeyA']) await p.tecla(t);
  certo(await p.ler('campo.value') === 'd a', 'o jogo engoliu a letra digitada em um campo'); await p.ler('campo.blur()');

  // Toque, na tela deitada de 800 x 400: 0 a 200 é esquerda, 200 a 400 é direita, 400 a 800 é pulo, e o canto é a pausa.
  await p.dedos([1, 300, 300]); certo(await anda(1), 'o dedo na direita não andou');
  await p.dedos([1, 300, 200]); await p.dedos([1, 300, 60]); certo(await segura('direita') && await p.ler('scrollY') === 0, 'arrastar o dedo para cima virou rolagem, e o navegador cancelou o toque');
  const n = await pulos(); await p.dedos([1, 300, 300], [2, 600, 200]);
  certo(await p.ate(`jogo.pulos === ${n + 1}`) && await segura('direita'), 'com um dedo andando, o segundo dedo não pulou');
  await p.dedos([1, 300, 300]); certo(!await segura('pular') && await segura('direita'), 'levantar um dedo soltou o outro, ou não soltou o pulo');
  await p.dedos([1, 100, 300]); certo(await anda(-1), 'o dedo que escorregou de um botão para o outro não trocou de ação');
  await p.dedos([1, 100, 300], [2, 780, 20]); certo(await p.ate('jogo.pausado'), 'com um dedo na tela, o botão de pausa não respondeu ao segundo'); await p.dedos(); await p.ler('jogo.continuar()');
  await p.ler(`document.body.insertAdjacentHTML('beforeend', '<button id="solto" style="position: fixed; right: 0; bottom: 0; width: 60px; height: 60px; z-index: 2">'), window.soltos = [], solto.onclick = (e) => { soltos.push(e.clientX); }, 0`);
  await p.dedos([1, 300, 300]); await p.dedos([1, 300, 300], [2, 770, 370]); await p.dedos([1, 300, 300]); await p.dedos(); await p.dedos([2, 750, 370]); await p.dedos();
  certo(await p.ate('soltos.length') && await p.ler('soltos.join()') === '750', 'com um dedo na tela, o toque do segundo virou click: se mudou, corrija o texto'); await p.ler('solto.remove()');
  await p.ler(`window.noAviso = null, addEventListener('pointercancel', () => { noAviso = jogo.entrada.segura('direita'); }, { once: true }), 0`);   // olha na hora do aviso: dois quadros depois, o jogo que demora a soltar passaria
  await p.dedos([1, 300, 300]); const apertava = await segura('direita'); await p.cancelarDedos(); certo(apertava && await p.ler('noAviso') === false && !await segura('direita'), 'o toque cancelado pelo sistema deixou o personagem andando');
  await p.dedos([1, 300, 300]); await p.ler('dispatchEvent(new Event("blur"))'); certo(!await segura('direita') && await p.ate('jogo.pausado'), 'perder o foco com o dedo na tela não soltou nem pausou');
  await p.dedos(); await p.ler('jogo.continuar()');
  await p.tela(400, 800); await p.ate('innerWidth === 400');
  await p.dedos([1, 150, 600]); certo(await anda(1), 'com a tela girada, o dedo valeu pelo lugar antigo do botão'); await p.dedos(); await p.tela(800, 400); await noChao();
  certo(await p.ler('jogo.entrada.aparelho') === 'toque', 'não notou que a pessoa joga com toque');
  await p.ler(`toque.children[2].style.visibility = 'hidden', 0`);                 // botões pequenos, com espaço vazio entre eles
  await p.dedos([1, 300, 300]); await p.dedos([1, 600, 300]); const fora = await segura('direita'); await p.dedos([1, 300, 300]);
  certo(!fora && await segura('direita'), 'o dedo que saiu do botão continuou apertando, ou não apertou de novo ao voltar'); await p.dedos();
  // Jogo visto de cima: a metade esquerda vira analógico.
  await p.ler(`toque.firstElementChild.dataset.acao = 'mover', 0`);
  await p.dedos([1, 100, 200]); await p.dedos([1, 100 + 56 * 0.6, 200]); const meio = await p.ler('jogo.entrada.direcao()');
  await p.dedos([1, 100, 200 - 56 * 3]); const cima = await p.ler('jogo.entrada.direcao()'); await p.dedos(); const solto = await p.ler('jogo.entrada.direcao()');
  certo(Math.abs(meio[0] - 0.5) < 0.03 && Math.abs(cima[1] + 1) < 1e-6 && !solto[0] && !solto[1], `o analógico que nasce no dedo saiu errado: ${JSON.stringify([meio, cima, solto])}`);
  await p.pedir('Emulation.setTouchEmulationEnabled', { enabled: false });
  certo(await p.ler('getComputedStyle(toque).display') === 'none', 'os botões de toque aparecem no computador sem tela de toque');

  // Controle: o Chromium não tem como simular um, então a página lê um objeto no mesmo formato. Conecta depois, já com o botão apertado: é o primeiro aperto que o revela.
  await noChao(); const antes = await pulos();
  await p.ler(`window.pads = [null, null], window.pad = (o = {}) => ({ mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (o.botoes ?? []).includes(i) })), ...o }), navigator.getGamepads = () => pads, 0`);
  await p.ler(`window.subidas = 0, (function olhar(subia) { const sobe = jogo.jogador.vy < 0; subidas += sobe && !subia; requestAnimationFrame(() => olhar(sobe)); })(false), 0`);
  await p.ler('pads = [null, pad({ botoes: [0] })], 0');
  certo(await p.ate(`jogo.pulos === ${antes + 1}`) && await p.ler('jogo.entrada.aparelho') === 'controle', 'o controle que conecta depois não pulou');
  await passos(60); certo(await p.ler('subidas') === 1, 'segurar o botão do controle repetiu o pulo');   // o pulo inteiro tem 39 passos: sobra para a subida de outro
  await p.ler('pads = [pad({ mapping: "", axes: [-1, -1], buttons: [] }), pad({ axes: [0.6, 0] })], 0');
  certo(await p.ate('Math.abs(jogo.entrada.direcao()[0] - 0.5) < 1e-6'), 'um pedal parado em -1 ganhou do controle, ou a zona morta saiu errada');
  await p.ler('pads = [pad({ botoes: [14], axes: [] })], 0'); certo(await p.ate('jogo.entrada.direcao()[0] === -1'), 'o direcional não andou, ou o controle sem analógico quebrou');
  await p.ler('pads = [pad({ botoes: [5] })], 0'); await p.ate('jogo.entrada.seguradas.has("Pad5")'); certo(await segura('Pad5'), 'o botão que não está em ACOES deveria chegar com o número dele');
  await p.ler('pads = [null], dispatchEvent(new Event("gamepaddisconnected"))'); certo(await p.ate('jogo.pausado') && !await segura('esquerda'), 'desligar o controle não pausou, ou deixou o botão preso');
  await p.ler(`jogo.continuar(), navigator.getGamepads = () => { throw new DOMException('negado', 'SecurityError'); }, 0`);
  await p.descer('KeyA'); certo(await anda(-1), 'o iframe que proíbe o controle derrubou o teclado'); await p.subir('KeyA');
  await p.tecla('Escape'); certo(await p.ate('jogo.pausado'), 'o Esc não pausou');
}

async function testar() {
  const falhas = [], certo = (ok, caso) => { if (!ok) throw new Error(caso); }, skill = '/input-handling/', site = await servir(fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, ''),
    `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin: 0; height: 3000px"><canvas></canvas><button id="menu">menu</button><input id="campo"><script type="module" src="${skill}assets/laco.mjs"></script>`);
  const p = await abrir(site.url);
  try { certo((await fetch(`${site.url}favicon.ico`)).status === 204, 'o ícone que o Chrome completo pede sozinho virou erro no console'); await testarMemorias(certo); await jogar(p, certo); } catch (e) { falhas.push(e.message); }                // para na primeira: o resto do roteiro só esperaria à toa
  for (const e of p.erros) falhas.push(`erro na página: ${e}`);
  await p.fechar(site); site.fechar();
  let prazo; const avisou = await Promise.race([p.ler('1').catch(() => true), new Promise((ok) => { prazo = setTimeout(ok, 2000); })]); clearTimeout(prazo);
  if (avisou !== true) falhas.push('com o navegador fechado, o pedido ficou esperando para sempre');
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; } else console.log('ok: teclado, dois dedos, dedo que escorrega, tela girada, toque cancelado e controle que conecta depois, no Chromium');
}
if (process.argv[1]?.endsWith('navegador.mjs')) {
  if (process.argv.includes('--teste')) await testar(); else console.log('node navegador.mjs --teste, ou importe { abrir, servir }: o uso está no começo do arquivo');
}
