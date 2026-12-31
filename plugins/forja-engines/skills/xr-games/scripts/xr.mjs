#!/usr/bin/env node
// A conta de um jogo em VR ou AR, sem engine: arremesso, giro em passos, vinheta, tamanho em graus, pegar, teleporte e altura.   Uso: node xr.mjs --teste
// Vetor é [x, y, z] em metros, e quaternion é [x, y, z, w]. No jogo, x é direita, y é cima e -z é frente, como no WebXR, no OpenXR e no Godot.

export const AJUSTE = {
  memoria: 0.12, janela: 0.04, cego: 0.2,          // s de amostras guardadas, o trecho em que a velocidade é medida, e quanto ela vale sem ver a mão
  guarda: 2,                                       // s que a coisa espera a mão que os sensores perderam
  giro: 30, porSegundo: 60, vira: 0.7, solta: 0.3, // graus por passo e, no giro contínuo, por segundo; analógico para virar e para armar de novo
  aberta: 70, fechada: 30, fechar: 0.2, abrir: 0.4, // vinheta: metade do ângulo visível, em graus, e s para fechar e abrir
  aperta: 0.6, larga: 0.4,                         // gatilho de pegar: fecha acima de um, abre abaixo do outro
  perto: 0.1, longe: 5, cone: 7, troca: 0.7,       // m até a superfície; m e graus do raio; quanto o outro precisa ganhar para tomar o destaque
};
const menos = (a, b) => a.map((v, i) => v - b[i]), escala = (a, k) => a.map((v) => v * k), ponto = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norma = (a) => Math.sqrt(ponto(a, a));

/** Quanto um objeto de `tamanho` metros ocupa da vista, em graus, e o contrário: o tamanho que ocupa `g` graus a essa distância. */
export const emGraus = (tamanho, distancia) => (2 * Math.atan(tamanho / 2 / distancia) * 180) / Math.PI;
export const emMetros = (g, distancia) => 2 * distancia * Math.tan((g * Math.PI) / 360);

/** Velocidade do que a mão larga. Guarde a pose do OBJETO, e não a da mão, no espaço do rastreamento: o teleporte e o giro não entram na conta. */
export class Arremesso {
  constructor(a = AJUSTE) { this.a = a; this.amostras = []; }
  esquecer() { this.amostras.length = 0; }
  /** Uma vez por quadro, com o objeto na mão. t em segundos. */
  guardar(t, p, q) {
    this.amostras.push({ t, p: [...p], q: [...q] });
    while (t - this.amostras[0].t > this.a.memoria) this.amostras.shift();
  }
  /** O trecho mais rápido da memória: quando o dedo abre, a mão já está freando. t é o instante de agora: sem ver a mão, a memória para no tempo e vence. Devolve m/s e rad/s. */
  soltar(t) {
    let melhor = { v: [0, 0, 0], w: [0, 0, 0] }, pico = 0;
    if (t - this.amostras.at(-1)?.t > this.a.cego) return melhor;
    for (const [i, a] of this.amostras.entries()) {
      const b = this.amostras.slice(i + 1).find((x) => x.t - a.t >= this.a.janela - 1e-6);
      if (!b) break;
      const v = escala(menos(b.p, a.p), 1 / (b.t - a.t));
      if (norma(v) >= pico) { pico = norma(v); melhor = { v, w: giroEntre(a.q, b.q, b.t - a.t) }; }
    }
    return melhor;
  }
}
/** Velocidade angular, em rad/s, que leva de uma rotação a outra pelo lado curto. */
export function giroEntre([ax, ay, az, aw], [bx, by, bz, bw], dt) {
  const d = [bw * -ax + bx * aw + by * -az - bz * -ay, bw * -ay - bx * -az + by * aw + bz * -ax, bw * -az + bx * -ay - by * -ax + bz * aw], w = bw * aw - bx * -ax - by * -ay - bz * -az;
  const s = norma(d), ang = 2 * Math.atan2(s, Math.abs(w));                // |w|: q e -q são a mesma rotação
  return s < 1e-6 ? [0, 0, 0] : escala(d, ((w < 0 ? -1 : 1) * ang) / s / dt);
}

