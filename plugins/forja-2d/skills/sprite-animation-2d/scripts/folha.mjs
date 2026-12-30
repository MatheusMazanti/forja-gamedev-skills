#!/usr/bin/env node
// Confere uma folha de sprites antes de ela virar animação, e cria a borda que impede a cor do quadro vizinho de vazar.
//   node folha.mjs heroi.png --quadro 32x24 [--margem 2] [--espaco 2] [--extrudar nova.png]
//   node folha.mjs heroi.png --aseprite heroi.json
//   node folha.mjs --teste
// Sai com código 1 se houver ERRO. Lê PNG de 8 bits por canal ou com paleta, sem entrelaçar.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { cortarGrade, lerAseprite } from './sprite.mjs';

export function lerPNG(b) {
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('não é PNG');
  const partes = {}, dados = [];
  for (let i = 8; i < b.length;) {
    const n = b.readUInt32BE(i), tipo = b.toString('latin1', i + 4, i + 8), corpo = b.subarray(i + 8, i + 8 + n);
    if (tipo === 'IDAT') dados.push(corpo); else partes[tipo] = corpo;
    i += n + 12;
  }
  const w = partes.IHDR.readUInt32BE(0), h = partes.IHDR.readUInt32BE(4), [bits, cor, , , entrelacado] = partes.IHDR.subarray(8);
  const canais = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[cor];
  if (entrelacado || (bits !== 8 && cor !== 3)) throw new Error('salve o PNG com 8 bits por canal e sem entrelaçar');
  const cru = inflateSync(Buffer.concat(dados)), passo = Math.ceil(w * canais * bits / 8), bpp = Math.max(1, canais * bits / 8), px = new Uint8Array(w * h * 4);
  let antes = Buffer.alloc(passo);
  for (let y = 0; y < h; y++) {
    const filtro = cru[y * (passo + 1)], l = Buffer.from(cru.subarray(y * (passo + 1) + 1, (y + 1) * (passo + 1)));
    for (let i = 0; i < passo; i++) {
      const a = i >= bpp ? l[i - bpp] : 0, c = antes[i], d = i >= bpp ? antes[i - bpp] : 0, p = a + c - d;
      const [pa, pc, pd] = [Math.abs(p - a), Math.abs(p - c), Math.abs(p - d)];
      l[i] += [0, a, c, (a + c) >> 1, pa <= pc && pa <= pd ? a : pc <= pd ? c : d][filtro];
    }
    antes = l;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (cor === 3) {
        const k = (l[(x * bits) >> 3] >> (8 - bits - (x * bits) % 8)) & ((1 << bits) - 1);
        px.set(partes.PLTE.subarray(k * 3, k * 3 + 3), o); px[o + 3] = partes.tRNS?.[k] ?? 255;
      } else {
        const v = l.subarray(x * canais, (x + 1) * canais), cinza = canais < 3;
        px.set(cinza ? [v[0], v[0], v[0], v[1] ?? 255] : [v[0], v[1], v[2], v[3] ?? 255], o);
      }
    }
  }
  return { w, h, px };
}

const crc32 = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };

export function escreverPNG({ w, h, px }) {
  const parte = (tipo, corpo) => { const t = Buffer.concat([Buffer.from(tipo, 'latin1'), corpo]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(corpo.length); c.writeUInt32BE(crc32(t)); return Buffer.concat([n, t, c]); };
  const ihdr = Buffer.alloc(13), cru = Buffer.alloc(h * (w * 4 + 1));
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  for (let y = 0; y < h; y++) Buffer.from(px.buffer, px.byteOffset + y * w * 4, w * 4).copy(cru, y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), parte('IHDR', ihdr), parte('IDAT', deflateSync(cru, { level: 9 })), parte('IEND', Buffer.alloc(0))]);
}

