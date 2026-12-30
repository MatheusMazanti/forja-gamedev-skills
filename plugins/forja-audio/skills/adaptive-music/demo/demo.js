// A trilha do navegador, renderizada com OfflineAudioContext e medida: quando cada camada entra, o volume geral na troca, a emenda do laço, o combate e a vitória.
import { CAMADAS, doArquivo, gravarLaco, nota, Trecho, Trilha } from './trilha.js';

export const meta = { titulo: 'Trilha em camadas', legendaAntes: 'troca na hora, laço de uma volta', legendaDepois: 'troca na batida, laço da segunda volta' };

const TAXA = 44100, VOLTA = 4, BATIDA = 0.5, PEDIDO = 2.3, FIM = 4;
/** Um tom contínuo no lugar da música: o volume de cada camada aparece limpo na medida. */
const tom = (hz, de = 0, ate = Infinity) => (ctx, t0) => {
  const osc = new OscillatorNode(ctx, { frequency: hz });
  osc.connect(ctx.destination); osc.start(t0 + de); osc.stop(t0 + Math.min(ate, ctx.length / TAXA / 2));
};
/** Monta com `preparar(ctx)` e chama cada função no instante dela, como faria o jogo. Devolve as amostras. */
async function renderizar(dura, preparar, agenda = () => ({})) {
  const ctx = new OfflineAudioContext(1, dura * TAXA, TAXA), coisa = await preparar(ctx);
  for (const [t, fazer] of Object.entries(agenda(coisa))) ctx.suspend(+t).then(() => { fazer(); ctx.resume(); });
  return (await ctx.startRendering()).getChannelData(0);
}
// trecho: uso
/** musica: o GainNode do volume da música. Grave na tela de carregar: não precisa do gesto da pessoa, que só libera o som. */
async function ligarTrilha(ctx, musica) {
  const forma = { bpm: 120, compassos: 2, destino: musica };
  const [exploracao, combate] = await Promise.all([
    new Trecho(ctx, forma).carregar(CAMADAS, { base: 1, dia: 1 }), // a noite toca muda, já sincronizada
    new Trecho(ctx, forma).carregar({ base: CAMADAS.base }, { base: 1 }),
  ]);
  return new Trilha(exploracao, combate);
}
// fim: uso
const emLaco = (ctx, buffer, loopStart, loopEnd) => { const f = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart, loopEnd }); f.connect(ctx.destination); f.start(0); };
const direto = async (tocar, voltas, sobra = 0) => { // a mesma música tocada direto, sem laço
  const ctx = new OfflineAudioContext(1, (voltas * VOLTA + sobra) * TAXA, TAXA);
  for (let k = 0; k < voltas; k++) tocar(ctx, k * VOLTA);
  return ctx.startRendering();
};

// Medidas. Os tons são múltiplos de 100 Hz: em 10 ms cabe um número inteiro de ondas de cada um, e um não aparece na medida do outro.
const rms = (s, de, dura) => { let x = 0; const a = Math.round(de * TAXA), n = Math.round(dura * TAXA); for (let i = a; i < a + n; i++) x += s[i] ** 2; return Math.sqrt(x / n); };
const dB = (x) => 20 * Math.log10(Math.max(x, 1e-6));
function nivel(s, hz, t) {
  let a = 0, b = 0; const i0 = Math.round(t * TAXA), n = TAXA / 100;
  for (let i = 0; i < n; i++) { const w = 2 * Math.PI * hz * i / TAXA; a += s[i0 + i] * Math.cos(w); b += s[i0 + i] * Math.sin(w); }
  return Math.hypot(a, b) * 2 / n;
}
/** Instante em que o tom passa a ser ouvido (sobe = true) ou some, a partir de t. */
const quando = (s, hz, t = 0, sobe = true) => { for (; t + 0.01 < s.length / TAXA; t += 0.01) if (nivel(s, hz, t) > 0.02 === sobe) return t; return NaN; };
/** Quanto a música em laço difere da mesma música tocada direto, já descontado o volume. 0 é igual. */
function erroDoLaco(s, ideal) {
  let a = 0, b = 0, maior = 0;
  for (let i = 0; i < s.length; i++) { a += s[i] * ideal[i]; b += ideal[i] ** 2; }
  for (let i = 0; i < s.length; i++) maior = Math.max(maior, Math.abs(s[i] * b / a - ideal[i]));
  return maior;
}
/** Maior desvio do volume, em dB, em janelas de 50 ms. */
const desvio = (s, de, ate) => { const base = rms(s, de - 0.2, 0.05); let m = 0; for (let t = de; t < ate; t += 0.01) { const d = dB(rms(s, t, 0.05) / base); if (Math.abs(d) > Math.abs(m)) m = d; } return m; };