/** Um passo por empurrão. Devolve os graus para girar agora; positivo é para a esquerda, como em volta do eixo y. */
export class GiroEmPassos {
  constructor(a = AJUSTE) { this.a = a; this.armado = true; }
  passo(x, y = 0) {
    if (Math.hypot(x, y) < this.a.solta) this.armado = true;
    if (!this.armado || Math.abs(x) < this.a.vira || Math.abs(x) < Math.abs(y)) return 0; // o empurrão para a frente é do teleporte
    this.armado = false;
    return -Math.sign(x) * this.a.giro;
  }
}
/** Onde pôr o corpo para girar em volta da CABEÇA. Girar o corpo em volta da própria origem arrasta quem andou pela sala. */
export function girarEmVolta(corpo, cabeca, g) {
  const r = (g * Math.PI) / 180, x = corpo[0] - cabeca[0], z = corpo[2] - cabeca[2];
  return [cabeca[0] + x * Math.cos(r) + z * Math.sin(r), corpo[1], cabeca[2] - x * Math.sin(r) + z * Math.cos(r)];
}
/** Onde pôr o corpo para a CABEÇA parar em cima do destino, um ponto do chão. subida: a de quem joga sentado; sem ela, o teleporte devolve a pessoa à altura da cadeira. */
export const levarCabecaA = (corpo, cabeca, destino, subida = 0) => [corpo[0] + destino[0] - cabeca[0], destino[1] + subida, corpo[2] + destino[2] - cabeca[2]];
/** Metade do ângulo visível. Só o movimento que o CONTROLE faz conta: fechar a vista de quem anda com as próprias pernas atrapalha. */
export class Vinheta {
  constructor(a = AJUSTE) { this.a = a; this.angulo = a.aberta; }
  passo(movendo, dt) {
    const { aberta, fechada, fechar, abrir } = this.a, v = (aberta - fechada) / (movendo ? -fechar : abrir);
    return (this.angulo = Math.max(fechada, Math.min(aberta, this.angulo + v * dt)));
  }
}
/** Onde abrir um painel: parado no mundo, na direção em que a pessoa está virada, e um pouco abaixo dos olhos. Devolve o centro; vire-o para a cabeça. */
export function painelNaFrente(cabeca, frente, distancia = 1.5, abaixo = 10) {
  const n = Math.hypot(frente[0], frente[2]) || 1, r = (abaixo * Math.PI) / 180, d = distancia * Math.cos(r);
  return [cabeca[0] + (frente[0] / n) * d, cabeca[1] - distancia * Math.sin(r), cabeca[2] + (frente[2] / n) * d];
}
/** A maior taxa que o aparelho oferece sem passar do alvo. A pessoa escolhe a dela no sistema: sem lista, não mexa. */
export const escolherTaxa = (ofertas, alvo = 90) => (ofertas?.length ? Math.max(...ofertas.filter((x) => x <= alvo + 0.5), Math.min(...ofertas)) : null);
/** Quanto subir o corpo para quem joga sentado ver da altura em que o jogo foi desenhado. Meça com a pessoa olhando para a frente, por 1 s. */
export const subirSentado = (olhos, alturaDoJogo) => Math.max(0, alturaDoJogo - olhos);

/** Botão analógico com dois limites. Com um só, a mola do gatilho larga e pega o objeto de novo em quadros seguidos. */
export class Aperto {
  constructor(a = AJUSTE) { this.a = a; this.fechado = false; }
  /** Devolve 'pegou', 'largou' ou null, uma vez por mudança. */
  passo(valor) {
    if (!this.fechado && valor >= this.a.aperta) { this.fechado = true; return 'pegou'; }
    if (this.fechado && valor <= this.a.larga) { this.fechado = false; return 'largou'; }
    return null;
  }
}
/** O que a mão pegaria agora. mao: { p, frente }; coisas: [{ p, raio, livre }]. Perto ganha de longe, e o destaque atual ganha de quem empata com ele. */
export function escolher(mao, coisas, atual = null, a = AJUSTE) {
  let melhor = null, nota = Infinity;
  for (const c of coisas) {
    if (!c.livre) continue;
    const ate = menos(c.p, mao.p), d = norma(ate), folga = Math.max(0, d - c.raio);
    const fora = (Math.acos(Math.min(1, ponto(ate, mao.frente) / (d || 1))) * 180) / Math.PI - (Math.asin(Math.min(1, c.raio / (d || 1))) * 180) / Math.PI;
    const k = c === atual ? a.troca : 1;                                  // sem esta folga, o destaque pisca entre dois objetos vizinhos
    // Perto, vale a distância até a superfície; no raio, o ângulo. A distância até o centro desempata: a mão dentro do caixote pega o copo, e o raio pega o que está na frente.
    const n = folga * k <= a.perto ? k * (folga + d / 10) : d <= a.longe && fora * k <= a.cone ? 1000 + k * (Math.max(0, fora) + d / 10) : Infinity;
    if (n < nota) { nota = n; melhor = c; }
  }
  return melhor;
}

