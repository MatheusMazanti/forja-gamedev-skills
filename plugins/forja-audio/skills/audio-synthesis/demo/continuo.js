// Sons que nunca param e seguem um número do jogo: motor com marchas, pneu, vento e água. O ensaio (ensaio-continuo.js) dirige um carro com isto e mede a saída.

// trecho: cambio
/** Câmbio automático. tetos: a velocidade, em m/s, em que cada marcha chega ao giro de troca. Barco, avião e carro elétrico têm uma só: [velocidade máxima].
 *  desce fica abaixo de sobe * tetos[i] / tetos[i + 1]; acima disso, o carro troca de marcha sem parar. */
export function criarCambio({ tetos = [14, 25, 36, 47, 58], lenta = 900, sobe = 6200, desce = 3000, troca = 0.15 } = {}) {
  let marcha = 0, falta = 0;
  return (v, gas, dt) => {
    const giroEm = (m) => sobe * v / tetos[m]; // dentro da marcha, o giro é proporcional à velocidade
    falta -= dt;
    const passo = falta > 0 ? 0 : giroEm(marcha) > sobe && marcha < tetos.length - 1 ? 1 : giroEm(marcha) < desce && marcha > 0 ? -1 : 0;
    if (passo) { marcha += passo; falta = troca; }
    return { marcha: marcha + 1, giro: Math.max(lenta + 1500 * gas, Math.min(giroEm(marcha), sobe * 1.1)), trocando: falta > 0 }; // parado, o gás já sobe o giro
  };
}
// fim: cambio

// trecho: motor
/** A altura do motor é o número de explosões por segundo. No de 4 tempos, cada cilindro explode uma vez a cada duas voltas. */
export const hzDoMotor = (giro, cilindros = 4) => giro / 60 * cilindros / 2;

/** Leva o parâmetro até o valor em uns 0,1 s, a partir de onde ele está. Trocar o .value do volume estala. */
const vai = (ctx, parametro, valor, tempo = 0.04) => parametro.setTargetAtTime(valor, ctx.currentTime, tempo);

export function criarMotor(ctx, destino, { cilindros = 4, volume = 0.15 } = {}) {
  const saida = new GainNode(ctx, { gain: 0 }), filtro = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 400 });
  const aperto = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.5)) }); // distorce: cria os agudos que o celular consegue tocar
  aperto.connect(filtro).connect(saida).connect(destino);
  const ondas = [[1, 0.5], [0.5, 0.25], [1.51, 0.1]].map(([vezes, parte]) => { // explosões, a diferença entre os cilindros e um ronco que bate com elas
    const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hzDoMotor(900, cilindros) * vezes });
    osc.connect(new GainNode(ctx, { gain: parte })).connect(aperto);
    osc.start();
    return { osc, vezes };
  });
  return {
    ajustar({ giro, gas = 0, trocando = false, ligado = true }) {
      for (const { osc, vezes } of ondas) vai(ctx, osc.frequency, hzDoMotor(giro, cilindros) * vezes);
      vai(ctx, filtro.frequency, 300 + giro * 0.15 + gas * 1500); // o gás abre o som, além de aumentar
      vai(ctx, saida.gain, ligado ? volume * (trocando ? 0.3 : 0.45 + 0.55 * gas) : 0); // na troca, a embreagem corta a força
    },
    parar() { vai(ctx, saida.gain, 0); for (const { osc } of ondas) osc.stop(ctx.currentTime + 0.4); },
  };
}
// fim: motor

// trecho: chiado
/** Dois segundos de ruído, um só para o jogo inteiro. */
export function criarRuido(ctx, sorteio = Math.random) {
  const ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), dados = ruido.getChannelData(0);
  for (let i = 0; i < dados.length; i++) dados[i] = sorteio() * 2 - 1;
  return ruido;
}

/** Ruído filtrado que nunca para. Quem muda é o volume e a frequência do filtro. */
export function criarChiado(ctx, destino, ruido, { tipo = 'bandpass', Q = 1, inicio = 0 } = {}) {
  const fonte = new AudioBufferSourceNode(ctx, { buffer: ruido, loop: true }), filtro = new BiquadFilterNode(ctx, { type: tipo, Q }), saida = new GainNode(ctx, { gain: 0 });
  fonte.connect(filtro).connect(saida).connect(destino);
  fonte.start(0, inicio); // cada um começa em outro ponto: no mesmo, dois chiados viram um só
  return {
    ajustar(volume, hz) { vai(ctx, saida.gain, volume); vai(ctx, filtro.frequency, hz); },
    parar() { vai(ctx, saida.gain, 0); fonte.stop(ctx.currentTime + 0.4); },
  };
}
// fim: chiado

// trecho: carro
/** Tudo o que soa sem parar em um carro. v em m/s, negativa de ré; gas, derrapa e molhado de 0 a 1. Chame a cada quadro, com ligado: false no menu e na pausa. */
export function criarSomDoCarro(ctx, destino, { sorteio, ...opcoes } = {}) {
  const ruido = criarRuido(ctx, sorteio), cambio = criarCambio(opcoes), motor = criarMotor(ctx, destino, opcoes);
  const pneu = criarChiado(ctx, destino, ruido, { Q: 6 }), vento = criarChiado(ctx, destino, ruido, { Q: 0.6, inicio: 0.7 }), agua = criarChiado(ctx, destino, ruido, { tipo: 'highpass', inicio: 1.3 });
  return {
    quadro({ v, gas, derrapa = 0, molhado = 0, ligado = true }, dt) {
      v = Math.abs(v); // de ré, ou rodando de costas em uma derrapada
      const estado = cambio(v, gas, dt), sim = ligado ? 1 : 0;
      motor.ajustar({ ...estado, gas, ligado });
      pneu.ajustar(sim * derrapa * Math.min(1, v / 10) * 0.5, 850 + 10 * v + 250 * derrapa);
      vento.ajustar(sim * (v / 60) ** 2 * 0.15, 300 + 9 * v);
      agua.ajustar(sim * molhado * Math.min(1, v / 25) * 0.035, 2600);
      return estado; // o painel mostra o mesmo giro e a mesma marcha que se ouvem
    },
    parar() { for (const x of [motor, pneu, vento, agua]) x.parar(); },
  };
}

/** Aba escondida para o laço do jogo, e não o som: sem isto, o motor fica preso na última nota. pausado: só para quem pausa o jogo com ctx.suspend(). */
export const calarNaAbaEscondida = (ctx, pausado) => document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : pausado?.() || ctx.resume());
// fim: carro
