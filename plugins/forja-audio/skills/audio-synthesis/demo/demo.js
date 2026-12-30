// Quatro pulos renderizados com OfflineAudioContext, sem e com a receita da skill: a onda inteira, o fim do primeiro som de perto e a altura ao longo do tempo.
import { pulo } from './pulo.js';

export const meta = { titulo: 'Pulo por código', legendaAntes: 'oscilador ligado e desligado', legendaDepois: 'envelope, tom que sobe, altura sorteada' };

const TAXA = 44100, DURA = 1.2, DISPAROS = [0.02, 0.32, 0.62, 0.92], SOM = 0.23;

const cru = (ctx, quando) => {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = 'square'; osc.frequency.value = 430; g.gain.value = 0.3;
  osc.connect(g).connect(ctx.destination);
  osc.start(quando); osc.stop(quando + SOM);
};

async function renderizar(tocar) {
  const ctx = new OfflineAudioContext(1, DURA * TAXA, TAXA);
  const criar = ctx.createOscillator.bind(ctx), parados = [];
  ctx.createOscillator = () => { const o = criar(); parados.push(new Promise((ok) => { o.onended = () => ok(1); setTimeout(ok, 1000, 0); })); return o; };
  for (const t of DISPAROS) tocar(ctx, t);
  const som = (await ctx.startRendering()).getChannelData(0);
  return { som, parados: (await Promise.all(parados)).reduce((a, b) => a + b, 0) };
}

/** Frequência entre dois instantes, pelos cruzamentos de zero para cima. */
function altura(s, de, ate) {
  const zeros = [];
  for (let i = Math.round(de * TAXA); i < ate * TAXA; i++) if (s[i] <= 0 && s[i + 1] > 0) zeros.push(i + s[i] / (s[i] - s[i + 1]));
  return zeros.length > 1 ? (zeros.length - 1) * TAXA / (zeros.at(-1) - zeros[0]) : 0;
}
const pico = (s, de, ate) => { let m = 0; for (let i = Math.round(de * TAXA); i < ate * TAXA; i++) m = Math.max(m, Math.abs(s[i])); return m; };

function desenhar({ tela, textura, som: s }) {
  const g = tela.getContext('2d'), W = 640, H = 360, x0 = 96, larg = W - x0 - 10;
  g.fillStyle = '#12161d'; g.fillRect(0, 0, W, H);
  g.font = 'bold 14px sans-serif';
  const rotulo = (cor, y, ...linhas) => { g.fillStyle = cor; linhas.forEach((l, i) => g.fillText(l, 8, y + i * 17)); };
  const linha = (y) => { g.strokeStyle = '#3a4452'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + larg, y); g.stroke(); g.setLineDash([]); };
  rotulo('#5aa9ff', 90, 'a onda');
  for (let x = 0; x < larg; x++) { const m = pico(s, x / larg * DURA, (x + 1) / larg * DURA); g.fillStyle = '#5aa9ff'; g.fillRect(x0 + x, 90 - m * 100, 1, Math.max(1, m * 200)); }
  rotulo('#ffb454', 185, 'os últimos', '40 ms');
  linha(192);
  g.strokeStyle = '#ffb454'; g.lineWidth = 2; g.beginPath();
  const ini = (DISPAROS[0] + SOM - 0.036) * TAXA, n = 0.04 * TAXA;
  for (let i = 0; i < n; i++) g.lineTo(x0 + i * larg / n, 192 - s[Math.round(ini + i)] * 110);
  g.stroke();
  rotulo('#7fe08a', 295, 'a altura');
  for (const hz of [240, 620]) { linha(350 - hz / 700 * 100); g.fillStyle = '#8a96a6'; g.font = '11px sans-serif'; g.fillText(`${hz} Hz`, x0 - 38, 354 - hz / 700 * 100); }
  g.strokeStyle = '#7fe08a'; g.lineWidth = 3;
  for (const t of DISPAROS) {
    g.beginPath();
    for (let k = 0; k < 20; k++) { const t1 = t + 0.002 + k * 0.01, hz = altura(s, t1, t1 + 0.013); if (hz) g.lineTo(x0 + t1 / DURA * larg, 350 - hz / 700 * 100); }
    g.stroke();
  }
  textura.needsUpdate = true;
}

