// Sons com nota no navegador: a altura de cada disparo, a moeda que sobe a escala, a corda dedilhada e a música em laço. A demo toca tudo isto e mede.

// trecho: altura
/** Som SEM nota (passo, tiro, impacto, pulo que desliza): sorteie até 5% para cada lado, a cada disparo. */
export const sortear = (sorteio = Math.random, folga = 0.05) => 1 - folga + 2 * folga * sorteio();

/** Som COM nota (moeda, acerto, combo): cada disparo seguido sobe um degrau da escala da música; depois de `pausa` segundos, recomeça.
 *  tonica: nota MIDI do tom da música (81 é lá, 84 é dó). escala: pentatônica menor; se a música é em tom maior, [0, 2, 4, 7, 9]. Devolve hertz. */
export function criarEscada({ tonica = 81, escala = [0, 3, 5, 7, 10], degraus = 8, pausa = 1.1 } = {}) {
  let i = 0, ultimo = -Infinity;
  return (agora) => {
    i = agora - ultimo < pausa ? Math.min(i + 1, degraus - 1) : 0;
    ultimo = agora;
    return 440 * 2 ** ((tonica + escala[i % escala.length] + 12 * Math.floor(i / escala.length) - 69) / 12);
  };
}
// fim: altura

// trecho: nota
/** Uma nota. A queda para em 4% do volume, e só então vai a zero: começar ou parar fora de zero estala. */
export function nota(ctx, destino, { hz, quando = ctx.currentTime, dura = 0.3, volume = 0.2, onda = 'triangle' }) {
  const osc = new OscillatorNode(ctx, { type: onda, frequency: hz }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(volume, quando + 0.005);
  g.gain.exponentialRampToValueAtTime(volume * 0.04, quando + dura - 0.01);
  g.gain.linearRampToValueAtTime(0, quando + dura);
  osc.connect(g).connect(destino);
  osc.start(quando); osc.stop(quando + dura);
}
/** Moeda: a nota da escada e, em seguida, a quarta acima, que também cai no tom. */
export function moeda(ctx, destino, hz, quando = ctx.currentTime) {
  nota(ctx, destino, { hz, quando, dura: 0.08, volume: 0.15, onda: 'square' });
  nota(ctx, destino, { hz: hz * 2 ** (5 / 12), quando: quando + 0.07, volume: 0.15, onda: 'square' });
}
// fim: nota

// trecho: corda
/** Corda dedilhada (Karplus-Strong), para viola, harpa e baixo: um estalo de ruído dá voltas em uma fila, e cada volta sai mais macia.
 *  Devolve um AudioBuffer, que some em `dura` segundos; a nota aguda some antes, como na viola. Calcule ao carregar, uma por nota, e não no disparo. */
export function criarCorda(ctx, hz, { dura = 1.2, sorteio = Math.random } = {}) {
  const taxa = ctx.sampleRate, som = ctx.createBuffer(1, Math.round(dura * taxa), taxa), s = som.getChannelData(0);
  const volta = taxa / hz - 0.5, n = Math.floor(volta), resto = volta - n; // a média de duas amostras atrasa meia; sem o resto, nota aguda desafina
  const perda = 0.001 ** (1 / (hz * dura));
  let media = 0;
  for (let i = 2; i < n + 2; i++) media += (s[i] = sorteio() * 2 - 1) / n;
  for (let i = 2; i < n + 2; i++) s[i] -= media; // a média do sorteio não sai da fila: vira um degrau que ninguém ouve, e come o volume da nota
  for (let i = n + 2; i < s.length; i++) s[i] = perda * 0.5 * ((1 - resto) * s[i - n] + s[i - n - 1] + resto * s[i - n - 2]);
  for (let i = 0; i < s.length; i++) s[i] *= Math.min(1, i / 40, (s.length - 1 - i) / 400); // as pontas em zero, para não estalar
  return som;
}
// fim: corda

// trecho: laco
/** Música em laço, sem emenda: grava duas voltas e repete só a segunda, que já nasce com a cauda da primeira por cima do começo.
 *  tocar(ctx, destino, t0) agenda UMA volta a partir de t0. volta: segundos, em compassos inteiros. Depois: laco.start(). */
export async function criarLaco(ctx, destino, volta, tocar) {
  const taxa = ctx.sampleRate, n = Math.round(volta * taxa), off = new OfflineAudioContext(1, n * 2, taxa); // n inteiro: a emenda cai em cima de uma amostra
  tocar(off, off.destination, 0); tocar(off, off.destination, n / taxa);
  const laco = new AudioBufferSourceNode(ctx, { buffer: await off.startRendering(), loop: true, loopStart: n / taxa, loopEnd: 2 * n / taxa });
  laco.connect(destino);
  return laco;
}
// fim: laco