/** Confere uma folha em grade. Devolve { erros, avisos, linhas }: uma linha de texto por animação. */
export function conferirGrade(img, corte) {
  const erros = [], avisos = [], linhas = [], quadros = cortarGrade(img.w, img.h, corte);
  const cheio = (x, y) => img.px[(y * img.w + x) * 4 + 3] > 0, cor = (x, y) => [...img.px.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4)].join();
  const dono = new Int32Array(img.w * img.h).fill(-1);
  quadros.forEach((q, i) => { for (let y = 0; y < q.h; y++) dono.fill(i, (q.y + y) * img.w + q.x, (q.y + y) * img.w + q.x + q.w); });
  // Pixel no vão só é normal quando repete a borda do quadro ao lado (folha extrudada). Outra coisa é corte errado.
  let soltos = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (dono[y * img.w + x] < 0 && cheio(x, y)) {
    const vizinho = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => (dono[(y + b) * img.w + x + a] ?? -1) >= 0 && cor(x + a, y + b) === cor(x, y));
    soltos += !vizinho;
  }
  if (soltos) erros.push(`${soltos} pixels pintados na margem ou entre os quadros: o corte está errado, ou o desenho passou da borda`);
  const colunas = quadros.filter((q) => q.y === quadros[0].y).length;
  let encostam = 0;
  for (let l = 0; l < quadros.length / colunas; l++) {
    const caixas = quadros.slice(l * colunas, (l + 1) * colunas).map((q) => {
      const c = { baixo: -1, xs: [] };
      for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) if (cheio(q.x + x, q.y + y)) { if (y > c.baixo) Object.assign(c, { baixo: y, xs: [] }); c.xs.push(x); }
      if (!corte.espaco && q.x + q.w < img.w) for (let y = 0; y < q.h; y++) encostam += cheio(q.x + q.w - 1, q.y + y) && cheio(q.x + q.w, q.y + y);
      return c.baixo < 0 ? null : { pe: c.baixo + 1, x: (Math.min(...c.xs) + Math.max(...c.xs) + 1) / 2 };
    });
    const vistos = caixas.filter(Boolean), faixa = (k) => { const v = vistos.map((c) => c[k]), a = Math.min(...v), b = Math.max(...v); return a === b ? `${a}` : `${a} a ${b}`; };
    if (!vistos.length) { linhas.push(`linha ${l}: vazia`); continue; }
    linhas.push(`linha ${l}: ${vistos.length} quadros, ponto mais baixo em y ${faixa('pe')}, meio dele em x ${faixa('x')}`);
    if (caixas.findIndex((c) => !c) >= 0 && caixas.findIndex((c) => !c) < vistos.length) avisos.push(`linha ${l}: há um quadro vazio no meio`);
  }
  if (encostam) avisos.push(`o desenho toca o quadro vizinho em ${encostam} pontos: ou o corte está errado, ou a cor vai vazar com filtro linear. Olhe a folha e use --extrudar`);
  return { erros, avisos, linhas };
}

/** Nova folha com cada borda repetida 1 px para fora: margem 1, espaço 2. O filtro linear passa a misturar a cor do próprio quadro. */
export function extrudar(img, corte) {
  const quadros = cortarGrade(img.w, img.h, corte), colunas = quadros.filter((q) => q.y === quadros[0].y).length;
  const { w, h } = corte, sai = { w: colunas * (w + 2), h: quadros.length / colunas * (h + 2) };
  sai.px = new Uint8Array(sai.w * sai.h * 4);
  const preso = (v, n) => Math.min(Math.max(v, 0), n - 1);
  quadros.forEach((q, i) => {
    const X = (i % colunas) * (w + 2), Y = Math.floor(i / colunas) * (h + 2);
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
      const de = ((q.y + preso(y - 1, h)) * img.w + q.x + preso(x - 1, w)) * 4;
      sai.px.set(img.px.subarray(de, de + 4), ((Y + y) * sai.w + X + x) * 4);
    }
  });
  return sai;
}

export function conferirAseprite(img, json) {
  const erros = [], avisos = [], linhas = [], { animacoes, ancora } = lerAseprite(json), nomes = Object.keys(animacoes);
  const { w = img.w, h = img.h } = json.meta.size ?? {};
  if (w !== img.w || h !== img.h) erros.push(`a imagem tem ${img.w}x${img.h}, e o JSON é de uma folha de ${w}x${h}: não são da mesma exportação`);
  if (!nomes.length) erros.push('o JSON não tem tags: exporte com --list-tags');
  if (!ancora) avisos.push('sem slice "pe" com pivô: diga a âncora no código, ou crie a slice e exporte com --list-slices');
  for (const n of nomes) {
    const { quadros, repete, eventos } = animacoes[n], fora = quadros.filter((q) => q.x + q.w > img.w || q.y + q.h > img.h).length;
    if (fora) erros.push(`${n}: ${fora} quadro(s) fora da imagem de ${img.w}x${img.h}. O PNG e o JSON não são da mesma exportação`);
    const vazios = quadros.flatMap((q, i) => { for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (img.px[(y * img.w + x) * 4 + 3]) return []; return [i]; });
    if (vazios.length && !fora) avisos.push(`${n}: quadro ${vazios.join(', ')} sem nenhum pixel visível`);
    linhas.push(`${n}: ${quadros.length} quadros, ${quadros.reduce((s, q) => s + q.ms, 0)} ms (${quadros.map((q) => q.ms).join(', ')}), ${repete ? 'repete' : 'uma vez'}${Object.keys(eventos).length ? `, eventos ${JSON.stringify(eventos)}` : ''}`);
  }
  return { erros, avisos, linhas };
}

