// Um golpe de espada em pixel art, com cada quadro recortado rente ao desenho, como sai do Aseprite com --trim.
// Em cima ele olha para a direita; embaixo, para a esquerda. O antes centraliza o recorte; o depois usa a âncora. A folha é a mesma.
import { lerAseprite, desenhar } from '../scripts/sprite.mjs';
import { medir, conferir, painel } from './desenho-demo.js'; // o desenho por código, de references/desenho-por-codigo.md

export const meta = { legendaAntes: 'recorte centralizado', legendaDepois: 'pela âncora do pé' };

const W = 640 / 3, H = 120, CW = 60, CH = 40, PE = { x: 26, y: 38 }; // quadro inteiro e o pé dentro dele
const BOTA = '#6b4226', MARCAS = [30, 81, 132, 183], CHAO = [54, 112];
const tela = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Desenha uma pose no quadro inteiro. O pé de trás (cor BOTA) fica sempre no mesmo lugar: é ele que o check procura. */
function pose(g, { tronco = 0, passo = 0, espada, rastro }) {
  const r = (x, y, w, h, cor) => { g.fillStyle = cor; g.fillRect(PE.x + x, PE.y + y, w, h); };
  const X = tronco;
  const linha = (x0, y0, x1, y1, cor, grossura) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) r(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), grossura, grossura, cor);
  };
  if (rastro) for (let a = rastro[0]; a <= rastro[1]; a += 0.03) for (let d = 17; d < 25; d++) if (d > 25 - 8 * (a - rastro[0]) / (rastro[1] - rastro[0])) r(Math.round(X + Math.cos(a) * d), Math.round(-14 + Math.sin(a) * d), 1, 1, d > 22 ? '#fff6d8' : '#ffd27a');
  // capa
  for (let i = 0; i < 12; i++) r(X - 6 - Math.round(i / 3), -21 + i, 5 + Math.round(i / 4), 1, i % 4 === 3 ? '#8e2436' : '#c23b4b');
  // pernas e botas
  r(-4 + Math.round(X / 2), -9, 4, 6, '#39415f'); r(1 + Math.round((X + passo) / 2), -9, 4, 6, '#4a5478');
  r(-5, -4, 5, 4, BOTA); r(1 + passo, -4, 6, 4, '#8a5a34');
  // tronco, ombreira, cabeça e elmo
  r(X - 5, -21, 10, 13, '#2a2f4a'); r(X - 4, -20, 8, 11, '#8fa3c4'); r(X - 4, -20, 3, 11, '#c9d6ea'); r(X - 5, -11, 10, 2, '#d9a441');
  r(X - 5, -32, 11, 11, '#2a2f4a'); r(X - 4, -31, 9, 9, '#8fa3c4'); r(X - 4, -31, 3, 9, '#c9d6ea'); r(X + 1, -28, 5, 4, '#f0c39a'); r(X + 3, -27, 1, 2, '#1b1730'); r(X - 6, -34, 7, 3, '#c23b4b');
  // braço e espada: do ombro até a mão, e da mão até a ponta
  const [ang, mao] = espada, mx = X + 1 + Math.cos(ang) * mao, my = -16 + Math.sin(ang) * mao;
  linha(X, -17, mx, my, '#5d6c92', 3);
  linha(mx, my, mx + Math.cos(ang) * 16, my + Math.sin(ang) * 16, '#2a2f4a', 3);
  linha(mx + 0.5, my + 0.5, mx + Math.cos(ang) * 15, my + Math.sin(ang) * 15, '#eef4ff', 2);
  linha(mx - Math.sin(ang) * 3, my + Math.cos(ang) * 3, mx + Math.sin(ang) * 3, my - Math.cos(ang) * 3, '#d9a441', 2);
}

const POSES = [
  { espada: [-1.25, 5] },
  { tronco: -2, espada: [-2.75, 6] },
  { tronco: 3, passo: 5, espada: [0.12, 7], rastro: [-1.5, 0.35] },
  { tronco: 1, passo: 3, espada: [0.85, 5] },
];

