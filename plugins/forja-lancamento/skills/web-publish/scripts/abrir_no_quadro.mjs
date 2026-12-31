#!/usr/bin/env node
// Abre a pasta de build no Chrome dentro de dois quadros: um comum e um como o do pior portal, que nasce com largura e altura zero e proíbe controle e armazenamento.
// O que só falha no segundo é o que congela o jogo depois do upload. Precisa do Chrome instalado, ou CHROMIUM=/caminho/do/chrome.
// Confere: erro não tratado, arquivo que falta, laço que parou e imagem que sumiu, com o jogo no título e depois de apertar o primeiro botão à vista, ou o canvas de quem não tem botão. Não confere: som, foco e o resto da partida.
// Uso: node abrir_no_quadro.mjs dist/ [--espera 5]      segundos entre os dois quadros abrirem e a conferência
//      node abrir_no_quadro.mjs --teste
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';

/** O Chromium do Playwright, se houver, e depois o Chrome ou o Edge do sistema. */
function acharNavegador() {
  const casa = homedir(), { CHROMIUM, PLAYWRIGHT_BROWSERS_PATH, LOCALAPPDATA = '', PROGRAMFILES = 'C:/Program Files' } = process.env;
  if (CHROMIUM) return CHROMIUM;
  const pasta = [PLAYWRIGHT_BROWSERS_PATH, join(casa, '.cache/ms-playwright'), join(casa, 'Library/Caches/ms-playwright'), join(LOCALAPPDATA, 'ms-playwright')].find((p) => p && existsSync(p));
  const baixados = pasta ? readdirSync(pasta).filter((p) => p.startsWith('chromium_headless_shell-')).flatMap((p) => readdirSync(join(pasta, p)).filter((d) => d.startsWith('chrome')).map((d) => join(pasta, p, d, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell'))) : [];
  const achado = [...baixados, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    `${PROGRAMFILES}/Google/Chrome/Application/chrome.exe`, `${PROGRAMFILES} (x86)/Microsoft/Edge/Application/msedge.exe`].find((c) => c && existsSync(c));
  if (!achado) throw new Error('falta o Chrome: instale, ou aponte CHROMIUM=/caminho/do/chrome');
  return achado;
}

/** Entra antes do código do jogo: junta os erros, conta os quadros e olha a imagem do maior canvas logo depois de o jogo desenhar. Se ela veio vazia, foi outro laço da página, como o da interface: fora do laço que o pintou, o canvas de WebGL já está limpo. */
function sonda() {
  const visto = { erros: [], quadros: 0, cores: 0, canvas: '' }, raf = window.requestAnimationFrame.bind(window); let olhar = false;
  // O armazenamento de um quadro de outro site, com os cookies de terceiros bloqueados. Um sandbox de verdade também sujaria o canvas, e a imagem não poderia ser lida.
  if (location.hostname === 'localhost') for (const nome of ['localStorage', 'sessionStorage']) Object.defineProperty(window, nome, { get() { throw new DOMException(`Failed to read the '${nome}' property from 'Window': Access is denied for this document.`, 'SecurityError'); } });
  addEventListener('error', (e) => { if (e.message) visto.erros.push(String(e.error ?? e.message)); });   // sem mensagem é arquivo que não veio: o servidor já anota
  addEventListener('unhandledrejection', (e) => visto.erros.push(String(e.reason)));
  const medir = () => {
    const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], menor = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }), cores = new Set();
    if (c) visto.canvas = `${c.width}x${c.height}`;
    if (!c?.width || !c.height) return void (visto.cores = 0);
    const pincel = menor.getContext('2d'); pincel.drawImage(c, 0, 0, 60, 40); const { data } = pincel.getImageData(0, 0, 60, 40);
    for (let i = 0; i < data.length; i += 4) cores.add(data[i] >> 4 << 8 | data[i + 1] >> 4 << 4 | data[i + 2] >> 4);
    visto.cores = cores.size;
  };
  window.requestAnimationFrame = (f) => raf((t) => { visto.quadros++; f(t); if (olhar) try { medir(); olhar = visto.cores < 2; } catch { olhar = false; /* imagem de outro site: não dá para ler */ } });
  addEventListener('load', () => parent.postMessage({ forja: 'abriu' }, '*'));                         // antes disto, o botão está na página e ainda não faz nada
  addEventListener('message', (e) => {
    const { data, source } = e;
    if (!data?.forja) return;
    e.stopImmediatePropagation();                                                                     // o recado não é do jogo
    if (data.forja === 'apertar') {                                                                   // o canvas costuma vir antes do botão na página: procure o botão primeiro
      const [botao, tela] = ['button', 'canvas'].map((s) => [...document.querySelectorAll(s)].find((b) => b.getClientRects().length));
      if (botao) return void botao.click();
      for (const tipo of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) tela?.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
      return;
    }
    // Responde quando o que foi pedido veio (quadros do laço, cores na imagem, arquivos baixados ou um erro que o outro não deu), e não em uma hora marcada: em máquina lenta, um quadro pode levar segundos. minimo e ate: segundos até dizer que veio, e que não veio.
    const { id, quadros = 0, cores = 0, arquivos = 0, minimo = 1, ate, conhecidos } = data, antes = visto.quadros, comeco = performance.now(); let voltas = 0; visto.cores = 0; olhar = true;
    (function ver() {
      const andou = visto.quadros - antes, baixou = performance.getEntriesByType('resource').length, erros = [...new Set(visto.erros)], veio = andou >= quadros && visto.cores >= cores && baixou >= arquivos || conhecidos && erros.some((x) => !conhecidos.includes(x)), passou = (performance.now() - comeco) / 1000;
      if (veio ? passou >= minimo : ++voltas > 20 && passou > ate) return void source.postMessage({ forja: id, ...visto, quadros: andou, arquivos: baixou, erros }, '*');   // 20 voltas: se a página ficou travada até agora, o jogo ainda não teve a vez dele
      if (visto.cores < cores) olhar = true;
      setTimeout(ver, 50);
    })();
  });
}

