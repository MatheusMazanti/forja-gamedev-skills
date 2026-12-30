// Todo som sai de conta: motor, pneu, água, vento, avisos e a sanfona. Nada toca antes do primeiro toque, que é o que o navegador permite.
const MARCHAS = [0, 13, 23, 34, 46, 80]; // m/s em que cada marcha termina

export class Som {
  constructor() { Object.assign(this, { volumes: { geral: 1, musica: 1 }, marcha: 1, troca: -9 }); }
  ligar() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    let ctx; try { ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const ganho = (v, para) => { const g = new GainNode(ctx, { gain: v }); g.connect(para); return g; };
    const limite = new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 12, attack: 0.003, release: 0.15 }); limite.connect(ctx.destination);
    this.geral = ganho(0, limite); this.corrida = ganho(0, this.geral); this.efeitos = ganho(0.8, this.geral); this.musica = ganho(0, this.geral);
    const ruido = this.ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), dados = ruido.getChannelData(0); for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;

    // Motor: dente de serra na frequência das explosões, outra uma oitava abaixo, distorção e um filtro que abre com o gás.
    const motor = () => {
      const pan = new StereoPannerNode(ctx), vol = ganho(0, pan), filtro = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: 1.5 }); pan.connect(this.corrida); filtro.connect(vol);
      const forma = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6)) }); forma.connect(filtro);
      const notas = [['sawtooth', 1, 0.5], ['sawtooth', 0.5, 0.42], ['square', 1.503, 0.12]].map(([type, vezes, v]) => {
        const o = new OscillatorNode(ctx, { type }); o.connect(ganho(v, forma)); o.start(); return [o, vezes];
      });
      return { vol, pan, filtro, notas };
    };
    /** Ruído filtrado que nunca para: quem muda é o volume. */
    const chiado = (type, frequency, Q) => {
      const f = new BiquadFilterNode(ctx, { type, frequency, Q }), v = ganho(0, this.corrida), s = new AudioBufferSourceNode(ctx, { buffer: ruido, loop: true });
      s.connect(f).connect(v); s.start(0, Math.random()); return { f, v };
    };
    this.meu = motor(); this.outro = motor();
    this.pneu = chiado('bandpass', 1100, 5); this.agua = chiado('highpass', 2600, 0.5); this.vento = chiado('bandpass', 480, 0.6); this.terra = chiado('lowpass', 260, 1);
    this.passoMusica = 0; this.proxima = ctx.currentTime + 0.1; this.aplicar();
  }
  aplicar() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.geral.gain.setTargetAtTime(this.volumes.geral * 0.9, t, 0.05); this.musica.gain.setTargetAtTime(this.volumes.musica * 0.34, t, 0.2);
  }
  volume(qual, v) { this.volumes[qual] = v; this.aplicar(); }
  parar(sim) { this.ctx?.[sim ? 'suspend' : 'resume'](); }

  /** O que soa sem parar acompanha o estado: rotação pela marcha, chiado pela derrapagem, vento pela velocidade. */
  quadro(eu, gas, rival, andando) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, vai = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), v = Math.hypot(eu.vx, eu.vz), turbo = eu.turbo > 0 ? 1 : 0;
    const derrapa = Math.min(1, Math.max(0, (Math.abs(eu.deriva) - 8) / 18)) * Math.min(1, v / 12); vai(this.corrida.gain, andando ? 1 : 0, 0.12); this.tocarMusica(t);

    if (v > MARCHAS[this.marcha] && this.marcha < 5) { this.marcha++; this.troca = t; } else if (v < MARCHAS[this.marcha - 1] * 0.86 && this.marcha > 1) this.marcha--;
    const baixo = MARCHAS[this.marcha - 1] * 0.62, cheio = (v - baixo) / (MARCHAS[this.marcha] - baixo), trocando = t - this.troca < 0.09; // na troca, o motor respira
    const rpm = 1100 + 5600 * Math.min(1.05, Math.max(gas * 0.12, cheio)) + (derrapa + turbo) * 500;
    const afinar = (m, voltas) => { for (const [o, k] of m.notas) vai(o.frequency, (voltas / 30) * k); }; // 4 cilindros: 2 explosões por volta
    afinar(this.meu, rpm); vai(this.meu.filtro.frequency, 320 + rpm * 0.16 + gas * 1300 + turbo * 1400); vai(this.meu.vol.gain, trocando ? 0.05 : 0.1 + 0.1 * gas + 0.03 * turbo);
    afinar(this.outro, 1500 + (rival.v % 13) * 330); vai(this.outro.pan.pan, rival.lado); // o adversário mais perto
    vai(this.outro.filtro.frequency, Math.max(160, 900 - rival.longe * 12)); vai(this.outro.vol.gain, 0.11 / (1 + (rival.longe / 7) ** 2));

    vai(this.pneu.v.gain, eu.agua < 0.4 && !eu.terra ? derrapa * 0.75 : 0); vai(this.pneu.f.frequency, 820 + v * 11 + derrapa * 260);
    vai(this.agua.v.gain, eu.agua * Math.min(1, v / 25) * 0.13); vai(this.terra.v.gain, eu.terra ? Math.min(1, v / 15) * 0.8 : 0);
    vai(this.vento.v.gain, (v / 60) ** 2 * 0.3); vai(this.vento.f.frequency, 300 + v * 9);
  }

  /** Volume que sobe reto, cai em curva e termina em zero de verdade: sem a última rampa, o som estala. */
  envelope(quando, dura, v, ataque, para) {
    const { gain } = para; gain.setValueAtTime(0, quando); gain.linearRampToValueAtTime(v, quando + ataque);
    gain.exponentialRampToValueAtTime(v * 0.05, quando + dura * 0.92); gain.linearRampToValueAtTime(0, quando + dura);
  }
  /** Uma nota que pode deslizar de freq até ate. */
  nota(freq, quando, dura, { tipo = 'triangle', v = 0.2, ate = freq, para = this.efeitos, ataque = 0.006, corte = 18000 } = {}) {
    const { ctx } = this, o = new OscillatorNode(ctx, { type: tipo }), f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: corte }), g = new GainNode(ctx, { gain: 0 });
    o.frequency.setValueAtTime(freq, quando); o.frequency.exponentialRampToValueAtTime(ate, quando + dura); this.envelope(quando, dura, v, ataque, g);
    o.connect(f).connect(g).connect(para); o.start(quando); o.stop(quando + dura + 0.02);
  }
  /** Ruído curto com filtro que desliza: água, batida, sopro. */
  sopro(quando, dura, { v = 0.3, de = 800, ate = de, Q = 1, para = this.efeitos } = {}) {
    const { ctx } = this, s = new AudioBufferSourceNode(ctx, { buffer: this.ruido }), f = new BiquadFilterNode(ctx, { type: 'bandpass', Q }), g = new GainNode(ctx, { gain: 0 });
    f.frequency.setValueAtTime(de, quando); f.frequency.exponentialRampToValueAtTime(ate, quando + dura); this.envelope(quando, dura, v, 0.008, g);
    s.connect(f).connect(g).connect(para); s.start(quando, Math.random()); s.stop(quando + dura + 0.02);
  }
  subir(notas, t, cada, dura, v) { notas.forEach((f, i) => this.nota(f, t + i * cada, dura, { v })); }

  /** Um som para cada recado da simulação. O que acontece com os outros toca baixo. */
  sentir({ tipo, eu = true, forca = 0, perdeu = 0, melhor }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = eu ? 1 : 0.25;
    if (tipo === 'botao') this.nota(620, t, 0.07, { v: 0.1, ate: 760 });
    if (tipo === 'conta') this.nota(440, t, 0.18, { tipo: 'square', v: 0.09 });
    if (tipo === 'valendo') this.nota(880, t, 0.5, { tipo: 'square', v: 0.11 });
    if (tipo === 'poca') this.sopro(t, 0.35, { v: 0.4 * k, de: 2600, ate: 700, Q: 0.6 });
    if (tipo === 'cheia') this.subir([988, 1319], t, 0.06, 0.3, 0.12);
    if (tipo === 'turbo' && eu) { this.sopro(t, 0.9, { v: 0.45, de: 500, ate: 5200, Q: 0.8 }); this.subir([392, 494, 587, 784], t, 0.035, 0.45, 0.05 + 0.09 * forca); }
    if (tipo === 'toque') { this.sopro(t, 0.16, { v: 0.4 * k, de: 2400, ate: 600 }); this.nota(170, t, 0.16, { tipo: 'sine', v: 0.3 * k, ate: 70 }); }
    if (tipo === 'batida') { this.sopro(t, 0.35, { v: 0.8 * k * (0.4 + forca), de: 1500, ate: 200, Q: 0.4 }); this.nota(120, t, 0.35, { tipo: 'sine', v: 0.6 * k, ate: 42 }); }
    if (tipo === 'batida' && eu && perdeu > 0.1) this.nota(660, t + 0.05, 0.5, { v: 0.14, ate: 165 }); // a luz se apagando
    if (tipo === 'volta') this.subir([523, 659, 784, melhor ? 1047 : 784], t, 0.09, 0.32, 0.14);
    if (tipo === 'chegou' && eu) this.subir([392, 523, 659, 784, 1047, 1319], t + 0.45, 0.12, 0.7, 0.14);
  }

  /** Baião em laço: zabumba, triângulo e sanfona, marcados com antecedência no relógio do áudio. */
  tocarMusica(t) {
    const semicolcheia = 60 / 104 / 4, para = this.musica; if (this.volumes.musica <= 0 || this.proxima < t - 0.5) this.proxima = t + 0.05;
    if (this.volumes.musica <= 0) return;
    for (; this.proxima < t + 0.25; this.proxima += semicolcheia, this.passoMusica = (this.passoMusica + 1) % MELODIA.length) {
      const p = this.passoMusica, q = this.proxima, tempo = p % 16, meio = p % 8, aberto = p % 4 === 2, sanfona = { tipo: 'sawtooth', para, ataque: 0.025 };
      if (meio === 0 || meio === 3) this.nota(105, q, 0.3, { tipo: 'sine', v: meio ? 0.55 : 0.8, ate: 46, para }); // zabumba
      if (meio === 6) this.sopro(q, 0.05, { v: 0.35, de: 1900, ate: 1200, Q: 2, para });                          // bacalhau
      this.sopro(q, aberto ? 0.16 : 0.035, { v: aberto ? 0.16 : 0.08, de: 7600, Q: 9, para });                     // triângulo
      if ([0, 6, 11].includes(tempo)) for (const f of ACORDES[Math.floor(p / 16) % 4]) for (const d of [0.996, 1.004]) this.nota(f * d, q, tempo ? 0.3 : 0.5, { ...sanfona, v: 0.045, corte: 1700 });
      const semitons = parseInt(MELODIA[p], 36); if (semitons) for (const d of [0.997, 1.003]) this.nota(220 * 2 ** (semitons / 12) * d, q, semicolcheia * 2.4, { ...sanfona, v: 0.065, corte: 2600 });
    }
  }
}
const ACORDES = [[220, 277.2, 329.6], [196, 246.9, 293.7], [146.8, 220, 370], [220, 277.2, 329.6]]; // lá, sol, ré, lá: mixolídio, a escala do baião
// Uma letra por semicolcheia: semitons acima do lá, em base 36, e ponto é silêncio.
const MELODIA = 'c..g..j...h.g.e.' + 'a..e..h...g.e.a.' + 'e..h..l...j.h.e.' + 'g.e.g.c.........' + 'j..j..l...j.g.j.' + 'h..h..j...h.e.a.' + 'e.h.l.h.e.h.e.a.' + 'c..c..c.........';
