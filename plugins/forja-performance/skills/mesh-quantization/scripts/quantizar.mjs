#!/usr/bin/env node
// Mostra quanto se ganha e quanto se erra ao quantizar uma malha. Serve para escolher o número de bits.
// Uso: node quantizar.mjs --tamanho 2.0 [--bits 16]    (tamanho = maior dimensão do objeto, em metros)
//      node quantizar.mjs --teste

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

/** Bytes por vértice: posição, normal, tangente e UV. A GPU alinha cada atributo em 4 bytes. */
export const LAYOUTS = { float32: 12 + 12 + 16 + 8, quantizado: 8 + 4 + 4 + 4 };

function testar() {
  let s = 1; const r = () => ((s = Math.imul(s, 48271) >>> 0) / 4294967296);
  const pos = Float32Array.from({ length: 30000 }, () => r() * 2 - 1), q = quantizarPosicoes(pos, 16);
  let pior = 0; for (let i = 0; i < pos.length; i++) pior = Math.max(pior, Math.abs(restaurarPosicao(q, i) - pos[i]));
  if (pior > q.escala / 65535) throw new Error(`erro de posição ${pior}`);
  let ang = 0;
  for (let i = 0; i < 20000; i++) { const v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], l = Math.hypot(...v); if (l < 0.01) continue; const n = v.map((c) => c / l), d = decodificarOct(codificarOct(n)); ang = Math.max(ang, Math.acos(Math.min(1, n[0] * d[0] + n[1] * d[1] + n[2] * d[2]))); }
  if ((ang * 180) / Math.PI > 1.5) throw new Error(`erro de normal ${(ang * 180) / Math.PI}°`);
  console.log(`ok: posição erra até ${(pior * 1000).toFixed(4)} mm em um objeto de 2 m; normal erra até ${((ang * 180) / Math.PI).toFixed(2)}°`);
}

const arg = (k, p) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? p : Number(process.argv[i + 1]); };
if (process.argv.includes('--teste')) testar();
else if (process.argv.includes('--tamanho')) {
  const t = arg('tamanho', 2);
  for (const b of process.argv.includes('--bits') ? [arg('bits', 16)] : [8, 10, 12, 14, 16]) console.log(`${String(b).padStart(2)} bits: passo de ${((t / (2 ** b - 1)) * 1000).toFixed(3)} mm em ${t} m`);
  console.log(`bytes por vértice: ${LAYOUTS.float32} em float32, ${LAYOUTS.quantizado} quantizado (${((1 - LAYOUTS.quantizado / LAYOUTS.float32) * 100).toFixed(0)}% menor)`);
} else if (process.argv.includes('--help') || process.argv.length <= 2) console.log('node quantizar.mjs --tamanho 2.0 [--bits 16] | --teste');
