// Sons renderizados com OfflineAudioContext, sem e com a receita da skill: quatro pulos, seis moedas por cima da escala da música, a emenda de uma música em laço,
// a corda dedilhada e um carro dirigido por 8 s (o gráfico dele sai em demo/motor.jpg).
import { pulo } from './pulo.js';
import { criarCorda, criarEscada, criarLaco, moeda, nota, sortear } from './musical.js';
import { conferir, desenharContinuo, dirigir, medir } from './ensaio-continuo.js';

export const meta = { titulo: 'Som por código', legendaAntes: 'liga e desliga, moeda sorteada', legendaDepois: 'envelope, moeda na escala' };

const TAXA = 44100, DURA = 1.2, DISPAROS = [0.02, 0.32, 0.62, 0.92], SOM = 0.23;

const cru = (ctx, quando) => {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = 'square'; osc.frequency.value = 430; g.gain.value = 0.3;
  osc.connect(g).connect(ctx.destination);
  osc.start(quando); osc.stop(quando + SOM);
};

// Seis moedas: cinco seguidas, uma pausa e mais uma. As linhas da escala vão de lá 5 (nota 81) para cima.
const MOEDAS = [0.02, 0.42, 0.82, 1.22, 1.62, 3.2], ESCALA = [81, 84, 86, 88, 91], hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
async function renderizarMoedas(alturaEm) {
  const ctx = new OfflineAudioContext(1, 3.6 * TAXA, TAXA);
  for (const t of MOEDAS) moeda(ctx, ctx.destination, alturaEm(t), t);
  const s = (await ctx.startRendering()).getChannelData(0);
  return MOEDAS.map((t) => 69 + 12 * Math.log2(altura(s, t + 0.005, t + 0.068) / 440)); // em notas MIDI: 0,01 é 1 centésimo de semitom
}

const VOLTA = 2;
// trecho: tema
const TEMA = [57, 64, 69, 72, 53, 60, 69, 67]; // notas MIDI, uma a cada 0,25 s: um compasso de 4 a 120 BPM
const tema = (ctx, destino, t0) => TEMA.forEach((n, i) => nota(ctx, destino, { hz: 440 * 2 ** ((n - 69) / 12), quando: t0 + i * 0.25, dura: 0.9 })); // a última passa 0,65 s do fim da volta
// fim: tema
/** Três voltas da música: em laço, e tocada direto, para comparar. */
async function renderizarMusica(ligar) {
  const ctx = new OfflineAudioContext(1, 3 * VOLTA * TAXA, TAXA);
  await ligar(ctx);
  return (await ctx.startRendering()).getChannelData(0);
}

async function renderizar(tocar) {
  const ctx = new OfflineAudioContext(1, DURA * TAXA, TAXA), criar = ctx.createOscillator.bind(ctx); let parados = 0;
  ctx.createOscillator = () => { const o = criar(); o.addEventListener('ended', () => parados++); return o; };
  for (const t of DISPAROS) tocar(ctx, t);
  // O navegador avisa que um som parou na ordem em que eles param. Este, mudo, para por último: quando o aviso dele chega, os outros já chegaram.
  const ultimo = new ConstantSourceNode(ctx, { offset: 0 }), avisou = new Promise((ok) => { ultimo.onended = ok; });
  ultimo.connect(ctx.destination); ultimo.start(); ultimo.stop(DURA - 0.01);
  const som = (await ctx.startRendering()).getChannelData(0); await avisou;
  return { som, parados };
}

/** Frequência entre dois instantes, pelos cruzamentos de zero para cima. */
function altura(s, de, ate) {
  const zeros = [];
  for (let i = Math.round(de * TAXA); i < ate * TAXA; i++) if (s[i] <= 0 && s[i + 1] > 0) zeros.push(i + s[i] / (s[i] - s[i + 1]));
  return zeros.length > 1 ? (zeros.length - 1) * TAXA / (zeros.at(-1) - zeros[0]) : 0;
}
/** Quanto a onda quebra em volta de t: a inclinação normal dela não conta. */
const quebra = (s, t) => { let m = 0; for (let i = Math.round(t * TAXA) - 4; i < t * TAXA + 4; i++) m = Math.max(m, Math.abs(s[i - 1] - 2 * s[i] + s[i + 1])); return m; };
const pico = (s, de, ate) => { let m = 0; for (let i = Math.round(de * TAXA); i < ate * TAXA; i++) m = Math.max(m, Math.abs(s[i])); return m; };