function teste() {
  const exigir = (ok, caso, visto = '') => { if (!ok) throw new Error(`${caso} ${typeof visto === 'string' ? visto : JSON.stringify(visto)}`); };
  const nova = (w, h, pintar) => { const img = { w, h, px: new Uint8Array(w * h * 4) }; pintar((x, y, a, b, c) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) img.px.set(c, (j * w + i) * 4); }); return img; };
  const corte = { w: 16, h: 16, margem: 0, espaco: 0 }, A = [200, 30, 40, 255], B = [30, 200, 90, 255];
  // Dois quadros por linha. Na linha 0, o pé anda de x 4 para x 6 e desce 1 px; a linha 1 enche o quadro com um degradê
  const D = (x, y) => [x * 7, y * 7, 90, 255];
  const img = nova(32, 32, (r) => { r(2, 5, 4, 10, A); r(20, 6, 4, 10, B); for (let y = 16; y < 32; y++) for (let x = 0; x < 32; x++) r(x, y, 1, 1, D(x, y)); });
  const lido = lerPNG(escreverPNG(img));
  exigir(Buffer.compare(Buffer.from(lido.px), Buffer.from(img.px)) === 0, 'o PNG escrito e lido voltou diferente');
  // Os cinco filtros de linha do PNG, com paleta de 4 bits: o Aseprite salva assim
  const filtrado = (() => {
    const l = [...Array(5)].map((_, y) => [0x12, 0x30 + y, 0x21]), antes = [0, 0, 0], cru = [];
    l.forEach((v, f) => { cru.push(f); v.forEach((x, i) => { const a = v[i - 1] ?? 0, c = antes[i], d = i ? antes[i - 1] : 0, p = a + c - d, [pa, pc, pd] = [Math.abs(p - a), Math.abs(p - c), Math.abs(p - d)]; cru.push((x - [0, a, c, (a + c) >> 1, pa <= pc && pa <= pd ? a : pc <= pd ? c : d][f] + 256) & 255); }); v.forEach((x, i) => { antes[i] = x; }); });
    const parte = (t, c) => { const n = Buffer.alloc(4); n.writeUInt32BE(c.length); return Buffer.concat([n, Buffer.from(t), c, Buffer.alloc(4)]); };
    return lerPNG(Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), parte('IHDR', Buffer.from([0, 0, 0, 6, 0, 0, 0, 5, 4, 3, 0, 0, 0])), parte('PLTE', Buffer.from([...Array(16)].flatMap((_, i) => [i, i * 2, i * 3]))), parte('tRNS', Buffer.from([0, 128])), parte('IDAT', deflateSync(Buffer.from(cru)))]));
  })();
  exigir([0, 1, 2, 3, 4].every((y) => [1, 2, 3, y, 2, 1].every((k, x) => filtrado.px[(y * 6 + x) * 4 + 1] === k * 2)) && filtrado.px[3] === 128, 'PNG com paleta ou filtro lido errado');
  const c = conferirGrade(img, corte);
  exigir(c.linhas[0] === 'linha 0: 2 quadros, ponto mais baixo em y 15 a 16, meio dele em x 4 a 6', 'o pé de cada quadro foi medido errado', c.linhas[0]);
  exigir(!c.erros.length && /toca o quadro vizinho em 16 pontos/.test(c.avisos[0]), 'quadros encostados passaram sem aviso', c);
  exigir(/pixels pintados na margem/.test(conferirGrade(img, { w: 14, h: 14, margem: 1, espaco: 2 }).erros[0]), 'corte errado passou sem erro');
  const buraco = nova(48, 16, (r) => { r(2, 2, 4, 4, A); r(34, 2, 4, 4, A); });
  exigir(/vazio no meio/.test(conferirGrade(buraco, corte).avisos[0]), 'quadro vazio no meio passou sem aviso');
  const e = extrudar(img, corte), cor = (x, y) => [...e.px.subarray((y * e.w + x) * 4, (y * e.w + x) * 4 + 4)].join();
  exigir(e.w === 36 && e.h === 36 && cor(17, 20) === D(15, 17).join() && cor(18, 20) === D(16, 17).join() && cor(0, 18) === D(0, 16).join() && cor(35, 35) === D(31, 31).join(), 'a borda extrudada não repete a cor do próprio quadro');
  const ce = conferirGrade(e, { w: 16, h: 16, margem: 1, espaco: 2 });
  exigir(!ce.erros.length && !ce.avisos.length && ce.linhas[0] === c.linhas[0], 'a folha extrudada foi reprovada ou mudou de lugar', ce);
  const json = { frames: [{ frame: { x: 0, y: 0, w: 16, h: 16 }, spriteSourceSize: { x: 0, y: 0 }, duration: 120 }, { frame: { x: 24, y: 0, w: 16, h: 16 }, spriteSourceSize: { x: 0, y: 0 }, duration: 60 }], meta: { frameTags: [{ name: 'ir', from: 0, to: 1, direction: 'forward' }] } };
  const a = conferirAseprite(img, json);
  exigir(/ir: 1 quadro\(s\) fora/.test(a.erros[0]) && a.linhas[0] === 'ir: 2 quadros, 180 ms (120, 60), repete', 'JSON de outra exportação passou sem erro', a);
  const dentro = { ...json, frames: json.frames.slice(0, 1).concat({ ...json.frames[1], frame: { x: 16, y: 0, w: 16, h: 16 } }) }, comTamanho = (w, h) => ({ ...dentro, meta: { ...json.meta, size: { w, h } } });
  exigir(/folha de 32x16: não são da mesma/.test(conferirAseprite(img, comTamanho(32, 16)).erros[0]) && !conferirAseprite(img, comTamanho(32, 32)).erros.length, 'JSON velho de folha que cresceu passou sem erro');
  exigir(/ir: quadro 1 sem nenhum pixel/.test(conferirAseprite(nova(32, 32, (r) => r(2, 2, 4, 4, A)), dentro).avisos.at(-1)) && !/sem nenhum/.test(conferirAseprite(img, dentro).avisos), 'quadro vazio do Aseprite passou sem aviso');
  exigir(/--list-tags/.test(conferirAseprite(img, { ...json, meta: {} }).erros[0]), 'JSON sem tags passou sem erro');
  // Pela linha de comando: o código de saída é o que o build enxerga
  const d = mkdtempSync(join(tmpdir(), 'folha-')), png = join(d, 'a.png'), novo = join(d, 'b.png');
  try {
    writeFileSync(png, escreverPNG(img));
    const rodar = (...x) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), png, ...x], { encoding: 'utf8' });
    const bom = rodar('--quadro', '16x16', '--extrudar', novo);
    exigir(bom.status === 0 && lerPNG(readFileSync(novo)).w === 36, 'a linha de comando falhou com uma folha certa', bom.stdout + bom.stderr);
    const ruim = rodar('--quadro', '15x16');
    exigir(ruim.status === 1 && /não fecha/.test(ruim.stdout), 'grade que não fecha saiu com código 0', ruim.stdout + ruim.stderr);
  } finally { rmSync(d, { recursive: true }); }
  console.log('ok');
}

