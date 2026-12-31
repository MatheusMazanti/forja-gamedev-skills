#!/usr/bin/env node
// Lê um GLB ou glTF, mostra onde está o peso e mede o erro de quantizar cada malha. Serve para escolher o número de bits.
// Uso: node quantizar.mjs modelo.glb [--bits 14]        peso por atributo e erro em mm, malha por malha
//      node quantizar.mjs --tamanho 2.0 [--bits 16]     só a conta, sem arquivo (maior dimensão do objeto, em metros)
//      node quantizar.mjs --teste
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

/** Posição: um inteiro de 'bits' por eixo dentro da caixa do objeto. Devolve inteiros + escala e origem. */
export function quantizarPosicoes(pos, bits = 16) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { min[i % 3] = Math.min(min[i % 3], pos[i]); max[i % 3] = Math.max(max[i % 3], pos[i]); }
  const escala = Math.max(...max.map((m, k) => m - min[k])) || 1, n = 2 ** bits - 1; // uma escala só preserva as normais
  const q = bits <= 8 ? new Uint8Array(pos.length) : new Uint16Array(pos.length);
  for (let i = 0; i < pos.length; i++) q[i] = Math.round(((pos[i] - min[i % 3]) / escala) * n);
  return { q, escala, min, n };
}
export const restaurarPosicao = ({ q, escala, min, n }, i) => (q[i] / n) * escala + min[i % 3];

/** Normal em octaedro: 3 floats viram 2 inteiros de 8 bits. */
export function codificarOct([x, y, z]) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z); let u = x / s, v = y / s;
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  return [Math.round(u * 127), Math.round(v * 127)];
}
export function decodificarOct([a, b]) {
  let x = a / 127, y = b / 127; const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  const l = Math.hypot(x, y, z); return [x / l, y / l, z / l];
}

/** Bytes por vértice depois de quantizar. A GPU alinha cada atributo em 4 bytes. */
const QUANTIZADO = { POSITION: 8, NORMAL: 4, TANGENT: 4, TEXCOORD: 4, COLOR: 4, JOINTS: 4, WEIGHTS: 4 };
export const LAYOUTS = { float32: 12 + 12 + 16 + 8, quantizado: 8 + 4 + 4 + 4 };

const TIPOS = { 5120: [Int8Array, 1, 127], 5121: [Uint8Array, 1, 255], 5122: [Int16Array, 2, 32767], 5123: [Uint16Array, 2, 65535], 5125: [Uint32Array, 4, 1], 5126: [Float32Array, 4, 1] };
const PARTES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Abre .glb (um arquivo só) ou .gltf (com .bin ao lado ou embutido). */
export function abrir(caminho) {
  const b = readFileSync(caminho), partes = {}; let total = b.length, json;
  if (b.toString('latin1', 0, 4) !== 'glTF') partes.JSON = b;
  else for (let i = 12; i + 8 <= b.length;) { const n = b.readUInt32LE(i); partes[b.toString('latin1', i + 4, i + 8).replace('\0', '')] = b.subarray(i + 8, i + 8 + n); i += 8 + n; }
  try { json = JSON.parse(partes.JSON); } catch { throw new Error(`${caminho} não é GLB nem glTF`); }
  const buffers = (json.buffers ?? []).map(({ uri }) => {
    if (uri === undefined) return partes.BIN ?? Buffer.alloc(0); // o bloco binário do GLB, ou a reserva vazia que o meshopt declara no .gltf
    if (uri.startsWith('data:')) return Buffer.from(uri.split(',')[1], 'base64');
    const bin = readFileSync(join(dirname(caminho), decodeURIComponent(uri))); total += bin.length; return bin;
  });
  return { json, buffers, total };
}

/** Valores de um accessor em ponto flutuante, já sem intercalação e sem normalização. */
export function ler({ json, buffers }, indice) {
  const a = json.accessors[indice], v = json.bufferViews?.[a.bufferView], [Tipo, bytes, maximo] = TIPOS[a.componentType], n = PARTES[a.type], saida = new Float32Array(a.count * n);
  if (!v || v.extensions?.EXT_meshopt_compression || v.extensions?.KHR_meshopt_compression) return null; // comprimido: os números não estão no arquivo
  const b = buffers[v.buffer ?? 0], passo = v.byteStride ?? n * bytes, inicio = b.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), dv = new DataView(b.buffer), metodo = `get${Tipo.name.replace('Array', '')}`;
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) saida[i * n + k] = dv[metodo](inicio + i * passo + k * bytes, true) / (a.normalized ? maximo : 1);
  return saida;
}

