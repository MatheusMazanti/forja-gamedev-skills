// Um mapa lido de letras, desenhado em Canvas 2D com zoom e posição quebrados, como em uma câmera que segue o herói.
// Antes: um fillRect por bloco, todo quadro. Depois: a classe Pedacos, que copia pedaços já pintados.
import { lerMapa } from '../scripts/mapa.mjs';
import { Pedacos } from './pedacos.js';

export const meta = { titulo: 'tilemaps', legendaAntes: 'bloco por bloco', legendaDepois: 'pedaços guardados', frames: 6 };

const COLUNAS = 120, LINHAS = 30;
/** Morros sorteados com a semente da demo, escritos em letras e lidos pelo leitor da skill. */
function escrever(rng) {
  const topo = Array.from({ length: COLUNAS }, () => 0); let h = 14;
  for (let x = 0; x < COLUNAS; x++) { if (x % 5 === 0) h = Math.max(9, Math.min(18, h + Math.floor(rng() * 7) - 3)); topo[x] = h; }
  return Array.from({ length: LINHAS }, (_, y) => topo.map((t, x) => (y >= t ? '#' : y === t - 1 && x % 11 === 5 ? '^' : '.')).join('')).join('\n');
}

// trecho: pintor
const TERRA = '#6b4a34', CAPIM = '#5fae57', ESPINHO = '#d8dde6';
/** O desenho de um bloco. O vizinho de cima decide se há capim: é o autotile mais simples. O capim passa 3 pixels da borda. */
export const pintor = (mapa) => (g, letra, x, y, cx, cy) => {
  const B = mapa.bloco;
  if (letra === '^') { g.fillStyle = ESPINHO; g.beginPath(); for (const k of [0, 1]) { g.moveTo(x + k * 8, y + B); g.lineTo(x + k * 8 + 4, y + 4); g.lineTo(x + k * 8 + 8, y + B); } g.fill(); return; }
  g.fillStyle = TERRA; g.fillRect(x, y, B, B);
  if (!mapa.solido(cx, cy - 1)) { g.fillStyle = CAPIM; g.fillRect(x, y - 3, B, 8); }
};
// fim: pintor

/** Conta quantos pixels no meio da terra não têm a cor da terra: é a fresta entre os blocos. */
function frestas(e) {
  const { width, height } = e.canvas, px = e.g.getImageData(0, 0, width, height).data;
  let n = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const cx = Math.floor((x / e.zoom + e.cam.x) / 16), cy = Math.floor((y / e.zoom + e.cam.y) / 16);
    if (![-1, 0, 1].every((dx) => [0, 1, 2].every((dy) => e.mapa.solido(cx + dx, cy - dy)))) continue;   // só o miolo, longe do capim
    const i = (y * width + x) * 4; n += Math.abs(px[i] - 0x6b) + Math.abs(px[i + 1] - 0x4a) + Math.abs(px[i + 2] - 0x34) > 12;
  }
  return n;
}

export function setup(ctx) {
  const { THREE, scene, rng, width, height } = ctx;
  const mapa = lerMapa(escrever(rng), { blocos: '#^' }), canvas = Object.assign(document.createElement('canvas'), { width, height }), g = canvas.getContext('2d', { willReadFrequently: true });
  const textura = Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, generateMipmaps: false });
  scene.background = textura;
  const e = { mapa, canvas, g, textura, cam: { x: 0, y: 0 }, zoom: 2.37, pinturas: 0, copias: 0, pintar: pintor(mapa) };
  const contar = (nome, campo) => { const original = g[nome]; g[nome] = function (...a) { e[campo]++; return original.apply(this, a); }; };
  contar('fillRect', 'pinturas'); contar('fill', 'pinturas'); contar('drawImage', 'copias');
  e.desenhar = () => {                                                   // sem a técnica: cada bloco visível, em posição quebrada
    g.setTransform(e.zoom, 0, 0, e.zoom, -e.cam.x * e.zoom, -e.cam.y * e.zoom);
    for (let cy = Math.floor(e.cam.y / 16); cy <= (e.cam.y + height / e.zoom) / 16; cy++) for (let cx = Math.floor(e.cam.x / 16); cx <= (e.cam.x + width / e.zoom) / 16; cx++) if (mapa.letra(cx, cy) !== '.') e.pintar(g, mapa.letra(cx, cy), cx * 16, cy * 16, cx, cy);
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  return e;
}
export function apply(ctx, e) {
  e.pedacos = new Pedacos(e.mapa, e.pintar);
  e.desenhar = () => e.pedacos.desenhar(e.g, e.cam.x, e.cam.y, e.zoom);
}
/** Pinta o quadro do instante t, com a câmera andando. */
function quadro(e, t) {
  e.cam = { x: 700.3 + t * 90, y: 118.7 + t * 13 }; e.pinturas = e.copias = 0;
  e.g.fillStyle = '#9fd3f2'; e.g.fillRect(0, 0, e.canvas.width, e.canvas.height); e.pinturas = 0;
  e.desenhar();
}
export function update(ctx, e, t) { quadro(e, t); e.textura.needsUpdate = true; }

