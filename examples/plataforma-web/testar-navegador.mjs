#!/usr/bin/env node
// Abre o jogo no Chromium, joga com teclado e com toque, vai até o fim e grava as telas em capturas/.
// Uso: node testar-navegador.mjs      Precisa do pacote playwright, aqui ou na pasta bancada/ do repositório.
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
const servidor = createServer((q, r) => {                              // em uma subpasta, como em um portal: caminho absoluto quebra aqui
  const caminho = join(RAIZ, decodeURIComponent(q.url.split('?')[0]).replace('/jogos/vira-lua/', '/').replace(/\/$/, '/index.html'));
  if (!q.url.startsWith('/jogos/vira-lua/') || !existsSync(caminho)) { sumiu.push(q.url); return void r.writeHead(404).end(); }
  r.writeHead(200, { 'content-type': TIPOS[extname(caminho)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' }).end(readFileSync(caminho));
});
await new Promise((ok) => servidor.listen(0, ok));
const ENDERECO = `http://localhost:${servidor.address().port}/jogos/vira-lua/`;

const mapa = lerFase(FASE), { entradas } = jogar(mapa);
/** As entradas do robô até o cão chegar à coluna pedida. */
function ate(coluna) {
  const e = novaPartida(mapa);
  return entradas.slice(0, entradas.findIndex((en) => { passo(e, mapa, en, PASSO); return e.cao.x >= coluna * BLOCO; }));
}

const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), erros = [];
async function abrir(nome, opcoes) {
  const contexto = await navegador.newContext({ locale: 'pt-BR', ...opcoes }), p = await contexto.newPage();
  p.on('pageerror', (e) => erros.push(`${nome}: ${e.message}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && erros.push(`${nome}: ${m.text()}`));
  await p.goto(`${ENDERECO}?teste`); await p.waitForFunction(() => window.__jogo);
  return Object.assign(p, {
    foto: (qual) => p.screenshot({ path: join(SAIDA, `${nome}-${qual}.png`) }),
    ler: () => p.evaluate(() => { const e = window.__jogo.estado(); return { modo: window.__jogo.modo(), tempo: e.tempo }; }),
    ir: (coluna) => p.evaluate((lista) => window.__jogo.adiantar(lista), ate(coluna)),
  });
}
const esperar = (p, condicao, oque) => p.waitForFunction(condicao, null, { timeout: 15000 }).catch(() => assert.fail(`não aconteceu: ${oque}`));

// 1. Computador: Enter começa, mesmo depois de um clique no cenário; seta anda, espaço pula e vira a noite, Esc pausa.
{
  const p = await abrir('computador', { viewport: { width: 1280, height: 720 } });
  await p.waitForTimeout(600); await p.foto('titulo');
  await p.mouse.click(200, 300); await p.keyboard.press('Enter'); await esperar(p, () => window.__jogo.modo() === 'jogando', 'o jogo começar com Enter');
  await p.keyboard.down('ArrowRight'); await esperar(p, () => window.__jogo.estado().cao.x > 260, 'o cão andar com a seta');
  await p.keyboard.press('Space'); await esperar(p, () => window.__jogo.estado().noite, 'o pulo virar a noite');
  await p.waitForTimeout(250); await p.foto('primeiro-pulo');
  await p.keyboard.up('ArrowRight');
  await p.keyboard.press('Escape'); const parado = await p.ler();
  await p.waitForTimeout(400); await p.foto('pausa');
  assert.deepEqual([parado.modo, (await p.ler()).tempo], ['pausa', parado.tempo], 'o tempo andou com o jogo pausado');
  await p.click('#pausa [data-opcao="idioma"]'); assert.equal(await p.textContent('#pausa .grande'), 'Resume', 'a troca de idioma não refez a tela');
  await p.click('#pausa [data-opcao="idioma"]'); await p.keyboard.press('Escape');
  assert.equal((await p.ler()).modo, 'jogando', 'Esc não fechou a pausa');
  for (const [coluna, nome] of [[62, 'plataformas'], [150, 'lua'], [184, 'caracois'], [372, 'besouro'], [420, 'subida'], [470, 'tudo-junto']]) {
    await p.ir(coluna); await p.waitForTimeout(60); await p.foto(nome);
  }

  // Pausar no meio do pulo, com o botão preso, não pode encurtar o pulo.
  await p.evaluate(() => { window.__jogo.adiantar([]); window.topo = 0; });
  await p.keyboard.down('Space');
  await esperar(p, () => window.__jogo.estado().cao.vy < -300 && [1, 2].every(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))), 'pausar e voltar logo no começo do pulo');
  await esperar(p, () => { const { cao, volta } = window.__jogo.estado(); window.topo = Math.max(window.topo, volta.y - cao.y); return cao.noChao; }, 'o cão pousar');
  await p.keyboard.up('Space'); assert(await p.evaluate(() => window.topo) > 70, 'a pausa cortou o pulo');

  // Controle de mentira: o analógico anda, A pula, Start pausa, e o A que fecha a pausa não vira pulo.
  await p.evaluate(() => {
    const botoes = Array.from({ length: 17 }, () => ({ pressed: false })); window.controle = { axes: [0, 0], buttons: botoes };
    navigator.getGamepads = () => [window.controle]; window.__jogo.adiantar([]);
  });
  const botao = (n, sim) => p.evaluate(([i, v]) => { window.controle.buttons[i].pressed = v; }, [n, sim]);
  await p.evaluate(() => { window.controle.axes[0] = 1; }); await esperar(p, () => window.__jogo.estado().cao.x > 200, 'o analógico andar');
  await p.evaluate(() => { window.controle.axes[0] = 0; });
  await botao(0, true); await esperar(p, () => window.__jogo.estado().noite, 'o botão A pular'); await botao(0, false);
  await esperar(p, () => window.__jogo.estado().cao.noChao, 'o cão pousar');
  await botao(9, true); await esperar(p, () => window.__jogo.modo() === 'pausa', 'Start pausar'); await botao(9, false); await p.waitForTimeout(200);
  await botao(0, true); await esperar(p, () => window.__jogo.modo() === 'jogando', 'A fechar a pausa'); await p.waitForTimeout(300);
  assert(await p.evaluate(() => window.__jogo.estado().noite && window.__jogo.estado().cao.noChao), 'o A que fechou a pausa fez o cão pular');
  await botao(0, false); await p.evaluate(() => { navigator.getGamepads = () => []; });

  // Os últimos passos, o final, o recorde guardado depois de recarregar.
  await p.ir(538); await p.keyboard.down('ArrowRight');
  await esperar(p, () => window.__jogo.modo() === 'fim' && dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' })), 'a tela final');
  assert.equal((await p.ler()).modo, 'fim', 'quem chega pulando recomeça sem ver o resultado');
  await p.keyboard.up('ArrowRight'); await p.waitForTimeout(800); await p.foto('final');
  const melhor = await p.textContent('#r-melhor');
  await p.reload(); await p.waitForFunction(() => window.__jogo);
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
}

// 2. Celular em pé e deitado: dedo na metade esquerda anda, dedo na direita pula.
for (const [nome, width, height] of [['celular', 390, 844], ['celular-deitado', 844, 390]]) {
  const p = await abrir(nome, { viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.waitForTimeout(600); await p.foto('titulo');
  await p.tap('#titulo .grande'); await esperar(p, () => window.__jogo.modo() === 'jogando', 'o toque começar o jogo');
  const cdp = await p.context().newCDPSession(p), direita = await p.locator('#andar i').last().boundingBox(), pulo = await p.locator('#pular i').boundingBox();
  const dedo = (b, id) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2, id });
  const tocar = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await tocar('touchStart', dedo(direita, 1)); await esperar(p, () => window.__jogo.estado().cao.x > 260, 'o cão andar com o dedo');
  await tocar('touchStart', dedo(direita, 1), dedo(pulo, 2)); await esperar(p, () => window.__jogo.estado().noite, 'o segundo dedo pular');
  await p.waitForTimeout(300); await p.foto('jogando');
  const pausa = dedo(await p.locator('#hud button').boundingBox(), 3); await tocar('touchEnd', dedo(direita, 1));
  await tocar('touchStart', dedo(direita, 1), pausa); await esperar(p, () => window.__jogo.modo() === 'pausa', 'pausar com o outro dedo ainda na seta');
  await tocar('touchEnd'); await p.tap('#pausa .grande'); await esperar(p, () => window.__jogo.modo() === 'jogando' && !window.__jogo.estado().cao.vx, 'voltar parado, depois de soltar a seta na pausa');
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: a página ficou mais larga que a tela`);
  for (const coluna of [100, 150]) { await p.ir(coluna); await p.waitForTimeout(60); await p.foto(`coluna-${coluna}`); }
  await p.tap('#hud button'); await p.waitForTimeout(200); await p.foto('pausa');
}

// 3. Em um quadro de outro site, que nasce sem tamanho, proíbe armazenamento e controle, e está em inglês: abre, joga e não reclama no console.
{
  const p = await abrir('quadro', { locale: 'en-US' });
  await p.setContent(`<iframe sandbox="allow-scripts" allow="gamepad 'none'" width="0" height="0" src="${ENDERECO}?teste"></iframe>`);
  const q = p.frames()[1]; await q.waitForFunction(() => window.__jogo); await p.waitForTimeout(200);
  await p.evaluate(() => Object.assign(document.querySelector('iframe'), { width: 900, height: 520 }));
  await q.click('#titulo .grande'); await p.keyboard.down('ArrowRight');
  await q.waitForFunction(() => window.__jogo.estado().cao.x > 200, null, { timeout: 15000 }); assert.equal(await q.textContent('#titulo .grande'), 'Play');
}

await navegador.close(); servidor.close();
assert.deepEqual([...erros, ...sumiu.filter((u) => !u.endsWith('favicon.ico')).map((u) => `404: ${u}`)], [], 'o console tem erro');
console.log(`ok: teclado, controle, toque, pausa, idioma, final, recorde e quadro de outro site; capturas em ${SAIDA}`);