/** Maior escala com que cada malha aparece na cena: o erro em mm depende dela. */
function escalas(json) {
  const r = new Map(), nos = json.nodes ?? [], filhos = new Set(nos.flatMap((n) => n.children ?? []));
  const andar = (i, pai) => {
    const n = nos[i], m = n.matrix, e = m ? Math.max(...[0, 4, 8].map((k) => Math.hypot(m[k], m[k + 1], m[k + 2]))) : Math.max(...(n.scale ?? [1]).map(Math.abs)), s = pai * e;
    if (n.mesh !== undefined) r.set(n.mesh, Math.max(r.get(n.mesh) ?? 0, s));
    (n.children ?? []).forEach((f) => andar(f, s));
  };
  nos.forEach((_, i) => { if (!filhos.has(i)) andar(i, 1); });
  return r;
}

function conferirBits(bits) { if (!Number.isInteger(bits) || bits < 1 || bits > 16) throw new Error('--bits vai de 1 a 16: o glTF guarda a posição quantizada em 8 ou 16 bits'); }

export function inspecionar(caminho, bits = 14) {
  conferirBits(bits);
  const arq = abrir(caminho), { json } = arq, escala = escalas(json), contados = new Set(), atributos = {}, malhas = [];
  let antes = 0, depois = 0, indices = 0;
  const tamanho = (i) => { // morph target exportado do Blender costuma ser esparso: guarda só os vértices que mudam
    const a = json.accessors[i], um = PARTES[a.type] * TIPOS[a.componentType][1], s = a.sparse;
    return (s && a.bufferView === undefined ? 0 : a.count * um) + (s ? s.count * (um + TIPOS[s.indices.componentType][1]) : 0);
  };
  (json.meshes ?? []).forEach((m, im) => {
    const r = { nome: m.name ?? `malha ${im}`, vertices: 0, triangulos: 0, dimensao: 0, erroMm: 0, erroNormal: null, comprimida: false };
    for (const p of m.primitives) {
      const ind = p.indices === undefined ? null : json.accessors[p.indices];
      r.triangulos += (p.mode ?? 4) === 4 ? (ind ?? json.accessors[p.attributes.POSITION]).count / 3 : 0;
      r.vertices += json.accessors[p.attributes.POSITION].count;
      if (p.extensions?.KHR_draco_mesh_compression) { r.comprimida = true; continue; }
      if (ind && !contados.has(p.indices)) { contados.add(p.indices); indices += tamanho(p.indices); }
      const morph = (p.targets ?? []).flatMap((t) => Object.entries(t).map(([nome, i]) => [`${nome} (morph)`, i]));
      for (const [nome, i] of [...Object.entries(p.attributes), ...morph]) {
        if (contados.has(i)) continue;
        contados.add(i);
        const base = nome.split(/[_ ]/)[0], b = tamanho(i);
        atributos[nome] = (atributos[nome] ?? 0) + b; antes += b;
        depois += Math.min(b, json.accessors[i].count * (QUANTIZADO[base] ?? b));
      }
      const pos = ler(arq, p.attributes.POSITION), nor = p.attributes.NORMAL === undefined ? null : ler(arq, p.attributes.NORMAL);
      if (!pos) { r.comprimida = true; continue; }
      const q = quantizarPosicoes(pos, bits), mm = 1000 * (escala.get(im) ?? 1);
      r.dimensao = Math.max(r.dimensao, (q.escala * mm) / 1000);
      for (let i = 0; i < pos.length; i++) r.erroMm = Math.max(r.erroMm, Math.abs(restaurarPosicao(q, i) - pos[i]) * mm);
      for (let i = 0; nor && i < nor.length; i += 3) {
        const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]); if (l < 0.5) continue; // normal zerada: defeito do modelo, não da conta
        const n = [nor[i] / l, nor[i + 1] / l, nor[i + 2] / l], d = decodificarOct(codificarOct(n));
        r.erroNormal = Math.max(r.erroNormal ?? 0, (Math.acos(Math.min(1, n[0] * d[0] + n[1] * d[1] + n[2] * d[2])) * 180) / Math.PI);
      }
    }
    malhas.push(r);
  });
  const imagens = (json.images ?? []).reduce((s, i) => s + (i.bufferView === undefined ? 0 : json.bufferViews[i.bufferView].byteLength), 0);
  const comprimido = malhas.some((m) => m.comprimida), resto = comprimido ? null : arq.total - antes - indices - imagens; // comprimido, os tamanhos acima são os de depois de abrir
  return { total: arq.total, malhas, atributos, antes, depois, indices, imagens, resto, extensoes: json.extensionsUsed ?? [] };
}

