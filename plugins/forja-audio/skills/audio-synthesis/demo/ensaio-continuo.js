// Dirige um carro por 8 s, quadro a quadro, em um OfflineAudioContext, e mede o que sai: altura, volume e estalo.
import { calarNaAbaEscondida, criarCambio, criarSomDoCarro } from './continuo.js';

const TAXA = 44100, DURA = 8, QUADRO = 1 / 60;
const explosoes = (giro) => giro / 30; // por segundo, com 4 cilindros de 4 tempos: duas a cada volta
/** Acelera de 0 a 32 m/s em 4 s; gás cheio parado na velocidade; sem gás; gás batendo; derrapa rodando de costas, com a velocidade negativa; roda no molhado; desliga. */
const roteiro = (t) => ({
  v: t >= 6 && t < 7.4 ? -32 : Math.min(32, 8 * t), derrapa: t >= 6 && t < 6.6 ? 1 : 0, molhado: t >= 6.9 && t < 7.4 ? 1 : 0, ligado: t < 7.4,
  gas: t < 4.5 ? 1 : t < 5 ? 0 : t < 6 ? Math.floor((t - 5) * 10) % 2 : 0,
});

/** O jeito que sai primeiro: a altura segue a velocidade, sem marchas, e o volume muda no .value. */
const cru = (ctx, sorteio) => {
  const osc = new OscillatorNode(ctx, { type: 'sawtooth' }), filtro = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1500 }), saida = new GainNode(ctx, { gain: 0 });
  osc.connect(filtro).connect(saida).connect(ctx.destination); osc.start(); sorteio();
  return { quadro: ({ v, gas, ligado }) => { osc.frequency.value = 30 + 6 * v; saida.gain.value = ligado ? 0.05 + 0.2 * gas : 0; return { giro: 0, marcha: 1 }; }, parar() {} };
};

export async function dirigir(comTecnica, sorteio) {
  const ctx = new OfflineAudioContext(1, DURA * TAXA, TAXA), carro = comTecnica ? criarSomDoCarro(ctx, ctx.destination, { sorteio }) : cru(ctx, sorteio), estados = [];
  estados.push(carro.quadro(roteiro(0), QUADRO));
  for (let q = 1; q < DURA / QUADRO; q++) ctx.suspend(q * QUADRO).then(() => { // o laço do jogo, no relógio do áudio
    const t = q * QUADRO;
    if (t < 7.8) estados.push(carro.quadro(roteiro(t), QUADRO)); else if (t < 7.8 + QUADRO) carro.parar();
    ctx.resume();
  });
  return { som: (await ctx.startRendering()).getChannelData(0), estados, ventos: comTecnica ? await soVento(sorteio) : [0, 0] };
}
/** O volume do vento a 10 e a 58 m/s, com o motor calado para não cobrir. */
async function soVento(sorteio) {
  const db = [];
  for (const v of [10, 58]) {
    const ctx = new OfflineAudioContext(1, 0.6 * TAXA, TAXA);
    criarSomDoCarro(ctx, ctx.destination, { sorteio, volume: 0 }).quadro({ v, gas: 0 }, QUADRO);
    db.push(volume((await ctx.startRendering()).getChannelData(0), 0.4, 0.6));
  }
  return db;
}

const volume = (s, de, ate) => { let e = 0; const a = Math.round(de * TAXA), b = Math.round(ate * TAXA); for (let i = a; i < b; i++) e += s[i] * s[i]; return 10 * Math.log10(Math.max(1e-12, e / (b - a))); };
/** O maior degrau na inclinação da onda: um salto de volume aparece aqui, e o som normal dá a base. */
const quebra = (s, de, ate) => { let m = 0; for (let i = Math.round(de * TAXA); i < ate * TAXA; i++) m = Math.max(m, Math.abs(s[i - 1] - 2 * s[i] + s[i + 1])); return m; };
/** Energia de uma faixa de frequências em volta de t, em dB. */
const faixa = (s, de, ate, t, janela = 0.2) => {
  let e = 0; const n = Math.round(janela * TAXA), i0 = Math.round((t - janela / 2) * TAXA);
  for (let hz = de; hz <= ate; hz += 5) { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = 2 * Math.PI * hz * i / TAXA, x = s[i0 + i] * (1 - Math.cos(2 * Math.PI * i / n)); a += x * Math.cos(w); b += x * Math.sin(w); } e += (a * a + b * b) / (n * n); }
  return 10 * Math.log10(Math.max(1e-12, e));
};
/** A frequência mais forte entre 25 e 250 Hz. O som entra com uma amostra em cada 16, já na média delas: sobra para medir grave, e é 16 vezes mais rápido. */
function altura(s, t, janela = 0.12) {
  const n = Math.round(janela * TAXA / 16), i0 = Math.round((t - janela / 2) * TAXA), x = Float64Array.from({ length: n }, (_, i) => { let m = 0; for (let k = 0; k < 16; k++) m += s[i0 + i * 16 + k]; return m * (1 - Math.cos(2 * Math.PI * i / n)); });
  const forca = (hz) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = 2 * Math.PI * hz * i * 16 / TAXA; a += x[i] * Math.cos(w); b += x[i] * Math.sin(w); } return Math.hypot(a, b); };
  const maior = (de, ate, passo) => { let melhor = de, f = 0; for (let hz = de; hz < ate; hz += passo) { const g = forca(hz); if (g > f) { f = g; melhor = hz; } } return melhor; };
  const perto = maior(25, 250, 1);
  return maior(perto - 1, perto + 1, 0.1);
}

