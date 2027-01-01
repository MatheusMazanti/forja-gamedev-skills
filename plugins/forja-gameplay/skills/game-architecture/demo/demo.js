// O mesmo jogo (as mesmas regras e o mesmo desenho) em um computador, em um celular em pé e no mesmo celular deitado.
// Antes: o começo de sempre, um canvas de tamanho fixo esticado por CSS e um passo por quadro. Depois: assets/web-2d inteiro, aberto em iframe e jogado.
import { MUNDO, novaPartida, passo } from '../assets/web-2d/src/jogo.js';
import { Desenho } from '../assets/web-2d/src/desenho.js';
import { carregar } from '../assets/web-2d/src/carregar.js';

export const meta = { titulo: 'game-architecture', legendaAntes: 'canvas fixo, um passo por quadro', legendaDepois: 'assets/web-2d' };

// largura e altura em pixels de CSS, pixels do aparelho por ponto, e onde aparece na imagem de 640 x 360
const APARELHOS = [
  { nome: 'computador', l: 854, a: 480, dpr: 1, x: 10, y: 56, k: 0.36 },
  { nome: 'celular em pé', l: 390, a: 844, dpr: 3, x: 470, y: 48, k: 0.36 },
  { nome: 'celular deitado', l: 844, a: 390, dpr: 3, x: 60, y: 242, k: 0.29 },
];
const JOGO = new URL('../assets/web-2d/', import.meta.url).href, HEROI = [255, 122, 89];

/** A cena de todas as fotos: herói no canto direito do mundo, estrela e dois morcegos por perto. */
function arrumar(e) {
  const em = (o, x, y) => Object.assign(o, { x, y, ax: x, ay: y });
  em(e.heroi, 420, 150); em(e.estrela, 355, 70); e.eventos.length = 0;
  e.morcegos = [em({ vx: 0, vy: 0 }, 330, 200), em({ vx: 0, vy: 0 }, 140, 90)];
  return e;
}

