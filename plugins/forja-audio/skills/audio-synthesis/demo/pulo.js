// trecho: pulo
/** Um pulo de 0,22 s. destino: o GainNode do volume dos efeitos, se o jogo tiver um. */
export function pulo(ctx, { volume = 0.3, quando = ctx.currentTime, destino = ctx.destination, sorteio = Math.random } = {}) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  const afinacao = 0.95 + sorteio() * 0.1;                      // cada disparo sai em outra altura
  osc.type = 'square';
  osc.frequency.setValueAtTime(240 * afinacao, quando);
  osc.frequency.exponentialRampToValueAtTime(620 * afinacao, quando + 0.18);
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(volume, quando + 0.005);       // ataque de 5 ms
  g.gain.exponentialRampToValueAtTime(volume * 0.05, quando + 0.21); // cai 26 dB, e a subida do tom continua audível
  g.gain.linearRampToValueAtTime(0, quando + 0.22);             // só a rampa linear aceita zero; sem ela, o som estala ao parar
  osc.connect(g).connect(destino);
  osc.start(quando); osc.stop(quando + 0.23);
}
// fim: pulo
