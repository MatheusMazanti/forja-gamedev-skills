#!/usr/bin/env node
// Abre o jogo no Chromium, joga com teclado e com toque, vai até o fim e grava as telas em capturas/.
// Uso: node testar-navegador.mjs      Precisa do pacote playwright, aqui ou na pasta bancada/ do repositório.
// A máquina pode ser lenta: espere a condição ou conte quadros, e nunca milissegundos. O que dura menos que uma ida e volta daqui, quem olha é a própria página.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCO, PASSO } from './src/ajustes.js';
import { FASE } from './src/fase.js';
import { lerFase } from './src/mapa.js';
import { novaPartida, passo } from './src/sim.js';
import { jogar } from './robo.mjs';

const RAIZ = fileURLToPath(new URL('.', import.meta.url)), SAIDA = join(RAIZ, 'capturas');
function carregar() {
  for (const de of ['../../bancada/', './']) try { return createRequire(new URL(de, import.meta.url))('playwright'); } catch { /* tenta a próxima */ }
  throw new Error('instale o playwright: npm i playwright && npx playwright install chromium');
}
const { chromium } = carregar();
mkdirSync(SAIDA, { recursive: true });

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }, sumiu = [];
const PORTAL = `<!doctype html><link rel="icon" href="data:,"><iframe sandbox="allow-scripts" allow="gamepad 'none'" width="0" height="0" src="/jogos/vira-lua/?teste"></iframe>`;
const servidor = createServer((q, r) => {                              // em uma subpasta, como em um portal: caminho absoluto quebra aqui
  if (q.url === '/portal') return void r.writeHead(200, { 'content-type': 'text/html' }).end(PORTAL);
  const caminho = join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace('/jogos/vira-lua/', '/').replace(/\/$/, '/index.html'));
  if (!q.url.startsWith('/jogos/vira-lua/') || !existsSync(caminho)) { sumiu.push(q.url); return void r.writeHead(404).end(); }
  r.writeHead(200, { 'content-type': TIPOS[extname(caminho)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(readFileSync(caminho));
});
await new Promise((ok) => servidor.listen(0, ok));
const SITE = `http://localhost:${servidor.address().port}`;

const mapa = lerFase(FASE), { entradas } = jogar(mapa);
/** As entradas do robô até o cão chegar à coluna pedida. */
function ate(coluna) {
  const e = novaPartida(mapa);
  return entradas.slice(0, entradas.findIndex((en) => { passo(e, mapa, en, PASSO); return e.cao.x >= coluna * BLOCO; }));
}

const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--autoplay-policy=no-user-gesture-required'] }), erros = [];
async function abrir(nome, opcoes, endereco = `${SITE}/jogos/vira-lua/?teste`) {
  const contexto = await navegador.newContext({ locale: 'pt-BR', ...opcoes }), p = await contexto.newPage();
  p.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`${nome}: ${m.text()}`));
  await p.goto(endereco);
  return Object.assign(p, {
    foto: (qual) => p.screenshot({ path: join(SAIDA, `${nome}-${qual}.png`) }),
    ler: () => p.evaluate(() => { const e = window.__jogo.estado(); return { modo: window.__jogo.modo(), tempo: e.tempo }; }),
    ir: (coluna) => p.evaluate((lista) => window.__jogo.adiantar(lista), ate(coluna)),
    /** Espera n quadros da página. Para dizer que algo não mudou, é a espera que vale: em máquina lenta, 300 ms podem não ter quadro nenhum. */
    quadros: (n) => p.evaluate((falta) => new Promise((ok) => { (function ver() { if (falta--) requestAnimationFrame(ver); else ok(); })(); }), n),
  });
}
/** p: a página, ou o quadro dentro dela. O limite é folga para máquina ocupada: nenhuma condição precisa dele para passar. */
const esperar = (p, condicao, oque) => p.waitForFunction(condicao, null, { timeout: 60000 }).catch(() => assert.fail(`não aconteceu: ${[oque, ...erros].join(' | ')}`));

