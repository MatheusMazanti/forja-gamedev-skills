#!/usr/bin/env node
// Copia o ponto de partida de assets/web-2d (jogo web 2D sem biblioteca) para uma pasta nova, com o nome do jogo no título e na chave do save.
// Uso: node comecar.mjs <pasta> "Nome do jogo"      depois: cd <pasta> && python3 -m http.server 8000
//      node comecar.mjs --teste
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODELO = fileURLToPath(new URL('../assets/web-2d/', import.meta.url));
export function chaveDe(nome) { return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

export function comecar(pasta, nome) {
  const chave = chaveDe(nome);
  if (!chave) throw new Error('o nome do jogo precisa de pelo menos uma letra ou número');
  if (existsSync(pasta) && readdirSync(pasta).length) throw new Error(`${pasta} já tem arquivos; escolha uma pasta nova`);
  cpSync(MODELO, pasta, { recursive: true, filter: (f) => !/[\\/](node_modules|capturas)$/.test(f) });
  const trocar = (arquivo, de, para, vezes) => {
    const f = join(pasta, arquivo), partes = readFileSync(f, 'utf8').split(de);
    if (partes.length !== vezes + 1) throw new Error(`${arquivo} mudou: "${de}" aparece ${partes.length - 1} vezes`);
    writeFileSync(f, partes.join(para));
  };
  trocar('index.html', 'Meu jogo', nome.replaceAll('&', '&amp;').replaceAll('<', '&lt;'), 2);
  trocar('src/principal.js', "'meu-jogo'", `'${chave}'`, 1);           // dois jogos no mesmo endereço dividem o localStorage: a chave separa
}

async function testar() {
  const { default: certo } = await import('node:assert/strict'), { mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { spawnSync } = await import('node:child_process');
  const raiz = mkdtempSync(join(tmpdir(), 'forja-web-2d-')), pasta = join(raiz, 'jogo');
  try {
    comecar(pasta, 'Pão & Água');
    const html = readFileSync(join(pasta, 'index.html'), 'utf8'), principal = readFileSync(join(pasta, 'src/principal.js'), 'utf8');
    certo.ok(html.includes('<title>Pão &amp; Água</title>') && html.includes('<h1>Pão &amp; Água</h1>'), 'o nome do jogo não foi para o título');
    certo.ok(principal.includes("new Guarda('pao-agua', 1,"), 'a chave do save não leva o nome do jogo');
    certo.throws(() => comecar(pasta, 'Outro'), /já tem arquivos/, 'gravou por cima de uma pasta que já tinha arquivos');
    // Todo arquivo citado existe, com a mesma maiúscula, e nenhum caminho começa com "/": no portal, o jogo mora em uma subpasta.
    const src = readdirSync(join(pasta, 'src')), codigo = src.map((f) => readFileSync(join(pasta, 'src', f), 'utf8')).join('\n');
    const citados = [...html.matchAll(/(?:src|href)="([^"]+)"/g), ...codigo.matchAll(/'(arte\/[^']+)'/g)].map((m) => m[1]).concat([...codigo.matchAll(/from '\.\/([^']+)'/g)].map((m) => `src/${m[1]}`));
    certo.ok(citados.length > 12);
    for (const c of citados) certo.ok(!c.startsWith('/') && readdirSync(join(pasta, c, '..')).includes(c.split('/').at(-1)), `${c} não existe na pasta do jogo, ou é caminho absoluto`);
    const r = spawnSync(process.execPath, [join(pasta, 'testes/regras.mjs')], { encoding: 'utf8' });
    certo.equal(r.status, 0, `o teste das regras não passa na cópia: ${r.stderr.split('\n').find((l) => l.includes('Error')) ?? r.stderr}`);
  } finally { rmSync(raiz, { recursive: true, force: true }); }

  // O laço: a mesma quantidade de passos em qualquer taxa, travada limitada, e a fração para o desenho.
  const { Laco, PASSO } = await import('../assets/web-2d/src/laco.js');
  for (const fps of [30, 60, 144]) { const l = new Laco(); let n = 0; for (let i = 0; i < fps * 10; i++) l.quadro(1 / fps, () => n++); certo.ok(Math.abs(n - 600) <= 1, `em 10 s a ${fps} quadros por segundo saíram ${n} passos, e não 600`); }
  const l = new Laco(); let n = 0; l.quadro(10, () => n++); certo.equal(n, 5, 'uma travada de 10 s não ficou em 5 passos'); certo.equal(l.alfa, 0, 'a sobra da travada ficou para o próximo quadro');
  l.quadro(PASSO * 1.25, () => n++); certo.ok(n === 6 && Math.abs(l.alfa - 0.25) < 1e-6, 'alfa não diz quanto falta para o próximo passo');

  // A tela: teto de pixels, rotação, tamanho zero e a vista nas bordas do mundo.
  const { Tela } = await import('../assets/web-2d/src/tela.js');
  const matriz = [], canvas = { style: {}, clientWidth: 390, clientHeight: 844, getContext: () => ({ setTransform: (...m) => matriz.push(m) }) };
  globalThis.devicePixelRatio = 3;
  const t = new Tela(canvas); certo.deepEqual([canvas.width, canvas.height], [780, 1688], 'em um celular de 3 pixels por ponto, o canvas não ficou no teto de 2');
  const mundo = { l: 480, a: 270 }, canto = ([z, , , , ex, ey]) => [Math.round(-ex / z), Math.round(-ey / z)];
  certo.equal(t.l, 270, 'o lado menor não mostra sempre as mesmas 270 unidades');
  t.olhar(0, 0, mundo); certo.deepEqual(canto(matriz.pop()), [0, Math.round((270 - 844 / (390 / 270)) / 2)], 'a vista passou da borda, ou o mundo baixo não ficou no meio da tela alta');
  t.olhar(240, 0, mundo); certo.ok(matriz.at(-1).slice(4).every(Number.isInteger), 'a vista não cai em pixel inteiro, e o cenário treme'); certo.equal(canto(matriz.pop())[0], 105, 'a vista não ficou centrada em quem ela segue');
  t.olhar(480, 0, mundo); certo.deepEqual([Math.round(t.x), Math.round(t.y)], canto(matriz.at(-1)), 'x e y da tela não dizem onde a vista está: o mapa em pedaços sairia do lugar'); certo.equal(canto(matriz.pop())[0], 210, 'a vista passou da borda direita');
  Object.assign(canvas, { clientWidth: 844, clientHeight: 390 }); t.medir(); certo.deepEqual([canvas.width, canvas.height, t.a], [1688, 780, 270], 'girar o celular não refez a tela');
  canvas.clientHeight = 340; t.medir(); certo.equal(canvas.height, 680, 'a barra do navegador apareceu, só a altura mudou, e a tela não se refez');
  globalThis.devicePixelRatio = 1.5; Object.assign(canvas, { clientWidth: 391, clientHeight: 339 }); t.medir(); certo.ok([canvas.width, canvas.height].every(Number.isInteger), 'com 1,5 pixel por ponto, o tamanho sai quebrado, o navegador corta, e o canvas se refaz em todo quadro');
  let apagou = 0; const largura = canvas.width; Object.defineProperty(canvas, 'width', { get: () => largura, set: () => apagou++ }); t.medir(); certo.equal(apagou, 0, 'refazer o canvas sem ele ter mudado apaga o desenho a cada quadro');
  t.soltar(); certo.deepEqual(matriz.pop(), [1.5, 0, 0, 1.5, 0, 0], 'soltar não volta para pixels de CSS');
  const vazio = new Tela({ style: {}, clientWidth: 0, clientHeight: 0, getContext: canvas.getContext }); certo.ok(vazio.zoom > 0 && Number.isFinite(vazio.l), 'com a tela de tamanho zero, a conta quebra');

  // guarda.js é cópia: quem conserta a da save-system precisa trazer para cá.
  const outra = new URL('../../save-system/scripts/guarda.mjs', import.meta.url), daqui = readFileSync(new URL('../assets/web-2d/src/guarda.js', import.meta.url), 'utf8');
  if (existsSync(outra)) certo.equal(daqui.slice(daqui.indexOf('\n') + 1), /\/\/ trecho: guarda\n([\s\S]*?)\/\/ fim: guarda/.exec(readFileSync(outra, 'utf8'))[1], 'src/guarda.js ficou diferente de save-system/scripts/guarda.mjs');
  console.log('ok: cópia com nome próprio, caminhos relativos, regras, laço, tela e save iguais aos das skills');
}

if (process.argv[1]?.endsWith('comecar.mjs')) {
  const [pasta, nome] = process.argv.slice(2);
  if (pasta === '--teste') await testar().catch((e) => { console.error(`FALHOU: ${e.message.split("\n")[0]}`); process.exit(1); });
  else if (!pasta || !nome) console.log('node comecar.mjs <pasta> "Nome do jogo"  |  --teste');
  else try { comecar(pasta, nome); console.log(`pronto: cd ${pasta} && python3 -m http.server 8000, e abra http://localhost:8000`); } catch (e) { console.error(e.message); process.exit(1); }
}