function desenhar({ tela, textura, troca, laco, ideal, emenda }) {
  const g = tela.getContext('2d'), W = 640, H = 360, x0 = 92, larg = W - x0 - 12, x = (t) => x0 + t / FIM * larg;
  g.fillStyle = '#12161d'; g.fillRect(0, 0, W, H);
  const rotulo = (cor, y, ...linhas) => { g.fillStyle = cor; g.font = 'bold 13px sans-serif'; linhas.forEach((l, i) => g.fillText(l, 8, y + i * 16)); };
  const risco = (cor, a, b, c, d) => { g.strokeStyle = cor; g.lineWidth = 1; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  const curva = (cor, n, fx, fy, grossa = 2.5) => { g.strokeStyle = cor; g.lineWidth = grossa; g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(fx(i), fy(i)); g.stroke(); };
  for (let t = 0; t <= FIM; t += BATIDA) risco(t % 2 ? '#2b3442' : '#4a586c', x(t), 48, x(t), 245);
  rotulo('#ffcf5a', 80, 'dia'); rotulo('#6fb7ff', 98, 'noite'); rotulo('#ffffff', 116, 'pedido');
  for (const [hz, cor] of [[400, '#ffcf5a'], [600, '#6fb7ff']]) curva(cor, 396, (i) => x(i / 100), (i) => 135 - nivel(troca, hz, i / 100) / 0.1414 * 75);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x(PEDIDO), 135); g.lineTo(x(PEDIDO) - 6, 147); g.lineTo(x(PEDIDO) + 6, 147); g.fill();
  rotulo('#7fe08a', 182, 'volume', 'geral');
  const base = rms(troca, 1, 0.05);
  g.font = '11px sans-serif'; g.fillStyle = '#8a96a6'; g.fillText('0 dB', x0 - 30, 178); g.fillText('-3', x0 - 18, 220);
  risco('#3a4452', x0, 174, W - 12, 174); risco('#3a4452', x0, 216, W - 12, 216);
  curva('#7fe08a', 390, (i) => x(i / 100), (i) => 174 - dB(rms(troca, i / 100, 0.05) / base) * 14);
  rotulo('#ff8f6b', 285, 'a emenda', 'do laço');
  g.fillStyle = '#8a96a6'; g.font = '11px sans-serif'; g.fillText('cinza: sem laço', 8, 322);
  const n = 0.03 * TAXA, ini = Math.round(emenda * TAXA - n / 2), k = rms(ideal, 1, 1) / rms(laco, 1, 1);
  risco('#4a586c', x0 + larg / 2, 252, x0 + larg / 2, 350);
  curva('#77818f', n, (i) => x0 + i * larg / n, (i) => 301 - ideal[ini + i] * 95, 5);
  curva('#ff8f6b', n, (i) => x0 + i * larg / n, (i) => 301 - laco[ini + i] * k * 95, 2);
  textura.needsUpdate = true;
}

export async function setup(ctx) {
  const { THREE, scene } = ctx, tela = document.createElement('canvas');
  tela.width = 640; tela.height = 360;
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: textura })));
  ctx.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  // O jeito comum: volume na hora do pedido, o mesmo tempo nas duas camadas, e o laço cortado no fim da primeira volta.
  const troca = await renderizar(FIM, (audio) => {
    const camada = (hz, gain) => { const g = new GainNode(audio, { gain }), osc = new OscillatorNode(audio, { frequency: hz }), v = new GainNode(audio, { gain: 0.1414 }); osc.connect(v).connect(g).connect(audio.destination); osc.start(0); return g.gain; };
    return [camada(400, 1), camada(600, 0)];
  }, ([dia, noite]) => ({ [PEDIDO]: () => { dia.setTargetAtTime(0, PEDIDO, 0.125); noite.setTargetAtTime(1, PEDIDO, 0.125); } }));
  const ideal = (await direto(CAMADAS.noite, 3)).getChannelData(0), arquivo = await direto(CAMADAS.noite, 1, 1.5);
  const laco = await renderizar(3 * VOLTA, (audio) => emLaco(audio, arquivo, 0, VOLTA));
  const seco = await direto(CAMADAS.dia, 2), dia = rms(seco.getChannelData(0), VOLTA, VOLTA), noite = rms(ideal, VOLTA, VOLTA);
  const estado = { tela, textura, troca, laco, ideal, arquivo, emenda: VOLTA, volumes: dB(noite / dia) };
  desenhar(estado);
  return estado;
}

