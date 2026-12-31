#!/usr/bin/env node
// Joga a fase inteira sem tela e confere os números dela.   Uso: node testar.mjs
import assert from 'node:assert/strict';
import { BLOCO, CAO, INIMIGOS, PASSO, SUMIDO } from './src/ajustes.js';
import { FASE } from './src/fase.js';
import { lerFase, tocaBloco } from './src/mapa.js';
import { Camera } from './src/camera.js';
import { novaPartida, passo } from './src/sim.js';
import { TEXTOS } from './src/textos.js';
import { jogar } from './robo.mjs';

const FAIXA = [120, 180];                  // s que a fase deve durar para quem para, olha e pega tudo
const CUIDADOSO = { reacao: 20, moedas: true };   // um terço de segundo parado antes de cada pulo
const mapa = lerFase(FASE), entrada = (direcao, apertou = false, segura = apertou) => ({ direcao, apertou, segura });
const achar = (x) => mapa.salas.find((s) => x < s.x1)?.nome;

/** Nenhum número do estado pode virar NaN ou infinito, e o cão nunca fica dentro de um bloco nem fora da fase. */
function conferir(e, quando) {
  const olhar = (v, onde) => {
    if (typeof v === 'number') assert(Number.isFinite(v), `${onde} virou ${v} ${quando}`);
    else if (v && typeof v === 'object') for (const k in v) olhar(v[k], `${onde}.${k}`);
  };
  olhar({ cao: e.cao, tempo: e.tempo, inimigos: e.inimigos }, 'estado');
  assert(!tocaBloco(mapa, e.cao.x, e.cao.y, CAO.largura, CAO.corpo - 0.01), `o cão entrou em um bloco em x ${e.cao.x.toFixed(1)}, ${quando}`);
  assert(e.cao.x >= 0 && e.cao.x <= mapa.largura && e.cao.y < mapa.altura * 2, `o cão saiu da fase ${quando}`);
}

/** O alcance, medido no jogo: a altura do pulo e o maior vão entre dois chãos, por desnível em blocos (positivo é subir). */
function medirPulo() {
  const vazio = { plataformas: [], moedas: [], postes: [], espinhos: [], inimigos: [], fim: { x: 1e9 } };
  const chao = (vao, sobe) => ({                                        // dez blocos de chão, o vão, e chão de novo
    ...vazio, salas: [{ x1: 1e9, chao: 100 * BLOCO }], inicio: { x: 0, y: 100 * BLOCO },
    solido: (cx, cy) => (cx < 10 ? cy >= 100 : cx * BLOCO >= 10 * BLOCO + vao && cy >= 100 - sobe),
  });
  const parado = novaPartida(chao(0, 0)); let topo = Infinity;
  for (let i = 0; i < 60; i++) { passo(parado, chao(0, 0), entrada(0, i === 5, i >= 5), PASSO); topo = Math.min(topo, parado.cao.y); }
  const altura = 100 * BLOCO - CAO.corpo - topo, limites = {};
  for (let sobe = -4; sobe <= 3; sobe++) for (let vao = BLOCO; vao < 9 * BLOCO; vao += BLOCO) {
    const m = chao(vao, sobe), passa = [0, 1, 2, 3, 4, 5].some((atraso) => {      // pula em cima da beirada, e até 5 passos depois dela
      const e = novaPartida(m); let fora = 0;
      for (let i = 0; i < 200; i++) {
        if (e.cao.x + CAO.velocidade * PASSO * 2 >= 10 * BLOCO) fora++;
        passo(e, m, entrada(1, fora === atraso + 1, fora > atraso), PASSO);
        if (e.cao.noChao && e.cao.x + CAO.largura > 10 * BLOCO + vao) return true;
      }
      return false;
    });
    if (passa) limites[sobe] = vao / BLOCO;
  }
  return { altura, limites };
}

/** O caminho mais fácil do começo ao fim, de apoio em apoio (chão, plataforma e besouro), e o pulo mais difícil dele, em fração do alcance. */
function piorPuloDoCaminho() {
  const g = 2 * CAO.altura / CAO.queda ** 2;
  const alcance = (sobe) => CAO.largura + CAO.velocidade * (CAO.ateTopo + Math.sqrt(2 * (CAO.altura - sobe) / g));   // o corpo conta: sai com a pata de trás, pousa com a da frente
  const apoios = mapa.plataformas.map((p) => ({ x0: p.x, x1: p.x + p.l, y: p.y }));
  for (const i of mapa.inimigos) if (i.tipo === 'besouro') apoios.push({ x0: i.x0, x1: i.x0 + INIMIGOS.besouro.largura, y: i.y });
  for (let cx = 0, atual = null; cx < mapa.colunas; cx++) {
    let cy = 0; while (cy < mapa.linhas && !mapa.solido(cx, cy)) cy++;
    if (cy === mapa.linhas) { atual = null; continue; }
    if (atual?.y !== cy * BLOCO) apoios.push(atual = { x0: cx * BLOCO, x1: 0, y: cy * BLOCO });
    atual.x1 = (cx + 1) * BLOCO;
  }
  const dificuldade = (a, b) => {
    const sobe = a.y - b.y, vao = Math.max(0, b.x0 - a.x1, a.x0 - b.x1);
    return sobe > CAO.altura ? Infinity : Math.max(vao / alcance(sobe), sobe / CAO.altura);
  };
  for (const a of apoios) Object.assign(a, { pior: a.x0 === 0 ? 0 : Infinity, onde: 'começo', visto: false });
  for (;;) {
    const a = apoios.filter((q) => !q.visto).reduce((m, q) => (q.pior < m.pior ? q : m));
    if (a.pior === Infinity || a.x1 > mapa.fim.x) return a;
    a.visto = true;
    for (const b of apoios) { const d = Math.max(a.pior, dificuldade(a, b)); if (d < b.pior) Object.assign(b, { pior: d, onde: d > a.pior ? achar(a.x1) : a.onde }); }
  }
}