function principal(argv) {
  const op = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; }, [w, h] = (op('quadro') ?? '').split('x').map(Number);
  if (!argv[0] || argv[0].startsWith('--') || !(h || op('aseprite'))) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 6).map((l) => l.slice(3)).join('\n')); return argv.includes('--help') ? 0 : 2; }
  const corte = { w, h, margem: Number(op('margem') ?? 0), espaco: Number(op('espaco') ?? 0) };
  let r;
  try {
    const img = lerPNG(readFileSync(argv[0]));
    r = op('aseprite') ? conferirAseprite(img, JSON.parse(readFileSync(op('aseprite'), 'utf8'))) : conferirGrade(img, corte);
    if (op('extrudar') && h) { writeFileSync(op('extrudar'), escreverPNG(extrudar(img, corte))); r.linhas.push(`${op('extrudar')}: quadro ${w}x${h}, margem 1, espaço 2`); }
  } catch (e) { r = { erros: [e.message], avisos: [], linhas: [] }; }
  console.log([...r.linhas, ...r.erros.map((e) => `ERRO  ${e}`), ...r.avisos.map((e) => `AVISO ${e}`)].join('\n'));
  return r.erros.length ? 1 : 0;
}

if (process.argv[1]?.endsWith('folha.mjs')) {
  if (process.argv.includes('--teste')) teste();
  else process.exitCode = principal(process.argv.slice(2));
}