/** Velocidade tremendo 3% em volta da troca, por 5 s: quantas vezes a marcha muda. */
function trocasNoLimite() {
  const cambio = criarCambio(); let antes = 1, trocas = 0;
  for (let q = 0; q < 300; q++) { const { marcha } = cambio(14 * (1 + 0.03 * Math.sin(q * 0.4)), 1, QUADRO); trocas += marcha !== antes; antes = marcha; }
  return trocas;
}
/** A marcha depois de 1 s a 40 m/s, e depois de 1 s a 5 m/s. */
function subirEDescer() {
  const cambio = criarCambio();
  return [40, 5].map((v) => { let marcha; for (let q = 0; q < 60; q++) ({ marcha } = cambio(v, 0, QUADRO)); return marcha; }).join(' ');
}

/** O que o contexto recebe quando a aba some e quando volta. */
function esconderEVoltar() {
  const pedidos = [];
  let pausado = false;
  calarNaAbaEscondida({ suspend: () => pedidos.push('suspend'), resume: () => pedidos.push('resume') }, () => pausado);
  for (const hidden of [true, false, true, false]) { Object.defineProperty(document, 'hidden', { value: hidden, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); pausado ||= !hidden; } // na segunda volta, o jogo está na pausa
  delete document.hidden;
  return pedidos.join(' ');
}

export function medir({ som: s, estados, ventos }) {
  const linha = []; for (let t = 0.1; t < 4.4; t += 0.05) linha.push([t, altura(s, t)]);
  const esperado = (t) => explosoes(estados[Math.max(0, Math.round((t - 0.04) / QUADRO))].giro);
  return {
    linha, volumes: Array.from({ length: 398 }, (_, i) => [0.02 * i, volume(s, 0.02 * i, 0.02 * i + 0.04)]), fixa: altura(s, 4.25, 0.4), fixaEsperada: explosoes(estados[Math.round(4.25 / QUADRO)].giro),
    erro: Math.max(...linha.filter(([t]) => [1, 1.5, 2.3, 2.9, 3.6].some((x) => Math.abs(t - x) < 0.01)).map(([t, hz]) => Math.abs(hz / esperado(t) - 1))), // fora das trocas
    troca: altura(s, 2.05, 0.08) / altura(s, 1.7, 0.08), marchas: Math.max(...estados.map((e) => e.marcha)), trocas: trocasNoLimite(), marchasDoFreio: subirEDescer(),
    gas: volume(s, 4.2, 4.5) - volume(s, 4.75, 5), buraco: volume(s, 1.82, 1.9) - volume(s, 1.6, 1.7), estalo: quebra(s, 5, 6) / quebra(s, 4.1, 4.45),
    pneu: faixa(s, 1300, 1550, 6.4) - faixa(s, 1300, 1550, 4.8), agua: faixa(s, 5000, 5250, 7.2) - faixa(s, 5000, 5250, 4.8), costas: altura(s, 6.75, 0.2) / altura(s, 4.85, 0.2), ventos, fim: volume(s, 7.7, 7.8), aba: esconderEVoltar(),
  };
}

export function conferir(a, d) {
  const v = (x, n = 1) => x.toFixed(n).replace('.', ',');
  return [
    { nome: 'a altura do motor é o número de explosões por segundo', ok: Math.abs(d.fixa / d.fixaEsperada - 1) < 0.005 && d.erro < 0.03, detalhe: `na velocidade fixa, ${v(d.fixa)} Hz, e a conta dá ${v(d.fixaEsperada)}; acelerando, erra até ${v(d.erro * 100)}%` },
    { nome: 'a cada marcha o som cai e volta a subir', ok: a.troca > 1.05 && d.troca < 0.75 && d.marchas === 3, detalhe: `0,3 s depois da troca, a altura é ${v(a.troca, 2)} -> ${v(d.troca, 2)} da de antes; chegou à marcha ${d.marchas}` },
    { nome: 'na velocidade da troca, a marcha não fica indo e voltando', ok: d.trocas === 1, detalhe: `velocidade tremendo 3% por 5 s: ${d.trocas} troca` },
    { nome: 'ao frear, as marchas descem', ok: d.marchasDoFreio === '4 1', detalhe: `a 40 e depois a 5 m/s: marchas ${d.marchasDoFreio}` },
    { nome: 'o motor sobe de volume com o gás', ok: d.gas > 5 && d.gas < 9, detalhe: `${v(d.gas)} dB` },
    { nome: 'na troca de marcha a força some por um instante', ok: d.buraco < -5, detalhe: `${v(d.buraco)} dB` },
    { nome: 'o gás batendo não estala', ok: a.estalo > 5 && d.estalo < 1.2, detalhe: `maior quebra da onda, contra a do motor em gás cheio: ${v(a.estalo)} -> ${v(d.estalo)} vezes` },
    { nome: 'o pneu chia quando derrapa, e a água só no molhado', ok: d.pneu > 10 && d.agua > 10, detalhe: `na faixa de cada um, ${v(d.pneu)} e ${v(d.agua)} dB acima do carro rodando seco` },
    { nome: 'o vento cresce com o quadrado da velocidade', ok: d.ventos[1] > -50 && d.ventos[1] - d.ventos[0] > 24, detalhe: `${v(d.ventos[0])} dB a 10 m/s e ${v(d.ventos[1])} dB a 58; a conta dá 31 a mais` },
    { nome: 'de costas ou de ré, o carro soa como de frente', ok: Math.abs(d.costas - 1) < 0.02, detalhe: `a -32 m/s, a altura do motor é ${v(d.costas, 2)} da de 32 m/s` },
    { nome: 'a aba escondida cala o som, e a volta liga de novo', ok: d.aba === 'suspend resume suspend', detalhe: `${d.aba}; na segunda volta, o jogo estava na pausa` },
    { nome: 'o motor cala quando desliga', ok: d.fim < -60, detalhe: `${v(d.fim)} dB` },
  ];
}

/** O gráfico do antes e do depois, em cima a altura e embaixo o volume. */
export function desenharContinuo(a, d) {
  const tela = document.createElement('canvas'), W = tela.width = 960, H = tela.height = 440, g = tela.getContext('2d'), x = (t) => 70 + t / DURA * (W - 90);
  g.fillStyle = '#12161d'; g.fillRect(0, 0, W, H); g.font = '15px sans-serif';
  const curva = (cor, grossa, pontos) => { g.strokeStyle = cor; g.lineWidth = grossa; g.beginPath(); for (const [px, py] of pontos) g.lineTo(px, py); g.stroke(); };
  const texto = (cor, s, px, py) => { g.fillStyle = cor; g.fillText(s, px, py); };
  const yHz = (hz) => 230 - hz / 240 * 190, yDb = (db) => 400 - Math.max(0, db + 45) * 4;
  for (const hz of [50, 100, 150, 200]) { curva('#2c3542', 1, [[70, yHz(hz)], [x(4.4), yHz(hz)]]); texto('#77818f', `${hz} Hz`, 14, yHz(hz) + 5); }
  curva('#77818f', 3, a.linha.map(([t, hz]) => [x(t), yHz(hz)])); curva('#ffb454', 4, d.linha.map(([t, hz]) => [x(t), yHz(hz)]));
  texto('#ffb454', 'com marchas: a altura cai a cada troca e volta a subir', x(4.5), 90); texto('#77818f', 'sem marchas: sobe para sempre', x(4.5), 115);
  ['1ª', '2ª', '3ª'].forEach((m, i) => texto('#ffb454', m, x([0.4, 2.3, 3.5][i]), yHz([115, 165, 175][i])));
  curva('#77818f', 2, a.volumes.map(([t, db]) => [x(t), yDb(db)])); curva('#5aa9ff', 3, d.volumes.map(([t, db]) => [x(t), yDb(db)]));
  texto('#5aa9ff', 'volume', 14, 300);
  for (const [t, s] of [[0.3, 'gás cheio'], [4.5, 'solta'], [5.05, 'gás batendo'], [6.05, 'derrapa'], [6.85, 'molhado'], [7.45, 'desliga']]) texto('#cfd6df', s, x(t), 428);
  return tela.toDataURL('image/jpeg', 0.85);
}