export async function apply(ctx, estado) {
  const forma = { bpm: 120, compassos: 2 }, tons = { dia: tom(400), noite: tom(600) };
  const montar = (camadas, volumes) => async (audio) => { const t = await new Trecho(audio, forma).carregar(camadas, volumes); t.comecar(0); return t; };
  estado.troca = await renderizar(FIM, montar(tons, { dia: 1 }), (t) => ({ [PEDIDO]: () => t.ir({ dia: 0, noite: 1 }) }));
  estado.vaivem = await renderizar(FIM, montar(tons, { dia: 1 }), (t) => ({ 0.8: () => t.ir({ dia: 0, noite: 1 }, 0.5), 1.3: () => t.ir({ dia: 1, noite: 0 }, 0.5) }));
  estado.meia = await renderizar(FIM, montar({ ...tons, vazia: () => {} }, { dia: 0.5, noite: 1, vazia: 1 })); // camada sem nota nenhuma não pode virar NaN

  // A mesma troca com a música de verdade: uma volta inteira de dia, e a seguinte inteira de noite.
  estado.musica = await renderizar(8.2, (audio) => ligarTrilha(audio, audio.destination), (t) => ({ 3.9: () => t.exploracao.ir({ base: 1, dia: 0, noite: 1 }) }));

  const lacos = {}, taxa = TAXA;
  for (const nome of ['dia', 'noite']) lacos[nome] = await gravarLaco(CAMADAS[nome], VOLTA, { taxa });
  const prato = (await gravarLaco((ctx, t0) => nota(ctx, t0, 90, { dura: 0.15 }), VOLTA, { taxa })).getChannelData(0); estado.prato = Math.max(...Array.from({ length: 3 * TAXA / 10 }, (_, i) => Math.abs(prato[VOLTA * TAXA + i])));   // uma nota por volta
  lacos.arquivo = await gravarLaco(doArquivo(estado.arquivo), VOLTA, { taxa });
  estado.volumes = dB(rms(lacos.noite.getChannelData(0), VOLTA, VOLTA) / rms(lacos.dia.getChannelData(0), VOLTA, VOLTA));
  estado.doArquivo = await renderizar(3 * VOLTA, (audio) => emLaco(audio, lacos.arquivo, VOLTA, 2 * VOLTA));
  estado.laco = await renderizar(3 * VOLTA, montar({ noite: CAMADAS.noite }, { noite: 1 }));
  estado.emenda = 2 * VOLTA; // a primeira volta toca uma vez, e a segunda se repete: a primeira emenda é no fim dela

  // O jogo inteiro, com compassos de 1 s: três sustos seguidos, calma, combate de novo e vitória.
  const curto = { bpm: 240, compassos: 2 }, perigo = (t) => (t > 1.3 && t < 1.6) || (t > 2.2 && t < 2.4) || (t > 3 && t < 3.3) || (t > 6.3 && t < 8);
  estado.jogo = await renderizar(12, async (audio) => {
    const vitoria = await (() => { const off = new OfflineAudioContext(1, 1.2 * TAXA, TAXA), osc = new OscillatorNode(off, { frequency: 800 }), v = new GainNode(off, { gain: 0.1414 }); osc.connect(v).connect(off.destination); osc.start(0); return off.startRendering(); })();
    const exploracao = await new Trecho(audio, curto).carregar({ base: tom(400) }, { base: 1 });
    const combate = await new Trecho(audio, curto).carregar({ comeco: tom(1000, 0, 0.25), resto: tom(600, 0.25) }, { comeco: 1, resto: 1 });
    return { trilha: new Trilha(exploracao, combate, 1.5), vitoria };
  }, ({ trilha, vitoria }) => Object.fromEntries(Array.from({ length: 235 }, (_, i) => (i + 1) / 20).map((t) => [t, () => { trilha.estado(perigo(t)); if (t === 7.7) trilha.vitoria(vitoria, 1); }])));
  desenhar(estado);
}

export function measure(ctx, { troca, vaivem, meia, laco, ideal, emenda, volumes, prato, doArquivo: arq, musica, jogo }) {
  const degrau = (s) => { const i = Math.round(emenda * TAXA); let m = 0; for (let k = -4; k < 4; k++) m = Math.max(m, Math.abs(s[i + k - 1] - 2 * s[i + k] + s[i + k + 1])); return m; }; // a quebra da onda: a inclinação normal dela não conta
  const m = { entra: quando(troca, 600, 1), sai: quando(troca, 400, 1, false), queda: desvio(troca, 1.2, 3.9), volumes, erro: erroDoLaco(laco, ideal), quebra: degrau(laco) / degrau(ideal) * rms(ideal, 1, 2) / rms(laco, 1, 2) };
  if (!jogo) return m;
  const luta = quando(jogo, 1000), volta = quando(jogo, 400, luta + 0.5), luta2 = quando(jogo, 1000, volta), vitoria = quando(jogo, 800), retorno = quando(jogo, 400, vitoria + 0.5);
  return { ...m, prato, naMusica: dB(rms(musica, 4.1, VOLTA) / rms(musica, 0.1, VOLTA)), vaivem: desvio(vaivem, 0.8, 3.9), meia: dB(nivel(meia, 400, 1) / nivel(meia, 600, 1)), erroArquivo: erroDoLaco(arq, ideal),
    luta, volta, luta2, vitoria, retorno, somem: [quando(jogo, 400, luta, false) - luta, quando(jogo, 600, vitoria, false) - vitoria], fimDaVitoria: quando(jogo, 800, vitoria, false) - vitoria, lutaDepois: quando(jogo, 1000, retorno) };
}