// 1. Computador: Enter começa, mesmo depois de um clique no cenário; seta anda, espaço pula e vira a noite, Esc pausa.
{
  const p = await abrir('computador', { viewport: { width: 1280, height: 720 } });
  await p.quadros(12); await p.foto('titulo');
  await p.mouse.click(200, 300); await p.keyboard.press('Enter'); await esperar(p, () => window.__jogo.modo() === 'jogando', 'o jogo começar com Enter');
  await p.keyboard.down('ArrowRight'); await esperar(p, () => window.__jogo.estado().cao.x > 260, 'o cão andar com a seta');
  await p.keyboard.press('Space'); await esperar(p, () => window.__jogo.estado().noite, 'o pulo virar a noite');
  await p.quadros(15); await p.foto('primeiro-pulo');
  await p.keyboard.up('ArrowRight');
  await p.keyboard.press('Escape'); await esperar(p, () => window.__jogo.modo() === 'pausa', 'Esc pausar'); const parado = await p.ler();
  await p.quadros(12); await p.foto('pausa');
  assert.deepEqual(await p.ler(), parado, 'o tempo andou com o jogo pausado');
  await p.click('#pausa [data-opcao="idioma"]'); await esperar(p, () => document.querySelector('#pausa .grande').textContent === 'Resume', 'a troca de idioma refazer a tela');
  await p.click('#pausa [data-opcao="idioma"]'); await p.keyboard.press('Escape'); await esperar(p, () => window.__jogo.modo() === 'jogando', 'Esc fechar a pausa');
  for (const [coluna, nome] of [[62, 'plataformas'], [150, 'lua'], [184, 'caracois'], [372, 'besouro'], [420, 'subida'], [470, 'tudo-junto']]) {
    await p.ir(coluna); await p.quadros(4); await p.foto(nome);
  }

  // Pausar no meio do pulo, com o botão preso, não pode encurtar o pulo. A subida dura 0,36 s: a página pausa e volta no primeiro quadro dela, e mede o topo quadro a quadro.
  await p.evaluate(() => {
    const { adiantar, estado, modo } = window.__jogo, esc = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })), pulo = window.pulo = { topo: 0, pausou: false, pousou: false };
    adiantar([]);
    (function olhar() {
      const { cao, volta } = estado(); pulo.topo = Math.max(pulo.topo, volta.y - cao.y);
      if (!pulo.pausou && cao.vy < -300) { esc(); pulo.pausou = modo() === 'pausa'; esc(); }
      pulo.pousou = pulo.pausou && cao.noChao; if (!pulo.pousou) requestAnimationFrame(olhar);
    })();
  });
  await p.keyboard.down('Space'); await esperar(p, () => window.pulo.pousou, 'pausar e voltar no começo do pulo, e o cão pousar');
  await p.keyboard.up('Space'); assert(await p.evaluate(() => window.pulo.topo) > 70, 'a pausa cortou o pulo');

  // Controle de mentira: o analógico anda, A pula, Start pausa, e o A que fecha a pausa não vira pulo.
  await p.evaluate(() => {
    const botoes = Array.from({ length: 17 }, () => ({ pressed: false })); window.controle = { axes: [0, 0], buttons: botoes };
    navigator.getGamepads = () => [window.controle]; window.__jogo.adiantar([]);
  });
  const botao = async (n, sim) => { await p.evaluate(([i, v]) => { window.controle.buttons[i].pressed = v; }, [n, sim]); await p.quadros(2); };   // o jogo olha o controle uma vez por quadro
  await p.evaluate(() => { window.controle.axes[0] = 1; }); await esperar(p, () => window.__jogo.estado().cao.x > 200, 'o analógico andar');
  await p.evaluate(() => { window.controle.axes[0] = 0; });
  await botao(0, true); await esperar(p, () => window.__jogo.estado().noite, 'o botão A pular'); await botao(0, false);
  await esperar(p, () => window.__jogo.estado().cao.noChao, 'o cão pousar');
  await botao(9, true); await esperar(p, () => window.__jogo.modo() === 'pausa', 'Start pausar'); await botao(9, false);
  await botao(0, true); await esperar(p, () => window.__jogo.modo() === 'jogando', 'A fechar a pausa'); await p.quadros(18);
  assert(await p.evaluate(() => window.__jogo.estado().noite && window.__jogo.estado().cao.noChao), 'o A que fechou a pausa fez o cão pular');
  await botao(0, false); await p.evaluate(() => { navigator.getGamepads = () => []; });

  // Os últimos passos, o final, o recorde guardado depois de recarregar. Quem chega em casa pulando aperta o Espaço no instante em que a tela abre: de fora, em máquina lenta, o aperto chegaria depois da espera dela.
  await p.ir(538); await p.evaluate(() => {
    const olheiro = new MutationObserver(() => { if (window.__jogo.modo() === 'fim') { olheiro.disconnect(); dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' })); window.martelou = true; } });
    olheiro.observe(document.body, { attributeFilter: ['data-tela'] });
  });
  await p.keyboard.down('ArrowRight'); await esperar(p, () => window.martelou, 'a tela final');
  assert.equal((await p.ler()).modo, 'fim', 'quem chega pulando recomeça sem ver o resultado');
  await p.keyboard.up('ArrowRight'); await esperar(p, () => !document.getElementById('fim').inert, 'a tela final aceitar botão'); await p.foto('final');
  const melhor = await p.textContent('#r-melhor');
  await p.reload();
  assert((await p.textContent('#seu-melhor')).includes(melhor), 'o melhor tempo não ficou guardado');

  // A música, sem ouvir: não estoura, não é silêncio, e a emenda do laço não estala.
  const som = await p.evaluate(async () => {
    const { renderizar, VOLTA } = await import('./src/som.js'), prontas = await Promise.all(['base', 'dia', 'noite'].map(renderizar));
    const taxa = prontas[0].sampleRate, camadas = prontas.map((c) => c.getChannelData(0)), de = Math.round(VOLTA * taxa), fim = Math.round(2 * VOLTA * taxa);
    const medir = (...quais) => {
      let pico = 0, soma = 0;
      for (let i = de; i < fim; i++) { const v = quais.reduce((s, q) => s + camadas[q][i], 0); pico = Math.max(pico, Math.abs(v)); soma += v * v; }
      return { pico, medio: Math.sqrt(soma / (fim - de)) };
    };
    const emenda = Math.max(...camadas.map((c) => Math.abs(c[de] - c[fim])));
    return { dia: medir(0, 1), noite: medir(0, 2), emenda };
  });
  for (const hora of ['dia', 'noite']) assert(som[hora].pico < 1.2 && som[hora].medio > 0.03, `música de ${hora} fora do volume: ${JSON.stringify(som[hora])}`);
  assert(Math.abs(20 * Math.log10(som.dia.medio / som.noite.medio)) < 3, `dia e noite têm volumes diferentes: ${JSON.stringify(som)}`);
  assert(som.emenda < 0.03, `a emenda da música estala: ${som.emenda}`);
  await p.context().close();
}

// 2. Celular em pé e deitado: dedo na metade esquerda anda, dedo na direita pula.
for (const [nome, width, height] of [['celular', 390, 844], ['celular-deitado', 844, 390]]) {
  const p = await abrir(nome, { viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.quadros(12); await p.foto('titulo');
  await p.tap('#titulo .grande'); await esperar(p, () => window.__jogo.modo() === 'jogando', 'o toque começar o jogo');
  const cdp = await p.context().newCDPSession(p), direita = await p.locator('#andar i').last().boundingBox(), pulo = await p.locator('#pular i').boundingBox();
  const dedo = (b, id) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2, id });
  const tocar = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await tocar('touchStart', dedo(direita, 1)); await esperar(p, () => window.__jogo.estado().cao.x > 260, 'o cão andar com o dedo');
  await tocar('touchStart', dedo(direita, 1), dedo(pulo, 2)); await esperar(p, () => window.__jogo.estado().noite, 'o segundo dedo pular');
  await p.quadros(18); await p.foto('jogando');
  const pausa = dedo(await p.locator('#hud button').boundingBox(), 3); await tocar('touchEnd', dedo(direita, 1));
  await tocar('touchStart', dedo(direita, 1), pausa); await esperar(p, () => window.__jogo.modo() === 'pausa', 'pausar com o outro dedo ainda na seta');
  await tocar('touchEnd'); await p.ir(0);                               // de volta ao começo, com o caminho livre: encostado em uma parede, o cão pareceria parado
  await p.tap('#pausa .grande'); await esperar(p, () => window.__jogo.modo() === 'jogando', 'o toque fechar a pausa'); await p.quadros(12);
  assert(await p.evaluate(() => { const { cao, volta } = window.__jogo.estado(); return cao.x === volta.x; }), `${nome}: soltaram a seta na pausa, e o cão voltou andando`);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: a página ficou mais larga que a tela`);
  for (const coluna of [100, 150]) { await p.ir(coluna); await p.quadros(4); await p.foto(`coluna-${coluna}`); }
  await p.tap('#hud button'); await esperar(p, () => window.__jogo.modo() === 'pausa', 'o botão de pausa responder ao toque'); await p.quadros(12); await p.foto('pausa');
  await p.context().close();
}

// 3. Em um quadro de outro site, que nasce sem tamanho, proíbe armazenamento e controle, e está em inglês: abre, joga e não reclama no console.
{
  const p = await abrir('quadro', { locale: 'en-US' }, `${SITE}/portal`), q = p.frames()[1];
  await esperar(q, () => window.__jogo, 'o jogo abrir no quadro'); assert.equal(await q.textContent('#titulo .grande'), 'Play');
  await p.evaluate(() => Object.assign(document.querySelector('iframe'), { width: 900, height: 520 }));
  // O jogo já responde, mas a imagem do quadro pode não ter chegado à tela, e o clique cairia na página de fora: o mouse passeia até o quadro o sentir. Depois do clique, o foco ainda passa por outro processo.
  await q.evaluate(() => addEventListener('pointermove', () => { window.sentiu = true; }));
  for (let i = 0; i < 1000 && !await q.evaluate(() => window.sentiu); i++) await p.mouse.move(100 + i % 2, 100);
  await q.click('#titulo .grande'); await esperar(q, () => window.__jogo.modo() === 'jogando' && document.hasFocus(), 'o clique começar o jogo no quadro');
  await p.keyboard.down('ArrowRight'); await esperar(q, () => window.__jogo.estado().cao.x > 200, 'o cão andar no quadro');
}

await navegador.close(); servidor.close();
assert.deepEqual([...erros, ...sumiu.filter((u) => !u.endsWith('favicon.ico')).map((u) => `404: ${u}`)], [], 'o console tem erro');
console.log(`ok: teclado, controle, toque, pausa, idioma, final, recorde e quadro de outro site; capturas em ${SAIDA}`);
