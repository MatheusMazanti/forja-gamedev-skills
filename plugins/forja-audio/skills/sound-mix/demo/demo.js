// O mesmo trecho de jogo renderizado duas vezes com OfflineAudioContext: música o tempo todo, duas falas emendadas com um grito curto no
// meio da segunda, duas rajadas de 10 moedas, sorteadas entre 4 gravações, e uma moeda sozinha.
import { baixar, criarGravador, criarMixagem } from './mixagem.js';

export const meta = { legendaAntes: 'tudo no volume do arquivo', legendaDepois: 'grupos, voz abaixa a música, 3 cópias' };

const TAXA = 44100, DURA = 3, FALAS = [[1.05, 0], [1.5, 0], [1.9, 1]], RAJADAS = [0.35, 2.45], SOZINHA = 1.6;
const PEDIDO = { voz: 0, efeitos: -6, interface: -9, musica: -14, ambiente: -18 }; // os volumes que o texto recomenda, em dB
const TRILHAS = [['música', '#5aa9ff'], ['voz', '#ffb454'], ['moedas', '#ffe066'], ['o que sai', '#cfd6df']];

const criarSom = (segundos, f) => {
  const b = new AudioBuffer({ length: Math.round(segundos * TAXA), sampleRate: TAXA });
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = f(i / TAXA) * Math.min(1, i / 200, (d.length - i) / 200);
  return b;
};
const onda = (hz, t) => Math.sin(2 * Math.PI * hz * t);

const semMixagem = (ctx, s) => {
  const tocar = (som, t) => { const f = new AudioBufferSourceNode(ctx, { buffer: som }); f.connect(ctx.destination); f.start(t); };
  tocar(s.musica[0], 0);
  for (const [t, qual] of FALAS) tocar(s.voz[qual], t);
  for (const [t, qual] of s.instantes) tocar(s.moeda[qual], t);
};
const comMixagem = (ctx, s) => {
  const mix = criarMixagem(ctx);
  const musica = new AudioBufferSourceNode(ctx, { buffer: s.musica[0] }); // como a Trilha de adaptive-music, que recebe o grupo e não passa por tocar()
  musica.connect(mix.entrada('musica')); musica.start(0);
  for (const [t, qual] of FALAS) mix.falar(s.voz[qual], t);
  for (const [t, qual] of s.instantes) mix.efeito('moeda', s.moeda[qual], t);
};

/** Renderiza uma trilha por vez, calando as outras, e por fim todas juntas. */
async function renderizar(montar, sons) {
  const mudo = (b) => new AudioBuffer({ length: b.length, sampleRate: TAXA });
  const saida = [];
  for (const so of ['musica', 'voz', 'moeda', null]) {
    const ctx = new OfflineAudioContext(1, DURA * TAXA, TAXA);
    const ouvidos = { ...sons };
    for (const k of ['musica', 'voz', 'moeda']) if (so && so !== k) ouvidos[k] = sons[k].map(mudo);
    montar(ctx, ouvidos);
    saida.push((await ctx.startRendering()).getChannelData(0));
  }
  return saida;
}

/** Quanto há de uma frequência em um intervalo, em dB. */
const nivelDoTom = (s, hz, de, ate) => {
  let a = 0, b = 0; const n = Math.round((ate - de) * TAXA), i0 = Math.round(de * TAXA);
  for (let i = 0; i < n; i++) { a += s[i0 + i] * onda(hz, i / TAXA); b += s[i0 + i] * onda(hz, i / TAXA + 0.25 / hz); }
  return 20 * Math.log10(Math.max(1e-6, 2 * Math.hypot(a, b) / n));
};