/** Roda na página de fora: põe os dois quadros, espera o jogo comum aparecer e o outro abrir, dá tamanho ao outro, aperta o primeiro botão e compara. */
async function comparar(quadros, espera, imagem, folga) {
  const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), passar = async (s) => { const fim = performance.now() + s * 1000; for (let i = 0; i < 20 || performance.now() < fim; i++) await dormir(100); };   // 20 voltas: se esta página ficou travada, o recado que já chegou passa na frente
  const chegar = (f, recado) => new Promise((ok) => addEventListener('message', function ouvir({ source, data }) { if (source !== f.contentWindow || data?.forja !== recado) return; removeEventListener('message', ouvir); ok(data); }));
  const conferir = (f, pedido, limite) => { const id = Math.random(), veio = chegar(f, id); f.contentWindow.postMessage({ forja: 'conferir', id, ...pedido }, '*'); return Promise.race([veio, passar(limite)]); };
  document.body.innerHTML = quadros; const [comum, portal] = document.querySelectorAll('iframe'), portalAbriu = chegar(portal, 'abriu');
  await chegar(comum, 'abriu'); folga = Math.max(folga, performance.now() / 1000 * 3);               // o comum mostra o ritmo da máquina: o outro só travou se levar bem mais do que ele
  const a = await conferir(comum, { quadros: 2, cores: 2, ate: imagem }, imagem + 60); let c = a, p;
  // O do portal chega ao ponto em que o comum está, ainda sem tamanho: antes disso, o defeito não teria acontecido, e o botão não faria nada.
  if (a && await Promise.race([portalAbriu, passar(folga)]) && await conferir(portal, { arquivos: a.arquivos, minimo: 0, conhecidos: a.erros, ate: folga }, folga * 2)) {
    Object.assign(portal, { width: 320, height: 180 }); await dormir(espera * 500);
    for (const f of [comum, portal]) f.contentWindow.postMessage({ forja: 'apertar' }, '*');
    await dormir(espera * 500);
    c = await conferir(comum, { quadros: a.quadros && 2, cores: a.cores > 1 ? 2 : 0, ate: imagem }, imagem + 60);
    p = c && await conferir(portal, { quadros: c.quadros && 2, cores: c.cores > 1 ? c.cores / 3 : 0, conhecidos: c.erros, ate: folga }, folga * 2);
  }
  await fetch('/resultado', { method: 'POST', body: JSON.stringify([c ?? null, p ?? null]) });
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
/** Devolve a lista de erros, e os avisos em erros.avisos. imagem: segundos até dizer que o jogo comum não desenhou nada. folga: segundos até dizer que o do portal travou, ou que a imagem dele sumiu. O jogo fica em uma subpasta, como no portal, então o caminho com / no começo também aparece. */
async function conferir(pasta, espera = 5, { imagem = 20, folga = 20 } = {}) {
  const raiz = resolve(pasta), faltam = new Set(), quadro = (site, extra) => `<iframe src="http://${site}:${servidor.address().port}/portal/jogo/index.html" ${extra}></iframe>`; let entregar;
  const resultado = new Promise((ok) => { entregar = ok; });
  const servidor = createServer((q, r) => {
    const { pathname } = new URL(q.url, 'http://x'), arquivo = normalize(join(raiz, decodeURIComponent(pathname.replace(/^\/portal\/jogo\//, ''))));
    // Endereços diferentes, processos diferentes: um laço sem fim no quadro do portal não trava a página de fora.
    if (pathname === '/') return void r.writeHead(200, { 'content-type': TIPOS['.html'] }).end(`<!doctype html><body style="margin: 0"><script>(${comparar})(${JSON.stringify(quadro('127.0.0.1', 'width="320" height="180"') + quadro('localhost', `allow="gamepad 'none'" width="0" height="0"`))}, ${espera}, ${imagem}, ${folga})</script>`);
    if (pathname === '/resultado') { let corpo = ''; q.on('data', (d) => { corpo += d; }).on('end', () => { r.end(); entregar(JSON.parse(corpo)); }); return; }
    if (!pathname.startsWith('/portal/jogo/') || !arquivo.startsWith(raiz + sep) || !existsSync(arquivo) || !statSync(arquivo).isFile()) { if (!pathname.endsWith('favicon.ico')) faltam.add(pathname.replace('/portal/jogo/', '')); return void r.writeHead(404).end(); }
    let dados = readFileSync(arquivo);
    if (pathname.endsWith('/index.html')) { const t = dados.toString('utf8'), onde = /<!doctype[^>]*>/i.exec(t)?.[0].length ?? 0; dados = `${t.slice(0, onde)}<script>(${sonda})()</script>${t.slice(onde)}`; }
    r.writeHead(200, { 'content-type': TIPOS[extname(arquivo).toLowerCase()] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(dados);
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const perfil = mkdtempSync(join(tmpdir(), 'forja-quadro-'));
  const chrome = spawn(acharNavegador(), ['--headless', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--disable-background-networking', '--disable-component-update', '--site-per-process', '--window-size=800,600', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), `http://127.0.0.1:${servidor.address().port}/`], { stdio: 'ignore' });
  const matar = () => chrome.kill('SIGKILL'); process.on('exit', matar);                             // o teste caiu no meio: não deixa um Chrome para trás
  const saiu = new Promise((ok) => chrome.on('exit', ok).on('error', ok)), prazo = setTimeout(entregar, 240000, null);
  const lido = await Promise.race([resultado, saiu.then(() => { throw new Error(`o navegador fechou, ou não abriu: ${chrome.spawnfile}`); })]).finally(() => { clearTimeout(prazo); servidor.closeAllConnections(); servidor.close(); chrome.kill(); });
  await saiu; process.off('exit', matar);
  for (let i = 0; i < 30; i++) try { rmSync(perfil, { recursive: true, force: true }); break; } catch { await new Promise((ok) => setTimeout(ok, 100)); }   // os processos filhos ainda estão saindo

  const erros = [...faltam].map((f) => `pediu '${f}', que não está no build`);
  if (!lido) return [...erros, 'em 4 minutos, a página não respondeu: um laço sem fim, ou um jogo pesado demais para esta máquina, que aqui desenha sem placa de vídeo'];
  const [comum, portal] = lido;
  if (!comum) return [...erros, 'o jogo travou no quadro comum'];
  if (!portal) return [...erros, 'o jogo travou no quadro do portal'];
  erros.push(...comum.erros.map((e) => `erro no quadro comum: ${e}`), ...portal.erros.filter((e) => !comum.erros.includes(e)).map((e) => `erro só no quadro do portal: ${e}`));
  if (comum.quadros && !portal.quadros) erros.push('no quadro do portal, o laço do jogo parou');
  if (comum.cores < 2) return Object.assign(erros, { avisos: [`no quadro comum, a imagem ficou vazia ou de uma cor só (canvas ${comum.canvas || 'nenhum'}): a do portal não foi comparada`] });
  if (portal.cores * 3 < comum.cores) erros.push(`no quadro do portal, a imagem sumiu: ${portal.cores} cores, contra ${comum.cores} no comum (canvas ${portal.canvas || 'nenhum'})`);
  return erros;
}

/** Um jogo de brinquedo em três arquivos, com um defeito de cada vez. Como nos de verdade: o canvas vem antes do botão, a partida só começa depois de apertá-lo, o desenho é em WebGL, e a interface tem um laço dela, que roda antes e encontra o canvas limpo. */
async function testar() {
  const pasta = mkdtempSync(join(tmpdir(), 'forja-build-')), falhas = [];
  const jogo = ({ zoom = 'Math.max(300, Math.min(l, a)) / 300', pads = '(() => { try { return navigator.getGamepads(); } catch { return []; } })()', recorde = '0', fundo = './fundo.svg', comeca = "document.querySelector('button').onclick" } = {}) => ({
    'index.html': '<!doctype html><title>jogo</title><style>body { margin: 0 } canvas { width: 100vw; height: 100vh; display: block } button { position: absolute }</style><canvas></canvas><button>Jogar</button><script type="module" src="./src/jogo.js"></script>',
    'fundo.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
    'src/jogo.js': `const c = document.querySelector('canvas'), g = c.getContext('webgl'); g.enable(g.SCISSOR_TEST); const fundo = new Image(); fundo.onload = () => { g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, fundo); }; fundo.src = '${fundo}'; let x = 0, recorde = ${recorde}, jogando = false; ${comeca} = (e) => { jogando = true; document.querySelector('button').remove(); };
      const camera = () => { const l = c.width = c.clientWidth, a = c.height = c.clientHeight, zoom = ${zoom}; x += (100 / zoom - x) * 0.1; return zoom; };
      camera(); requestAnimationFrame(function interface_() { c.width = c.clientWidth; requestAnimationFrame(interface_); });
      (function quadro() { const pads = jogando ? ${pads} : [], zoom = camera(); for (let i = 0; i < 40; i++) { const onde = (i * 30 - x) * zoom; if (isNaN(onde)) continue; g.scissor(onde, i * 8 * zoom, 28 * zoom, 90 * zoom); g.clearColor(i / 40, 1 - i / 40, i % 3 / 2, 1); g.clear(g.COLOR_BUFFER_BIT); } if (pads) requestAnimationFrame(quadro); })();` });
  const abrir = async (arquivos, limites) => { for (const [f, t] of Object.entries(arquivos)) { mkdirSync(dirname(join(pasta, f)), { recursive: true }); writeFileSync(join(pasta, f), t); } return conferir(pasta, 0.6, limites); };
  const deve = async (caso, arquivos, trecho, limites) => { if (falhas.length) return; const erros = await abrir(arquivos, limites); if (trecho ? !erros.some((e) => e.includes(trecho)) : erros.length || erros.avisos) falhas.push(`${caso}: ${[...erros, ...(erros.avisos ?? [])].join(' | ') || 'nada'}`); };
  try {
    await deve('acusou um jogo certo', jogo());
    await deve('o tamanho zero estragou a câmera, e passou sem erro', jogo({ zoom: 'Math.min(l, a) / 300' }), 'a imagem sumiu', { folga: 4 });
    await deve('o quadro que proíbe o controle derrubou o jogo, e passou sem erro', jogo({ pads: 'navigator.getGamepads()' }), 'erro só no quadro do portal');
    const semBotao = jogo({ pads: 'navigator.getGamepads()', comeca: 'c.onpointerdown' }); semBotao['index.html'] = semBotao['index.html'].replace('<button>', '<button hidden>');
    await deve('o jogo que começa com um toque no canvas não saiu do título', semBotao, 'erro só no quadro do portal');
    await deve('o armazenamento bloqueado derrubou o jogo, e passou sem erro', jogo({ recorde: 'localStorage.recorde' }), 'erro só no quadro do portal');
    if (!falhas.length) { const vazio = await abrir({ ...jogo(), 'src/jogo.js': '' }, { imagem: 4 }); if (vazio.length || !vazio.avisos) falhas.push('a imagem vazia nos dois quadros passou sem aviso, ou virou erro'); }
    await deve('o caminho com / no começo passou sem erro', jogo({ fundo: '/fundo.svg' }), "pediu '/fundo.svg'");
    await deve('a conta com tamanho zero virou laço sem fim, e passou sem erro', jogo({ recorde: '(() => { let v = 0; while (v < 9) v += innerWidth; return v; })()' }), 'o jogo travou no quadro do portal', { folga: 4 });
    // O portal só carrega o resto quando o comum manda, 40 voltas depois de aparecer: a ordem entre os dois não depende da máquina.
    const SEM_TAMANHO = "(() => { if (!innerWidth) throw new Error('nasceu sem tamanho'); return 0; })()", atrasado = jogo({ recorde: SEM_TAMANHO }); atrasado['src/resto.js'] = atrasado['src/jogo.js'];
    atrasado['src/jogo.js'] = "const portal = location.hostname === 'localhost'; if (portal) await new Promise((ok) => addEventListener('message', ok)); await import('./resto.js'); let voltas = 0; if (!portal) setInterval(() => { if (++voltas > 40) parent.frames[1].postMessage('vai', '*'); }, 50);";
    await deve('o quadro do portal demorou mais para carregar, e o defeito dele passou sem ser visto', atrasado, 'erro só no quadro do portal');
  } finally { rmSync(pasta, { recursive: true, force: true }); }
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; } else console.log('ok: tamanho zero, controle proibido, armazenamento bloqueado, laço sem fim e caminho absoluto aparecem, e um jogo certo passa');
}

for (const sinal of ['SIGINT', 'SIGTERM']) process.once(sinal, () => process.exit(1));
const args = process.argv.slice(2), n = args.indexOf('--espera'), espera = n < 0 ? 5 : +args.splice(n, 2)[1];
if (args.includes('--teste')) await testar();
else if (!args[0] || !existsSync(join(args[0], 'index.html'))) { console.error('uso: node abrir_no_quadro.mjs dist/ [--espera 5]   (a pasta precisa ter index.html)'); process.exitCode = 2; } else {
  const erros = await conferir(args[0], espera);
  console.log([...erros.map((e) => `ERRO  ${e}`), ...(erros.avisos ?? []).map((a) => `AVISO ${a}`)].join('\n') || 'ok: o jogo abre e anda no quadro comum e no do portal'); process.exitCode = erros.length ? 1 : 0;
}