function desenhar({ tela, textura, som: s, moedas, musica, direta, emenda }) {
  const g = tela.getContext('2d'), W = 640, H = 360, x0 = 96, larg = W - x0 - 10;
  g.fillStyle = '#12161d'; g.fillRect(0, 0, W, H);
  const rotulo = (cor, x, y, ...linhas) => { g.font = 'bold 13px sans-serif'; g.fillStyle = cor; linhas.forEach((l, i) => g.fillText(l, x, y + i * 16)); };
  const linha = (y, a = x0, b = x0 + larg) => { g.strokeStyle = '#5b6980'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke(); g.setLineDash([]); };
  const curva = (cor, grossa, n, a, b, y) => { g.strokeStyle = cor; g.lineWidth = grossa; g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(a + i * (b - a) / n, y(i)); g.stroke(); };
  rotulo('#5aa9ff', 8, 72, 'quatro', 'pulos');
  for (let x = 0; x < larg; x++) { const m = pico(s, x / larg * DURA, (x + 1) / larg * DURA); g.fillStyle = '#5aa9ff'; g.fillRect(x0 + x, 78 - m * 100, 1, Math.max(1, m * 200)); }
  rotulo('#ffb454', 8, 142, 'os últimos', '40 ms');
  linha(148, x0, 340);
  const ini = (DISPAROS[0] + SOM - 0.036) * TAXA;
  curva('#ffb454', 2, 0.04 * TAXA, x0, 340, (i) => 148 - s[Math.round(ini + i)] * 100);
  rotulo('#7fe08a', 352, 142, 'o tom', 'sobe');
  g.strokeStyle = '#7fe08a'; g.lineWidth = 3;
  for (const [k, t] of DISPAROS.entries()) {
    g.beginPath();
    for (let q = 0; q < 20; q++) { const t1 = t + 0.002 + q * 0.01, f = altura(s, t1, t1 + 0.013); if (f) g.lineTo(405 + k * 56 + q * 2.4, 185 - f / 700 * 72); }
    g.stroke();
  }
  rotulo('#ffe27a', 8, 226, 'moedas, e as', 'notas do tom');
  const yDe = (n) => 276 - (n - 80) * 5.6;
  for (const n of ESCALA) linha(yDe(n));
  for (const [i, n] of moedas.entries()) { g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x0 + 30 + MOEDAS[i] / 3.6 * larg, yDe(n), 6, 0, 7); g.fill(); }
  rotulo('#ff8f6b', 8, 316, 'a emenda', 'da música');
  const n = 0.05 * TAXA, e = Math.round(emenda * TAXA - n / 2);
  curva('#77818f', 5, n, x0, x0 + larg, (i) => 320 - direta[e + i] * 95);
  curva('#ff8f6b', 2, n, x0, x0 + larg, (i) => 320 - musica[e + i] * 95);
  textura.needsUpdate = true;
}

export async function setup(ctx) {
  const { THREE, scene } = ctx, tela = document.createElement('canvas');
  tela.width = 640; tela.height = 360;
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: textura })));
  ctx.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const sorteio = ctx.criarRng(3), dura = VOLTA + 0.7, direta = await renderizarMusica((audio) => { for (const t0 of [0, VOLTA, 2 * VOLTA]) tema(audio, audio.destination, t0); });
  const musica = await renderizarMusica(async (audio) => { // uma volta gravada com a cauda, e o laço cortado no fim do compasso
    const off = new OfflineAudioContext(1, dura * TAXA, TAXA);
    tema(off, off.destination, 0);
    const f = new AudioBufferSourceNode(audio, { buffer: await off.startRendering(), loop: true, loopStart: 0, loopEnd: VOLTA });
    f.connect(audio.destination); f.start(0);
  });
  const estado = { tela, textura, direta, musica, emenda: VOLTA, moedas: await renderizarMoedas(() => hz(81) * sortear(sorteio)), continuo: medir(await dirigir(false, sorteio)), cordas: [], ...await renderizar(cru) };
  desenhar(estado);
  return estado;
}