function repetir(entradas) {
  const e = novaPartida(mapa); let viradas = 0;
  entradas.forEach((en, i) => { passo(e, mapa, en, PASSO); viradas += e.eventos.splice(0).filter((ev) => ev.tipo === 'virou').length; conferir(e, `no passo ${i} do robô`); });
  return { e, viradas };
}

// 1. O pulo é o que ajustes.js pede, e a fase cabe nele.
const { altura, limites } = medirPulo();
assert(Math.abs(altura - CAO.altura) < CAO.altura * 0.02, `o pulo subiu ${altura.toFixed(1)}, e ajustes.js pede ${CAO.altura}`);
const { pior, onde } = piorPuloDoCaminho(), porcento = `${(pior * 100).toFixed(0)}% do alcance, em "${onde}"`;
assert(pior <= 0.9001, `há um pulo obrigatório difícil demais: ${porcento}`);
console.log(`pulo: ${altura.toFixed(1)} unidades de altura; maior vão no mesmo nível, em blocos: ${limites[0]}; o pulo obrigatório mais difícil pede ${porcento}`);

// 2. O robô cuidadoso termina, pega tudo e fica na faixa de tempo. O apressado mostra o quanto dá para baixar.
const cuidadoso = jogar(mapa, CUIDADOSO), apressado = jogar(mapa);
for (const [nome, r] of Object.entries({ cuidadoso, apressado })) assert(r.e.fim, `o robô ${nome} não terminou: travou em "${r.travou}"`);
assert.equal(cuidadoso.e.moedas, mapa.moedas.length, 'há moeda que não dá para pegar');
assert(cuidadoso.e.tempo >= FAIXA[0] && cuidadoso.e.tempo <= FAIXA[1], `a fase durou ${cuidadoso.e.tempo.toFixed(1)} s, fora da faixa de ${FAIXA.join(' a ')} s`);
const { e: igual, viradas } = repetir(cuidadoso.entradas);
assert.deepEqual([igual.cao, igual.tempo, igual.moedas], [cuidadoso.e.cao, cuidadoso.e.tempo, cuidadoso.e.moedas], 'as mesmas entradas deram outra partida');
console.log(`robô cuidadoso: ${cuidadoso.e.tempo.toFixed(1)} s, ${cuidadoso.e.moedas} moedas, ${viradas} viradas; robô apressado: ${apressado.e.tempo.toFixed(1)} s`);

// 3. O cão nunca sai da tela, em computador, celular em pé, celular deitado e monitor largo.
for (const [l, a] of [[1280, 720], [390, 844], [844, 390], [3440, 1440]]) {
  const camera = new Camera(mapa), e = novaPartida(mapa); camera.medir(l, a); camera.cortar(e.cao);
  for (const en of cuidadoso.entradas) {
    passo(e, mapa, en, PASSO); camera.quadro(e.cao, PASSO);
    const x = e.cao.x - camera.x, y = e.cao.y - camera.y, { vista } = camera;
    assert(x > 20 && y > 20 && x < vista.l - 80 && y < vista.a - CAO.corpo, `em ${l}x${a}, o cão saiu da tela em "${achar(e.cao.x)}"`);
  }
}

// 4. Com o pulo 10% pior, a fase ainda fecha: ninguém precisa do pulo perfeito.
const inteiro = { ...CAO };
Object.assign(CAO, { altura: CAO.altura * 0.9, velocidade: CAO.velocidade * 0.9 });
const manco = jogar(mapa); Object.assign(CAO, inteiro);
assert(manco.e.fim, `sem folga: com o pulo 10% menor, o robô travou em "${manco.travou}"`);

// 5. Botões ao acaso, por 40 partidas de 60 s: nada quebra. O sorteio tem semente, então o erro se repete.
let sustos = 0;
for (let semente = 1; semente <= 40; semente++) {
  let s = semente; const sorteio = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const inicio = mapa.postes[semente % (mapa.postes.length + 1)] ?? mapa.inicio, e = novaPartida(mapa, inicio); let en = entrada(0);
  for (let i = 0; i < 3600; i++) {
    if (sorteio() < 0.08) en = entrada([-1, 0, 1, 1][Math.floor(sorteio() * 4)], sorteio() < 0.6); else en = { ...en, apertou: false };
    passo(e, mapa, en, PASSO); e.eventos.length = 0; conferir(e, `na semente ${semente}, passo ${i}`);
  }
  sustos += e.sustos;
}

// 6. Errar custa pouco: do susto ao poste em menos de 1 s.
const queda = novaPartida(mapa, mapa.postes[0]); let espera = 0;
for (let i = 0; i < 600 && !queda.sustos; i++) passo(queda, mapa, entrada(1), PASSO);
while (queda.sumido > 0) { passo(queda, mapa, entrada(0), PASSO); espera += PASSO; }
assert(queda.sustos === 1 && queda.cao.x === queda.volta.x && espera <= 1 && SUMIDO < 1, 'a volta ao poste demorou ou não aconteceu');
console.log(`ao acaso: 40 partidas, ${sustos} sustos, nenhum número estragado; volta ao poste em ${espera.toFixed(2)} s`);

// 7. Os dois idiomas têm as mesmas chaves, e nenhuma vazia.
const [pt, en] = Object.values(TEXTOS);
assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort(), 'falta texto em um dos idiomas');
assert([pt, en].every((l) => Object.values(l).every(Boolean)), 'há texto vazio');
console.log('ok');
