// Caverna em canvas 2D, a 320x180. O antes e o depois têm o mesmo desenho: muda só a chamada de iluminar().
import { criarLuz2D } from './luz2d.js';

export const meta = { legendaAntes: 'só o desenho', legendaDepois: 'noite, tocha e sombra' };

const W = 320, H = 180, CHAO = 148;
const TOCHA = { x: 150, y: 96, alcance: 130, cor: '#ff8a34' }, HEROI = { x: 262, y: CHAO - 22 };
const PILARES = [{ x: 196, y: 92, w: 16, h: CHAO - 92 }, { x: 56, y: 112, w: 16, h: CHAO - 112 }];
// A parede que faz sombra é menor que o desenho: assim a face virada para a tocha fica acesa.
const PAREDES = [...PILARES.map((p) => ({ x: p.x + 6, y: p.y + 4, w: p.w - 12, h: p.h - 4 })), { x: 0, y: CHAO + 8, w: W, h: H - CHAO }];

function desenhar(g, rng) {
  const bloco = (x, y, w, h, cor) => { g.fillStyle = cor; g.fillRect(x, y, w, h); };
  bloco(0, 0, W, H, '#b9c3cf');
  // Planos do fundo: cada um mais perto é mais escuro e mais saturado. É isso que dá a profundidade.
  for (const [cor, base, alt] of [['#a5b1c0', 96, 40], ['#8593a8', 112, 34], ['#66758f', 126, 26]]) {
    g.fillStyle = cor;
    for (let x = 0; x < W; x += 8) {
      const t = (Math.sin(x * 0.045 + base) + Math.sin(x * 0.11 + base * 2)) * 0.25 + 0.5;
      g.fillRect(x, base - t * alt, 8, H);
      g.fillRect(x, 0, 8, (1 - t) * alt * 1.1 + 4);
    }
  }
  const pedras = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y += 8) for (let x = x0; x < x0 + w; x += 16) {
      const dx = ((y - y0) / 8) % 2 ? 8 : 0, c = 96 + rng() * 26;
      bloco(x, y, 16, 8, `rgb(${c},${c * 0.93},${c * 0.86})`);
      bloco(x + dx, y, 1, 8, '#4d4640'); bloco(x, y + 7, 16, 1, '#4d4640');
    }
  };
  pedras(0, CHAO, W, H - CHAO);
  for (const p of PILARES) pedras(p.x, p.y, p.w, p.h);
  bloco(TOCHA.x - 1, TOCHA.y + 4, 3, CHAO - TOCHA.y - 4, '#6b4a2b');
  bloco(TOCHA.x - 3, TOCHA.y - 4, 7, 8, '#ff9d3c'); bloco(TOCHA.x - 1, TOCHA.y - 7, 3, 9, '#ffe9a8');
  // herói atrás do pilar, no escuro
  bloco(HEROI.x, HEROI.y + 6, 12, 12, '#d94f4f'); bloco(HEROI.x + 2, HEROI.y - 2, 8, 8, '#f3c79b');
  bloco(HEROI.x + 1, HEROI.y + 18, 4, 4, '#3a2f4a'); bloco(HEROI.x + 7, HEROI.y + 18, 4, 4, '#3a2f4a');
  for (let i = 0; i < 4; i++) { g.fillStyle = '#e8ecf2'; g.beginPath(); g.moveTo(96 + i * 8, CHAO); g.lineTo(100 + i * 8, CHAO - 9); g.lineTo(104 + i * 8, CHAO); g.fill(); }
}

export function setup(ctx) {
  const { THREE, scene } = ctx;
  const tela = document.createElement('canvas');
  tela.width = W; tela.height = H;
  desenhar(tela.getContext('2d'), ctx.rng);
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.magFilter = THREE.NearestFilter;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: textura })));
  ctx.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  return { tela, textura };
}

export function apply(ctx, { tela, textura }) {
  const iluminar = criarLuz2D(tela);
  // A segunda luz é fraca e anda com o herói: garante a leitura no canto escuro.
  iluminar(tela.getContext('2d'), [TOCHA, { x: HEROI.x + 6, y: HEROI.y + 8, alcance: 34, cor: '#6a6050' }], PAREDES);
  textura.needsUpdate = true;
}