export async function setup(ctx) {
  const { THREE, scene } = ctx, tela = document.createElement('canvas');
  tela.width = 640; tela.height = 360;
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: textura })));
  ctx.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const estado = { tela, textura, ...await renderizar(cru) };
  desenhar(estado);
  return estado;
}

export async function apply(ctx, estado) {
  Object.assign(estado, await renderizar((audio, quando) => {
    const efeitos = new GainNode(audio, { gain: 0.5 }); // o volume dos efeitos, pela metade: o pico de 0,6 sai em 0,3
    efeitos.connect(audio.destination);
    pulo(audio, { volume: 0.6, quando, destino: efeitos, sorteio: ctx.rng });
  }));
  desenhar(estado);
}

/** O que acontece ao pedir uma rampa exponencial até zero. */
function rampaAteZero() {
  try { new OfflineAudioContext(1, 100, TAXA).createGain().gain.exponentialRampToValueAtTime(0, 0.001); return 'aceitou'; } catch (e) { return e.name; }
}

export function measure(ctx, { som: s, parados }) {
  const fins = DISPAROS.map((t) => altura(s, t + 0.182, t + 0.215));
  return {
    comeca: Math.max(...DISPAROS.map((t) => pico(s, t, t + 0.0005))),
    termina: Math.max(...DISPAROS.map((t) => pico(s, t + SOM - 0.002, t + SOM))),
    pico: pico(s, 0, DURA),
    fimDaSubida: 20 * Math.log10(pico(s, DISPAROS[0] + 0.16, DISPAROS[0] + 0.18) / pico(s, 0, DURA)),
    subida: DISPAROS.map((t, i) => fins[i] / altura(s, t, t + 0.012)),
    fins, parados, zero: rampaAteZero(),
  };
}

export function check({ antes, depois: d }) {
  const f = (x) => x.toFixed(4), maior = Math.max(...d.fins), menor = Math.min(...d.fins);
  return [
    { nome: 'o som começa sem estalo', ok: antes.comeca > 0.2 && d.comeca < 0.05, detalhe: `volume no primeiro meio milissegundo: ${f(antes.comeca)} -> ${f(d.comeca)}` },
    { nome: 'o som termina sem estalo', ok: antes.termina > 0.2 && d.termina < 0.005, detalhe: `volume ao parar: ${f(antes.termina)} -> ${f(d.termina)}` },
    { nome: 'o tom sobe durante o pulo', ok: Math.abs(antes.subida[0] - 1) < 0.02 && d.subida.every((x) => x > 2.2), detalhe: `termina ${d.subida[0].toFixed(1)} vezes mais agudo do que começa` },
    { nome: 'cada disparo sai em outra altura, até 5% para cada lado', ok: menor > 620 * 0.95 - 3 && maior < 620 * 1.05 + 3 && maior / menor > 1.02, detalhe: `${d.fins.map((x) => x.toFixed(0)).join(', ')} Hz no fim` },
    { nome: 'o pico é o volume pedido', ok: Math.abs(d.pico - 0.3) < 0.04, detalhe: `pedido 0,6 em um grupo a meio volume, e saiu ${d.pico.toFixed(2)}` },
    { nome: 'a subida do tom continua audível até o fim', ok: d.fimDaSubida > -24, detalhe: `aos 0,17 s, ${d.fimDaSubida.toFixed(0)} dB em relação ao pico` },
    { nome: 'todo oscilador para', ok: d.parados === DISPAROS.length, detalhe: `${d.parados} de ${DISPAROS.length}` },
    { nome: 'a rampa exponencial dá erro com zero', ok: d.zero === 'RangeError', detalhe: d.zero },
  ];
}