export async function apply(ctx, estado) {
  Object.assign(estado, await renderizar((audio, quando) => {
    const efeitos = new GainNode(audio, { gain: 0.5 }); // o volume dos efeitos, pela metade: o pico de 0,6 sai em 0,3
    efeitos.connect(audio.destination);
    pulo(audio, { volume: 0.6, quando, destino: efeitos, sorteio: ctx.rng });
  }));
  estado.moedas = await renderizarMoedas(criarEscada({ tonica: 81 }));
  estado.musica = await renderizarMusica(async (audio) => (await criarLaco(audio, audio.destination, VOLTA, tema)).start(0));
  estado.cru = estado.continuo;
  estado.continuo = medir(await dirigir(true, ctx.criarRng(5)));
  estado.cordas = [110, 440, 1318.5].map((f) => desvioDaCorda(f, ctx.criarRng(5)));
  estado.emenda = 2 * VOLTA; // a primeira volta toca uma vez, e a segunda se repete: a primeira emenda é no fim dela
  desenhar(estado);
}

/** Quantos centésimos de semitom a corda está longe da nota: compara o som com ele mesmo quatro ondas depois. */
function desvioDaCorda(hz, sorteio) {
  const s = criarCorda(new OfflineAudioContext(1, 1, TAXA), hz, { sorteio }).getChannelData(0), p = 4 * TAXA / hz, ini = Math.floor(p * 0.94), c = [];
  let soma = 0, forca = 0; const ondas = Math.round(5 * p); // vinte ondas inteiras: a média delas é o degrau
  for (let i = 0; i < ondas; i++) { soma += s[6000 + i]; forca += s[6000 + i] ** 2; }
  for (let n = ini; n < p * 1.06 + 1; n++) { let e = 0; for (let i = 6000; i < 8000; i++) e += s[i] * s[i + n]; c.push(e); }
  const k = c.indexOf(Math.max(...c.slice(1, -1)));
  return { surdo: soma ** 2 / forca / ondas, desvio: 1200 * Math.log2(p / (ini + k + (c[k - 1] - c[k + 1]) / (2 * (c[k - 1] - 2 * c[k] + c[k + 1])))), queda: 20 * Math.log10(pico(s, 0.1, 0.2) / pico(s, 0.7, 0.8)), pontas: Math.max(Math.abs(s[0]), Math.abs(s.at(-1))) };
}

/** O que acontece ao pedir uma rampa exponencial até zero. */
function rampaAteZero() {
  try { new OfflineAudioContext(1, 100, TAXA).createGain().gain.exponentialRampToValueAtTime(0, 0.001); return 'aceitou'; } catch (e) { return e.name; }
}

export function measure(ctx, { som: s, parados, moedas, musica, direta, emenda, continuo, cru: semMarchas, cordas }) {
  const fins = DISPAROS.map((t) => altura(s, t + 0.182, t + 0.215));
  return {
    continuo, cordas, paineis: semMarchas && { motor: desenharContinuo(semMarchas, continuo) },
    comeca: Math.max(...DISPAROS.map((t) => pico(s, t, t + 0.0005))),
    termina: Math.max(...DISPAROS.map((t) => pico(s, t + SOM - 0.002, t + SOM))),
    pico: pico(s, 0, DURA),
    fimDaSubida: 20 * Math.log10(pico(s, DISPAROS[0] + 0.16, DISPAROS[0] + 0.18) / pico(s, 0, DURA)),
    subida: DISPAROS.map((t, i) => fins[i] / altura(s, t, t + 0.012)),
    fins, parados, zero: rampaAteZero(),
    moedas, fora: Math.max(...moedas.map((n) => 100 * Math.min(...ESCALA.flatMap((e) => [e, e + 12]).map((e) => Math.abs(n - e))))), // em centésimos de semitom
    diferenca: musica.reduce((m, x, i) => Math.max(m, Math.abs(x - direta[i])), 0), quebra: quebra(musica, emenda) / quebra(direta, emenda),
  };
}

