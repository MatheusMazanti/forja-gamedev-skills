// Trilha adaptativa no navegador, sem biblioteca: camadas em laço, troca na batida, combate no compasso e vitória que devolve a música.
// Serve para AudioContext e OfflineAudioContext. A demo roda tudo isto e mede o som que sai.

// trecho: camadas
/** Uma nota. A queda para em 4% do volume, e só então vai a zero: começar ou parar fora de zero estala. */
export function nota(ctx, quando, midi, { dura = 0.4, volume = 0.3, onda = 'triangle' } = {}) {
  const osc = new OscillatorNode(ctx, { type: onda, frequency: 440 * 2 ** ((midi - 69) / 12) }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(volume, quando + 0.005);
  g.gain.exponentialRampToValueAtTime(volume * 0.04, quando + dura - 0.01);
  g.gain.linearRampToValueAtTime(0, quando + dura);
  osc.connect(g).connect(ctx.destination);
  osc.start(quando); osc.stop(quando + dura);
}

const BPM = 120, OITAVO = 30 / BPM;
const BAIXO = [45, 45, 52, 45, 41, 41, 48, 41], TEMA = [69, 0, 72, 76, 0, 74, 72, 0, 69, 0, 72, 77, 0, 76, 72, 74]; // notas MIDI, uma por oitavo; 0 é silêncio
/** Cada camada agenda UMA volta a partir de t0. A cauda pode passar do fim: ela volta no começo. */
export const CAMADAS = {
  base: (ctx, t0) => BAIXO.forEach((n, i) => nota(ctx, t0 + i * 2 * OITAVO, n, { dura: 0.45 })),
  dia: (ctx, t0) => TEMA.forEach((n, i) => { if (n) nota(ctx, t0 + i * OITAVO, n); }),
  noite: (ctx, t0) => TEMA.forEach((n, i) => { if (n) nota(ctx, t0 + i * OITAVO, n + 12, { dura: 1.4, onda: 'sine' }); }),
};
/** Uma camada que já existe em arquivo, com a cauda: buffer = await ctx.decodeAudioData(bytes). */
export const doArquivo = (buffer) => (ctx, t0) => {
  const fonte = new AudioBufferSourceNode(ctx, { buffer });
  fonte.connect(ctx.destination); fonte.start(t0);
};
// fim: camadas

// trecho: laco
/** Toca duas voltas e devolve as duas: só a segunda se repete, porque já nasce com a cauda da primeira por cima. dB: volume médio dela, com pico de até 0,7. */
export async function gravarLaco(tocar, volta, { taxa, dB = -20, canais = 1 }) {
  const off = new OfflineAudioContext(canais, Math.round(volta * 2 * taxa), taxa);
  tocar(off, 0); tocar(off, volta);
  const buffer = await off.startRendering(), lados = Array.from({ length: canais }, (_, c) => buffer.getChannelData(c));
  let soma = 0, pico = 0;
  for (const s of lados) for (let i = s.length / 2; i < s.length; i++) { soma += s[i] ** 2; pico = Math.max(pico, Math.abs(s[i])); }
  const iguala = 10 ** (dB / 20) / (Math.sqrt(soma / canais / (buffer.length / 2)) || 1); // sem isto, trocar de camada muda o volume
  const ganho = Math.min(iguala, 0.7 / (pico || 1));                                     // quase só silêncio, como um prato por volta: igualar pelo volume médio distorceria
  for (const s of lados) for (let i = 0; i < s.length; i++) s[i] *= ganho;
  return buffer;
}
// fim: laco

// trecho: trecho
/** Um trecho de música: camadas que tocam juntas desde o começo, e só o volume muda. destino: o GainNode do volume da música. */
export class Trecho {
  constructor(ctx, { bpm, compassos, porCompasso = 4, destino = ctx.destination }) {
    const batidas = compassos * porCompasso;
    this.volta = Math.round(batidas * 60 / bpm * ctx.sampleRate) / ctx.sampleRate; // número inteiro de amostras: a emenda cai em cima de uma
    this.batida = this.volta / batidas; this.compasso = this.batida * porCompasso;
    Object.assign(this, { ctx, destino, camadas: {}, inicio: 0, saida: null });
  }
  /** camadas: { base: tocar, ... }; volumes: de 0 a 1, no começo. */
  async carregar(camadas, volumes = {}) {
    await Promise.all(Object.entries(camadas).map(async ([nome, tocar]) => {
      this.camadas[nome] = { volume: volumes[nome] ?? 0, buffer: await gravarLaco(tocar, this.volta, { taxa: this.ctx.sampleRate }) };
    }));
    return this;
  }
  /** O próximo múltiplo de `cada` que ainda dá tempo de agendar, no relógio do áudio. */
  proxima(cada = this.batida) {
    return this.inicio + Math.max(0, Math.ceil((this.ctx.currentTime + 0.1 - this.inicio) / cada)) * cada;
  }
  comecar(quando = this.ctx.currentTime + 0.1) {
    this.inicio = quando;
    this.saida = new GainNode(this.ctx); this.saida.connect(this.destino);
    for (const c of Object.values(this.camadas)) { // AudioBufferSourceNode toca uma vez só: cada começo cria outro
      c.fonte = new AudioBufferSourceNode(this.ctx, { buffer: c.buffer, loop: true, loopStart: this.volta, loopEnd: this.volta * 2 });
      c.ganho = new GainNode(this.ctx, { gain: c.volume });
      c.fonte.connect(c.ganho).connect(this.saida); c.fonte.start(quando);
    }
  }
  /** Some em uma batida, a partir de `quando`. */
  parar(quando = this.proxima()) {
    this.saida?.gain.setValueAtTime(1, quando);
    this.saida?.gain.linearRampToValueAtTime(0, quando + this.batida);
    for (const c of Object.values(this.camadas)) c.fonte?.stop(quando + this.batida);
    this.saida = null;
  }
  /** Muda volumes na próxima batida: ir({ dia: 0, noite: 1 }). A que entra sobe 3 vezes mais rápido: com o mesmo tempo nas duas, a música cai 3 dB no meio. */
  ir(volumes, tempo = this.batida / 4) {
    const quando = this.proxima();
    for (const [nome, volume] of Object.entries(volumes)) {
      const c = this.camadas[nome];
      if (volume === c.volume) continue;
      if (this.saida) c.ganho.gain.setTargetAtTime(volume, quando, volume > c.volume ? tempo / 3 : tempo);
      c.volume = volume;
    }
    return quando;
  }
}
// fim: trecho

// trecho: trilha
/** Quem toca agora. Chame estado(perigo) em todo quadro, e vitoria(buffer) uma vez. */
export class Trilha {
  constructor(exploracao, combate, calma = 6) { // calma: segundos seguidos sem perigo antes de a exploração voltar
    Object.assign(this, { exploracao, combate, calma, atual: exploracao, perigoEm: -Infinity, livreEm: 0 });
    exploracao.comecar();
  }
  estado(perigo) {
    const agora = this.exploracao.ctx.currentTime;
    if (perigo && agora >= this.livreEm) this.perigoEm = agora; // com a vitória no ar, não conta: o inimigo que ainda some da lista traria o combate de volta
    const quer = agora - this.perigoEm < this.calma ? this.combate : this.exploracao;
    if (quer === this.atual || agora < this.livreEm) return; // uma troca por vez
    const quando = this.atual.proxima(this.atual.compasso);
    this.atual.parar(quando); quer.comecar(quando);
    this.atual = quer; this.livreEm = quando;
  }
  /** Toca uma vez, no compasso, e a exploração volta sozinha. compassos: quanto a vitória dura, sem contar a cauda. */
  vitoria(buffer, compassos) {
    const { atual, exploracao } = this, quando = atual.proxima(atual.compasso), fonte = new AudioBufferSourceNode(atual.ctx, { buffer });
    fonte.connect(atual.destino); fonte.start(quando);
    atual.parar(quando);
    this.atual = exploracao; this.perigoEm = -Infinity; this.livreEm = quando + compassos * atual.compasso;
    exploracao.comecar(this.livreEm);
  }
}
// fim: trilha
