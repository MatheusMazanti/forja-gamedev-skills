#!/usr/bin/env node
// Abre a pasta de build no Chrome dentro de dois quadros: um comum e um como o do pior portal, que nasce com largura e altura zero e proíbe controle e armazenamento.
// O que só falha no segundo é o que congela o jogo depois do upload. Precisa do Chrome instalado, ou CHROMIUM=/caminho/do/chrome.
// Confere: erro não tratado, arquivo que falta, laço que parou e imagem que sumiu, com o jogo no título e depois de apertar o primeiro botão à vista, ou o canvas de quem não tem botão. Não confere: som, foco e o resto da partida.
// Uso: node abrir_no_quadro.mjs dist/ [--espera 5]      segundos entre o quadro do portal ganhar tamanho e a comparação: o botão é apertado no meio deles
//      node abrir_no_quadro.mjs --teste
// Saída: 0 passou (pode ter AVISO), 1 tem ERRO, 2 não deu para conferir.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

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

/** Entra em cada página do jogo, antes do código dele, e conta à página de fora o que vê, a cada 0,1 s. Não decide nada: quem espera e compara é ela. */
function sonda() {
  document.currentScript.remove();                                                                    // o jogo pode procurar a pasta dele no primeiro script da página
  const { parent, performance, Set } = window;                                                        // guardados agora: o jogo pode ter uma variável global com o mesmo nome
  // O armazenamento de um quadro de outro site, com os cookies de terceiros bloqueados. Um sandbox de verdade também sujaria o canvas, e a imagem não poderia ser lida.
  if (location.hostname === 'localhost') for (const nome of ['localStorage', 'sessionStorage']) Object.defineProperty(window, nome, { get() { const erro = new DOMException(`Failed to read the '${nome}' property from 'Window': Access is denied for this document.`, 'SecurityError'); Error.captureStackTrace(erro); throw erro; } });
  if (parent === window || parent !== top) return;                                                    // um quadro que o próprio jogo abriu
  const raf = window.requestAnimationFrame.bind(window), { now } = Date, agora = () => now() / 1000;  // o mesmo relógio nas três páginas
  const visto = { forja: 'relato', pagina: Math.random(), aperto: 0, quadro: 0, canvas: '', proibido: false, erros: {} };   // aperto e quadro: a hora do botão, e a do último quadro desenhado
  const anotar = (erro, onde = '') => {                                                               // sem o endereço, que muda de um quadro para o outro
    const curto = (t) => t.replaceAll(`${location.origin}/portal/jogo/`, ''), linha = String(erro?.stack).split('\n').find((l) => /:\d+:\d+/.test(l) && !l.includes('forja-sonda'));
    visto.erros[curto(String(erro))] ??= curto(/[^\s(]+:\d+:\d+/.exec(linha)?.[0] ?? onde);
  };
  addEventListener('error', (e) => { if (e.message) anotar(e.error ?? e.message, `${e.filename}:${e.lineno}:${e.colno}`); });   // sem mensagem é arquivo que não veio: o servidor já anota
  addEventListener('unhandledrejection', (e) => anotar(e.reason));

  const pincel = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }).getContext('2d', { willReadFrequently: true });
  /** Quantas cores tem a imagem do maior canvas. */
  const medir = () => {
    const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], cores = new Set();
    visto.canvas = c ? `${c.width}x${c.height}` : '';
    if (!c?.width || !c.height) return 0;
    try {
      pincel.canvas.width = 60; /* limpa, e esquece a imagem de outro site que passou por aqui */ pincel.drawImage(c, 0, 0, 60, 40); const { data } = pincel.getImageData(0, 0, 60, 40);
      for (let i = 0; i < data.length; i += 4) cores.add(data[i] >> 4 << 8 | data[i + 1] >> 4 << 4 | data[i + 2] >> 4);
    } catch { visto.proibido = true; /* tem imagem de outro site */ }
    return cores.size;
  };
  // Só dentro do laço a imagem existe: fora dele, o canvas de WebGL já está limpo. Também está no quadro em que só outro laço desenhou, como o da interface, ou em que nada mudou e o jogo não redesenhou. Quem escolhe a que vale é a página de fora.
  let pedidos = 0, hora = 0, proxima = 0, medidas = [];
  window.requestAnimationFrame = (f) => {
    pedidos++;
    return raf((t) => {
      const havia = pedidos; try { f(t); } finally { visto.quadro = agora(); }
      const comeco = agora(); if (t !== hora && comeco < proxima && pedidos > havia) return;  // medir toma até 1/5 do tempo, mas o último quadro de um laço que para é sempre medido
      if (t !== hora || !medidas.length) { hora = t; medidas.push({ em: comeco, cores: 0 }); }
      const m = medidas.at(-1); m.cores = Math.max(m.cores, medir()); proxima = agora() + 4 * (agora() - comeco);
    });
  };
  const presos = () => [...document.querySelectorAll('[src], link[rel=stylesheet]')].map((x) => x.src || x.href).filter((u) => /^http/.test(u) && !performance.getEntriesByName(u).length);
  const relatar = () => {
    const abriu = document.readyState === 'complete'; parent.postMessage({ ...visto, medidas, em: agora(), idade: performance.now() / 1000, abriu, presos: abriu ? [] : presos(), arquivos: performance.getEntriesByType('resource').length }, '*'); medidas = [];
  };
  relatar(); const conta = setInterval(relatar, 100);
  // Ao trocar de cena, há jogo que cancela todos os temporizadores da página, do último número até o zero: o da sonda fica.
  for (const nome of ['clearInterval', 'clearTimeout']) { const original = window[nome]; window[nome] = (id) => { if (+id !== conta) original(id); }; }
  addEventListener('message', (e) => {
    if (e.data?.forja !== 'apertar') return;
    e.stopImmediatePropagation();                                                                     // o recado não é do jogo
    if (!visto.aperto) {
      visto.aperto = agora(); relatar();                                                              // antes do clique, que pode trocar de página ou travar
      const [botao, tela] = ['button', 'canvas'].map((s) => [...document.querySelectorAll(s)].find((b) => b.getClientRects().length));   // o canvas costuma vir antes do botão na página: procure o botão primeiro
      if (botao) return void botao.click();
      for (const tipo of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) tela?.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
    }
  });
}

