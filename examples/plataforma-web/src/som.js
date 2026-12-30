// Som e música sem nenhum arquivo: tudo é oscilador, ruído e envelope (skills audio-synthesis, sound-mix e adaptive-music).
// A música tem três camadas que tocam juntas: a base sempre, uma de dia e outra de noite. Virar a hora só troca o volume delas.
const dB = (x) => 10 ** (x / 20), hz = (nota) => 440 * 2 ** ((nota - 69) / 12);
const BATIDA = 60 / 104, OITAVO = BATIDA / 2;
export const VOLTA = BATIDA * 32;                                    // 8 compassos de 4 batidas
const TAXA = 32000;

// Uma linha por compasso. Números são notas MIDI (60 é o dó central); 0 é silêncio.
const BAIXO = [41, 40, 38, 46, 45, 46, 43, 48];
const ACORDE = [[65, 69, 72], [64, 67, 72], [62, 65, 69], [62, 65, 70], [60, 65, 69], [62, 65, 70], [62, 65, 70], [64, 67, 70]];
const MELODIA = [
  [77, 0, 76, 72, 0, 72, 74, 76], [76, 0, 72, 67, 0, 0, 67, 72], [74, 0, 77, 74, 0, 69, 72, 74], [70, 0, 74, 77, 0, 0, 0, 0],
  [81, 0, 79, 77, 0, 77, 79, 81], [79, 0, 77, 74, 0, 0, 74, 77], [82, 0, 81, 79, 0, 77, 74, 70], [72, 0, 76, 79, 0, 0, 0, 0],
];

/** Uma nota. Começa e termina em zero, para não estalar; a queda exponencial para em 4% do volume, e só então vai a zero. */
function nota(ctx, saida, { quando = ctx.currentTime, de, ate = de, dura = 0.2, volume = 0.3, onda = 'triangle', ataque = 0.005 }) {
  const osc = new OscillatorNode(ctx, { type: onda, frequency: de }), g = new GainNode(ctx, { gain: 0 }), fim = quando + dura;
  osc.frequency.setValueAtTime(de, quando);
  if (ate !== de) osc.frequency.exponentialRampToValueAtTime(ate, fim);
  g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(volume, quando + ataque);
  g.gain.exponentialRampToValueAtTime(volume * 0.04, fim - 0.01); g.gain.linearRampToValueAtTime(0, fim);
  osc.connect(g).connect(saida); osc.start(quando); osc.stop(fim + 0.01);
}
let ruido;                                                          // um buffer só, reaproveitado
function sopro(ctx, saida, { quando = ctx.currentTime, dura = 0.1, volume = 0.3, corte = 800, tipo = 'lowpass' }) {
  if (!ruido) {
    ruido = new AudioBuffer({ length: TAXA, sampleRate: TAXA });
    ruido.copyToChannel(Float32Array.from({ length: TAXA }, () => Math.random() * 2 - 1), 0);
  }
  const fonte = new AudioBufferSourceNode(ctx, { buffer: ruido }), filtro = new BiquadFilterNode(ctx, { type: tipo, frequency: corte });
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(volume, quando + 0.004);
  g.gain.exponentialRampToValueAtTime(volume * 0.03, quando + dura); g.gain.linearRampToValueAtTime(0, quando + dura + 0.01);
  fonte.connect(filtro).connect(g).connect(saida); fonte.start(quando, Math.random() * 0.5, dura + 0.02);
}

const CAMADAS = {
  base(ctx, saida, t0) {
    BAIXO.forEach((b, c) => [[0, b], [3, b], [4, b], [6, b + 7]].forEach(([oitavo, n]) => {
      nota(ctx, saida, { quando: t0 + (c * 8 + oitavo) * OITAVO, de: hz(n), dura: OITAVO * 1.7, volume: 0.34 });
    }));
  },
  dia(ctx, saida, t0) {
    MELODIA.flat().forEach((n, i) => {
      const quando = t0 + i * OITAVO;
      if (n) nota(ctx, saida, { quando, de: hz(n), dura: 0.42, volume: 0.24 });
      if (n) nota(ctx, saida, { quando, de: hz(n + 12), dura: 0.16, volume: 0.06, onda: 'sine' });
      if (i % 2) for (const a of ACORDE[i >> 3]) nota(ctx, saida, { quando: quando + (a % 3) * 0.008, de: hz(a), dura: 0.16, volume: 0.075 });
      sopro(ctx, saida, { quando, dura: 0.04, volume: i % 2 ? 0.05 : 0.025, corte: 6500, tipo: 'highpass' });
    });
  },
  noite(ctx, saida, t0) {
    MELODIA.flat().forEach((n, i) => {
      const quando = t0 + i * OITAVO, c = i >> 3;
      if (n) nota(ctx, saida, { quando, de: hz(n), dura: 1.3, volume: 0.17, onda: 'sine' });
      if (n) nota(ctx, saida, { quando, de: hz(n) * 3, dura: 0.35, volume: 0.035, onda: 'sine' });
      nota(ctx, saida, { quando, de: hz(ACORDE[c][[0, 1, 2, 1][i % 4]] + 12), dura: 0.5, volume: 0.045, onda: 'sine' });
      if (i % 8 === 0) for (const a of ACORDE[c]) nota(ctx, saida, { quando, de: hz(a - 12) * 1.003, dura: BATIDA * 4.2, volume: 0.085, ataque: 0.4 });
    });
  },
};
/** Toca a camada duas vezes e usa a segunda no laço: assim a cauda das notas do fim cai em cima do começo, e a emenda some. */
export function renderizar(nome) {
  const ctx = new OfflineAudioContext(1, Math.ceil((VOLTA * 2 + 0.1) * TAXA), TAXA);
  for (const volta of [0, VOLTA]) CAMADAS[nome](ctx, ctx.destination, volta + 0.02);
  return ctx.startRendering();
}

