#!/usr/bin/env node
// Desenha o ícone de cada plugin em plugins/<plugin>/.claude-plugin/icon.png: 512 x 512, o mínimo que o diretório de plugins do Claude aceita.
// Símbolos nossos, em traço de 24 x 24. Nenhum usa logotipo de engine.
// Uso: node bancada/icones.mjs            confere se todo plugin tem ícone e símbolo
//      node bancada/icones.mjs --gravar   desenha de novo (precisa do Chromium do Playwright)
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, BANCADA, lerArgs } from './comum.mjs';

const T = (d) => `<path d="${d}"/>`, C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, P = (d) => `<path d="${d}" fill="url(#g)" stroke="none"/>`;
const ICONES = { // [cor de cima, cor de baixo, desenho]
  'forja-completa': ['#ffd9a0', '#ff6b2c', P('M3 7h13.5c0 0 .5 2.6 4.5 3v1.6c-4 0-6.6 1.6-7 3.4h1.5V18H7.500v-3H9c-.3-2.4-2.200-4.400-6-5.200z') + T('M6 21h12') + T('M18.500 2.500l.6 1.6 1.600.6-1.600.6-.6 1.600-.6-1.600-1.600-.6 1.600-.6z')],
  'forja-nucleo': ['#ffe0a3', '#ff5a1f', T('M12 21.500c-4 0-6.500-2.700-6.500-6.200 0-4.300 3.700-5.900 4.300-11.800 3 1.600 4.700 4.200 4.500 7 .9-.5 1.500-1.300 1.700-2.500 1.600 1.900 2.500 4.500 2.500 7 0 3.700-2.500 6.500-6.500 6.500z') + T('M12 18.200c-1.300 0-2.200-.9-2.200-2.200 0-1.500 1.400-2.100 2-3.800 1.500 1.200 2.400 2.400 2.400 3.800 0 1.300-.9 2.200-2.200 2.200z')],
  'forja-design': ['#ffe6a8', '#f59e0b', T('M19.500 9A8 8 0 0 0 5.300 7.600') + T('M4.500 15a8 8 0 0 0 14.200 1.400') + T('M5 3.500v4.300h4.300') + T('M19 20.500v-4.300h-4.300') + C(12, 12, 2.2)],
  'forja-gameplay': ['#c9f7c0', '#22c55e', T('M7.500 7.500h9a5 5 0 0 1 4.900 4.100l.6 3.700a2.600 2.600 0 0 1-4.500 2.200L15.300 15H8.700l-2.200 2.500A2.600 2.600 0 0 1 2 15.300l.6-3.700a5 5 0 0 1 4.900-4.100z') + T('M8 9.800v3.400M6.300 11.500h3.400') + C(15.4, 12.700, .5) + C(17.500, 10.500, .5)],
  'forja-engines': ['#dbe4f0', '#7c93b8', C(12, 12, 3) + T('M12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900') + C(12, 12, 6.5)],
  'forja-unity': ['#d5f5ee', '#14b8a6', T('M4 8l8-4 8 4v8l-8 4-8-4z') + T('M8.500 12.200l2.500 2.500 4.700-5')],
  'forja-unreal': ['#d9e2ff', '#5b7cfa', C(12, 5, 2.200) + C(5, 18, 2.200) + C(19, 18, 2.200) + T('M10.900 7l-4.700 9M13.100 7l4.700 9M7.200 18h9.600')],
  'forja-ferramentas': ['#ffe2c2', '#e07a3f', T('M14.500 6.200a4.300 4.300 0 0 1 5.600-1.500l-2.900 2.900.4 1.800 1.800.4 2.300-2.300a4.300 4.300 0 0 1-5.900 5.100L8.300 20a2.200 2.200 0 0 1-3.300-.2 2.200 2.200 0 0 1 .1-3l7.300-6.900')],
  'forja-geometria': ['#d8f0ff', '#38a3e8', T('M12 2.800l8 4.600v9.200l-8 4.600-8-4.600V7.400z') + T('M12 2.800l5 9.200H7zM7 12l5 9.200 5-9.200M4 7.400L7 12M20 7.400L17 12M4 16.600L7 12M20 16.600L17 12')],
  'forja-materiais': ['#f3dcff', '#b06be8', C(12, 12, 8.500) + T('M7.300 9.300A5.600 5.600 0 0 1 11 6.700') + T('M20 14.500c-2.500 1.200-5 .3-7 2s-1.600 3.100-3 3.700')],
  'forja-iluminacao': ['#fff0b3', '#fbbf24', C(12, 12, 4.200) + T('M12 2.500v2.700M12 18.800v2.700M2.500 12h2.700M18.800 12h2.700M5.300 5.300l1.900 1.900M16.800 16.800l1.900 1.900M18.700 5.300l-1.900 1.900M7.200 16.800l-1.900 1.900')],
  'forja-efeitos': ['#ffd9ef', '#ec4899', T('M10 3.500l1.900 5.100 5.100 1.900-5.100 1.900L10 17.500l-1.900-5.100L3 10.500l5.100-1.900z') + T('M18 14.500l.9 2.100 2.100.9-2.100.9-.9 2.100-.9-2.100-2.100-.9 2.100-.9z') + T('M18.500 3.500v3M17 5h3')],
  'forja-2d': ['#ffd6d1', '#ef5350', P('M5 5h4v2h2v2h2V7h2V5h4v2h2v5h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3V7h2z')],
  'forja-audio': ['#d4f7ff', '#22b8cf', T('M3.500 10.500v3M7.700 7v10M12 3.500v17M16.300 7.500v9M20.500 10.500v3')],
  'forja-performance': ['#ffe0d0', '#ff7043', T('M4.600 18.500a9 9 0 1 1 14.800 0') + T('M12 14l4.200-5.200') + C(12, 14, 1.4) + T('M4 12.500h1.500M18.500 12.500H20M12 4.500V6')],
  'forja-qualidade': ['#dcf7d9', '#4caf50', T('M12 2.800l7.500 2.700v5.700c0 4.700-3.100 8.200-7.500 10-4.400-1.800-7.500-5.300-7.500-10V5.500z') + T('M8.500 11.800l2.500 2.500 4.700-5')],
  'forja-lancamento': ['#ffe4c4', '#ff8f3f', T('M12 2.500c3.200 2.300 4.700 5.500 4.700 9.200L15 16.500H9l-1.700-4.800C7.300 8 8.800 4.800 12 2.500z') + C(12, 9.700, 1.700) + T('M7.500 12.500l-3 2.700.7 3.600 3.800-2.300M16.500 12.500l3 2.700-.7 3.600-3.800-2.300M10.500 19l1.500 2.700 1.500-2.700')],
};
const { op } = lerArgs(process.argv.slice(2), [], ['gravar']);
const plugins = readdirSync(join(RAIZ, 'plugins')).filter((p) => existsSync(join(RAIZ, 'plugins', p, '.claude-plugin', 'plugin.json'))).sort();
const semDesenho = plugins.filter((p) => !ICONES[p]), destino = (p) => join(RAIZ, 'plugins', p, '.claude-plugin', 'icon.png');
if (semDesenho.length) { console.error(`Sem símbolo em bancada/icones.mjs: ${semDesenho.join(', ')}`); process.exit(1); }
if (op.gravar) {
  const { chromium } = await import('playwright'), nav = await chromium.launch(), pagina = await nav.newPage({ viewport: { width: 512, height: 512 } });
  for (const p of plugins) {
    const [cima, baixo, desenho] = ICONES[p];
    await pagina.setContent(`<body style="margin:0"><svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><defs>
      <linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2522"/><stop offset="1" stop-color="#141110"/></linearGradient>
      <radialGradient id="b" cx=".5" cy="1.050" r=".75"><stop offset="0" stop-color="${baixo}" stop-opacity=".55"/><stop offset="1" stop-color="${baixo}" stop-opacity="0"/></radialGradient>
      <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="12" y1="2" x2="12" y2="22"><stop offset="0" stop-color="${cima}"/><stop offset="1" stop-color="${baixo}"/></linearGradient></defs>
      <rect width="512" height="512" fill="url(#f)"/><rect width="512" height="512" fill="url(#b)"/>
      <g transform="translate(88 88) scale(14)" fill="none" stroke="url(#g)" stroke-width="1.750" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 .7px ${baixo})">${desenho}</g></svg></body>`);
    writeFileSync(destino(p), await pagina.screenshot({ type: 'png' }));
  }
  await nav.close();
}
const faltam = plugins.filter((p) => !existsSync(destino(p)));
console.log(faltam.length ? `Sem ícone: ${faltam.join(', ')}. Rode node bancada/icones.mjs --gravar` : `${plugins.length} plugins com ícone.`);
process.exit(faltam.length ? 1 : 0);