/** Roda na página de fora: põe os dois quadros, leva os dois ao mesmo ponto, aperta o botão dos dois e compara o que contam, sempre ao mesmo tempo.
 *  Em segundos: espera, do tamanho à comparação; olhar, o mínimo que ela dura; imagem, até dizer que o jogo comum não desenhou; folga, até dizer que o do portal travou, ou que a imagem dele sumiu; prazo, o da conferência inteira. */
async function comparar(quadros, { espera, olhar, imagem, folga, prazo }) {
  const agora = () => Date.now() / 1000, dormir = (s) => new Promise((ok) => setTimeout(ok, s * 1000)), contar = (recado) => fetch('/forja', { method: 'POST', body: JSON.stringify(recado) }), inicio = agora();
  document.body.innerHTML = quadros;
  const [comum, portal] = [...document.querySelectorAll('iframe')].map((tag) => ({ tag, em: inicio, relatos: 0, paginas: 0, arquivos: 0, novidade: 0, aperto: 0, quadro: 0, medidas: [], erros: {} }));
  addEventListener('message', ({ source, data }) => {
    const f = [comum, portal].find((x) => x.tag.contentWindow === source);
    if (!f || data?.forja !== 'relato') return;
    const outra = data.pagina !== f.pagina; if (outra) f.paginas++;                                   // o jogo pode recarregar, ou passar para outra página: o que já foi visto continua valendo
    if (outra || data.arquivos > f.arquivos) f.novidade = comum.relatos;
    if (f === comum) folga = Math.max(folga, 3 * (data.em - f.em));                                   // o comum mostra o ritmo da máquina: o outro só travou se ficar mudo por bem mais tempo do que ele já ficou
    for (const [erro, onde] of Object.entries(data.erros)) f.erros[erro] ??= { onde, em: comum.relatos };
    if (outra && !f.aperto || data.aperto > f.aperto) f.medidas = []; else f.medidas.push(...data.medidas);   // a imagem de antes do botão não conta para a partida. A de depois continua valendo se a página recarrega
    Object.assign(f, data, { medidas: f.medidas, erros: f.erros, relatos: f.relatos + 1, aperto: Math.max(f.aperto, data.aperto), quadro: Math.max(f.quadro, data.quadro) });
  });
  /** As imagens que o quadro mostrou desde essa hora, em segundos depois do botão, na conta dele. Entra sempre a que está na tela se o laço parou: a dos dois últimos quadros, porque o último pode ser de outro laço. */
  const vistas = (f, desde) => f.medidas.filter((m, i) => m.em - f.aperto > desde || i >= f.medidas.length - 2), melhor = (f, desde) => Math.max(0, ...vistas(f, desde).map((m) => m.cores));
  const quieto = (f) => comum.relatos - f.novidade > 50, mudo = (f, limite = folga) => agora() - f.em > limite;   // 50 relatos do comum, e não 5 s: máquina lenta espera mais
  /** Espera até a condição valer, o prazo acabar ou um quadro emudecer. As 10 voltas a mais deixam passar os recados que chegaram enquanto esta página estava travada. */
  const ate = async (vale, limite) => { for (let fim = agora() + limite, mais = 0; !vale(); await dormir(0.05)) { mais = agora() > fim || mudo(comum) || mudo(portal) ? mais + 1 : 0; if (mais > 10) return; } };

  // 1. O comum abre e aparece. Um arquivo de outro site que não responde segura a abertura para sempre: o jogo pode estar andando assim mesmo.
  await ate(() => comum.abriu || agora() - inicio > imagem && quieto(comum), Infinity);
  if (comum.abriu) folga = Math.max(folga, 3 * (agora() - inicio));                                // o mesmo vale para o tempo de abrir
  await ate(() => melhor(comum, 0) > 1, imagem); const apareceu = melhor(comum, 0) > 1; if (apareceu) await dormir(1);
  const titulo = { ...comum }; contar({ passo: `o quadro comum ${apareceu ? 'mostrou o jogo' : 'não mostrou imagem'}; esperando o do portal chegar ao mesmo ponto` });
  // 2. O do portal chega aonde o comum está, ainda sem tamanho: antes disso, o defeito não teria acontecido, e o botão não faria nada. Ele pode baixar menos, se o jogo espera ter tamanho.
  await ate(() => portal.idade >= titulo.idade && (portal.abriu || !titulo.abriu) && (portal.paginas >= titulo.paginas && portal.arquivos >= titulo.arquivos || quieto(portal)), folga);
  // 3. Dá tamanho e aperta o botão dos dois. Se a página trocou antes de receber o recado, ele vai de novo.
  if (portal.paginas > 1) { portal.tag.style.display = 'none'; await dormir(0.1); portal.tag.style.display = ''; }   // às vezes o Chrome não refaz as medidas da página que trocou de endereço com tamanho zero: 3 em 66, e 0 em 150 com isto
  Object.assign(portal.tag, { width: 320, height: 180 }); await dormir(espera / 2);
  contar({ passo: 'apertando o primeiro botão dos dois' });
  const apertar = (f) => { if (!f.aperto && f.pedida !== f.pagina) { f.pedida = f.pagina; f.tag.contentWindow.postMessage({ forja: 'apertar' }, '*'); } return f.aperto; };
  await ate(() => [comum, portal].map(apertar).every(Boolean), folga); await dormir(espera / 2);
  // 4. Compara. O que falta ao portal só vira acusação se o prazo inteiro passar sem ele alcançar o comum.
  contar({ passo: 'comparando os dois' });
  const t0 = agora(), comeco = espera / 2, ritmo = Math.max(2, titulo.idade), andou = (f) => f.quadro - f.aperto; let cena, sumiu, parou, novos;
  /** A melhor imagem que o portal mostrou na hora da cena. Ele tem até quatro vezes a hora em que o comum a mostrou: mais tarde, o que aparece já pode ser a volta ao título. Quem ficou travado tem, ao menos, as quatro primeiras imagens. */
  const naCena = () => {
    const quando = cena?.em - comum.aperto, horas = portal.medidas.map((m) => m.em - portal.aperto), i = horas.findLastIndex((h) => h <= quando - 0.5);
    return Math.max(0, ...portal.medidas.filter((_, j) => j >= i && (horas[j] < 4 * quando || j < i + 4)).map((m) => m.cores));
  };
  await ate(() => {
    // O portal precisa mostrar, com pelo menos um terço das cores, duas imagens do comum: a do começo da comparação, ou a primeira depois dele, que pode não voltar, como a da carta que já caiu na mesa; e a melhor do último segundo e meio.
    // A dele pode vir até 0,5 s antes. Em 3D pesado a medida demora, e só vale a do comum de quando o portal já era visto.
    cena ??= vistas(comum, comeco).find((m) => m.cores > 1 && portal.medidas[0]?.em - portal.aperto < m.em - comum.aperto + 0.5);
    sumiu = [[cena?.cores, naCena()], [comum, portal].map((f) => melhor(f, f.em - f.aperto - 1.5))].find(([c, p]) => c > 1 && p < Math.max(2, c / 3));
    // O jogo de turnos para de desenhar nos dois. O laço só parou se o do comum andou por mais de 1 s depois dele, na hora de fora e na conta de cada um desde o botão. Se os dois pararam, e o do portal só depois do começo, é a partida que acaba em hora sorteada.
    parou = Math.min(comum.quadro - portal.quadro, andou(comum) - andou(portal)) > 1 && !(andou(portal) > comeco && agora() - comum.quadro > ritmo);
    novos = Object.entries(portal.erros).filter(([e]) => !(e in comum.erros));
    if (novos.some(([, { em }]) => comum.relatos - em < 10)) return false;                            // o comum ainda pode dar o mesmo erro
    const olhou = agora() - t0 > olhar && [comum, portal].every((f) => f.em > t0 && (f.quadro > t0 || agora() - f.quadro > ritmo));
    return olhou && (novos.length > 0 || !parou && !sumiu && (cena || !apareceu));
  }, Math.min(Math.max(folga, imagem), prazo - 10 - (t0 - inicio)));                                  // sobram 10 s para contar o que viu, e não só que o prazo acabou

  const erros = [], avisos = [], lista = (es) => es.map(([e, { onde }]) => e + (onde && ` (${onde})`));
  for (const e of lista(Object.entries(comum.erros))) erros.push(`erro no quadro comum: ${e}`);
  for (const e of lista(novos)) erros.push(`erro só no quadro do portal: ${e}`);
  if (mudo(comum, folga / 2)) erros.push('o quadro comum parou de responder: o jogo travou, ou saiu para uma página que não é deste build');
  else if (mudo(portal, folga / 2)) erros.push('o jogo travou no quadro do portal, e no comum não: procure um laço que não acaba, como o que soma a largura da tela quando ela é zero');
  else {
    const dica = (texto) => novos.length ? '' : `. Procure ${texto}`;                                 // com um erro só no portal, a causa é ele
    if (parou) erros.push(`no quadro do portal, o laço do jogo parou, e no comum continua${dica('o que impede o próximo requestAnimationFrame')}`);
    if (sumiu) erros.push(`no quadro do portal, a imagem sumiu: ${sumiu[1]} cores, contra ${sumiu[0]} no comum (canvas ${portal.canvas || 'nenhum'})${dica('uma conta com o tamanho da tela feita uma vez só: ele nasce com zero')}`);
  }
  if (!titulo.abriu && !comum.abriu) avisos.push(`a página não acabou de abrir, à espera de ${comum.presos?.join(', ') || 'um arquivo'}. Ponha no build o que vem de outro site`);
  if (!cena && !vistas(comum, comeco).some((m) => m.cores > 1)) avisos.push(`a imagem do quadro do portal não foi comparada, porque a do comum não foi lida: ${!comum.quadro ? 'a página não desenha com requestAnimationFrame' : !comum.canvas ? 'a página não tem canvas' : comum.proibido ? 'o canvas tem imagem de outro site, e o navegador não deixa ler' : `ela está vazia, ou de uma cor só, desde ${String(comeco).replace('.', ',')} s depois do botão (canvas ${comum.canvas}). Se a cena acaba antes disso, passe --espera menor`}. Confira à mão`);
  await contar({ erros, avisos });
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)), decodificar = (p) => { try { return decodeURIComponent(p); } catch { return p; } };   // 100%.png é um nome possível
/** As pastas que o Chrome cria: a do perfil e, no completo, a outra da pasta temporária para onde ela aponta. */
const pastasDe = (perfil) => { try { return [perfil, dirname(readlinkSync(join(perfil, 'SingletonSocket')))].filter((p) => p.startsWith(tmpdir() + sep)); } catch { return [perfil]; } };
let interromper; const interrompido = new Promise((_, falhar) => { interromper = falhar; }); interrompido.catch(() => {});