/** Medidas curtas, sem e com a mixagem: o maior degrau ao cortar uma cópia no pico da onda, o efeito de metade do controle do menu, o pico de três sons altos juntos, o volume de cada grupo e qual cópia sai para dar lugar à quarta. */
async function ensaiar(mixado) {
  const render = async (montar) => {
    const ctx = new OfflineAudioContext(1, 0.3 * TAXA, TAXA), direto = (som, ate) => { const f = new AudioBufferSourceNode(ctx, { buffer: som }); f.connect(ctx.destination); f.start(0); f.stop(ate); };
    montar(mixado ? criarMixagem(ctx) : null, direto);
    return (await ctx.startRendering()).getChannelData(0);
  };
  const grave = criarSom(0.3, (t) => onda(100, t)), mudo = criarSom(0.3, () => 0), CORTE = 0.1025; // 10,25 voltas: a onda está no topo
  const cortado = await render((mix, direto) => { if (mix) [grave, mudo, mudo, mudo].forEach((s, i) => mix.efeito('x', s, i * CORTE / 3)); else direto(grave, CORTE); });
  const tom = (valor) => render((mix, direto) => { mix?.volumeDoJogador('musica', valor); if (mix) mix.tocar(grave, 'musica', 0); else direto(grave, 0.3); });
  const altos = await render((mix, direto) => { for (let i = 0; i < 3; i++) if (mix) mix.tocar(grave, 'voz', 0); else direto(grave, 0.3); });
  const HZ = [500, 700, 900, 1100, 1300], baixos = HZ.map((hz) => criarSom(0.3, (t) => 0.1 * onda(hz, t))); // um tom por grupo ou por cópia, para separar depois
  const juntos = await render((mix, direto) => baixos.forEach((s, i) => { if (mix) mix.tocar(s, Object.keys(PEDIDO)[i], 0); else direto(s, 0.3); }));
  const quatro = await render((mix, direto) => baixos.slice(0, 4).forEach((s, i) => { if (mix) mix.efeito('x', s, i * 0.02); else direto(s, 0.3); })); // a primeira é a mais antiga
  const pico = (s) => s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  return { degrau: cortado.reduce((m, x, i) => Math.max(m, i ? Math.abs(x - cortado[i - 1]) : 0), 0) / pico(cortado), metade: 20 * Math.log10(pico(await tom(0.5)) / pico(await tom(1))), pico: pico(altos), grupos: HZ.map((hz) => nivelDoTom(juntos, hz, 0.08, 0.28)), copias: HZ.slice(0, 4).map((hz) => nivelDoTom(quatro, hz, 0.16, 0.26)) };
}

/** Um jogo ao vivo, com o ganho do jogo em +8 dB, gravado como quem desenvolve grava. Devolve o volume do tom na gravação e no arquivo original. */
async function gravarAoVivo() {
  const ctx = new AudioContext({ sampleRate: TAXA }), mix = criarMixagem(ctx, { ganho: 8 }), Original = window.MediaRecorder, fita = []; let cru, chegou;
  // O gravador por dentro, para saber quanto som ele já tem. Os pedaços pedidos aqui ficam aqui: o gravador publicado recebe tudo de uma vez no fim, como no jogo.
  window.MediaRecorder = class extends Original {
    constructor(...a) { super(...a); cru = this; this.addEventListener('dataavailable', (e) => {
      if (e.tudo) return;
      e.stopImmediatePropagation(); fita.push(e.data); chegou?.();
      if (this.state === 'inactive') this.dispatchEvent(Object.assign(new BlobEvent('dataavailable', { data: new Blob(fita) }), { tudo: true }));
    }); }
  };
  const gravador = criarGravador(ctx, mix.fim); window.MediaRecorder = Original;
  const abrir = async (blob) => (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
  await ctx.resume();
  mix.tocar(criarSom(2, (t) => 0.1 * onda(500, t)), 'voz').fonte.loop = true; // em laço, o tom não acaba antes da gravação
  gravador.comecar();
  // Em máquina ocupada, o som chega ao gravador com mais de meio segundo de atraso: espera a fita ter o que as medidas usam, e não um tempo.
  for (let tem = 0; tem < 0.6 && ctx.currentTime < 60;) {
    await new Promise((ok) => { chegou = ok; setTimeout(() => cru.requestData(), 50); });
    tem = await abrir(new Blob(fita)).then((som) => som.length / TAXA, () => 0); // vazia, ela ainda não abre
  }
  const blob = await gravador.parar(), som = await abrir(blob).catch(() => []), pedidos = []; // arquivo que não abre conta como vazio, e o check reprova pelo nome
  const clicar = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { pedidos.push(this.download, this.href.slice(0, 5)); }; // não baixa nada na bancada
  baixar(blob); HTMLAnchorElement.prototype.click = clicar;
  await ctx.close();
  return { segundos: som.length / TAXA, ganho: nivelDoTom(som, 500, 0.2, 0.4) + 20, baixou: pedidos.join(' '), tipo: blob.type };
}

function desenhar(estado) {
  const g = estado.tela.getContext('2d'), W = 640, H = 360, topo = 44, alto = (H - topo) / 4;
  g.fillStyle = '#12161d'; g.fillRect(0, 0, W, H);
  estado.som.forEach((s, k) => {
    const meio = topo + alto * (k + 0.5), cabe = alto * 0.36, larg = W - 90;
    g.strokeStyle = '#3a4452'; g.setLineDash([4, 4]);
    for (const y of [-cabe, cabe]) { g.beginPath(); g.moveTo(90, meio + y); g.lineTo(W, meio + y); g.stroke(); }
    g.fillStyle = TRILHAS[k][1]; g.font = 'bold 15px sans-serif'; g.fillText(TRILHAS[k][0], 8, meio + 5);
    for (let x = 0; x < larg; x++) {
      let pico = 0;
      for (let i = Math.floor(x * s.length / larg); i < (x + 1) * s.length / larg; i++) pico = Math.max(pico, Math.abs(s[i] ?? 0));
      const h = Math.min(pico * cabe, alto / 2);
      g.fillStyle = TRILHAS[k][1]; g.fillRect(90 + x, meio - Math.min(h, cabe), 1, 2 * Math.min(h, cabe));
      if (h > cabe) { g.fillStyle = '#ff3b3b'; g.fillRect(90 + x, meio - h, 1, h - cabe); g.fillRect(90 + x, meio + cabe, 1, h - cabe); } // passou do máximo: distorce
    }
  });
  estado.textura.needsUpdate = true;
}

export async function setup(ctx) {
  const { THREE, scene } = ctx;
  const sons = {
    musica: [criarSom(DURA, (t) => (onda(220, t) + onda(277, t) + onda(330, t)) * 0.27 * (0.75 + 0.25 * onda(4, t)))],
    voz: [0.65, 0.12].map((dura) => criarSom(dura, (t) => ((2 * ((150 * t) % 1) - 1) * 0.6 + onda(450, t) * 0.4) * 0.8 * (0.55 + 0.45 * onda(5, t)))),
    moeda: [0.95, 0.98, 1.02, 1.05].map((altura) => criarSom(0.35, (t) => Math.sign(onda(1319 * altura, t)) * 0.4 * Math.exp(-9 * t))),
    // um punhado coletado de uma vez: dez moedas espalhadas em 0,1 s, cada uma com uma das 4 gravações
    instantes: [...RAJADAS.flatMap((t) => Array.from({ length: 10 }, () => [t + ctx.rng() * 0.1, Math.floor(ctx.rng() * 4)])), [SOZINHA, 0]].sort((a, b) => a[0] - b[0]),
  };
  const tela = document.createElement('canvas');
  tela.width = 640; tela.height = 360;
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: textura })));
  ctx.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const estado = { sons, tela, textura, som: await renderizar(semMixagem, sons), ensaio: await ensaiar(false) };
  desenhar(estado);
  return estado;
}

