// Som sintetizado, para começar sem nenhum arquivo. Um efeito com arquivo em carregar.js, com o mesmo nome, toma o lugar do bipe.
const VOLUME = 0.35, EFEITOS = { pegou: [660, 990, 0.12], pique: [220, 440, 0.1], perdeu: [300, 70, 0.45] };  // de Hz, até Hz, segundos

export class Som {
  ctx = null; ligado = true; arquivos = {};
  /** O navegador só solta o som depois de um gesto. Chame em todo toque e tecla: a primeira vez cria, e as outras religam o que a aba escondida parou. */
  acordar() {
    if (!this.ctx) {
      this.ctx = new AudioContext(); this.saida = new GainNode(this.ctx, { gain: this.ligado ? VOLUME : 0 });
      this.saida.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }
  dormir() { this.ctx?.suspend(); }
  ligar(sim) { this.ligado = sim; this.saida?.gain.setTargetAtTime(sim ? VOLUME : 0, this.ctx.currentTime, 0.02); }
  tocar(nome) {
    if (this.ctx?.state !== 'running' || !this.ligado) return;
    const { ctx, saida } = this, t = ctx.currentTime;
    if (this.arquivos[nome]) { const f = new AudioBufferSourceNode(ctx, { buffer: this.arquivos[nome] }); f.connect(saida); f.start(); return; }
    const [de, ate, dura] = EFEITOS[nome] ?? [440, 440, 0.05], osc = new OscillatorNode(ctx, { type: 'triangle', frequency: de }), g = new GainNode(ctx, { gain: 0 });
    osc.frequency.exponentialRampToValueAtTime(ate, t + dura);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.005); g.gain.linearRampToValueAtTime(0, t + dura);  // começa e termina em zero, para não estalar
    osc.connect(g).connect(saida); osc.start(t); osc.stop(t + dura);
  }
}
