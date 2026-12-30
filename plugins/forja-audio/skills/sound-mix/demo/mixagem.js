// trecho: mixagem
const dB = (x) => 10 ** (x / 20);
export const GRUPOS = { voz: 0, efeitos: -6, interface: -9, musica: -14, ambiente: -18 };

/** Grupos de som, voz que abaixa a música e limite de cópias. Serve para AudioContext e OfflineAudioContext.
 *  ganho: o do jogo inteiro, em dB. É a diferença que volume.py --jogo mostra, e entra antes do limitador. */
export function criarMixagem(ctx, { abafar = -8, ganho = 0, copias = 3 } = {}) {
  const limitador = new GainNode(ctx, { gain: dB(ganho) }), fim = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
  limitador.connect(fim).connect(ctx.destination);
  const grupos = {}, tocando = new Map();
  for (const [nome, volume] of Object.entries(GRUPOS)) {
    grupos[nome] = new GainNode(ctx, { gain: dB(volume) });
    grupos[nome].connect(limitador);
  }
  const abafador = new GainNode(ctx); // separado do volume do grupo, que é do jogador
  abafador.connect(grupos.musica);
  let fimDaFala = 0;

  /** O GainNode de um grupo, para ligar o que toca sozinho: a Trilha de adaptive-music, o motor e a moeda de audio-synthesis. */
  const entrada = (grupo) => grupo === 'musica' ? abafador : grupos[grupo];
  function tocar(som, grupo, quando = ctx.currentTime) {
    const fonte = new AudioBufferSourceNode(ctx, { buffer: som }), saida = new GainNode(ctx);
    fonte.connect(saida).connect(entrada(grupo));
    fonte.start(quando);
    return { fonte, saida, fim: quando + som.duration };
  }
  return {
    tocar, entrada, fim, // fim: tudo o que o jogador ouve sai dele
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

// trecho: gravador
/** Ferramenta de desenvolvimento: grava o que o jogador ouve, para medir com volume.py --jogo. fim: a saída da mixagem, mix.fim. */
export function criarGravador(ctx, fim) {
  const fita = new MediaStreamAudioDestinationNode(ctx), gravador = new MediaRecorder(fita.stream), partes = [];
  fim.connect(fita);
  gravador.ondataavailable = (e) => partes.push(e.data);
  return {
    comecar() { partes.length = 0; gravador.start(); },
    parar: () => new Promise((pronto) => { gravador.onstop = () => pronto(new Blob(partes, { type: gravador.mimeType })); gravador.stop(); }),
  };
}
/** Salva a gravação na pasta de downloads. */
export function baixar(gravacao, nome = 'partida.webm') {
  Object.assign(document.createElement('a'), { href: URL.createObjectURL(gravacao), download: nome }).click();
}
// fim: gravador