/** Recorta cada quadro rente ao desenho, cola um no outro e escreve o JSON no formato do Aseprite. */
function folha() {
  const frames = [], recortes = [];
  for (const p of POSES) {
    const c = tela(CW, CH), g = c.getContext('2d', { willReadFrequently: true });
    pose(g, p);
    const px = g.getImageData(0, 0, CW, CH).data;
    let [x0, y0, x1, y1] = [CW, CH, 0, 0];
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (px[(y * CW + x) * 4 + 3]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    recortes.push([c, x0, y0, x1 - x0, y1 - y0]);
  }
  const atlas = tela(recortes.reduce((s, r) => s + r[3] + 2, 0), CH);
  let x = 0;
  for (const [c, x0, y0, w, h] of recortes) {
    atlas.getContext('2d').drawImage(c, x0, y0, w, h, x, 0, w, h);
    frames.push({ frame: { x, y: 0, w, h }, spriteSourceSize: { x: x0, y: y0, w, h }, sourceSize: { w: CW, h: CH }, duration: 100 });
    x += w + 2;
  }
  const slices = [{ name: 'pe', keys: [{ frame: 0, bounds: { x: 0, y: 0, w: CW, h: CH }, pivot: PE }] }];
  return { atlas, json: { frames, meta: { frameTags: [{ name: 'golpe', from: 0, to: POSES.length - 1, direction: 'forward', repeat: '1' }], slices } } };
}

function cenario(g, rng) {
  const ceu = g.createLinearGradient(0, 0, 0, H);
  ceu.addColorStop(0, '#22315c'); ceu.addColorStop(1, '#5c6f9c');
  g.fillStyle = ceu; g.fillRect(0, 0, W + 1, H);
  for (const y of CHAO) {
    for (let x = 0; x < W; x += 12) {
      const c = 58 + rng() * 14;
      g.fillStyle = `rgb(${c},${c * 0.98},${c * 1.25})`; g.fillRect(x, y, 12, 8);
      g.fillStyle = '#23263c'; g.fillRect(x, y, 1, 8); g.fillRect(x, y + 7, 12, 1);
      g.fillStyle = '#7f9a5b'; g.fillRect(x, y, 12, 2);
    }
    for (const x of MARCAS) { // onde o pé deveria estar
      g.fillStyle = '#ffe14d';
      for (let k = 2; k < 44; k += 4) g.fillRect(x, y - k, 1, 2);
      for (let k = 0; k < 4; k++) g.fillRect(x - k, y + 3 + k, 1 + 2 * k, 1);
    }
  }
}

function montar(estado, desenho) {
  const g = estado.canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(estado.fundo, 0, 0);
  CHAO.forEach((y, linha) => MARCAS.forEach((x, i) => desenho(g, estado.quadros[i], x, y, linha === 1)));
  estado.textura.needsUpdate = true;
}

export function setup(ctx) {
  const { THREE } = ctx, { atlas, json } = folha(), { animacoes, ancora } = lerAseprite(json);
  const estado = { atlas, ancora, quadros: animacoes.golpe.quadros, canvas: tela(W, H), fundo: tela(W, H) };
  cenario(estado.fundo.getContext('2d'), ctx.rng);
  estado.textura = new THREE.CanvasTexture(estado.canvas);
  estado.textura.colorSpace = THREE.SRGBColorSpace;
  estado.textura.magFilter = estado.textura.minFilter = THREE.NearestFilter;
  estado.textura.generateMipmaps = false;
  ctx.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: estado.textura })));
  ctx.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  montar(estado, (g, q, x, y, espelhado) => { // o jeito comum: o meio do recorte em cima da posição
    g.save();
    g.translate(x, 0); if (espelhado) g.scale(-1, 1);
    g.drawImage(atlas, q.x, q.y, q.w, q.h, -Math.round(q.w / 2), y - q.h, q.w, q.h);
    g.restore();
  });
  return estado;
}

export function apply(ctx, estado) {
  montar(estado, (g, q, x, y, espelhado) => desenhar(g, estado.atlas, q, estado.ancora, x, y, { espelhado }));
}

const medidas = [];
/** Dois quadros colados, branco e vermelho, desenhados com suavização e escala quebrada: quanto do vizinho aparece no quadro branco. */
export function measure() {
  const vermelhos = (espaco) => {
    const f = tela(34, 16), g = f.getContext('2d'), t = tela(120, 40), d = t.getContext('2d');
    g.fillStyle = '#f00'; g.fillRect(16 + espaco, 0, 16, 16);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 16 + Math.min(espaco, 1), 16); // com espaço, a borda do quadro é repetida um pixel para fora
    d.fillStyle = '#fff'; d.fillRect(0, 0, 120, 40);
    d.imageSmoothingEnabled = true;
    d.drawImage(f, 0, 0, 16, 16, 10.4, 2.3, 16 * 2.37, 16 * 2.37 * 0.9);
    const px = d.getImageData(0, 0, 120, 40).data;
    let n = 0;
    for (let i = 0; i < px.length; i += 4) n += px[i + 1] < 230;
    return n;
  };
  if (medidas.length) return { sangriaColado: vermelhos(0), sangriaComEspaco: vermelhos(2), ...medidas[0] };
  medidas.push({ desenho: medir(), paineis: { 'desenho-por-codigo': painel() } }); // não depende do antes e do depois: mede uma vez
  return { sangriaColado: vermelhos(0), sangriaComEspaco: vermelhos(2) };
}

export function check({ antes, depois, pxAntes, pxDepois, width, height }) {
  const cor = [1, 3, 5].map((i) => parseInt(BOTA.slice(i, i + 2), 16)), k = width / W;
  /** Distância, em pixels do desenho, entre a bota de apoio e a marca, em cada um dos oito bonecos. */
  const erros = (px) => CHAO.flatMap((y, linha) => MARCAS.map((x) => {
    let soma = 0, n = 0;
    for (let j = Math.round((y - 4) * k); j < y * k && j < height; j++) for (let i = Math.round((x - 24) * k); i < (x + 24) * k; i++) {
      const p = (j * width + i) * 4;
      if (cor.every((c, c3) => Math.abs(px[p + c3] - c) < 4)) { soma += (i + 0.5) / k; n++; }
    }
    return n ? soma / n - (x + (linha ? 2.5 : -2.5)) : NaN; // o meio da bota fica 2,5 px atrás da âncora
  }));
  const [a, d] = [erros(pxAntes), erros(pxDepois)], pior = (e) => Math.max(...e.map(Math.abs)), txt = (e) => e.map((v) => v.toFixed(1)).join(' ');
  return [
    { nome: 'o pé cai na marca nos dois lados e em todos os quadros', ok: pior(d) < 0.6, detalhe: `pior desvio ${pior(d).toFixed(1)} px` },
    { nome: 'centralizando o recorte, o pé anda', ok: pior(a) > 5, detalhe: txt(a) },
    { nome: 'a cor do quadro vizinho só vaza na folha sem espaço', ok: antes.sangriaColado > 20 && depois.sangriaComEspaco === 0, detalhe: `${antes.sangriaColado} e ${depois.sangriaComEspaco} pixels` },
    ...conferir(depois),
  ];
}
