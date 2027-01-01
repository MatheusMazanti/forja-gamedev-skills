#!/usr/bin/env node
// Executa demo/demo.js das skills num Chromium sem janela e grava antes/depois.
// Uso: node bancada/visual.mjs <skill>... | --todas  [--saida DIR] [--tamanho 640x360] [--gravar] [--json]
//   --gravar atualiza demo/antes-depois.jpg dentro da skill (imagem versionada).
//   Cada trecho publicado no SKILL.md ("// trecho: nome" no demo.js) precisa ter rodado na demo.
//   --mutante desliga a técnica e exige que o check reprove: é o teste do teste.
//   CHROMIUM=/caminho usa um navegador já instalado no lugar do que o Playwright baixa.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, normalize, relative, sep } from 'node:path';
import { createRequire } from 'node:module';
import { RAIZ, BANCADA, lerArgs, selecionar, emParalelo, contaComoErro, linhasSemRodar, origensPublicadas } from './comum.mjs';

const { nomes, op } = lerArgs(process.argv.slice(2), ['saida', 'tamanho'], ['todas', 'gravar', 'json', 'mutante']);
const [largura, altura] = (op.tamanho ?? '640x360').split('x').map(Number);
const saida = op.saida ?? join(BANCADA, 'saida');
const alvo = selecionar(nomes, op, (s) => existsSync(join(s.dir, 'demo', 'demo.js')));
if (!existsSync(join(BANCADA, 'node_modules', 'three'))) { console.error('Falta o three. Rode: npm --prefix bancada install'); process.exit(2); }

const TIPOS = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const servidor = createServer(async (req, res) => {
  try {
    const caminho = normalize(join(RAIZ, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!caminho.startsWith(RAIZ + sep)) throw new Error('fora da raiz');
    const corpo = await readFile(caminho);
    res.writeHead(200, { 'content-type': TIPOS[extname(caminho)] ?? 'application/octet-stream' });
    res.end(corpo);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${servidor.address().port}`;
const PRAZO = 300000; // folga para máquina ocupada: nenhuma demo precisa dele para passar

const { chromium } = createRequire(import.meta.url)('playwright');
const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const resumo = await emParalelo(alvo, 3, async (s) => {
  const linhas = [];
  const pagina = await navegador.newPage({ viewport: { width: largura, height: altura } });
  const erros = [];
  let r, semProva; // semProva: por que esta rodada não diz nada sobre a demo
  pagina.on('pageerror', (e) => erros.push(e.message));
  pagina.on('console', (m) => {
    if (contaComoErro(m)) erros.push(m.text());
    if (m.text().includes('CONTEXT_LOST_WEBGL')) semProva = 'a placa de vídeo caiu no meio da demo';
  });
  pagina.setDefaultTimeout(PRAZO);
  try {
    await pagina.goto(`${base}/bancada/pagina.html`);
    await pagina.waitForFunction('window.pronto === true');
    const url = '/' + relative(RAIZ, join(s.dir, 'demo', 'demo.js')).split(sep).join('/');
    if (!op.mutante) await pagina.coverage.startJSCoverage({ resetOnNavigation: false });
    const fim = await Promise.race([
      pagina.evaluate((a) => window.rodar(a).then((r) => ({ r }), (e) => ({ quebrou: e?.stack ?? String(e) })), { url, largura, altura, mutante: !!op.mutante }),
      new Promise((_, rej) => setTimeout(() => rej(new Error(`passou de ${PRAZO / 1000} s`)), PRAZO)),
    ]);
    r = fim.r;
    if (fim.quebrou && /\bcheck \(/.test(fim.quebrou)) erros.push(fim.quebrou); // quebrou dentro do check()
    else if (fim.quebrou) semProva = fim.quebrou;
    await pagina.evaluate(() => {}); // o que a página ainda tinha a dizer chega antes desta resposta
    if (r && !op.mutante) {
      const coberto = new Map((await pagina.coverage.stopJSCoverage()).filter((c) => c.source).map((c) => [new URL(c.url).pathname, c]));
      for (const o of origensPublicadas(s.dir)) if (o.startsWith('demo/')) {
        const c = coberto.get('/' + relative(RAIZ, join(s.dir, o)).split(sep).join('/'));
        if (c) erros.push(...linhasSemRodar(c.source, [c.functions])); else erros.push(`${o} é publicado como testado, mas a demo não o carrega`);
      }
    }
  } catch (e) { semProva = e.message; }
  await pagina.close();
  if (semProva) erros.push(semProva);
  if (r) erros.push(...r.erros);
  if (r && !r.checks.length) erros.push('a demo não define nenhum check()');
  // Sem a técnica, uma demo honesta reprova no check(), ou quebra dentro dele, se ele mede o que apply cria. Página que não abriu ou não respondeu não prova nada.
  const certos = !!r && r.checks.every((c) => c.ok), ok = op.mutante ? !certos && !semProva : certos && !erros.length;
  let item = { skill: s.nome, ok, erros };
  if (r && !op.mutante) {
    const dir = join(saida, s.nome);
    await mkdir(dir, { recursive: true });
    const b = (d) => Buffer.from(d.split(',')[1], 'base64');
    await writeFile(join(dir, 'antes.png'), b(r.imagens.antes));
    await writeFile(join(dir, 'depois.png'), b(r.imagens.depois));
    await writeFile(join(dir, 'antes-depois.jpg'), b(r.imagens.painel));
    const { imagens, ...dados } = r;
    await writeFile(join(dir, 'metricas.json'), JSON.stringify(dados, null, 2));
    if (op.gravar && ok) await writeFile(join(s.dir, 'demo', 'antes-depois.jpg'), b(r.imagens.painel));
    if (op.gravar && ok) for (const [nome, foto] of Object.entries({ ...r.antes.paineis, ...r.depois.paineis })) await writeFile(join(s.dir, 'demo', `${nome}.jpg`), b(foto)); // measure() pode devolver outras fotos
    item = { skill: s.nome, ok, ...dados, erros };
  }
  if (!op.json && op.mutante) console.log(`${ok ? 'OK    reprovou sem a técnica' : semProva ? `FALHA não deu para provar, ${semProva.split('\n')[0]}` : 'FALHA passou mesmo sem a técnica'}: ${s.nome}`);
  else if (!op.json) {
    linhas.push(`${ok ? 'OK   ' : 'FALHA'} ${s.nome}`);
    for (const c of r?.checks ?? []) linhas.push(`        ${c.ok ? '✓' : '✗'} ${c.nome}${c.detalhe ? ` (${c.detalhe})` : ''}`);
    for (const e of erros) linhas.push(`        ! ${e.split('\n')[0].slice(0, 300)}`);
    console.log(linhas.join('\n'));
  }
  return item;
});
const falhas = resumo.filter((x) => !x.ok).length;
await navegador.close();
servidor.close();
if (op.json) console.log(JSON.stringify(resumo, null, 2));
else console.log(op.mutante ? `\n${alvo.length - falhas}/${alvo.length} demos reprovam sem a técnica.` : `\n${alvo.length - falhas}/${alvo.length} demos visuais passaram. Imagens em ${saida}`);
process.exit(falhas ? 1 : 0);