export function check({ antes, depois: d }) {
  const f = (x) => x.toFixed(4), v = (x) => x.toFixed(1).replace('.', ','), notas = (l) => l.map(v).join(' '), maior = Math.max(...d.fins), menor = Math.min(...d.fins);
  return [
    { nome: 'o som começa sem estalo', ok: antes.comeca > 0.2 && d.comeca < 0.05, detalhe: `volume no primeiro meio milissegundo: ${f(antes.comeca)} -> ${f(d.comeca)}` },
    { nome: 'o som termina sem estalo', ok: antes.termina > 0.2 && d.termina < 0.005, detalhe: `volume ao parar: ${f(antes.termina)} -> ${f(d.termina)}` },
    { nome: 'o tom sobe durante o pulo', ok: Math.abs(antes.subida[0] - 1) < 0.02 && d.subida.every((x) => x > 2.2), detalhe: `termina ${d.subida[0].toFixed(1)} vezes mais agudo do que começa` },
    { nome: 'cada disparo sai em outra altura, até 5% para cada lado', ok: menor > 620 * 0.95 - 3 && maior < 620 * 1.05 + 3 && maior / menor > 1.02, detalhe: `${d.fins.map((x) => x.toFixed(0)).join(', ')} Hz no fim` },
    { nome: 'o pico é o volume pedido', ok: Math.abs(d.pico - 0.3) < 0.04, detalhe: `pedido 0,6 em um grupo a meio volume, e saiu ${d.pico.toFixed(2)}` },
    { nome: 'a subida do tom continua audível até o fim', ok: d.fimDaSubida > -24, detalhe: `aos 0,17 s, ${d.fimDaSubida.toFixed(0)} dB em relação ao pico` },
    { nome: 'todo oscilador para', ok: d.parados === DISPAROS.length, detalhe: `${d.parados} de ${DISPAROS.length}` },
    { nome: 'a moeda cai sempre em uma nota do tom', ok: antes.fora > 40 && d.fora < 5, detalhe: `a mais longe fica a ${antes.fora.toFixed(0)} -> ${d.fora.toFixed(0)} centésimos de semitom` },
    { nome: 'moedas seguidas sobem a escala, e a pausa recomeça', ok: d.moedas.every((n, i) => Math.abs(n - [...ESCALA, ESCALA[0]][i]) < 0.05), detalhe: `notas MIDI ${notas(antes.moedas)} -> ${notas(d.moedas)}` },
    { nome: 'a música em laço emenda sem estalo e com a cauda', ok: antes.diferenca > 0.05 && antes.quebra > 5 && d.diferenca < 0.001 && d.quebra < 1.1, detalhe: `diferença para a música tocada direto: ${f(antes.diferenca)} -> ${f(d.diferenca)}; quebra da onda na emenda, contra a normal: ${v(antes.quebra)} -> ${v(d.quebra)} vezes` },
    { nome: 'a corda dedilhada sai afinada', ok: d.cordas.length === 3 && d.cordas.every((c) => Math.abs(c.desvio) < 1), detalhe: `em 110, 440 e 1318 Hz, erra ${d.cordas.map((c) => v(Math.abs(c.desvio))).join(', ')} centésimos de semitom` },
    { nome: 'a corda some no tempo pedido e não estala nas pontas', ok: d.cordas.length === 3 && d.cordas.every((c, i) => c.queda > 26 && c.queda < [45, 55, 70][i] && c.pontas < 0.01), detalhe: `60 dB em 1,2 s dão 30 em 0,6 s, e saíram ${d.cordas.map((c) => v(c.queda)).join(', ')}: a aguda some antes` },
    { nome: 'a corda não carrega um degrau surdo', ok: d.cordas.length === 3 && d.cordas.every((c) => c.surdo < 0.01), detalhe: `parte da força que não se ouve: ${d.cordas.map((c) => v(c.surdo * 100)).join(', ')}%` },
    ...conferir(antes.continuo, d.continuo),
    { nome: 'a rampa exponencial dá erro com zero', ok: d.zero === 'RangeError', detalhe: d.zero },
  ];
}