/** Pontos do arco do teleporte: sai da mão e cai. O arco chega ao chão sem pedir que a pessoa aponte para os pés. */
export function arco(p, frente, { forca = 7, g = 9.8, passo = 0.05, tempo = 1.6 } = {}) {
  const v = escala(frente, forca);
  return Array.from({ length: Math.round(tempo / passo) + 1 }, (_, i) => { const t = i * passo; return [p[0] + v[0] * t, p[1] + v[1] * t - (g * t * t) / 2, p[2] + v[2] * t]; });
}
/** O chão serve? normal: a do ponto onde o arco bateu. Parede e rampa íngreme não valem, e a cabeça precisa caber. */
export const servePousar = (normal, altura, minimo = 1.2) => normal[1] >= Math.cos((30 * Math.PI) / 180) && altura >= minimo;

/** Um braço que gira o antebraço e solta `atraso` segundos depois do pico, visto a `hz` quadros por segundo e com 1 mm de tremor. */
export function lance({ duracao = 0.3, pico = 6, atraso = 0.04, hz = 72, tremor = 0.001, semente = 1 } = {}) {
  let s = semente; const sorte = () => (s = (s * 16807) % 2147483647) / 2147483647, ruido = () => tremor * Math.sqrt(-2 * Math.log(sorte())) * Math.cos(2 * Math.PI * sorte());
  const R = 0.45, w = pico / R, angulo = (t) => { const x = Math.max(0, Math.min(duracao, t)); return w * (x / 2 - (duracao / (4 * Math.PI)) * Math.sin((2 * Math.PI * x) / duracao)); }, saida = [];
  for (let t = -0.3 + sorte() / hz; t <= duracao / 2 + atraso; t += 1 / hz) { const a = angulo(t); saida.push({ t, p: [0, 1.2 + R * Math.sin(a) + ruido(), -R * Math.cos(a) + ruido()], q: [Math.sin(a / 2), 0, 0, Math.cos(a / 2)] }); }
  return saida;
}
/** As contas que se vê por aí, na mesma trajetória. As duas últimas são as do Godot XR Tools e do XR Interaction Toolkit, com o valor de fábrica. */
export const CONTAS = {
  'esta skill': (S) => { const x = new Arremesso(); for (const a of S) x.guardar(a.t, a.p, a.q); return norma(x.soltar(S.at(-1).t).v); },
  'último quadro': (S) => norma(menos(S.at(-1).p, S.at(-2).p)) / (S.at(-1).t - S.at(-2).t),
  'média de 5 quadros': (S) => norma(menos(S.at(-1).p, S.at(-6).p)) / (S.at(-1).t - S.at(-6).t),
  '0,25 s vezes 1,5': (S, tempo = 0.25, vezes = 1.5) => {
    let soma = [0, 0, 0], n = 0;
    for (let i = S.length - 1; i > 0 && n < 20; i--) { const v = escala(menos(S[i].p, S[i - 1].p), 1 / (S[i].t - S[i - 1].t)); soma = soma.map((x, k) => x + v[k]); n++; if (S.at(-1).t - S[i].t > tempo) break; }
    return (vezes * norma(soma)) / n;
  },
};
/** Média de 60 lances iguais, em que só o tremor e o instante do quadro mudam. */
export const medir = (conta, opcoes) => Array.from({ length: 60 }, (_, i) => conta(lance({ ...opcoes, semente: 1 + i * 7919 }))).reduce((a, b) => a + b) / 60;