/** Devolve as linhas a mostrar, que começam com ERRO ou AVISO. contar recebe cada passo. O jogo fica em uma subpasta, como no portal, então o caminho com / no começo também aparece. */
async function conferir(pasta, { contar = () => {}, ...outros }) {
  const tempos = { espera: 5, olhar: 2, imagem: 20, folga: 20, prazo: 240, ...outros };
  const navegador = acharNavegador(), raiz = resolve(pasta), faltam = new Set(), quadro = (site, extra) => `<iframe src="http://${site}:${servidor.address().port}/portal/jogo/index.html" ${extra}></iframe>`; let passo = 'abrindo os dois quadros', entregar;
  const resultado = new Promise((ok) => { entregar = ok; });
  const servidor = createServer((q, r) => {
    const pathname = decodificar(new URL(q.url, 'http://x').pathname), dentro = pathname.startsWith('/portal/jogo/'), arquivo = normalize(join(raiz, pathname.replace('/portal/jogo/', '')));
    // Endereços diferentes, processos diferentes: um laço sem fim no quadro do portal não trava a página de fora.
    if (pathname === '/') return void r.writeHead(200, { 'content-type': TIPOS['.html'] }).end(`<!doctype html><body style="margin: 0"><script>(${comparar})(${JSON.stringify(quadro('127.0.0.1', 'width="320" height="180"') + quadro('localhost', `allow="gamepad 'none'" width="0" height="0"`))}, ${JSON.stringify(tempos)})</script>`);
    if (pathname === '/forja-sonda.js') return void r.writeHead(200, { 'content-type': TIPOS['.js'] }).end(`(${sonda})()`);
    if (pathname === '/forja') { let corpo = ''; q.on('data', (d) => { corpo += d; }).on('end', () => { r.end(); const recado = JSON.parse(corpo); if (recado.passo) contar(passo = recado.passo); else entregar(recado); }); return; }
    if (!dentro || !arquivo.startsWith(raiz + sep) || !existsSync(arquivo) || !statSync(arquivo).isFile()) { if (!pathname.endsWith('favicon.ico')) faltam.add(pathname); return void r.writeHead(404).end(); }
    let dados = readFileSync(arquivo); const tipo = TIPOS[extname(arquivo).toLowerCase()] ?? 'application/octet-stream';
    // Em toda página, e não só em index.html, mas não no pedaço de HTML que o jogo baixa: o navegador só pede assim ao abrir uma página, até quando um service worker refaz o pedido. Antes do doctype pode vir comentário, ou a marca de UTF-8 do Windows.
    if (pathname.endsWith('/index.html') || tipo === TIPOS['.html'] && q.headers.accept?.startsWith('text/html,application/xhtml')) dados = dados.toString('utf8').replace(/^(?:\uFEFF|\s|<!--[^]*?-->)*(?:<!doctype[^>]*>)?/i, (antes) => `${antes}<script src="/forja-sonda.js"></script>`);
    r.writeHead(200, { 'content-type': tipo, 'access-control-allow-origin': '*' }).end(dados);
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const perfil = mkdtempSync(join(tmpdir(), `forja-quadro-${process.pid}-`));
  const grupo = process.platform !== 'win32', chrome = spawn(navegador, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--disable-background-networking', '--disable-component-update', '--site-per-process', '--window-size=800,600', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), `http://127.0.0.1:${servidor.address().port}/`], { stdio: 'ignore', detached: grupo });
  /** O Chrome são vários processos: fora do Windows, encerra o grupo todo. Devolve false quando não sobrou nenhum. */
  const matar = () => { try { return grupo ? process.kill(-chrome.pid, 'SIGKILL') : chrome.kill('SIGKILL'); } catch { return false; } }, saiu = new Promise((ok) => chrome.on('exit', ok).on('error', ok)), fim = setTimeout(entregar, tempos.prazo * 1000, null); process.on('exit', matar);   // se este programa cair no meio, não deixa um Chrome para trás
  let lido;
  try {
    lido = await Promise.race([resultado, interrompido, saiu.then(() => { throw new Error(`o navegador fechou, ou não abriu: ${navegador}`); })]);
  } finally {                                                                                         // também no Ctrl+C: o Chrome sai por bem, e só então a pasta dele pode ser apagada
    clearTimeout(fim); servidor.closeAllConnections(); servidor.close(); chrome.kill(); const forca = setTimeout(matar, 5000); await saiu; clearTimeout(forca);
    for (let i = 0; i < 10 && matar(); i++) await dormir(50);                                         // o principal já saiu, e um filho ainda vivo gravaria de novo na pasta apagada
    process.off('exit', matar);
    for (const sobra of pastasDe(perfil)) for (let i = 0; i < 30; i++) try { rmSync(sobra, { recursive: true, force: true }); break; } catch { await dormir(100); }
  }
  const { erros, avisos } = lido ?? { avisos: [], erros: [`em ${tempos.prazo} s, a conferência não acabou, e parou em "${passo}". O jogo tem um laço sem fim, ou é pesado demais para esta máquina, que aqui desenha sem placa de vídeo`] };
  const faltas = [...faltam].map((f) => f.startsWith('/portal/jogo/') ? `pediu '${f.slice(13)}', que não está no build: confira o nome, com maiúsculas e minúsculas` : `pediu '${f.replace(/^\/portal\//, '../')}', que fica fora da pasta do jogo: use o caminho relativo, sem / no começo`);
  return [...[...faltas, ...erros].map((e) => `ERRO  ${e}`), ...avisos.map((a) => `AVISO ${a}`)];
}

/** Um jogo de brinquedo em três arquivos, com um defeito de cada vez. Como nos de verdade: o canvas vem antes do botão, a partida só começa depois de apertá-lo, o desenho é em WebGL, e a interface tem um laço dela, que roda antes e encontra o canvas limpo. */
async function testar() {
  const pasta = mkdtempSync(join(tmpdir(), 'forja-build-')), falhas = [], SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>';
  const PAGINA = '<!doctype html><title>jogo</title><style>body { margin: 0 } canvas { width: 100vw; height: 100vh; display: block } button { position: absolute }</style><canvas></canvas><button>Jogar</button><script type="module" src="./src/jogo.js"></script>';
  const jogo = ({ zoom = 'Math.max(300, Math.min(l, a)) / 300', pads = '(() => { try { return navigator.getGamepads(); } catch { return []; } })()', recorde = '0', fundo = './fundo.svg', comeca = "document.querySelector('button').onclick", faixas = '40' } = {}) => ({
    'index.html': PAGINA, 'fundo.svg': SVG,
    'src/jogo.js': `const c = document.querySelector('canvas'), g = c.getContext('webgl'); g.enable(g.SCISSOR_TEST); const fundo = new Image(); fundo.onload = () => { g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, fundo); }; fundo.src = '${fundo}'; let x = 0, recorde = ${recorde}, jogando = 0, segue = true; ${comeca} = (e) => { jogando = performance.now(); document.querySelector('button').remove(); };
      const camera = () => { const l = c.width = c.clientWidth, a = c.height = c.clientHeight, zoom = ${zoom}; x += (100 / zoom - x) * 0.1; return zoom; };
      camera(); requestAnimationFrame(function interface_() { if (segue) { c.width = c.clientWidth; requestAnimationFrame(interface_); } });
      (function quadro() { segue = jogando ? ${pads} : true; const zoom = camera(); for (let i = 0; i < ${faixas}; i++) { const onde = (i * 30 - x) * zoom; if (isNaN(onde)) continue; g.scissor(onde, i * 8 * zoom, 28 * zoom, 90 * zoom); g.clearColor(i / 40, 1 - i / 40, i % 3 / 2, 1); g.clear(g.COLOR_BUFFER_BIT); } if (segue) requestAnimationFrame(quadro); })();` });
  // Quem manda no atraso entre os dois quadros é o próprio jogo, e não a máquina: o do portal só segue quando o comum deixa, tantas voltas depois.
  const PORTAL = "const portal = location.hostname === 'localhost', sinal = new Promise((ok) => addEventListener('message', ok)), deixar = (voltas) => setInterval(() => { if (--voltas < 0) parent.frames[1].postMessage('vai', '*'); }, 50);";
  const deve = async (caso, arquivos, trecho, { nunca, ...tempos } = {}) => {
    if (falhas.length) return;
    for (const [f, t] of Object.entries(arquivos)) { mkdirSync(dirname(join(pasta, f)), { recursive: true }); writeFileSync(join(pasta, f), t); }
    const linhas = await conferir(pasta, { espera: 0.6, olhar: 1, ...tempos });
    if (trecho ? !linhas.some((l) => l.includes(trecho)) || nunca && linhas.some((l) => l.includes(nunca)) : linhas.length) falhas.push(`${caso}: ${linhas.join(' | ') || 'nada'}`);
  };
  try {
    // A ordem importa para o --mutante, que só vê o primeiro caso que reprova: cada estrago precisa chegar ao caso dele.
    await deve('acusou um jogo certo', jogo());
    await deve('o quadro que proíbe o controle derrubou o jogo, e passou sem erro', jogo({ pads: 'navigator.getGamepads()' }), 'erro só no quadro do portal');
    await deve('o tamanho zero estragou a câmera, e passou sem erro', jogo({ zoom: 'Math.min(l, a) / 300' }), 'a imagem sumiu', { folga: 30, prazo: 17 });   // a folga de um jogo pesado passa do prazo, e o defeito precisa sair assim mesmo
    // Redesenha em um de cada três quadros, e só nos 150 primeiros da partida, como o que dá as cartas e espera o jogador: no fim do prazo não há mais imagem. Conta quadros, e não segundos, porque em máquina ocupada 2 s têm poucos.
    await deve('o jogo que só redesenha quando algo muda não foi comparado', jogo({ zoom: 'Math.min(l, a) / 300', faixas: '(i || (c.vez = (c.vez ?? 0) + 1) % 3 === 0 && !(jogando && c.vez > (c.fim ??= c.vez + 150)) ? 40 : 0)' }), 'a imagem sumiu', { imagem: 4, folga: 4 });
    const antigo = jogo(); antigo['index.html'] = PAGINA.replace('type="module" ', '');
    antigo['src/jogo.js'] = `var parent = document.body, performance = { now: Date.now }; class Set {} for (let i = setInterval(() => {}, 9999); i >= 0; i--) clearInterval(i); new Image().src = new URL('../fundo.svg', document.querySelector('script[src]').src); ${antigo['src/jogo.js']}`;
    await deve('o jogo que tem uma variável global chamada parent, cancela todos os temporizadores e procura a pasta dele foi acusado', antigo, undefined, { folga: 4 });
    const trocas = jogo(), ABRE = '\uFEFF<!-- feito à mão -->\n'; trocas['jogo.html'] = ABRE + PAGINA;
    trocas['index.html'] = `${ABRE}${PAGINA.replace('./src/jogo.js', './src/titulo.js')}`; trocas['src/titulo.js'] = "if (!location.search) onload = () => setTimeout(() => location.replace('?v=2'), 50); else { await import('./jogo.js'); document.querySelector('button').onclick = () => { location.href = 'jogo.html'; }; }";
    await deve('o jogo que recarrega, e vai para outra página no botão, foi acusado', trocas);
    // O do portal só volta a desenhar 3,5 s depois do botão, e dá um erro. O comum dá o mesmo erro logo depois.
    const lento = jogo(); lento['src/jogo.js'] = `${PORTAL} const quebrar = () => { throw new Error('quebrou em ' + location.href); }, raf = requestAnimationFrame; let apertou = false; document.querySelector('button').addEventListener('click', () => { apertou = true; if (!portal) deixar(70); });
      if (portal) { window.requestAnimationFrame = (f) => apertou ? sinal.then(() => raf(f)) : raf(f); sinal.then(() => { parent.frames[0].postMessage('quebrei', '*'); quebrar(); }); } else sinal.then(() => setTimeout(quebrar, 250)); ${lento['src/jogo.js']}`;
    await deve('o quadro do portal se atrasou, o comum deu o mesmo erro, e só o do portal foi acusado', lento, 'erro no quadro comum: Error: quebrou em index.html', { nunca: 'quadro do portal' });
    // A partida acaba em hora sorteada, depois do começo da comparação: no quadro 72 do portal, e no 168 do comum, que são 1,2 e 2,8 s.
    await deve('o jogo mudou de cena e parou de desenhar nos dois quadros, e foi acusado', jogo({ pads: "(c.vez = (c.vez ?? 0) + 1) < (location.hostname === 'localhost' ? 72 : 168)", faixas: '(segue ? 40 : 5)' }), undefined, { olhar: 2.5 });
    const ocupado = jogo(); ocupado['src/jogo.js'] += " document.querySelector('button').addEventListener('click', () => { for (const fim = Date.now() + (location.hostname === 'localhost' ? 5000 : 2000); Date.now() < fim;); });";
    await deve('a máquina ocupada segurou o comum por 2 s e o do portal por 5, e ele foi acusado de travar', ocupado, undefined, { folga: 3 });
    await deve('o caminho com / no começo passou sem erro', jogo({ fundo: '/100%.svg' }), "pediu '/100%.svg'");
    const semBotao = jogo({ pads: 'navigator.getGamepads()', comeca: 'c.onpointerdown' }); semBotao['index.html'] = PAGINA.replace('<button>', '<button hidden>');
    await deve('o jogo que começa com um toque no canvas não saiu do título', semBotao, 'erro só no quadro do portal');
    await deve('o armazenamento bloqueado derrubou o jogo, e passou sem erro', jogo({ recorde: 'localStorage.recorde' }), 'erro só no quadro do portal');
    const SEM_TAMANHO = "(() => { if (!innerWidth) throw new Error('nasceu sem tamanho'); return 0; })()", atrasado = jogo({ recorde: SEM_TAMANHO }); atrasado['src/resto.js'] = atrasado['src/jogo.js'];
    atrasado['src/jogo.js'] = `${PORTAL} if (portal) await sinal; await import('./resto.js'); if (!portal) deixar(40);`;
    await deve('o quadro do portal demorou mais para carregar, e o defeito dele passou sem ser visto', atrasado, 'erro só no quadro do portal');
    const abertura = jogo({ recorde: SEM_TAMANHO, fundo: 'data:,' }); abertura['src/jogo.js'] = `${PORTAL} if (portal) await sinal; else { await new Promise((ok) => setTimeout(ok, 1500)); deixar(5); } ${abertura['src/jogo.js']}`;
    await deve('a conta com tamanho zero, no fim da abertura, passou sem ser vista', abertura, 'erro só no quadro do portal');
    await deve('a imagem vazia nos dois quadros passou sem aviso, ou virou erro', { ...jogo(), 'src/jogo.js': '' }, 'a página não desenha com requestAnimationFrame', { imagem: 2, nunca: 'ERRO' });
    const recomeca = jogo({ faixas: '(jogando ? 40 : 2)' }); recomeca['src/jogo.js'] += " document.querySelector('button').addEventListener('click', () => setTimeout(() => location.reload(), 800));";
    await deve('a partida acabou, a página recarregou no meio da comparação, e o jogo foi acusado', recomeca, undefined, { folga: 4, imagem: 4 });
    await deve('a partida quebrada acabou sozinha, voltou ao título, e passou sem erro', jogo({ faixas: "(jogando && performance.now() - jogando < 7000 && location.hostname === 'localhost' ? 1 : 40)" }), 'a imagem sumiu', { folga: 10, imagem: 4 });
    const sujo = jogo({ faixas: "(jogando && location.hostname === 'localhost' ? 1 : 40)" }); sujo['index.html'] = PAGINA.replace('<button>', '<canvas id="logo" width="2000" height="2000"></canvas><button>').replace('<script', `<script>{ const l = document.querySelector('#logo'), i = new Image(); i.onload = () => l.getContext('2d').drawImage(i, 0, 0); i.src = \`http://\${location.hostname === 'localhost' ? '127.0.0.1' : 'localhost'}:\${location.port}/portal/jogo/fundo.svg\`; requestAnimationFrame(function so() { requestAnimationFrame(so); }); document.querySelector('button').addEventListener('click', () => l.remove()); }</script><script`);
    await deve('a imagem de outro site no título impediu a comparação da partida', sujo, 'a imagem sumiu', { folga: 4, imagem: 4 });
    const surdo = createServer(() => {}); await new Promise((ok) => surdo.listen(0, '127.0.0.1', ok)); const fora = `http://127.0.0.1:${surdo.address().port}/medidor.png`, preso = jogo(); preso['index.html'] = `${PAGINA}<img src="${fora}">`;
    await deve('o arquivo de outro site que não responde virou laço sem fim', preso, `à espera de ${fora}`, { imagem: 2, prazo: 30, nunca: 'ERRO' }); surdo.closeAllConnections(); surdo.close();
    await deve('a conta com tamanho zero virou laço sem fim, e passou sem erro', jogo({ recorde: '(() => { let v = 0; while (v < 9) v += innerWidth; return v; })()' }), 'o jogo travou no quadro do portal', { folga: 4 });
    if (!falhas.length && process.platform !== 'win32') {
      /** Só depois que o último processo do Chrome sai dá para dizer que a pasta não volta. */
      const sairem = async (trecho) => { for (let i = 0; i < 400 && spawnSync('ps', ['-Awwo', 'args'], { encoding: 'utf8' }).stdout?.includes(trecho); i++) await dormir(50); };
      const outro = spawn(process.execPath, [fileURLToPath(import.meta.url), pasta], { stdio: ['ignore', 'ignore', 'pipe'] }); let saiu = false, passos = ''; outro.on('exit', () => { saiu = true; }); outro.stderr.on('data', (d) => { passos += d; });
      while (!saiu && !passos.includes('o quadro comum')) await dormir(50);
      const pastas = readdirSync(tmpdir()).filter((f) => f.startsWith(`forja-quadro-${outro.pid}-`)).flatMap((f) => pastasDe(join(tmpdir(), f)));
      outro.kill('SIGINT'); while (!saiu) await dormir(50);
      await sairem(`forja-quadro-${outro.pid}-`);
      const ficaram = pastas.filter((p) => existsSync(p)); if (!pastas.length || ficaram.length) falhas.push(`o Ctrl+C deixou a pasta do Chrome para trás: ${ficaram.join(', ') || 'ele nem abriu'}`);
      // Com o caminho da pasta temporária comprido demais, o Chrome completo desiste ao abrir, e um filho dele grava na pasta depois disso.
      const longe = join(pasta, 'x'.repeat(100)); mkdirSync(longe);
      await new Promise((ok) => spawn(process.execPath, [fileURLToPath(import.meta.url), pasta, '--espera', '0'], { stdio: 'ignore', env: { ...process.env, TMPDIR: longe } }).on('exit', ok)); await sairem(longe);
      if (readdirSync(longe).some((f) => f.startsWith('forja-quadro-'))) falhas.push('o Chrome que não abriu deixou a pasta dele para trás');
    }
  } finally { rmSync(pasta, { recursive: true, force: true }); }
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; } else console.log('ok: tamanho zero, controle proibido, armazenamento bloqueado, laço sem fim e caminho absoluto aparecem, e um jogo certo passa, mesmo que recarregue, troque de página ou pare de desenhar');
}

for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sinal, () => interromper(new Error('interrompido')));
const args = process.argv.slice(2), n = args.indexOf('--espera'), espera = n < 0 ? 5 : +args.splice(n, 2)[1];
try {
  if (args.includes('--teste')) await testar();
  else if (!args[0] || !existsSync(join(args[0], 'index.html')) || !(espera >= 0)) { console.error('uso: node abrir_no_quadro.mjs dist/ [--espera 5]   (a pasta precisa ter index.html)'); process.exitCode = 2; } else {
    const comeco = Date.now(), contar = (passo) => console.error(`${String(Math.round((Date.now() - comeco) / 1000)).padStart(4)} s  ${passo}`);
    contar('abrindo os dois quadros: uns 10 segundos em jogo 2D, e mais em 3D, ou se algo faltar');
    const linhas = await conferir(args[0], { espera, contar });
    console.log(linhas.join('\n') || 'ok: o jogo abre e anda no quadro comum e no do portal'); process.exitCode = linhas.some((l) => l.startsWith('ERRO')) ? 1 : 0;
  }
} catch (e) { console.error(args.includes('--teste') ? e : `não deu para conferir: ${e.message}`); process.exitCode = 2; }