/** Procura o herói pela cor: largura, altura e quantos pixels a borda leva para virar fundo. O canvas é visto como a tela o mostra. */
function acharHeroi(canvas, l, a) {
  const c = Object.assign(document.createElement('canvas'), { width: l, height: a }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(canvas, 0, 0, l, a);
  const px = g.getImageData(0, 0, l, a).data, dele = (x, y) => HEROI.every((v, i) => Math.abs(px[(y * l + x) * 4 + i] - v) < 14);
  let x0 = l, x1 = -1, y0 = a, y1 = -1;
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) if (dele(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const meio = Math.round((y0 + y1) / 2), azul = (x) => px[(meio * l + x) * 4 + 2] - px[(meio * l + x) * 4];
  let borda = 0; while (x0 - 1 - borda > 0 && azul(x0 - 1 - borda) < 40) borda++;
  return { l: x1 - x0 + 1, a: y1 - y0 + 1, borda, x: (x0 + x1) / 2 / l, foto: c };
}

function montar(ctx, e, telas) {
  const c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), g = c.getContext('2d');
  g.fillStyle = '#c9d3e2'; g.fillRect(0, 0, 640, 360);
  telas.forEach((foto, i) => { const d = APARELHOS[i]; g.fillStyle = '#14181f'; g.fillRect(d.x - 4, d.y - 4, d.l * d.k + 8, d.a * d.k + 8); g.imageSmoothingQuality = 'high'; g.drawImage(foto, d.x, d.y, d.l * d.k, d.a * d.k); });
  const z = telas[1], lado = z.width * 0.3;                              // lupa no herói do celular em pé
  g.save(); g.beginPath(); g.arc(400, 145, 54, 0, 7); g.clip(); g.fillStyle = '#0f1a2b'; g.fillRect(346, 91, 108, 108); g.imageSmoothingEnabled = false;
  g.drawImage(z, e.medidas.heroi[1].x * z.width - lado / 2, e.alturaDoHeroi * z.height - lado / 2, lado, lado, 346, 91, 108, 108); g.restore();
  g.strokeStyle = '#14181f'; g.lineWidth = 4; g.beginPath(); g.arc(400, 145, 54, 0, 7); g.stroke();
  ctx.scene.background?.dispose?.(); ctx.scene.background = Object.assign(new ctx.THREE.CanvasTexture(c), { colorSpace: ctx.THREE.SRGBColorSpace });
}

/** Quanto o herói anda em 1 segundo com a seta apertada, em cada taxa de quadros. */
const EM_1_S = [30, 60, 144];

export async function setup(ctx) {
  const e = { medidas: {} }, { imagens } = await carregar({ heroi: `${JOGO}arte/heroi.png`, estrela: `${JOGO}arte/estrela.png`, morcego: `${JOGO}arte/morcego.png` });
  const fixo = Object.assign(document.createElement('canvas'), { width: MUNDO.l, height: MUNDO.a }), g = fixo.getContext('2d');
  const tela = { ctx: g, soltar() {}, olhar() {} };
  new Desenho(imagens).quadro(tela, arrumar(novaPartida(1)), 1, 0, null);
  const fotos = APARELHOS.map((d) => acharHeroi(fixo, d.l * Math.min(2, d.dpr), d.a * Math.min(2, d.dpr)));
  const andou = EM_1_S.map((fps) => { const p = arrumar(novaPartida(1)); p.heroi.x = 100; for (let i = 0; i < fps; i++) passo(p, { x: 1, y: 0, acao: false }, 1 / 60); return p.heroi.x - 100; });
  e.medidas = { heroi: fotos.map(({ foto, ...m }) => m), andou };
  e.alturaDoHeroi = 150 / MUNDO.a;
  montar(ctx, e, fotos.map((f) => f.foto));
  return e;
}

async function abrir(d) {
  const quadro = Object.assign(document.createElement('iframe'), { src: `${JOGO}index.html?teste` });
  quadro.style.cssText = `position:fixed;left:0;top:0;border:0;width:${d.l}px;height:${d.a}px`; document.body.append(quadro);
  for (const limite = performance.now() + 60000; quadro.contentWindow.__jogo?.telas.aberta !== 'titulo' && performance.now() < limite;) await new Promise((r) => setTimeout(r, 20));
  const w = quadro.contentWindow, jogo = w.__jogo; let agora = 0;
  if (!jogo) throw new Error(`o jogo não abriu: ${w.document.body?.innerText}`);
  Object.defineProperty(w, 'devicePixelRatio', { value: d.dpr, configurable: true });
  const pedir = w.requestAnimationFrame.bind(w); w.requestAnimationFrame = () => 0; await new Promise(pedir);   // o quadro que o jogo já tinha pedido sai antes deste. Daqui em diante, o tempo é do teste
  jogo.quadro(agora);
  return { quadro, w, jogo,
    andar(segundos, fps = 60) { for (let i = 0; i < Math.round(segundos * fps); i++) jogo.quadro(agora += 1000 / fps); },
    tecla: (tipo, code) => (w.document.activeElement ?? w.document.body).dispatchEvent(new w.KeyboardEvent(tipo, { code, bubbles: true, cancelable: true })),
    dedo: (tipo, x, y, id = 1) => (w.document.elementFromPoint(x, y) ?? w.document.body).dispatchEvent(new w.PointerEvent(tipo, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })) };
}