const kb = (n) => `${(n / 1000).toFixed(n < 1e5 ? 1 : 0)} KB`;
function relatar(caminho, bits) {
  const r = inspecionar(caminho, bits);
  console.log(`${caminho}: ${kb(r.total)}. Atributos ${kb(r.antes)}, índices ${kb(r.indices)}, imagens embutidas ${kb(r.imagens)}, ${r.resto === null ? 'já descomprimidos' : `resto (animação, esqueleto, dado sem uso, JSON) ${kb(r.resto)}`}.`);
  for (const [nome, b] of Object.entries(r.atributos).sort((a, b) => b[1] - a[1])) console.log(`  ${nome.padEnd(18)} ${kb(b).padStart(10)}`);
  if (r.antes) console.log(`Quantizados, os atributos ficam em ${kb(r.depois)} (${Math.round((1 - r.depois / r.antes) * 100)}% menor), antes do meshopt.`);
  console.log(`\nErro com ${bits} bits por eixo:`);
  for (const m of r.malhas) console.log(`  ${m.nome}: ${m.vertices} vértices, ${m.triangulos} triângulos, ${m.comprimida ? 'já comprimida: meça o arquivo original' : `${m.dimensao.toFixed(3)} m, posição erra até ${m.erroMm.toFixed(3)} mm${m.erroNormal === null ? '' : `, normal até ${m.erroNormal.toFixed(2)}°`}${m.vertices === m.triangulos * 3 ? '. Nenhum vértice é compartilhado: solde antes (weld)' : ''}`}`);
}

