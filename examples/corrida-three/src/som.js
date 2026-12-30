// Todo som sai de conta: motor, pneu, água, vento, avisos e a sanfona. Nada toca antes do primeiro toque, que é o que o navegador permite.
const MARCHAS = [0, 13, 23, 34, 46, 80]; // m/s em que cada marcha termina

export class Som {
  constructor() { this.volumes = { geral: 1, musica: 1 }; this.marcha = 1; this.giro = 0; }
  ligar() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    let ctx; try { ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const ganho = (v, para) => { const g = ctx.createGain(); g.gain.value = v; g.connect(para); return g; }, limite = new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 12, attack: 0.003, release: 0.15 });
    limite.connect(ctx.destination); this.geral = ganho(0, limite); this.corrida = ganho(0, this.geral); this.efeitos = ganho(0.8, this.geral); this.musica = ganho(0, this.geral);
    const ruido = this.ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Motor: dente de serra na frequência das explosões, outra uma oitava abaixo, distorção e um filtro que abre com o gás.
    const motor = () => { const vol = ganho(0, this.corrida), pan = ctx.createStereoPanner(), filtro = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: 1.5 }), forma = ctx.createWaveShaper(); forma.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6)); vol.disconnect(); filtro.connect(vol).connect(pan).connect(this.corrida);
      const notas = [['sawtooth', 1, 0.5], ['sawtooth', 0.5, 0.42], ['square', 1.503, 0.12]].map(([type, vezes, v]) => { const o = ctx.createOscillator(); o.type = type; o.connect(ganho(v, forma)); o.start(); return [o, vezes]; }); forma.connect(filtro); return { vol, pan, filtro, notas }; };
    this.meu = motor(); this.outro = motor();
    const chiado = (type, frequency, Q) => { const f = new BiquadFilterNode(ctx, { type, frequency, Q }), v = ganho(0, this.corrida), s = new AudioBufferSourceNode(ctx, { buffer: ruido, loop: true }); s.connect(f).connect(v); s.start(0, Math.random()); return { f, v }; };
    this.pneu = chiado('bandpass', 1100, 5); this.agua = chiado('highpass', 2600, 0.5); this.vento = chiado('bandpass', 480, 0.6); this.terra = chiado('lowpass', 260, 1);
    this.passoMusica = 0; this.proxima = ctx.currentTime + 0.1; this.aplicar();
  }
  aplicar() { if (!this.ctx) return; this.geral.gain.setTargetAtTime(this.volumes.geral * 0.9, this.ctx.currentTime, 0.05); this.musica.gain.setTargetAtTime(this.volumes.musica * 0.34, this.ctx.currentTime, 0.2); }
  volume(qual, v) { this.volumes[qual] = v; this.aplicar(); }
  parar(sim) { this.ctx?.[sim ? 'suspend' : 'resume'](); }

  /** O que soa sem parar acompanha o estado: rotação pela marcha, chiado pela derrapagem, vento pela velocidade. */
  quadro(eu, gas, rival, andando) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, vai = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), v = Math.hypot(eu.vx, eu.vz), derrapa = Math.min(1, Math.max(0, (Math.abs(eu.deriva) - 8) / 18)) * Math.min(1, v / 12);
    vai(this.corrida.gain, andando ? 1 : 0, 0.12); this.tocarMusica(t);
    if (v > MARCHAS[this.marcha] && this.marcha < 5) { this.marcha++; this.troca = t; } else if (v < MARCHAS[this.marcha - 1] * 0.86 && this.marcha > 1) this.marcha--;
    const cheio = (v - MARCHAS[this.marcha - 1] * 0.62) / (MARCHAS[this.marcha] - MARCHAS[this.marcha - 1] * 0.62), rpm = 1100 + 5600 * Math.min(1.05, Math.max(gas * 0.12, cheio)) + (derrapa + (eu.turbo > 0 ? 1 : 0)) * 500, trocando = t - (this.troca ?? -9) < 0.09;
    for (const [o, k] of this.meu.notas) vai(o.frequency, (rpm / 60) * 2 * k, 0.035);
    vai(this.meu.filtro.frequency, 320 + rpm * 0.16 + gas * 1300 + (eu.turbo > 0 ? 1400 : 0), 0.05); vai(this.meu.vol.gain, (trocando ? 0.05 : 0.10 + 0.10 * gas) * (eu.turbo > 0 ? 1.15 : 1), 0.03);
    if (rival) { const r = 1500 + (rival.v % 13) * 330; for (const [o, k] of this.outro.notas) vai(o.frequency, (r / 60) * 1.8 * k, 0.05); vai(this.outro.filtro.frequency, Math.max(160, 900 - rival.longe * 12)); vai(this.outro.vol.gain, 0.11 / (1 + (rival.longe / 7) ** 2)); vai(this.outro.pan.pan, rival.lado); }
    vai(this.pneu.v.gain, eu.agua < 0.4 && !eu.terra ? derrapa * 0.30 : 0); vai(this.pneu.f.frequency, 820 + v * 11 + derrapa * 260); vai(this.agua.v.gain, eu.agua * Math.min(1, v / 25) * 0.34); vai(this.vento.v.gain, (v / 60) ** 2 * 0.30); vai(this.vento.f.frequency, 300 + v * 9); vai(this.terra.v.gain, eu.terra ? Math.min(1, v / 15) * 0.8 : 0);
  }

  /** Uma nota curta. A subida é linear e o fim vai a zero, senão estala. */
  nota(freq, quando, dura, { tipo = 'triangle', v = 0.2, ate = freq, para = this.efeitos, ataque = 0.006, corte } = {}) {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.setValueAtTime(freq, quando); if (ate !== freq) o.frequency.exponentialRampToValueAtTime(ate, quando + dura);
    g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(v, quando + ataque); g.gain.exponentialRampToValueAtTime(v * 0.05, quando + dura * 0.92); g.gain.linearRampToValueAtTime(0, quando + dura);
    let fim = o; if (corte) { fim = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: corte }); o.connect(fim); } fim.connect(g).connect(para); o.start(quando); o.stop(quando + dura + 0.02);
  }
  sopro(quando, dura, { v = 0.3, de = 800, ate = de, Q = 1, tipo = 'bandpass', para = this.efeitos } = {}) {
    const { ctx } = this, s = new AudioBufferSourceNode(ctx, { buffer: this.ruido }), f = new BiquadFilterNode(ctx, { type: tipo, frequency: de, Q }), g = ctx.createGain(); f.frequency.setValueAtTime(de, quando); f.frequency.exponentialRampToValueAtTime(ate, quando + dura);
    g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(v, quando + 0.008); g.gain.exponentialRampToValueAtTime(v * 0.03, quando + dura * 0.92); g.gain.linearRampToValueAtTime(0, quando + dura); s.connect(f).connect(g).connect(para); s.start(quando, Math.random()); s.stop(quando + dura + 0.02);
  }
  sentir(ev) {
    if (!this.ctx) return; const t = this.ctx.currentTime, eu = ev.eu ?? true, perto = eu ? 1 : 0.25;
    ({
      conta: () => this.nota(440, t, 0.18, { tipo: 'square', v: 0.09 }), valendo: () => this.nota(880, t, 0.5, { tipo: 'square', v: 0.11 }),
      poca: () => { this.sopro(t, 0.35, { v: 0.4 * perto, de: 2600, ate: 700, Q: 0.6 }); }, cheia: () => [988, 1319].forEach((f, i) => this.nota(f, t + i * 0.06, 0.3, { v: 0.12 })),
      turbo: () => { if (!eu) return; this.sopro(t, 0.9, { v: 0.45, de: 500, ate: 5200, Q: 0.8 }); [392, 494, 587, 784].forEach((f, i) => this.nota(f, t + i * 0.035, 0.45, { v: 0.05 + 0.09 * ev.forca })); },
      batida: () => { this.sopro(t, 0.35, { v: 0.8 * perto * (0.4 + ev.forca), de: 1500, ate: 200, Q: 0.4 }); this.nota(120, t, 0.35, { tipo: 'sine', v: 0.6 * perto, ate: 42 }); if (eu && ev.perdeu > 0.1) this.nota(660, t + 0.05, 0.5, { v: 0.14, ate: 165 }); }, toque: () => { this.sopro(t, 0.16, { v: 0.4 * perto, de: 2400, ate: 600 }); this.nota(170, t, 0.16, { tipo: 'sine', v: 0.3 * perto, ate: 70 }); },
      volta: () => [523, 659, 784, ev.melhor ? 1047 : 784].forEach((f, i) => this.nota(f, t + i * 0.09, 0.32, { v: 0.14 })), chegou: () => eu && [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.nota(f, t + 0.45 + i * 0.12, 0.7, { v: 0.14 })), botao: () => this.nota(620, t, 0.07, { v: 0.1, ate: 760 }),
    })[ev.tipo]?.();
  }

  /** Baião de quatro compassos: zabumba, triângulo e sanfona, marcados com antecedência no relógio do áudio. */
  tocarMusica(t) {
    if (this.volumes.musica <= 0) { this.proxima = Math.max(this.proxima, t + 0.05); return; }
    const seis = 60 / 104 / 4, para = this.musica; if (this.proxima < t - 0.5) this.proxima = t + 0.05;
    for (; this.proxima < t + 0.25; this.proxima += seis, this.passoMusica = (this.passoMusica + 1) % 128) {
      const p = this.passoMusica, q = this.proxima, tempo = p % 16, compasso = Math.floor(p / 16) % 4, acorde = [[220, 277.2, 329.6], [196, 246.9, 293.7], [146.8, 220, 370], [220, 277.2, 329.6]][compasso];
      if (tempo % 8 === 0 || tempo % 8 === 3) this.nota(105, q, 0.3, { tipo: 'sine', v: tempo % 8 ? 0.55 : 0.8, ate: 46, para }); if (tempo % 8 === 6) this.sopro(q, 0.05, { v: 0.35, de: 1900, ate: 1200, Q: 2, para });
      this.sopro(q, tempo % 4 === 2 ? 0.16 : 0.035, { v: tempo % 4 === 2 ? 0.16 : 0.08, de: 7600, Q: 9, para });
      if (tempo === 0 || tempo === 6 || tempo === 11) for (const f of acorde) for (const d of [0.996, 1.004]) this.nota(f * d, q, tempo ? 0.3 : 0.5, { tipo: 'sawtooth', v: 0.045, para, ataque: 0.03, corte: 1700 });
      const m = MELODIA[p]; if (m) for (const d of [0.997, 1.003]) this.nota(220 * 2 ** (m / 12) * d, q, seis * 2.4, { tipo: 'sawtooth', v: 0.065, para, ataque: 0.02, corte: 2600 });
    }
  }
}
// Semitons a partir do lá, em lá mixolídio: a escala do baião. Zero é silêncio, então o lá é 12.
const MELODIA = [12, 0, 0, 16, 0, 0, 19, 0, 0, 0, 17, 0, 16, 0, 14, 0, 10, 0, 0, 14, 0, 0, 17, 0, 0, 0, 16, 0, 14, 0, 10, 0, 14, 0, 0, 17, 0, 0, 21, 0, 0, 0, 19, 0, 17, 0, 14, 0, 16, 0, 14, 0, 16, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  19, 0, 0, 19, 0, 0, 21, 0, 0, 0, 19, 0, 16, 0, 19, 0, 17, 0, 0, 17, 0, 0, 19, 0, 0, 0, 17, 0, 14, 0, 10, 0, 14, 0, 17, 0, 21, 0, 17, 0, 14, 0, 17, 0, 14, 0, 10, 0, 12, 0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0];