export async function apply(ctx, estado) {
  estado.som = await renderizar(comMixagem, estado.sons);
  estado.ensaio = await ensaiar(true);
  estado.aoVivo = await gravarAoVivo();
  estado.atraso = 0.006; // o DynamicsCompressorNode atrasa o som em 6 ms, e as janelas de medida são curtas
  desenhar(estado);
}

/** Volume médio, em dB, de um intervalo. */
const volume = (s, de, ate) => {
  let e = 0;
  const a = Math.round(de * TAXA), b = Math.round(ate * TAXA);
  for (let i = a; i < b; i++) e += s[i] * s[i];
  return 10 * Math.log10(Math.max(1e-12, e / (b - a)));
};

export function measure(ctx, { som: [musica, voz, moedas, tudo], ensaio, aoVivo, atraso = 0 }) {
  const nivel = (s, de, ate) => volume(s, de + atraso, ate + atraso);
  return {
    musica: { solo: nivel(musica, 0.5, 1), fala: nivel(musica, 1.3, 1.5), segunda: nivel(musica, 1.8, 1.9), grito: nivel(musica, 2.08, 2.15), fim: nivel(musica, 2.74, 2.99) },
    vozNaFala: nivel(voz, 1.3, 1.5),
    sozinha: nivel(moedas, SOZINHA, SOZINHA + 0.2),
    rajada: Math.max(...RAJADAS.map((t) => nivel(moedas, t + 0.1, t + 0.3))) - nivel(moedas, SOZINHA, SOZINHA + 0.2),
    ensaio, aoVivo,
    fracEstourou: tudo.reduce((n, x) => n + (Math.abs(x) > 1), 0) / tudo.length,
  };
}