function testar() {
  const exigir = (ok, caso) => { if (!ok) throw new Error(caso); };
  let s = 1; const r = () => ((s = Math.imul(s, 48271) >>> 0) / 4294967296);
  const pos = Float32Array.from({ length: 30000 }, () => r() * 2 - 1), q = quantizarPosicoes(pos, 16);
  let pior = 0; for (let i = 0; i < pos.length; i++) pior = Math.max(pior, Math.abs(restaurarPosicao(q, i) - pos[i]));
  if (pior > q.escala / 65535) throw new Error(`erro de posição ${pior}`);
  let ang = 0;
  for (let i = 0; i < 20000; i++) { const v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], l = Math.hypot(...v); if (l < 0.01) continue; const n = v.map((c) => c / l), d = decodificarOct(codificarOct(n)); ang = Math.max(ang, Math.acos(Math.min(1, n[0] * d[0] + n[1] * d[1] + n[2] * d[2]))); }
  if ((ang * 180) / Math.PI > 1.5) throw new Error(`erro de normal ${(ang * 180) / Math.PI}°`);

  // Um GLB de verdade: grade de 21 x 21 vértices, com posição e normal intercaladas, em um nó com escala 2.
  const n = 21, vert = new Float32Array(n * n * 6), ind = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) vert.set([x / (n - 1), Math.sin(x) * 0.1, y / (n - 1), 0, 0.6, 0.8], (y * n + x) * 6);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const a = y * n + x; ind.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const bv = Buffer.from(vert.buffer), bi = Buffer.from(Uint16Array.from(ind).buffer), bin = Buffer.concat([bv, bi]);
  const json = { asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, scale: [2, 2, 2] }], buffers: [{ byteLength: bin.length }],
    meshes: [{ name: 'grade', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bv.length, byteStride: 24 }, { buffer: 0, byteOffset: bv.length, byteLength: bi.length }],
    accessors: [{ bufferView: 0, componentType: 5126, type: 'VEC3', count: n * n }, { bufferView: 0, byteOffset: 12, componentType: 5126, type: 'VEC3', count: n * n }, { bufferView: 1, componentType: 5123, type: 'SCALAR', count: ind.length }] };
  const bloco = (tipo, d, enche) => { const c = Buffer.concat([d, Buffer.alloc(-d.length & 3, enche)]), h = Buffer.alloc(8); h.writeUInt32LE(c.length); h.write(tipo, 4, 'latin1'); return Buffer.concat([h, c]); };
  const glb = (j) => { const corpo = Buffer.concat([bloco('JSON', Buffer.from(JSON.stringify(j)), ' '), bloco('BIN\0', bin, 0)]), cab = Buffer.alloc(12); cab.write('glTF'); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(12 + corpo.length, 8); return Buffer.concat([cab, corpo]); };
  const dir = mkdtempSync(join(tmpdir(), 'quantizar-'));
  try {
    writeFileSync(join(dir, 'grade.glb'), glb(json));
    const g = inspecionar(join(dir, 'grade.glb'), 10), m = g.malhas[0], passo = 2000 / 1023;
    exigir(m.vertices === 441 && m.triangulos === 800 && g.atributos.POSITION === 441 * 12 && g.atributos.NORMAL === 441 * 12 && g.indices === bi.length && g.depois === 441 * 12, `lê um GLB e soma os bytes de cada atributo: ${JSON.stringify(g)}`);
    exigir(Math.abs(m.dimensao - 2) < 1e-6 && m.erroMm > passo * 0.4 && m.erroMm <= passo * 0.501, `o erro em mm usa os vértices do arquivo e a escala do nó: ${m.erroMm.toFixed(3)} mm, passo de ${passo.toFixed(3)} mm`);
    exigir(m.erroNormal > 0 && m.erroNormal < 1.5, `mede a normal do arquivo: ${m.erroNormal}`);
    exigir(g.resto === g.total - bin.length, `o resto é o que não é malha nem imagem: ${g.resto}`);

    // Personagem: um morph target inteiro e um esparso, com 10 vértices.
    const rosto = structuredClone(json); rosto.meshes[0].primitives[0].targets = [{ POSITION: 3 }, { POSITION: 4 }];
    rosto.accessors.push({ ...json.accessors[0] }, { componentType: 5126, type: 'VEC3', count: n * n, sparse: { count: 10, indices: { bufferView: 1, componentType: 5123 }, values: { bufferView: 0 } } });
    writeFileSync(join(dir, 'rosto.glb'), glb(rosto));
    const morph = inspecionar(join(dir, 'rosto.glb')).atributos['POSITION (morph)'];
    exigir(morph === 441 * 12 + 10 * 14, `os morph targets entram na conta: ${morph} bytes`);

    // O .gltf com meshopt declara um segundo buffer, sem arquivo, só para leitores que não conhecem a extensão.
    const leve = structuredClone(json); leve.buffers = [{ byteLength: bin.length, uri: 'leve.bin' }, { byteLength: bin.length, extensions: { EXT_meshopt_compression: { fallback: true } } }];
    for (const v of leve.bufferViews) { v.buffer = 1; v.extensions = { EXT_meshopt_compression: { buffer: 0 } }; }
    writeFileSync(join(dir, 'leve.bin'), bin); writeFileSync(join(dir, 'leve.gltf'), JSON.stringify(leve));
    let lido; try { lido = inspecionar(join(dir, 'leve.gltf')); } catch (e) { lido = e.message; }
    exigir(lido.malhas?.[0].comprimida && lido.total > bin.length, `abre .gltf com meshopt: ${JSON.stringify(lido)}`);

    for (const bits of [0, 20, NaN]) { let recusa = ''; try { inspecionar(join(dir, 'grade.glb'), bits); } catch (e) { recusa = e.message; } exigir(recusa.includes('de 1 a 16'), `recusa --bits ${bits}`); }
    writeFileSync(join(dir, 'x.glb'), 'nada'); let erro = ''; try { inspecionar(join(dir, 'x.glb')); } catch (e) { erro = e.message; }
    exigir(erro.includes('não é GLB nem glTF'), 'arquivo errado dá uma mensagem clara');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  console.log(`ok: posição erra até ${(pior * 1000).toFixed(4)} mm em um objeto de 2 m; normal erra até ${((ang * 180) / Math.PI).toFixed(2)}°`);
}

const arg = (k, p) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? p : Number(process.argv[i + 1]); };
const arquivo = process.argv.slice(2).find((a) => /\.(glb|gltf)$/i.test(a));
if (process.argv.includes('--teste')) testar();
else try {
  if (arquivo) relatar(arquivo, arg('bits', 14));
  else if (process.argv.includes('--tamanho')) {
    const t = arg('tamanho', 2), lista = process.argv.includes('--bits') ? [arg('bits', 16)] : [8, 10, 12, 14, 16];
    lista.forEach(conferirBits);
    for (const b of lista) console.log(`${String(b).padStart(2)} bits: passo de ${((t / (2 ** b - 1)) * 1000).toFixed(3)} mm em ${t} m`);
    console.log(`bytes por vértice: ${LAYOUTS.float32} em float32, ${LAYOUTS.quantizado} quantizado (${((1 - LAYOUTS.quantizado / LAYOUTS.float32) * 100).toFixed(0)}% menor)`);
  } else console.log('node quantizar.mjs modelo.glb [--bits 14] | --tamanho 2.0 [--bits 16] | --teste');
} catch (e) { console.error(e.message); process.exitCode = 1; }