function testar() {
  const certo = (ok, m) => { if (!ok) throw new Error(m); }, perto = (a, b, e, m) => certo(Math.abs(a - b) <= e, `${m}: ${a}, e era para dar ${b}`);
  // Graus: a Lua cheia tem meio grau; o alvo mínimo de 48 dp do Android XR, a 1,75 m, tem 72,9 mm.
  perto(emGraus(3474, 384400), 0.518, 0.001, 'graus da Lua'); perto(emMetros(emGraus(0.3, 1.7), 1.7), 0.3, 1e-9, 'ida e volta de graus para metros'); perto(emGraus(0.868 * 0.048 * 1.75, 1.75), 2.39, 0.01, 'graus do alvo mínimo'); perto(emMetros(1.5, 1.5), 0.0393, 0.0001, 'altura da letra de 1,5 grau a 1,5 m');

  // Arremesso. Velocidade constante sai igual em qualquer taxa, com a rotação junto.
  for (const hz of [36, 72, 90, 120]) {
    const x = new Arremesso(); for (let i = 0; i <= 30; i++) { const t = i / hz; x.guardar(t, [2 * t, 1, -3 * t], [0, Math.sin(-2 * t), 0, Math.cos(-2 * t)]); }
    const { v, w } = x.soltar(30 / hz); perto(norma(menos(v, [2, 0, -3])), 0, 1e-6, `velocidade constante a ${hz} Hz`); perto(norma(menos(w, [0, -4, 0])), 0, 1e-6, `giro constante a ${hz} Hz`);
    certo(norma(x.soltar(30 / hz + 0.15).v) > 3.5, 'a mão que passou atrás da cabeça perdeu o arremesso'); perto(norma(x.soltar(30 / hz + 5).v), 0, 0, 'sem ver a mão por 5 s, jogou com a velocidade antiga');
    x.esquecer(); perto(norma(x.soltar(0).v), 0, 0, 'largou sem amostras');
  }
  // O sinal de q não muda a rotação, e parado não gira.
  perto(norma(menos(giroEntre([0, 0, 0, 1], [0, -Math.sin(0.1), 0, -Math.cos(0.1)], 0.1), [0, 2, 0])), 0, 1e-9, 'o giro foi pelo lado comprido'); perto(norma(giroEntre([0, 0, 0, 1], [0, 0, 0, 1], 0.1)), 0, 0, 'parado girou');
  const lento = new Arremesso(); for (let i = 0; i <= 72; i++) lento.guardar(i / 72, [i < 40 ? i / 10 : 4, 0, 0], [0, 0, 0, 1]); perto(norma(lento.soltar(1).v), 0, 1e-9, 'jogou com a velocidade de antes de parar a mão');
  // A mão chega a 6 m/s e o dedo abre de 20 a 70 ms depois do pico.
  for (const hz of [72, 90, 120]) for (const [o, alvo] of [[{ atraso: 0.02 }, 6], [{}, 6], [{ atraso: 0.07 }, 6], [{ duracao: 0.6, pico: 4 }, 4]]) perto(medir(CONTAS['esta skill'], { ...o, hz }), alvo, alvo * 0.05, `arremesso a ${alvo} m/s, em ${hz} Hz`);
  certo(medir(CONTAS['esta skill'], { pico: 0 }) < 0.1, 'soltar com a mão parada jogou o objeto');
  // Os números do texto sobre as outras contas.
  perto(medir(CONTAS['0,25 s vezes 1,5'], { hz: 72 }), 3.2, 0.1, '0,25 s vezes 1,5 a 72 Hz'); perto(medir(CONTAS['0,25 s vezes 1,5'], { hz: 120 }), 5.4, 0.1, '0,25 s vezes 1,5 a 120 Hz');
  for (const hz of [72, 90, 120]) perto(medir((S) => CONTAS['0,25 s vezes 1,5'](S, 0.05, 1), { hz }), 5.55, 0.1, `0,05 s vezes 1 a ${hz} Hz`);
  perto(medir(CONTAS['último quadro'], { atraso: 0.07 }), 4.2, 0.2, 'último quadro com o dedo atrasado'); perto(medir(CONTAS['média de 5 quadros'], { atraso: 0.07, hz: 120 }), 4.7, 0.2, 'média de 5 quadros com o dedo atrasado');

  // Giro: um passo por empurrão, com folga para rearmar; diagonal para a frente é teleporte.
  const g = new GiroEmPassos(), passos = [0.5, 0.75, 1, 0.6, 0.75, 0.2, -0.9, -1, 0].map((x) => g.passo(x)); certo(passos.join() === '0,-30,0,0,0,0,30,0,0', `um empurrão virou mais de um passo: ${passos}`); certo(new GiroEmPassos().passo(0.71, 0.75) === 0, 'o empurrão para a frente girou a pessoa');
  // Girar em volta da cabeça: ela fica no lugar, e a frente roda 30 graus.
  const corpo = [1, 0, 2], sala = [0.8, 1.6, -0.5], roda = ([x, y, z], gr) => { const r = (gr * Math.PI) / 180; return [x * Math.cos(r) + z * Math.sin(r), y, -x * Math.sin(r) + z * Math.cos(r)]; }, soma = (a, b) => a.map((v, i) => v + b[i]);
  let c = corpo, giro = 0; for (let i = 0; i < 12; i++) { c = girarEmVolta(c, soma(c, roda(sala, giro)), 30); giro += 30; if (i < 11) perto(norma(menos(soma(c, roda(sala, giro)), soma(corpo, sala))), 0, 1e-9, `a cabeça saiu do lugar no passo ${i + 1}`); } perto(norma(menos(c, corpo)), 0, 1e-9, 'doze passos de 30 graus não fecharam a volta');
  const pouso = levarCabecaA(corpo, soma(corpo, sala), [5, 0.4, -3]); perto(norma(menos(soma(pouso, sala), [5, 2, -3])), 0, 1e-9, 'a cabeça não parou em cima do destino');
  const cadeira = [0.8, 1.2, -0.5]; perto(soma(levarCabecaA(corpo, soma(corpo, cadeira), [5, 0.4, -3], subirSentado(1.2, 1.65)), cadeira)[1], 2.05, 1e-9, 'o teleporte desfez a altura de quem joga sentado');
  // Vinheta: fecha em 0,2 s, abre em 0,4 s, igual em qualquer taxa.
  for (const hz of [72, 120]) { const v = new Vinheta(); let t = 0; while (v.passo(true, 1 / hz) > 30) t += 1 / hz; perto(t, 0.2, 0.02, `segundos para a vinheta fechar a ${hz} Hz`); t = 0; while (v.passo(false, 1 / hz) < 70) t += 1 / hz; perto(t, 0.4, 0.02, `segundos para a vinheta abrir a ${hz} Hz`); }
  perto(subirSentado(1.2, 1.65), 0.45, 1e-9, 'altura de quem joga sentado'); perto(subirSentado(1.8, 1.65), 0, 0, 'afundou quem é mais alto que o jogo');

  const pn = painelNaFrente([1, 1.6, 2], [3, -4, 0]); perto(Math.hypot(pn[0] - 1, pn[1] - 1.6, pn[2] - 2), 1.5, 1e-9, 'distância do painel'); perto((Math.atan2(1.6 - pn[1], pn[0] - 1) * 180) / Math.PI, 10, 1e-9, 'graus do painel abaixo dos olhos'); perto(pn[2], 2, 1e-9, 'o painel saiu de lado');
  certo(escolherTaxa([72, 80, 90, 120]) === 90 && escolherTaxa(new Float32Array([72, 89.98, 120])) > 89 && escolherTaxa([120, 144]) === 120 && escolherTaxa(undefined) === null, 'escolheu a taxa errada');

  // Pegar: o gatilho que treme em volta de 0,5 não larga o objeto.
  const ap = new Aperto(), ev = [0.3, 0.55, 0.62, 0.5, 0.65, 0.45, 0.39, 0.5, 0.61].map((x) => ap.passo(x)).filter(Boolean); certo(ev.join() === 'pegou,largou,pegou', `o gatilho tremeu e largou: ${ev}`);
  const mao = { p: [0, 1, 0], frente: [0, 0, -1] }, copo = { p: [0.1, 1, 0], raio: 0.05, livre: true }, caixa = { p: [0, 1, -3], raio: 0.2, livre: true }, preso = { p: [0, 1, 0], raio: 0.05, livre: false };
  certo(escolher(mao, [caixa, copo]) === copo, 'o objeto longe ganhou do que está ao alcance da mão'); certo(escolher(mao, [preso, caixa]) === caixa, 'pegou o objeto que está com a outra mão'); certo(escolher({ ...mao, frente: [0, 0, 1] }, [caixa]) === null, 'pegou o que está nas costas'); certo(escolher(mao, [{ ...caixa, p: [0, 1, -5.1] }]) === null, 'pegou além de 5 m'); certo(escolher(mao, [{ ...copo, p: [0, 1.16, 0] }]) === null, 'pegou no ar, a 11 cm');
  // Dois objetos lado a lado, e a mão que treme 1 cm entre eles: o destaque não pisca.
  const a1 = { p: [-0.06, 1, 0], raio: 0.03, livre: true }, a2 = { p: [0.06, 1, 0], raio: 0.03, livre: true }; let atual = null, trocas = 0; for (let i = 0; i < 40; i++) { const novo = escolher({ p: [i % 2 ? 0.004 : -0.004, 1, 0], frente: [0, 0, -1] }, [a1, a2], atual); trocas += novo !== atual; atual = novo; } certo(trocas === 1, `o destaque trocou ${trocas} vezes`);
  // Quem empata na superfície ou no ângulo sai pela distância, em qualquer ordem da lista, com ou sem destaque.
  const caixote = { p: [0, 1, -0.3], raio: 0.35, livre: true }, palma = { p: [0, 1, 0], raio: 0.05, livre: true }, atras = { p: [0, 1, -3], raio: 0.35, livre: true }, frente = { p: [0, 1, -1.5], raio: 0.05, livre: true };
  for (const [certa, outra, m] of [[palma, caixote, 'o caixote ganhou do copo que está na palma'], [frente, atras, 'o raio pegou o que está atrás']]) for (const lista of [[certa, outra], [outra, certa]]) for (const antes of [null, certa]) certo(escolher(mao, lista, antes) === certa, m);
  const gemeo = { ...frente, p: [0.02, 1, -1.5] }; for (const lista of [[frente, gemeo], [gemeo, frente]]) for (const c of lista) certo(escolher(mao, lista, c) === c, 'o destaque trocou sozinho entre dois que empatam');
  // Arco: na horizontal, a 1,2 m do chão e a 7 m/s, cai a 3,5 m. Parede e rampa de 45 graus não servem.
  const pts = arco([0, 1.2, 0], [0, 0, -1]), k = pts.findIndex((p) => p[1] <= 0), [antes, depois] = [pts[k - 1], pts[k]]; perto(antes[2] + ((depois[2] - antes[2]) * antes[1]) / (antes[1] - depois[1]), -3.46, 0.02, 'alcance do arco');
  certo(servePousar([0, 1, 0], 2) && !servePousar([0, 0, 1], 2) && !servePousar([0, 0.707, 0.707], 2) && !servePousar([0, 1, 0], 1), 'aceitou parede, rampa ou lugar baixo como destino');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('xr.mjs')) {
  const n = (x, c = 2) => x.toFixed(c).replace('.', ',');
  if (argv.includes('--teste')) testar();
  else if (argv.includes('--arremesso')) for (const [nome, o] of [['lance rápido, a 6 m/s', {}], ['o mesmo, com o dedo 70 ms atrasado', { atraso: 0.07 }], ['lance longo, a 4 m/s', { duracao: 0.6, pico: 4 }], ['passar de mão, a 1,5 m/s', { duracao: 0.8, pico: 1.5 }]]) {
    console.log(nome); for (const c in CONTAS) console.log(`  ${c.padEnd(20)} ${[72, 90, 120].map((hz) => `${n(medir(CONTAS[c], { ...o, hz }))} a ${hz} Hz`).join('   ')}`);
  } else if (argv.includes('--painel')) {
    const d = Number((argv[argv.indexOf('--painel') + 1] ?? '1.5').replace(',', '.')); if (!(d > 0)) { console.error('Distância em metros, como --painel 1,5'); process.exit(2); }
    console.log(`a ${n(d)} m:\n  largura que cabe em 41 graus   ${n(emMetros(41, d))} m\n  alvo mínimo (2,39 graus)       ${n(emMetros(2.39, d) * 100, 1)} cm\n  alvo recomendado (2,78 graus)  ${n(emMetros(2.78, d) * 100, 1)} cm\n  letra de leitura (1,5 grau)    ${n(emMetros(1.5, d) * 100, 1)} cm\n  letra no limite (0,7 grau)     ${n(emMetros(0.7, d) * 100, 1)} cm`);
  } else console.log('node xr.mjs --teste        confere as contas\nnode xr.mjs --arremesso    compara jeitos de calcular a velocidade do arremesso\nnode xr.mjs --painel 1,5   tamanhos de painel, botão e letra a essa distância, em metros');
}