const ESCALA = [0, 2, 4, 7, 9, 12, 14, 16];                         // moedas seguidas sobem a escala
const EFEITOS = {
  pulou: (s) => s.nota({ de: 250, ate: 560, dura: 0.17, volume: 0.22 }),
  virou: (s, e) => s.arpejo(e.noite ? [81, 77, 74] : [77, 81, 84], 0.05, { dura: 0.4, volume: 0.1, onda: 'sine' }),
  pousou: (s, e) => s.sopro({ dura: 0.07, volume: 0.12 + e.forca * 0.3, corte: 420 }),
  pisou: (s) => { s.nota({ de: 420, ate: 120, dura: 0.16, volume: 0.35 }); s.sopro({ dura: 0.09, volume: 0.35, corte: 1500 }); },
  acordou: (s) => s.nota({ de: 300, ate: 420, dura: 0.12, volume: 0.08 }),
  moeda: (s) => {
    const agora = s.ctx.currentTime;
    s.serie = agora - s.ultimaMoeda < 1.1 ? Math.min(s.serie + 1, ESCALA.length - 1) : 0; s.ultimaMoeda = agora;
    s.arpejo([77 + ESCALA[s.serie], 84 + ESCALA[s.serie]], 0.06, { dura: 0.24, volume: 0.15 });
  },
  susto: (s) => { s.nota({ de: 700, ate: 300, dura: 0.12, volume: 0.3 }); s.nota({ quando: s.ctx.currentTime + 0.11, de: 420, ate: 130, dura: 0.3, volume: 0.3 }); },
  poste: (s) => s.arpejo([65, 72, 77, 81], 0.08, { dura: 0.6, volume: 0.17 }),
  fim: (s) => s.arpejo([65, 69, 72, 77, 0, 74, 77, 81, 84], 0.13, { dura: 0.7, volume: 0.22 }),
  botao: (s) => s.nota({ de: 520, ate: 700, dura: 0.07, volume: 0.15 }),
};

export class Som {
  constructor() { Object.assign(this, { ctx: null, serie: 0, ultimaMoeda: -9, volumes: { musica: 1, efeitos: 1 }, baixinho: false, noite: false }); }

  /** O navegador só libera o som depois de um toque ou tecla. Chame em todo gesto: da segunda vez em diante não faz nada. */
  async ligar() {
    if (this.ctx) return void (this.ctx.state === 'suspended' && this.ctx.resume());
    const ctx = this.ctx = new AudioContext();
    const limite = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
    limite.connect(ctx.destination);
    this.musica = new GainNode(ctx, { gain: 0 }); this.efeitos = new GainNode(ctx);
    this.musica.connect(limite); this.efeitos.connect(limite);
    this.nota = (o) => {                                             // cada disparo sai em outra altura, para não cansar
      const k = 0.97 + Math.random() * 0.06;
      nota(ctx, this.efeitos, { ...o, de: o.de * k, ate: (o.ate ?? o.de) * k });
    };
    this.arpejo = (notas, cada, o) => notas.forEach((n, i) => {      // sem sorteio: aqui a altura precisa combinar com a música
      if (n) nota(ctx, this.efeitos, { ...o, quando: ctx.currentTime + i * cada, de: hz(n) });
    });
    this.sopro = (o) => sopro(ctx, this.efeitos, o);
    this.mixar();
    const nomes = Object.keys(CAMADAS), prontas = await Promise.all(nomes.map(renderizar)), quando = ctx.currentTime + 0.1;
    this.camadas = {};
    nomes.forEach((nome, i) => {                                     // as três começam no mesmo instante do relógio do áudio
      const fonte = new AudioBufferSourceNode(ctx, { buffer: prontas[i], loop: true, loopStart: VOLTA, loopEnd: VOLTA * 2 });
      const g = this.camadas[nome] = new GainNode(ctx);
      fonte.connect(g).connect(this.musica); fonte.start(quando, 0);
    });
    this.hora(this.noite, 0.01);
  }
  mixar() {
    if (!this.ctx) return;
    const { musica, efeitos } = this.volumes, agora = this.ctx.currentTime;
    this.musica.gain.setTargetAtTime(dB(-9) * musica * (this.baixinho ? 0.3 : 1), agora, 0.15);
    this.efeitos.gain.setTargetAtTime(dB(-5) * efeitos, agora, 0.02);
  }
  volume(grupo, valor) { this.volumes[grupo] = valor; this.mixar(); }
  /** Música mais baixa enquanto um menu está aberto. */
  abaixar(sim) { this.baixinho = sim; this.mixar(); }
  calar(sim) { if (this.ctx) sim ? this.ctx.suspend() : this.ctx.resume(); }
  hora(noite, tempo = 0.12) {
    this.noite = noite;
    if (!this.camadas) return;
    this.camadas.dia.gain.setTargetAtTime(noite ? 0 : 1, this.ctx.currentTime, tempo);
    this.camadas.noite.gain.setTargetAtTime(noite ? 1 : 0, this.ctx.currentTime, tempo);
  }
  sentir(ev) {
    if (ev.tipo === 'virou') this.hora(ev.noite);
    if (this.ctx?.state === 'running') EFEITOS[ev.tipo]?.(this, ev);
  }
}