export function measure(ctx, e) {
  const m = { frestas: 0, pinturas: e.pinturas, copias: e.copias };
  for (let q = 0; q < 10; q++) { quadro(e, q / 60); m.frestas += frestas(e); }       // dez quadros seguidos: a fresta aparece e some conforme a câmera anda
  if (!e.pedacos) return m;
  // O capim que passa da borda não é cortado na divisa entre dois pedaços: compara com o mapa inteiro pintado em um canvas só.
  const foto = (p, x, y, zoom, w = 320, h = 180) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); p.desenhar(g, x, y, zoom); return g.getImageData(0, 0, w, h).data; };
  const novo = (op) => new Pedacos(e.mapa, e.pintar, op), dif = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 8), 0);
  const inteiro = foto(novo({ lado: 128 }), 0, 100, 1, 1920, 380); m.divisa = Math.max(...[16, 8, 5].map((lado) => dif(foto(novo({ lado }), 0, 100, 1, 1920, 380), inteiro)));
  const cor = (cx, cy) => inteiro[((cy * 16 + 1 - 100) * 1920 + cx * 16 + 8) * 4 + 1]; m.capim = 0; m.topos = 0;   // o verde do primeiro pixel de cada bloco
  for (let cx = 0; cx < 120; cx++) for (let cy = 7; cy < 30; cy++) if (e.mapa.solido(cx, cy)) { const topo = !e.mapa.solido(cx, cy - 1); m.topos += topo; m.capim += (cor(cx, cy) > 140) !== topo; }
  // Bloco quebrado, dentro de um pedaço e na divisa: aparece depois de mudou(), e só repinta quem precisa.
  const { mapa } = e;
  // Chamado no meio do desenho do jogo, com outra transformação ligada: sai igual, e a transformação volta.
  { const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), g = c.getContext('2d', { willReadFrequently: true }), certo = foto(novo(), 300, 200, 2); g.setTransform(3, 0, 0, 3, -50, -70); novo().desenhar(g, 300, 200, 2); const t = g.getTransform(); m.transforma = [dif(certo, g.getImageData(0, 0, 320, 180).data), t.a, t.e, t.f]; }
  m.quebrou = [[40, 20], [47, 16], [48, 15]].map(([x, y]) => {
    const p = novo(), cam = [x * 16 - 160, y * 16 - 90]; foto(p, ...cam, 1); mapa.trocar(x, y, '.');
    const velho = foto(p, ...cam, 1); p.mudou(x, y); const certo = foto(novo(), ...cam, 1), agora = foto(p, ...cam, 1); mapa.trocar(x, y, '#');
    return dif(velho, certo) > 0 && dif(agora, certo) === 0;
  });
  // A memória não cresce com o mapa, e outro zoom repinta na resolução dele.
  const p = novo({ memoria: 1.6 }), mb = (q) => [...q.prontos.values()].filter(Boolean).reduce((n, c) => n + c.width * c.height * 4 / 1e6, 0); for (let x = 0; x < 1600; x += 40) foto(p, x, 200, 1); m.guardados = [mb(p)];
  const q = novo({ memoria: 20 }); for (let x = 0; x < 1600; x += 40) foto(q, x, 200, 4); m.guardados.push(mb(q));       // no zoom de um monitor 4K, cada pedaço pesa 16 vezes mais
  let pintou = 0; const apertado = new Pedacos(mapa, (...a) => { pintou++; e.pintar(...a); }, { lado: 4, memoria: 0.02 }); foto(apertado, 300, 200, 1); const primeira = pintou; foto(apertado, 300, 200, 1); m.repintou = [primeira > 0, pintou - primeira];
  foto(p, 0, 200, 1); foto(p, 0, 200, 3); m.resolucao = Math.min(...[...p.prontos.values()].filter(Boolean).map((c) => c.width));
  const cores = (px) => { const c = new Set(); for (let i = 0; i < px.length; i += 4) c.add(px.slice(i, i + 4).join()); return c; }, pixel = novo({ liso: false });
  const originais = cores(foto(pixel, 0, 130, 1, 1920, 380)); m.cores = [originais.size, [...cores(foto(pixel, 0, 130, 2.37, 1920, 380))].filter((c) => !originais.has(c)).length];
  return m;
}

export function check({ antes, depois: d }) {
  return [
    { nome: 'não há linha entre os blocos', ok: d.frestas === 0 && antes.frestas > 10000, detalhe: `${antes.frestas} pixels para ${d.frestas}, em dez quadros` },
    { nome: 'o quadro copia pedaços em vez de pintar bloco por bloco', ok: antes.pinturas > 100 && d.pinturas === 0 && d.copias > 0 && d.copias <= 8, detalhe: `${antes.pinturas} pinturas para ${d.copias} cópias` },
    { nome: 'o desenho que passa da borda não é cortado na divisa', ok: d.divisa === 0, detalhe: `${d.divisa} pixels` },
    { nome: 'o capim nasce só onde há céu em cima', ok: d.topos === 120 && d.capim === 0, detalhe: `${d.topos} topos, ${d.capim} errados` },
    { nome: 'bloco que muda aparece depois de mudou()', ok: String(d.quebrou) === 'true,true,true', detalhe: String(d.quebrou) },
    { nome: 'a memória para no limite pedido, em qualquer zoom', ok: d.guardados?.[0] > 1 && d.guardados[0] <= 1.6 && d.guardados[1] > 10 && d.guardados[1] <= 20, detalhe: `${d.guardados?.map((x) => x.toFixed(1)).join(' de 1,6 MB, e ')} de 20 MB` },
    { nome: 'a transformação que o jogo estava usando não muda o desenho, e volta', ok: String(d.transforma) === '0,3,-50,-70', detalhe: String(d.transforma) },
    { nome: 'tela com mais pedaços que o limite não repinta a cada quadro', ok: String(d.repintou) === 'true,0', detalhe: `${d.repintou?.[1]} blocos` },
    { nome: 'outro zoom pinta de novo na resolução certa', ok: d.resolucao === 16 * 16 * 3, detalhe: `${d.resolucao} pixels de lado` },
    { nome: 'com liso: false, a pixel art não ganha cor nova', ok: d.cores?.[0] > 3 && d.cores[1] === 0, detalhe: `${d.cores?.[0]} cores, ${d.cores?.[1]} novas` },
  ];
}