/** Os casos difíceis para a sombra: um piso bem mais largo que a tela, com a luz quase encostada ou no nível dele. Tela branca. */
export function measure() {
  const vermelho = (yDaLuz, y, grossura = 80) => {
    const tela = document.createElement('canvas');
    tela.width = W; tela.height = H;
    const g = tela.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    criarLuz2D(tela)(g, [{ x: 160, y: yDaLuz, alcance: 130, cor: '#fff' }], [{ x: -1500, y: 100, w: 3000, h: grossura }]);
    return g.getImageData(160, y, 1, 1).data[0] / 255;
  };
  const tela = document.createElement('canvas'), g = tela.getContext('2d'); // o HUD é desenhado depois das luzes: precisa sair com a cor dele
  tela.width = W; tela.height = H; criarLuz2D(tela)(g, [], []); g.fillStyle = '#fff'; g.fillRect(0, 0, 40, 10);
  // O celular gira: a mesma luz, criada deitada, continua servindo em pé. Mede em três pontos e compara com uma luz criada já em pé.
  const girada = (gira) => {
    const c = document.createElement('canvas'), q = c.getContext('2d'), por = (w, h) => { c.width = w; c.height = h; q.fillStyle = '#fff'; q.fillRect(0, 0, w, h); };
    por(...(gira ? [W, H] : [H, W])); const iluminar = criarLuz2D(c); iluminar(q, [], []); por(H, W);
    iluminar(q, [{ x: 90, y: 260, alcance: 50, cor: '#fff' }], []);
    return [[90, 260], [90, 235], [90, 20]].map(([x, y]) => q.getImageData(x, y, 1, 1).data[0] / 255);
  };
  // Com a câmera e o zoom do jogo ligados: a luz está em (1000, 90) do mundo, e a parede, 20 px à direita dela.
  const camera = document.createElement('canvas'), v = camera.getContext('2d'); camera.width = W; camera.height = H; v.fillStyle = '#fff'; v.fillRect(0, 0, W, H);
  v.scale(2, 2); v.translate(-920, -45); criarLuz2D(camera)(v, [{ x: 1000, y: 90, alcance: 60, cor: '#fff' }], [{ x: 1020, y: 80, w: 4, h: 20 }]); v.fillRect(920, 45, 5, 5);
  const ponto = (x, y) => v.getImageData(x, y, 1, 1).data[0] / 255;
  return {
    girou: girada(true), nasceuEmPe: girada(false), camera: { luz: ponto(160, 90), aberto: ponto(100, 90), sombra: ponto(220, 90), canto: ponto(300, 20), depois: ponto(5, 5) },
    hud: g.getImageData(20, 5, 1, 1).data[0],
    luzNoPiso: vermelho(140, 80), noite: 0x38 / 255,
    acimaDoPiso: Math.min(...[90, 98, 100].map((luz) => vermelho(luz, 80))),
    embaixo: Math.max(...[90, 98, 100].flatMap((luz) => [112, 140, 175].map((y) => vermelho(luz, y, 8)))), // plataforma fina: a sombra continua depois dela
    dentroDoPiso: Math.max(...[90, 98, 100].flatMap((luz) => [105, 120, 140, 175].map((y) => vermelho(luz, y)))),
  };
}

export function check({ depois, pxAntes, pxDepois, width, height }) {
  /** Cor média, de 0 a 1, de um quadrado de 6 px do desenho em volta do ponto. */
  const cor = (px, x, y) => {
    const s = [0, 0, 0], k = width / W;
    let n = 0;
    for (let j = Math.round((y - 3) * k); j < (y + 3) * k; j++) for (let i = Math.round((x - 3) * k); i < (x + 3) * k; i++, n++)
      for (let c = 0; c < 3; c++) s[c] += px[(j * width + i) * 4 + c] / 255;
    return s.map((v) => v / n);
  };
  const luz = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  /** Quanto da claridade original sobrou naquele ponto. */
  const sobra = (x, y) => luz(cor(pxDepois, x, y)) / luz(cor(pxAntes, x, y));
  const f = (v) => v.toFixed(2);
  const perto = sobra(TOCHA.x + 14, TOCHA.y), canto = sobra(8, 20);
  const aberto = sobra(TOCHA.x - 74, 100), atras = sobra(TOCHA.x + 74, 100);
  const tomPerto = cor(pxDepois, TOCHA.x + 14, TOCHA.y), tomCanto = cor(pxDepois, 8, 20);
  const heroi = luz(cor(pxDepois, HEROI.x + 6, HEROI.y + 2)), fundo = luz(cor(pxDepois, HEROI.x + 24, HEROI.y + 2));
  return [
    { nome: 'a tocha acende em volta dela e o canto fica escuro', ok: perto > 0.7 && canto < 0.4, detalhe: `sobra ${f(perto)} da luz perto e ${f(canto)} no canto` },
    { nome: 'o pilar projeta sombra', ok: aberto > atras * 1.3, detalhe: `a 74 px da tocha: ${f(aberto)} no aberto e ${f(atras)} atrás do pilar` },
    { nome: 'a luz não atravessa um piso largo', ok: depois.acimaDoPiso > 0.9 && depois.dentroDoPiso < 0.25 && depois.embaixo < 0.25, detalhe: `com a luz a 10, 2 e 0 px do piso: ${f(depois.acimaDoPiso)} acima dele, até ${f(depois.dentroDoPiso)} dentro e até ${f(depois.embaixo)} debaixo de uma plataforma fina` },
    { nome: 'luz dentro da parede não ilumina nada', ok: Math.abs(depois.luzNoPiso - depois.noite) < 0.01, detalhe: `acima do piso, ${f(depois.luzNoPiso)}; a noite é ${f(depois.noite)}` },
    { nome: 'o HUD desenhado depois das luzes não escurece', ok: depois.hud === 255, detalhe: `barra branca: ${depois.hud} de 255` },
    { nome: 'a tela gira e a luz continua no lugar', ok: depois.girou[0] > 0.95 && depois.girou[2] < 0.25 && depois.girou.every((v, i) => Math.abs(v - depois.nasceuEmPe[i]) < 0.01), detalhe: `na luz, a 25 px e longe: ${depois.girou.map(f).join(', ')}; criada já em pé: ${depois.nasceuEmPe.map(f).join(', ')}` },
    { nome: 'a luz segue a câmera e o zoom do jogo', ok: depois.camera.luz > 0.95 && depois.camera.aberto > 0.45 && depois.camera.sombra < 0.25 && depois.camera.canto < 0.25 && depois.camera.depois === 1, detalhe: `na luz ${f(depois.camera.luz)}, no aberto ${f(depois.camera.aberto)}, atrás da parede ${f(depois.camera.sombra)}` },
    { nome: 'luz quente e sombra fria', ok: tomPerto[0] > tomPerto[2] * 1.2 && tomCanto[2] > tomCanto[0] * 1.7, detalhe: `vermelho sobre azul: ${f(tomPerto[0] / tomPerto[2])} perto e ${f(tomCanto[0] / tomCanto[2])} no canto` },
    { nome: 'o herói se destaca no escuro', ok: heroi > fundo + 0.1, detalhe: `claridade ${f(heroi)} contra ${f(fundo)} do fundo` },
  ];
}