export function check({ antes: a, depois: d }) {
  const f = (x, casas = 2) => (x ?? NaN).toFixed(casas).replace('.', ','), em = (x, alvo) => Math.abs(x - alvo) < 0.021;
  return [
    { nome: 'a camada entra na batida', ok: em(a.entra, PEDIDO) && em(d.entra, 2.5), detalhe: `pedida em 2,30 s, com uma batida a cada 0,50 s: ouvida em ${f(a.entra)} -> ${f(d.entra)} s` },
    { nome: 'a camada que sai some em uma batida', ok: d.sai > 2.55 && d.sai < 3.05, detalhe: `em ${f(d.sai)} s` },
    { nome: 'a troca de camada não muda o volume geral', ok: a.queda < -2.7 && Math.abs(d.queda) < 1, detalhe: `maior desvio de ${f(a.queda, 1)} -> ${f(d.queda, 1)} dB` },
    { nome: 'com a música de verdade, o dia e a noite soam no mesmo volume', ok: Math.abs(d.naMusica) < 0.5, detalhe: `a volta da noite contra a do dia: ${f(d.naMusica, 1)} dB` },
    { nome: 'desfazer a troca no meio também não muda o volume', ok: Math.abs(d.vaivem) < 1, detalhe: `maior desvio de ${f(d.vaivem, 1)} dB` },
    { nome: 'as camadas que se revezam têm o mesmo volume médio', ok: Math.abs(a.volumes) > 1 && Math.abs(d.volumes) < 0.1, detalhe: `noite contra dia: ${f(a.volumes, 1)} -> ${f(Math.abs(d.volumes), 1)} dB` },
    { nome: 'a camada com uma nota por volta não distorce', ok: d.prato > 0.6 && d.prato < 0.71, detalhe: `pico de ${f(d.prato)}` },
    { nome: 'meia tensão deixa a camada 6 dB mais baixa', ok: Math.abs(d.meia + 6) < 0.2, detalhe: `${f(d.meia, 1)} dB` },
    { nome: 'o laço emenda sem estalo e com a cauda', ok: a.erro > 0.05 && a.quebra > 5 && d.erro < 0.001 && d.quebra < 1.1, detalhe: `diferença para a música tocada direto: ${f(a.erro, 4)} -> ${f(d.erro, 4)}; quebra da onda na emenda, contra a normal: ${f(a.quebra, 1)} -> ${f(d.quebra, 1)} vezes` },
    { nome: 'um arquivo com cauda vira o mesmo laço', ok: d.erroArquivo < 0.001, detalhe: `diferença de ${f(d.erroArquivo, 4)}` },
    { nome: 'o combate entra no compasso, do início', ok: em(d.luta, 2.1), detalhe: `perigo em 1,35 s, com compassos em 0,10 s, 1,10 s, 2,10 s...: ouvido em ${f(d.luta)} s` },
    { nome: 'entrar e sair do combate não vira sirene', ok: em(d.volta, 5.1), detalhe: `três sustos até 3,25 s, e a exploração só volta em ${f(d.volta)} s, depois de 1,5 s de calma` },
    { nome: 'o trecho anterior some em uma batida', ok: d.somem?.every((x) => x > 0.15 && x < 0.24), detalhe: `${d.somem?.map((x) => f(x)).join(' e ')} s, com batidas de 0,25 s` },
    { nome: 'depois da vitória, o combate não volta sozinho', ok: Number.isNaN(d.lutaDepois), detalhe: `o jogo ainda avisou perigo por 0,3 s depois dela; combate de novo em ${f(d.lutaDepois)} s` },
    { nome: 'a vitória entra no compasso e devolve a música', ok: em(d.luta2, 7.1) && em(d.vitoria, 8.1) && em(d.retorno, 9.1) && d.fimDaVitoria < 1.25, detalhe: `combate em ${f(d.luta2)} s, vitória em ${f(d.vitoria)} s, exploração em ${f(d.retorno)} s` },
  ];
}
