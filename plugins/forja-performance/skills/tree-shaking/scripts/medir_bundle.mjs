#!/usr/bin/env node
// Mede o que entra no JavaScript de um jogo web feito com Vite.
// Uso: node medir_bundle.mjs --mapa <pasta do projeto>      os 10 maiores módulos do seu build, em KB
//      node medir_bundle.mjs --casos [--three 0.188.0] [--vite 8.4.6]   refaz a tabela da skill em uma pasta temporária (baixa os dois pacotes)
//      node medir_bundle.mjs --teste                        autoteste, sem rede
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, extname, basename, resolve, relative, dirname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const CENA = `const cena = new Scene(), camera = new PerspectiveCamera(50, 1, 0.1, 10), renderer = new WebGLRenderer();
cena.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial())); camera.position.z = 3;
document.body.append(renderer.domElement); renderer.render(cena, camera);`;
const NOMES = 'Scene, PerspectiveCamera, WebGLRenderer, Mesh, BoxGeometry, MeshBasicMaterial';
const PELO_NAMESPACE = CENA.replace(/new (?=[A-Z])/g, 'new THREE.');
const orbita = (de) => `import { ${NOMES} } from 'three'; import { OrbitControls } from '${de}';\n${CENA}\nnew OrbitControls(camera, renderer.domElement);`;
/** Os casos da tabela. Cada um é um projeto mínimo: um index.html e estes arquivos em src/. */
export const CASOS = [
  { nome: "import { Scene, ... } from 'three'", arquivos: { 'main.js': `import { ${NOMES} } from 'three';\n${CENA}` } },
  { nome: 'import * as THREE usando THREE.Scene', arquivos: { 'main.js': `import * as THREE from 'three';\n${PELO_NAMESPACE}` } },
  { nome: 'import * as THREE e window.THREE = THREE', arquivos: { 'main.js': `import * as THREE from 'three';\nwindow.THREE = THREE;\n${PELO_NAMESPACE}` } },
  { nome: "require('three') (CommonJS)", arquivos: { 'main.js': "import './jogo.cjs';", 'jogo.cjs': `const THREE = require('three');\n${PELO_NAMESPACE}` } },
  { nome: 'OrbitControls por three/addons/controls/...', arquivos: { 'main.js': orbita('three/addons/controls/OrbitControls.js') } },
  { nome: 'OrbitControls por three/addons', arquivos: { 'main.js': orbita('three/addons') } },
  { nome: 'Só Vector3, sem renderer', arquivos: { 'main.js': "import { Vector3 } from 'three';\ndocument.title = new Vector3(1, 2, 3).length();" } },
];

