// trecho: mixagem
const dB = (x) => 10 ** (x / 20);
export const GRUPOS = { voz: 0, efeitos: -6, interface: -9, musica: -14, ambiente: -18 };

/** Grupos de som, voz que abaixa a música e limite de cópias. Serve para AudioContext e OfflineAudioContext. */
export function criarMixagem(ctx, { abafar = -8, copias = 3 } = {}) {
  const limitador = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
  limitador.connect(ctx.destination);
  const grupos = {}, tocando = new Map();
  for (const [nome, volume] of Object.entries(GRUPOS)) {
    grupos[nome] = new GainNode(ctx, { gain: dB(volume) });
    grupos[nome].connect(limitador);
  }
  const abafador = new GainNode(ctx); // separado do volume do grupo, que é do jogador
  abafador.connect(grupos.musica);
  let fimDaFala = 0;

  function tocar(som, grupo, quando = ctx.currentTime) {
    const fonte = new AudioBufferSourceNode(ctx, { buffer: som }), saida = new GainNode(ctx);
    fonte.connect(saida).connect(grupo === 'musica' ? abafador : grupos[grupo]);
    fonte.start(quando);
    return { fonte, saida, fim: quando + som.duration };
  }
  return {
    tocar,
    volumeDoJogador(grupo, valor) { grupos[grupo].gain.value = dB(GRUPOS[grupo]) * valor; }, // de 0 a 1
    falar(fala, quando = ctx.currentTime) {
      fimDaFala = Math.max(fimDaFala, quando + fala.duration); // a música só volta quando a última voz acaba
      abafador.gain.cancelScheduledValues(quando);
      abafador.gain.setTargetAtTime(dB(abafar), quando, 0.03);
      abafador.gain.setTargetAtTime(1, fimDaFala, 0.15);
      return tocar(fala, 'voz', quando);
    },
    /** O limite vale para o nome: sorteie a gravação antes de chamar, e todas contam juntas. */
    efeito(nome, som, quando = ctx.currentTime) {
      const vivas = (tocando.get(nome) ?? []).filter((c) => c.fim > quando);
      if (vivas.length >= copias) {
        const velha = vivas.shift();
        velha.saida.gain.setTargetAtTime(0, quando, 0.005); // some em poucos ms: cortar seco estala
        velha.fonte.stop(quando + 0.05);
      }
      vivas.push(tocar(som, 'efeitos', quando));
      tocando.set(nome, vivas);
    },
  };
}
// fim: mixagem