export async function apply(ctx, e) {
  localStorage.clear();
  const abertos = []; for (const d of APARELHOS) abertos.push(await abrir(d));
  const fotos = abertos.map((q) => { q.jogo.telas.ir('jogo'); arrumar(q.jogo.estado()); q.jogo.quadro(0); return acharHeroi(q.jogo.tela.canvas, q.jogo.tela.canvas.width, q.jogo.tela.canvas.height); });
  const roteiro = {}, [pc, cel] = abertos, estado = () => pc.jogo.estado();

  const andou = EM_1_S.map((fps) => { arrumar(estado()).heroi.x = 100; pc.jogo.laco.sobra = 0; pc.jogo.quadro(0); pc.tecla('keydown', 'ArrowRight'); let t = 0; for (let i = 0; i < fps; i++) pc.jogo.quadro(t += 1000 / fps); pc.tecla('keyup', 'ArrowRight'); return estado().heroi.x - 100; });
  // Travada de 10 s: 5 passos. Depois, perder o foco no meio da corrida.
  pc.jogo.quadro(0); const antes = estado().tempo; pc.jogo.quadro(10000); roteiro.travada = estado().tempo - antes;
  pc.tecla('keydown', 'ArrowRight'); pc.w.dispatchEvent(new Event('blur')); const parado = estado().tempo; pc.andar(1); roteiro.pausou = pc.jogo.telas.aberta === 'pausa' && estado().tempo === parado;
  pc.tecla('keydown', 'Escape'); const onde = estado().heroi.x; pc.andar(0.5); roteiro.voltouParado = pc.jogo.telas.aberta === 'jogo' && estado().heroi.x === onde;
  pc.tecla('keydown', 'Space'); pc.tecla('keyup', 'Space'); pc.andar(1 / 60); roteiro.toqueCurto = estado().heroi.espera > 0;

  // O som: só nasce no primeiro gesto, uma vez só, e volta depois de a aba ficar escondida. (Aqui o navegador já libera tudo; testes/navegador.mjs confere com o bloqueio ligado.)
  let criados = 0, religou = 0; const Original = cel.w.AudioContext;
  cel.w.AudioContext = class extends Original { constructor() { super(); criados++; } resume() { religou++; return super.resume(); } };
  roteiro.somAntes = cel.jogo.som.ctx === null; cel.dedo('pointerup', 300, 700); cel.jogo.som.dormir(); await cel.jogo.som.ctx.suspend(); religou = 0; cel.dedo('pointerup', 300, 700); roteiro.somDepois = `${criados} criado, ${religou} religado`;
  cel.dedo('pointerdown', 100, 700); cel.dedo('pointermove', 60, 700); const x = cel.jogo.estado().heroi.x; cel.andar(0.5); roteiro.dedo = x - cel.jogo.estado().heroi.x;

  // Uma faixa de toque posta por último na página, como a de input-handling, fica por baixo do menu. E o erro de um anúncio não para o jogo.
  const faixa = Object.assign(cel.w.document.createElement('div'), { style: 'position: fixed; inset: 0' }); cel.w.document.body.append(faixa);
  const porCima = (botao) => { const lugar = botao.getBoundingClientRect(); return cel.w.document.elementFromPoint(lugar.x + 9, lugar.y + 9) === botao; };
  roteiro.porCima = [porCima(cel.w.document.querySelector('#placar button'))]; cel.jogo.telas.ir('pausa'); roteiro.porCima.push(porCima(cel.jogo.telas.botao)); faixa.remove(); cel.jogo.telas.ir('jogo');
  cel.w.dispatchEvent(new cel.w.ErrorEvent('error', { filename: 'https://anuncio.example/sdk.js', message: 'x' })); roteiro.seguiu = cel.jogo.telas.aberta;

  // O celular gira com o jogo aberto.
  Object.assign(cel.quadro.style, { width: '844px', height: '390px' }); cel.andar(1 / 60);
  const t = cel.jogo.tela; roteiro.girou = [t.canvas.width, t.canvas.height, t.a];

  // Perde: o resultado aparece, o recorde fica guardado, e a próxima abertura o mostra.
  const fim = estado(); fim.pontos = 7; fim.morcegos = [{ ...fim.heroi, vx: 0, vy: 0 }]; pc.andar(2 / 60);
  roteiro.fim = [pc.jogo.telas.aberta, pc.w.document.querySelector('#fim [data-recorde]').textContent];
  const outra = await abrir(APARELHOS[0]); roteiro.recorde = outra.w.document.querySelector('#titulo [data-recorde]').textContent;

  // Um lugar só para carregar: diz todos os que faltaram, e decodifica som sem esperar gesto.
  const estragada = 'data:image/png;base64,AAAA', wav = new Uint8Array(44 + 882), v = new DataView(wav.buffer);
  [[0, 0x52494646], [8, 0x57415645], [12, 0x666d7420], [36, 0x64617461]].forEach(([p, n]) => v.setUint32(p, n)); v.setUint32(4, 918, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); v.setUint32(40, 882, true);
  const url = URL.createObjectURL(new Blob([wav])), passos = [];
  roteiro.sons = (await carregar({}, { bip: url }, (k) => passos.push(k))).sons.bip.length; roteiro.passos = passos;
  roteiro.faltou = await carregar({ boa: `${JOGO}arte/heroi.png`, ruim: estragada }, { pior: 'data:audio/wav;base64,AAAA' }).then(() => '', (erro) => erro.message);

  e.medidas = { heroi: fotos.map(({ foto, ...m }) => m), andou, roteiro, telas: abertos.map((q) => q.jogo.tela.canvas.width / q.quadro.clientWidth) };
  e.alturaDoHeroi = 0.5 + (150 - 135) / (844 / (390 / 270));
  montar(ctx, e, fotos.map((f) => f.foto));
  for (const q of [...abertos, outra]) q.quadro.remove();
  localStorage.clear();
}
export const measure = (ctx, e) => structuredClone(e.medidas);