export function check({ antes, depois }) {
  const f = (x) => x.toFixed(1);
  /** Quanto a música baixou em um intervalo, descontado o que a melodia já varia sozinha. */
  const queda = (k) => depois.musica[k] - antes.musica[k] - (depois.musica.solo - antes.musica.solo);
  const { copias } = depois.ensaio, grupos = depois.ensaio.grupos.map((x, i) => x - antes.ensaio.grupos[i] - 1.7); // o limitador soma 1,7 dB
  return [
    { nome: 'a voz abaixa a música em 8 dB', ok: Math.abs(queda('fala') + 8) < 0.5, detalhe: `${f(queda('fala'))} dB` },
    { nome: 'a música espera a segunda fala acabar', ok: Math.abs(queda('segunda') + 8) < 0.5, detalhe: `${f(queda('segunda'))} dB depois que a primeira acabou` },
    { nome: 'um grito curto não traz a música de volta no meio da fala longa', ok: Math.abs(queda('grito') + 8) < 0.5, detalhe: `${f(queda('grito'))} dB depois do grito` },
    { nome: 'a música volta depois da fala', ok: Math.abs(queda('fim')) < 0.5, detalhe: `${f(queda('fim'))} dB` },
    { nome: 'a voz fica bem acima da música', ok: depois.vozNaFala - depois.musica.fala > 15, detalhe: `${f(antes.vozNaFala - antes.musica.fala)} -> ${f(depois.vozNaFala - depois.musica.fala)} dB` },
    { nome: 'dez moedas tocam no máximo três cópias', ok: antes.rajada > 7.5 && depois.rajada < 5 && depois.rajada > 2.5, detalhe: `volume da rajada, de 4 gravações, sobre o de uma moeda: ${f(antes.rajada)} -> ${f(depois.rajada)} dB` },
    { nome: 'a quarta cópia entra no lugar da mais antiga', ok: copias[0] < copias[3] - 30 && Math.max(...copias.slice(1)) - Math.min(...copias.slice(1)) < 0.5, detalhe: `da mais antiga à mais nova: ${copias.map((x) => x.toFixed(0)).join(', ')} dB` },
    { nome: 'o efeito sai pelo grupo de efeitos', ok: Math.abs(depois.sozinha - antes.sozinha + 6 - 1.7) < 0.3, detalhe: `uma moeda sozinha: ${f(depois.sozinha - antes.sozinha)} dB, que são -6 do grupo e +1,7 do limitador` },
    { nome: 'cada grupo sai no volume dele', ok: Object.values(PEDIDO).every((db, i) => Math.abs(grupos[i] - db) < 0.3), detalhe: Object.keys(PEDIDO).map((g, i) => `${g} ${f(grupos[i])}`).join(', ') },
    { nome: 'a saída não estoura', ok: antes.fracEstourou > 0.001 && depois.fracEstourou === 0, detalhe: `${(antes.fracEstourou * 100).toFixed(2)}% -> ${(depois.fracEstourou * 100).toFixed(2)}% das amostras` },
    { nome: 'o limitador segura três sons altos', ok: antes.ensaio.pico > 2.5 && depois.ensaio.pico < 1.05, detalhe: `pico de ${antes.ensaio.pico.toFixed(2)} -> ${depois.ensaio.pico.toFixed(2)}` },
    { nome: 'o limitador soma 1,7 dB a tudo', ok: Math.abs(depois.musica.solo - antes.musica.solo + 14 - 1.7) < 0.2, detalhe: `a música, no grupo de -14 dB, saiu ${f(depois.musica.solo - antes.musica.solo)} dB` },
    { nome: 'a cópia cortada some sem estalo', ok: antes.ensaio.degrau > 0.9 && depois.ensaio.degrau < 0.05, detalhe: `maior degrau entre duas amostras: ${antes.ensaio.degrau.toFixed(3)} -> ${depois.ensaio.degrau.toFixed(3)} do pico` },
    { nome: 'o ganho do jogo e o gravador valem ao vivo', ok: Math.abs(depois.aoVivo?.ganho - 9.7) < 0.7 && depois.aoVivo.segundos > 0.4 && depois.aoVivo.baixou === 'partida.webm blob:', detalhe: `pedidos 8 dB, mais 1,7 do limitador: saiu ${f(depois.aoVivo?.ganho ?? 0)} em ${f(depois.aoVivo?.segundos ?? 0)} s de ${depois.aoVivo?.tipo}` },
    { nome: 'metade do controle do menu baixa o grupo em 6 dB', ok: Math.abs(depois.ensaio.metade + 6) < 0.2, detalhe: `${f(depois.ensaio.metade)} dB` },
  ];
}