const listar = (dir) => readdirSync(dir, { recursive: true }).map((f) => join(dir, f)).filter((f) => statSync(f).isFile());
/** Mede uma pasta dist: o JavaScript que o index.html carrega de início (minificado e com gzip) e o total de tudo que vai para o servidor. */
export function medirDist(dir) {
  const r = { min: 0, gzip: 0, total: 0 }, html = listar(dir).filter((f) => extname(f) === '.html').map((f) => readFileSync(f, 'utf8')).join('\n');
  const iniciais = new Set([...html.matchAll(/(?:src|href)="([^"]+\.m?js)"/g)].map((m) => basename(m[1])));
  for (const f of listar(dir)) {
    if (extname(f) === '.map') continue;
    const b = readFileSync(f);
    r.total += b.length;
    if (iniciais.has(basename(f))) { r.min += b.length; r.gzip += gzipSync(b).length; }
  }
  return r;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Bytes de cada módulo dentro do arquivo final, pelo source map: cada trecho vai do seu começo até o começo do próximo. */
export function porModulo(js, mapa) {
  const soma = new Map(), linhas = js.split('\n');
  let fonte = 0;
  mapa.mappings.split(';').forEach((linha, n) => {
    const trechos = [];
    let coluna = 0;
    for (const t of linha.split(',')) {
      const v = [];
      let valor = 0, desloca = 0;
      for (const c of t) { const d = B64.indexOf(c); valor |= (d & 31) << desloca; desloca += 5; if (!(d & 32)) { v.push(valor & 1 ? -(valor >> 1) : valor >> 1); valor = desloca = 0; } }
      if (!v.length) continue;
      coluna += v[0];
      if (v.length > 1) fonte += v[1];
      trechos.push([coluna, v.length > 1 ? mapa.sources[fonte] : null]);
    }
    trechos.sort((a, b) => a[0] - b[0]);
    trechos.forEach(([de, nome], i) => { const b = Buffer.byteLength(linhas[n]?.slice(de, trechos[i + 1]?.[0]) ?? ''); if (nome) soma.set(nome, (soma.get(nome) ?? 0) + b); });
  });
  return [...soma].map(([nome, bytes]) => ({ nome, bytes }));
}

/** Lê uma pasta dist com source maps e junta os módulos de todos os arquivos, do maior para o menor. */
export function mapear(dir, projeto) {
  const js = listar(dir).filter((f) => /\.m?js$/.test(f)), soma = new Map();
  let lidos = 0;
  for (const f of js) {
    let mapa;
    try { mapa = JSON.parse(readFileSync(`${f}.map`, 'utf8')); } catch { continue; }
    lidos++;
    for (const { nome, bytes } of porModulo(readFileSync(f, 'utf8'), mapa)) {
      const curto = relative(projeto, resolve(dirname(f), nome)).split(sep).join('/').replace(/^.*node_modules\//, ''); // o mapa guarda caminhos relativos a ele mesmo
      soma.set(curto, (soma.get(curto) ?? 0) + bytes);
    }
  }
  if (!lidos) throw new Error(`nenhum source map em ${dir}: o Vite só grava com --sourcemap hidden`);
  return [...soma].map(([nome, bytes]) => ({ nome, bytes })).sort((a, b) => b.bytes - a.bytes);
}

const ARGS_BUILD = ['--no-install', 'vite', 'build', '--sourcemap', 'hidden', '--logLevel', 'error'];
const npm = (cmd, args, cwd) => execFileSync(process.platform === 'win32' ? `${cmd}.cmd` : cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
const kb = (n) => `${Math.round(n / 1000)} KB`; // a mesma conta do Vite: 1 KB = 1.000 bytes

function montarCaso(raiz, caso) {
  mkdirSync(join(raiz, 'src'), { recursive: true });
  writeFileSync(join(raiz, 'index.html'), '<!doctype html><script type="module" src="/src/main.js"></script>\n');
  for (const [nome, texto] of Object.entries(caso.arquivos)) writeFileSync(join(raiz, 'src', nome), `${texto}\n`);
}

function refazerCasos(three, vite) {
  const raiz = mkdtempSync(join(tmpdir(), 'medir-bundle-'));
  try {
    writeFileSync(join(raiz, 'package.json'), '{"private":true,"type":"module"}');
    npm('npm', ['install', '--no-audit', '--no-fund', `three@${three}`, `vite@${vite}`], raiz);
    console.log(`three ${three}, Vite ${vite}\n\n| Forma de importar | Minificado | gzip | Pasta dist inteira |\n|---|---|---|---|`);
    CASOS.forEach((caso, i) => {
      const dir = join(raiz, `caso${i}`); // dentro da raiz, para achar o node_modules dela
      montarCaso(dir, caso);
      npm('npx', ['--no-install', 'vite', 'build', '--logLevel', 'error'], dir);
      const m = medirDist(join(dir, 'dist'));
      console.log(`| ${caso.nome} | ${kb(m.min)} | ${kb(m.gzip)} | ${kb(m.total)} |`);
    });
  } finally { rmSync(raiz, { recursive: true, force: true }); }
}

// Por que o projeto não dá para medir, em uma frase; vazio se dá.
function problemaDoProjeto(projeto) {
  if (!existsSync(join(projeto, 'package.json'))) return `Não achei package.json em ${projeto}. Aponte para a pasta do projeto.`;
  for (let d = resolve(projeto); ; d = dirname(d)) {
    if (existsSync(join(d, 'node_modules', 'vite'))) return '';
    if (d === dirname(d)) return `O projeto ${projeto} não tem o Vite instalado. Rode npm install nele; este script só mede projeto feito com Vite.`;
  }
}

function mapearProjeto(projeto) {
  const problema = problemaDoProjeto(projeto);
  if (problema) { console.error(problema); process.exit(1); }
  const saida = mkdtempSync(join(tmpdir(), 'medir-bundle-')); // fora do projeto: não mexe no dist publicado
  try {
    npm('npx', [...ARGS_BUILD, '--outDir', saida, '--emptyOutDir'], resolve(projeto));
    const m = medirDist(saida), modulos = mapear(saida, resolve(projeto));
    console.log(`JavaScript inicial: ${kb(m.min)} minificado, ${kb(m.gzip)} com gzip. Pasta dist inteira: ${kb(m.total)}.`);
    console.log('Maiores módulos, somando todos os arquivos (minificado):');
    for (const { nome, bytes } of modulos.slice(0, 10)) console.log(`${kb(bytes).padStart(9)}  ${nome}`);
  } finally { rmSync(saida, { recursive: true, force: true }); }
}

function testar() {
  const exigir = (ok, caso) => { if (!ok) throw new Error(caso); };
  const dir = mkdtempSync(join(tmpdir(), 'medir-bundle-'));
  try {
    // Um "build" de duas linhas. O mapa diz: 10 colunas de a.js, 20 do three e, na linha 2, 5 do three.
    const js = `${'a'.repeat(10)}${'t'.repeat(20)}\n${'t'.repeat(5)}`, mapa = { version: 3, sources: ['../../jogo/src/a.js', '../../jogo/node_modules/three/build/three.core.js'], mappings: 'AAAA,UCAA;AAAA' };
    const dist = join(dir, 'dist'), projeto = join(dir, 'jogo');
    mkdirSync(join(dist, 'assets'), { recursive: true });
    writeFileSync(join(dist, 'assets', 'index.js'), js);
    let erro = ''; try { mapear(dist, projeto); } catch (e) { erro = e.message; }
    exigir(erro.includes('--sourcemap hidden'), 'sem source map, diz como gerar');
    exigir(ARGS_BUILD.join(' ').includes('--sourcemap hidden'), 'o build do mapa pede source map');
    writeFileSync(join(dist, 'assets', 'index.js.map'), JSON.stringify(mapa));
    const m = mapear(dist, projeto).map((x) => `${x.nome} ${x.bytes}`).join(', ');
    exigir(m === 'three/build/three.core.js 25, src/a.js 10', `soma os bytes de cada módulo pelo source map: ${m}`);

    const html = '<script type="module" src="/base/assets/index.js"></script>';
    writeFileSync(join(dist, 'index.html'), html);
    writeFileSync(join(dist, 'assets', 'editor.js'), Buffer.alloc(1000)); // carregado depois, sob demanda
    const d = medirDist(dist);
    exigir(d.min === 36 && d.gzip === gzipSync(js).length && d.total === 1036 + html.length, `mede o JavaScript inicial e a pasta inteira, sem contar o mapa: ${JSON.stringify(d)}`);

    const proj = join(dir, 'proj');
    mkdirSync(proj); exigir(problemaDoProjeto(proj).includes('package.json'), 'diz em uma frase o que falta no projeto');
    writeFileSync(join(proj, 'package.json'), '{}'); exigir(problemaDoProjeto(proj).includes('não tem o Vite'), 'diz em uma frase o que falta no projeto: sem o Vite');
    mkdirSync(join(dir, 'node_modules', 'vite'), { recursive: true }); exigir(problemaDoProjeto(proj) === '', 'acha o Vite de uma pasta acima, como em um monorepo');

    exigir(CASOS.length === 7 && new Set(CASOS.map((c) => c.nome)).size === 7, 'refaz os 7 casos da tabela');
    for (const caso of CASOS) { montarCaso(join(dir, 'caso'), caso); exigir(readFileSync(join(dir, 'caso', 'src', 'main.js'), 'utf8').includes('import '), `refaz os 7 casos da tabela: ${caso.nome}`); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  console.log('ok');
}

const valor = (k, padrao) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? padrao : process.argv[i + 1]; };
if (process.argv.includes('--teste')) testar();
else if (process.argv.includes('--casos')) refazerCasos(valor('three', '0.188.0'), valor('vite', '8.4.6'));
else if (valor('mapa')) mapearProjeto(valor('mapa'));
else console.log('node medir_bundle.mjs --mapa <pasta do projeto> | --casos [--three 0.188.0] [--vite 8.4.6] | --teste');