export function check({ antes, depois }) {
  const r = depois.roteiro ?? {}, torto = (m) => Math.max(...m.heroi.map((h) => Math.max(h.l / h.a, h.a / h.l))), n = (x) => x.map((v) => Math.round(v * 100) / 100).join(', ');
  const igual = (m) => Math.max(...m.andou) - Math.min(...m.andou) < 3;
  return [
    { nome: 'o herói é redondo nas três telas, e no canvas esticado não é', ok: torto(depois) < 1.06 && torto(antes) > 1.5, detalhe: `${torto(antes).toFixed(2)} para ${torto(depois).toFixed(2)}` },
    { nome: 'a borda dele é nítida no celular', ok: depois.heroi[1].borda <= 3 && antes.heroi[2].borda > depois.heroi[2].borda, detalhe: `${antes.heroi.map((h) => h.borda)} para ${depois.heroi.map((h) => h.borda)} pixels` },
    { nome: 'o canvas para em 2 pixels por ponto', ok: n(depois.telas ?? []) === '1, 2, 2', detalhe: n(depois.telas ?? []) },
    { nome: 'a 30, 60 e 144 quadros por segundo, o herói anda o mesmo', ok: igual(depois) && Math.abs(depois.andou[1] - 130) < 3 && !igual(antes), detalhe: `${n(antes.andou)} para ${n(depois.andou)}` },
    { nome: 'uma travada de 10 s vira 5 passos', ok: Math.abs(r.travada - 5 / 60) < 1e-9, detalhe: `${r.travada} s` },
    { nome: 'perder o foco pausa, e o tempo para', ok: r.pausou },
    { nome: 'na volta, o herói não anda sozinho', ok: r.voltouParado },
    { nome: 'um toque mais curto que um quadro ainda dá o pique', ok: r.toqueCurto },
    { nome: 'o som nasce no primeiro gesto, uma vez só, e o gesto seguinte religa o que dormiu', ok: r.somAntes && r.somDepois === '1 criado, 1 religado', detalhe: r.somDepois },
    { nome: 'o dedo no lado esquerdo anda', ok: r.dedo > 40, detalhe: `${r.dedo?.toFixed(0)} unidades` },
    { nome: 'a pausa do placar e o menu ficam por cima da faixa de toque', ok: String(r.porCima) === 'true,true', detalhe: String(r.porCima) },
    { nome: 'o erro de um anúncio não para o jogo', ok: r.seguiu === 'jogo', detalhe: r.seguiu },
    { nome: 'girar o celular refaz a tela com o mesmo mundo no lado menor', ok: String(r.girou) === '1688,780,270', detalhe: String(r.girou) },
    { nome: 'a derrota mostra o resultado e guarda o recorde', ok: String(r.fim) === 'fim,7' && r.recorde === '7', detalhe: `${r.fim}, ${r.recorde}` },
    { nome: 'o carregador diz todos os arquivos que faltaram', ok: /AAAA, data:audio|AAAA, data:image/.test(r.faltou) && r.sons === 441 && String(r.passos) === '1', detalhe: r.faltou },
  ];
}
