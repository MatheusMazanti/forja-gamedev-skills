#!/usr/bin/env node
// Modelo de carro arcade: motor com curva, pneu com um limite só para acelerar, frear e virar, e derrapagem controlável.
// Uso: node carro.mjs --tabela [aderencia=1.1 ...]   |   node carro.mjs --teste
// Metros, segundos, newtons e radianos. Os vizinhos: batida.mjs (muro e outro carro), pista.mjs (pista, rival e tempo de volta) e volante.mjs (teclado, controle e toque).

export const PADRAO = { massa: 1200, potencia: 260000, tracaoMax: 13000, tracaoTras: 0.6, arrasto: 0.9, rolamento: 180, freio: 16000, freioFrente: 0.6, freioMao: 0.15,
  entreEixos: 2.6, centroFrente: 1.25, inercia: 1700, aderencia: 1.15, sobra: 0.35, firmezaFrente: 0.85, rigidez: 13, rigidezTras: 17, estercoMax: 0.6, estercoRapido: 0.1, vRef: 55, ajuda: 0.7, alinha: 0.25,
  arco: 2, re: 12, corte: 0.6 }; // estes três são de arcade: arco em vezes a aderência, re em m/s e corte de 0 a 1
export const novo = () => ({ x: 0, z: 0, ang: 0, vx: 0, vz: 0, giro: 0, esterco: 0, marcha: 1 }); // vx: para a frente, vz: para a direita, no referencial do carro
export const limitar = (v, m) => Math.max(-m, Math.min(m, v));
/** Quanto a traseira escorrega: ângulo entre a frente do carro e o movimento do eixo de trás, em graus. Em manobra lenta dá quase zero; medido no centro do carro, qualquer curva fechada pareceria drift. */
export const deriva = (c, p = PADRAO) => (Math.hypot(c.vx, c.vz) < 1 ? 0 : (Math.atan2(c.vz - (p.entreEixos - p.centroFrente) * c.giro, Math.abs(c.vx)) * 180) / Math.PI);
// trecho: eixos
/** O mesmo estado com vx e vz nos eixos do mundo, que é o que a câmera e o resto do jogo esperam. */
export const noMundo = (c) => ({ ...c, vx: Math.cos(c.ang) * c.vx - Math.sin(c.ang) * c.vz, vz: Math.sin(c.ang) * c.vx + Math.cos(c.ang) * c.vz });
/** A volta: põe no carro uma velocidade dada nos eixos do mundo. É como batida, vento e esteira mexem nele. */
export function empurrar(c, mx, mz) {
  c.vx = Math.cos(c.ang) * mx + Math.sin(c.ang) * mz;
  c.vz = Math.cos(c.ang) * mz - Math.sin(c.ang) * mx;
}
// fim: eixos
/** Quanto a roda vira com o volante no fundo, em radianos: menos em alta velocidade. */
export const estercoEm = (v, p = PADRAO) => p.estercoMax + (p.estercoRapido - p.estercoMax) * Math.min(1, v / p.vRef);

// trecho: pneu
/** Fração da força lateral: cresce com o ângulo de escorregamento, chega ao pico e cai pouco. A queda suave é o que deixa o drift controlável. */
export const curvaPneu = (alfa, rig) => Math.sin(1.45 * Math.atan(alfa * rig));
/** O pneu tem um limite só (círculo de aderência): o que ele gasta em fx, acelerando ou freando, falta para segurar de lado. */
export const lateral = (alfa, rig, fx, limite) => -curvaPneu(alfa, rig) * Math.sqrt(limite * limite - fx * fx);
// fim: pneu

// trecho: arco
/** Derrapar fecha a curva: gira a velocidade para onde o bico aponta, sem tirar rapidez. desvio: o ângulo da traseira, em radianos. Abaixo de uns 6° não faz nada. */
function arquear(c, desvio, p, dt) {
  const rapidez = Math.hypot(c.vx, c.vz), torto = Math.atan2(c.vz, c.vx);
  const g = p.arco * p.aderencia * Math.max(0, Math.abs(Math.sin(desvio)) - 0.1); // o que ele soma ao pneu
  const novo = torto - limitar(torto, (g * 9.81 * dt) / Math.max(rapidez, 5));
  c.vx = Math.cos(novo) * rapidez; c.vz = Math.sin(novo) * rapidez;
}
// fim: arco

// trecho: comandar
/** Do que a pessoa aperta (0 ou 1 na tecla, 0 a 1 no gatilho) para o que passo() recebe: o freio vira ré, e o gás total não solta a traseira sem querer. */
export function comandar(c, { gas = 0, freio = 0, direcao = 0, mao = false }, p = PADRAO) {
  if (gas > 0 || c.vx > 1) c.marcha = 1;
  else if (freio > 0 && Math.hypot(c.vx, c.vz) < 1) c.marcha = -1; // só engata parado: rodando de costas, o freio ainda freia
  if (c.marcha < 0) { gas = -freio; freio = 0; }
  if (!mao && Math.abs(deriva(c, p)) < 12) gas *= 1 - p.corte * Math.abs(direcao) * Math.min(1, Math.abs(c.vx) / 18); // já derrapando, o gás volta inteiro
  return { gas, freio, direcao, mao };
}
// fim: comandar

/** entrada: { gas: -1..1 (negativo é ré), freio: 0..1, direcao: -1..1, mao: bool }. dt fixo, de 1/60 ou menor. */
export function passo(c, e, p = PADRAO, dt = 1 / 60) {
  const v = Math.abs(c.vx), rapidez = Math.hypot(c.vx, c.vz), sentido = Math.sign(c.vx) || Math.sign(e.gas) || 1, a = p.centroFrente, b = p.entreEixos - a, desvio = (deriva(c, p) * Math.PI) / 180;
  // Menos esterço em alta, para ter estabilidade; e as rodas já viram sozinhas para onde a traseira desliza (contraesterço automático).
  const alvo = e.direcao * estercoEm(v, p) + p.ajuda * desvio;
  c.esterco += limitar(alvo - c.esterco, 3.2 * dt);
  // Quanto cada eixo segura, em newtons. sobra é a parte lateral que resta com a roda no limite: em zero, frear fundo tira toda a direção.
  const peso = (p.massa * 9.81) / p.entreEixos, limF = p.aderencia * peso * b, limT = p.aderencia * peso * a, uso = Math.sqrt(1 - p.sobra ** 2);
  const motor = e.gas * (e.gas < 0 ? limitar(Math.max(0, p.re + c.vx), 1) : 1) * Math.min(p.tracaoMax, p.potencia / Math.max(v, 1), uso * limT / p.tracaoTras, uso * limF / (1 - p.tracaoTras));
  const xf = limitar(motor * (1 - p.tracaoTras) - sentido * e.freio * p.freio * p.freioFrente, uso * limF);
  const xt = limitar(motor * p.tracaoTras - sentido * (e.freio * p.freio * (1 - p.freioFrente) + (e.mao ? 2500 : 0)), uso * limT);
  // Ângulo de cada roda: quanto ela anda de lado em relação a ela mesma, sobre quanto ela anda para a frente. Com no mínimo 4 m/s na divisão, roda parada não empurra e o carro lento não treme.
  const cos = Math.cos(c.esterco), sen = Math.sin(c.esterco), vf = c.vz + a * c.giro, vt = c.vz - b * c.giro;
  const af = Math.atan2(vf * cos - c.vx * sen, Math.max(Math.abs(c.vx * cos + vf * sen), 4)), at = Math.atan2(vt, Math.max(v, 4));
  const lf = lateral(af, p.rigidez, xf, limF) * p.firmezaFrente, lt = lateral(at, p.rigidezTras, xt, limT) * (e.mao ? p.freioMao : 1);
  const zf = xf * sen + lf * cos; // a roda da frente puxa para onde aponta
  const ax = (xf * cos - lf * sen + xt - sentido * (p.arrasto * v * v + p.rolamento)) / p.massa + c.vz * c.giro;
  const az = (zf + lt) / p.massa - c.vx * c.giro;
  // Alinhamento: leva a frente para onde o carro anda e segura a abertura do ângulo. Sem ele, gás total em curva termina em rodada.
  const alinhar = p.alinha * p.aderencia * p.massa * 9.81 * (Math.sin(desvio) + 0.6 * az / Math.max(v, 5));
  if (rapidez + Math.abs(c.giro) < -ax * sentido * dt) { c.vx = c.vz = c.giro = 0; return c; } // o freio para o carro, não o empurra para trás
  c.vx += ax * dt; c.vz += az * dt; c.giro += ((a * zf - b * lt + alinhar) / p.inercia) * dt;
  if (c.vx > 0) arquear(c, desvio, p, dt);
  c.ang += c.giro * dt;
  const m = noMundo(c); c.x += m.vx * dt; c.z += m.vz * dt;
  return c;
}

const NADA = { gas: 0, freio: 0, direcao: 0, mao: false };
/** Roda a mesma entrada por alguns segundos e devolve o maior ângulo e quando ele passou de 15°. */
function girar(p, v0, entrada, segundos = 3) {
  const c = { ...novo(), vx: v0 }; let pico = 0, aos15 = Infinity;
  for (let i = 1; i <= segundos * 60; i++) { passo(c, { ...NADA, ...entrada }, p); pico = Math.max(pico, Math.abs(deriva(c, p))); if (pico > 15) aos15 = Math.min(aos15, i / 60); }
  return { c, pico, aos15 };
}
/** Gás no fundo até a traseira soltar; depois, 4 s com o volante contra o giro, mirando 25°. Devolve a faixa do ângulo nos últimos 3 s. */
function segurarDrift(p, v0 = 15) {
  const c = { ...novo(), vx: v0 }; let antes = 0, min = 90, max = 0;
  for (let i = 0; i < 180 && Math.abs(deriva(c, p)) < 15; i++) { antes = deriva(c, p); passo(c, { ...NADA, gas: 1, direcao: 1 }, p); }
  for (let i = 0; i < 240; i++) {
    const d = deriva(c, p), direcao = limitar((d + 25 + 0.4 * (d - antes) * 60) / 20, 1); antes = d;
    passo(c, { ...NADA, gas: 1, direcao }, p); if (i >= 60) { min = Math.min(min, Math.abs(deriva(c, p))); max = Math.max(max, Math.abs(deriva(c, p))); }
  }
  return { min, max };
}
/** O que o ajuste entrega em curva constante, em g: o maior v × giro com a traseira presa, sem o arco. É menos que a aderência, porque a frente cede antes. */
export function curvaMaxima(p = PADRAO, v = 100 / 3.6) {
  const q = { ...p, arco: 0 }; let maior = 0;
  for (let direcao = 0.1; direcao < 1.01; direcao += 0.1) {
    const c = { ...novo(), vx: v }; let abriu = 0;
    for (let i = 0; i < 480; i++) { passo(c, { ...NADA, direcao, gas: limitar(Math.max(0, v - Math.hypot(c.vx, c.vz)), 1) }, q); abriu = Math.max(abriu, Math.abs(deriva(c, q))); }
    if (abriu < 8) maior = Math.max(maior, (Math.hypot(c.vx, c.vz) * c.giro) / 9.81);
  }
  return maior;
}
/** O pior caso de um iniciante: gás total e volante parado por 10 s, em várias velocidades. */
const abusar = (p) => Math.max(...[12, 15, 20, 25, 30].flatMap((v0) => [0.1, 0.3, 0.6, 1].map((direcao) => girar(p, v0, { gas: 1, direcao }, 10).pico)));
export function medir(p = PADRAO) {
  const r = {}; let c = novo(), t = 0;
  while (c.vx < 100 / 3.6 && t < 60) { passo(c, { ...NADA, gas: 1 }, p); t += 1 / 60; } r.zeroCem = t;
  for (let i = 0; i < 60 * 60; i++) passo(c, { ...NADA, gas: 1 }, p); r.maxKmh = c.vx * 3.6;
  c = { ...novo(), vx: 100 / 3.6 }; for (let i = 0; i < 1200 && c.vx > 0.1; i++) passo(c, { ...NADA, freio: 1 }, p); r.frenagem = c.x;
  r.derivaNormal = girar(p, 22, { gas: 0.45, direcao: 0.6 }, 4).pico;                          // contornar uma curva com meio gás
  r.derivaSemGas = girar(p, 15, { direcao: 1 }).pico; r.soltaNoGas = girar(p, 15, { gas: 1, direcao: 1 }).aos15; r.abuso = abusar(p); r.drift = segurarDrift(p);
  const solto = girar(p, 25, { direcao: 1, mao: true }, 40 / 60); c = solto.c; r.derivaMao = solto.pico;
  let volta = 0; for (; volta < 300 && Math.abs(deriva(c, p)) > 3; volta++) passo(c, { ...NADA, gas: 0.4, direcao: limitar(deriva(c, p) / 20, 1) }, p);
  r.recupera = volta / 60; r.curva = curvaMaxima(p); r.finito = Object.values(c).every(Number.isFinite);
  return r;
}
const linha = (n, r) => `${n.padEnd(13)} 0-100 ${r.zeroCem.toFixed(1)} s | máx ${r.maxKmh.toFixed(0)} km/h | freia em ${r.frenagem.toFixed(0)} m | freio de mão ${r.derivaMao.toFixed(0)}°, volta em ${r.recupera.toFixed(1)} s | gás total solta em ${r.soltaNoGas.toFixed(1)} s e chega a ${r.abuso.toFixed(0)}° | contraesterço segura de ${r.drift.min.toFixed(0)}° a ${r.drift.max.toFixed(0)}° | na curva ${r.curva.toFixed(2)} g`;

/** Maior aceleração que os pneus produzem, em g, medida pela mudança de velocidade no mundo, sem o ar e sem o arco. Começa já no meio da curva, com os pneus carregados, e também com o carro atravessado. */
function maiorG(entrada, p) {
  const q = { ...p, arrasto: 0, rolamento: 0, arco: 0 }, partidas = [15, 22, 28, 40].map((vx) => ({ ...novo(), vx })); let maior = 0;
  for (const c of partidas) for (let i = 0; i < 36; i++) passo(c, { ...NADA, gas: 0.4, direcao: entrada.direcao }, q);
  for (const c of [...partidas, { ...novo(), vz: 6 }, { ...novo(), vz: 20 }, { ...novo(), vx: 0.5, vz: 20, giro: 2 }]) for (let i = 0; i < 90; i++) { const antes = noMundo(c), { vx, vz } = noMundo(passo(c, { ...NADA, ...entrada }, q)); maior = Math.max(maior, Math.hypot(vx - antes.vx, vz - antes.vz) * 60 / 9.81); }
  return maior;
}
function testar() {
  const falhas = [], certo = (c, m) => { if (!c) falhas.push(m); }, perto = (v, alvo, m) => certo(Math.abs(v / alvo - 1) < 0.05, `${m}: ${v.toFixed(2)}, na tabela ${alvo}`);
  const r = medir(), chuva = medir({ ...PADRAO, aderencia: 0.8 }), neve = medir({ ...PADRAO, aderencia: 0.5 }), gelo = medir({ ...PADRAO, aderencia: 0.3 });
  certo(r.finito && neve.finito && gelo.finito, 'a simulação explodiu');
  // Os números da tabela do SKILL.md. Mudou o modelo? Rode --tabela e atualize os dois lugares.
  const quase = (v, alvo, folga, m) => certo(Math.abs(v - alvo) <= folga, `${m}: ${v.toFixed(2)}, no SKILL.md ${alvo}`);
  perto(r.maxKmh, 234, 'máxima');
  for (const [piso, m, zero, freia, mao, volta, solta, abre, min, max] of [['asfalto', r, 3.4, 35, 27, 0.5, 0.6, 39, 8, 23], ['chuva', chuva, 5, 49, 23, 0.6, 0.7, 44, 23, 24], ['neve', neve, 8.3, 76, 17, 0.7, 0.8, 49, 24, 25]]) {
    perto(m.zeroCem, zero, `0 a 100 (${piso})`); perto(m.frenagem, freia, `freada (${piso})`); perto(m.derivaMao, mao, `freio de mão (${piso})`); quase(m.recupera, volta, 0.06, `volta ao controle (${piso})`); quase(m.soltaNoGas, solta, 0.06, `gás total solta em (${piso})`);
    perto(m.abuso, abre, `gás total em curva (${piso})`); quase(m.drift.min, min, 1, `menor ângulo no contraesterço (${piso})`); quase(m.drift.max, max, 1, `maior ângulo no contraesterço (${piso})`);
  }
  // A tabela de parâmetros: cada um mudado sozinho, no asfalto.
  const com = (x) => medir({ ...PADRAO, ...x }), t7 = com({ tracaoTras: 0.7 }), s5 = com({ sobra: 0.5 }), a4 = com({ alinha: 0.4 });
  certo(t7.drift.min > 22, `com tracaoTras em 0,7 o drift não se mantém no asfalto: ${t7.drift.min.toFixed(0)}°`); perto(t7.zeroCem, 4, '0 a 100 com tracaoTras em 0,7'); perto(s5.abuso, 30, 'gás total com sobra em 0,5'); perto(s5.frenagem, 38, 'freada com sobra em 0,5');
  perto(com({ firmezaFrente: 1 }).derivaNormal, 12.4, 'meio gás com firmezaFrente em 1'); perto(a4.abuso, 26, 'gás total com alinha em 0,4'); perto(com({ freioMao: 0.35 }).derivaMao, 21, 'freio de mão com freioMao em 0,35');
  certo(com({ ajuda: 0 }).abuso > 85 && com({ alinha: 0.05 }).abuso > 85, 'sem ajuda ou com pouco alinhamento, gás total em curva deveria virar rodada');
  // Curva constante: a frente cede antes do limite do pneu. O raio é medido pela posição, e não pela conta.
  for (const [m, aderencia] of [[r, 1.15], [chuva, 0.8], [neve, 0.5]]) quase(m.curva / aderencia, 0.84, 0.01, `parte da aderência que o carro entrega na curva, com ${aderencia}`);
  const raioDe = (direcao, v) => { const k = { ...novo(), vx: v }; let min = 1e9, max = -1e9; for (let i = 0; i < 1800; i++) { passo(k, { ...NADA, direcao, gas: limitar(Math.max(0, v - Math.hypot(k.vx, k.vz)), 1) }, { ...PADRAO, arco: 0 }); if (i > 600) { min = Math.min(min, k.x); max = Math.max(max, k.x); } } return { raio: (max - min) / 2, v: Math.hypot(k.vx, k.vz) }; };
  const menor = [0.3, 0.4, 0.5, 0.6].map((d) => raioDe(d, 100 / 3.6)).reduce((x, y) => (x.raio < y.raio ? x : y));
  certo(Math.abs(menor.raio / (menor.v ** 2 / (0.84 * 1.15 * 9.81)) - 1) < 0.03, `a 100 km/h, raio mínimo na pista: ${menor.raio.toFixed(0)} m, e a conta com 0,84 dá ${(menor.v ** 2 / (0.84 * 1.15 * 9.81)).toFixed(0)}`);
  const freou = { ...novo(), vx: 200 / 3.6 }; while (freou.vx > 70 / 3.6) passo(freou, { ...NADA, freio: 1 }); perto(freou.x, 113, 'metros para frear de 200 a 70 km/h');
  // Arco: derrapando com o gás no fundo, o carro sozinho vira menos do que aderindo, e a derrapagem abre a curva. Com ele, vira mais.
  const emDrift = (p) => { const k = { ...novo(), vx: 25 }; let antes = 0, soma = 0, angulo = 0; for (let i = 0; i < 60; i++) { const a = -deriva(k, p), w = noMundo(k); passo(k, { ...NADA, gas: 1, direcao: limitar((35 - a) / 20 - (a - antes) * 1.2, 1), mao: a < 10 }, p); antes = a; const d = noMundo(k), v = Math.hypot(d.vx, d.vz); k.vx *= 25 / v; k.vz *= 25 / v; if (i >= 40) { soma += (w.vx * d.vz - w.vz * d.vx) / 25 * 60 / 9.81 / 20; angulo += a / 20; } } return { g: soma, angulo }; };
  const sem = emDrift({ ...PADRAO, arco: 0 }), comArco = emDrift(PADRAO); quase(sem.g, 0.74, 0.03, 'derrapando a 90 km/h sem o arco, g de lado'); quase(comArco.g, 1.48, 0.05, 'derrapando a 90 km/h, g de lado'); certo(sem.angulo > 20 && comArco.angulo > 20, `a medida da derrapagem não derrapou: ${sem.angulo.toFixed(0)}° e ${comArco.angulo.toFixed(0)}°`);
  // Tecla é tudo ou nada: gás e volante no fundo. Pelo comandar(), a traseira só sai com o freio de mão, e continua solta quando ele é largado.
  const naTecla = (mao, corte = PADRAO.corte) => { const p = { ...PADRAO, corte }, k = { ...novo(), vx: 20 }; let pico = 0, depois = 0; for (let i = 0; i < 150; i++) { passo(k, comandar(k, { gas: 1, direcao: i < 60 ? 1 : 0, mao: mao && i < 30 }, p), p); pico = Math.max(pico, Math.abs(deriva(k, p))); if (i === 59) depois = Math.abs(deriva(k, p)); } return { pico, depois }; };
  certo(naTecla(false).pico < 10 && naTecla(false, 0).pico > 15, `gás e volante no fundo pela tecla soltaram a traseira sem o freio de mão: ${naTecla(false).pico.toFixed(0)}°, e ${naTecla(false, 0).pico.toFixed(0)}° sem o corte`); certo(naTecla(true).pico > 20 && naTecla(true).depois > 15, `com o corte de gás, o freio de mão não solta mais a traseira: ${naTecla(true).pico.toFixed(0)}° e ${naTecla(true).depois.toFixed(0)}°`);
  // Ré: o freio engata parado, tem velocidade máxima, vira para o lado certo e volta para a frente. Rodando de costas, ele ainda freia.
  const pisar = (k, segundos, aperta) => { for (let i = 0; i < segundos * 60; i++) passo(k, comandar(k, aperta)); return k; };
  const re = pisar({ ...novo(), vx: 5 }, 6, { freio: 1 }); certo(re.vx < -11 && re.vx > -PADRAO.re - 0.1 && re.x < -20, `segurar o freio não deu ré: ${re.vx.toFixed(1)} m/s, em x ${re.x.toFixed(0)}`);
  pisar(re, 2, { gas: 1 }); certo(re.vx > 5 && re.marcha === 1, `da ré, o gás não voltou para a frente: ${re.vx.toFixed(1)} m/s`);
  const manobra = pisar(novo(), 3, { freio: 0.5, direcao: 1 }); certo(manobra.ang < -0.5 && Math.abs(deriva(manobra)) < 10, `de ré com o volante para a direita, a frente deveria ir para a esquerda sem escorregar: ${(manobra.ang * 180 / Math.PI).toFixed(0)}° e ${deriva(manobra).toFixed(0)}°`);
  const costas = pisar({ ...novo(), vx: -25 }, 1, { freio: 1 }); certo(costas.vx > -16, `rodando de costas a 25 m/s, o freio virou ré em vez de frear: ${costas.vx.toFixed(1)} m/s`);
  const solta1 = pisar(novo(), 0.5, { freio: 1 }); pisar(solta1, 60, {}); const ondeParou = solta1.x; pisar(solta1, 5, {}); certo(solta1.x === ondeParou, 'depois da ré, o carro solto não para');
  const volta1 = { ...novo(), ang: 2, vx: 7, vz: -3 }, w1 = noMundo(volta1); empurrar(volta1, w1.vx, w1.vz); certo(Math.abs(volta1.vx - 7) < 1e-9 && Math.abs(volta1.vz + 3) < 1e-9, `empurrar() não desfaz noMundo(): ${volta1.vx.toFixed(1)} e ${volta1.vz.toFixed(1)}`);
  // Volante a 200 km/h: sem reduzir o esterço, 10% dele já gasta quase todo o pneu, e o resto do curso não vira mais nada.
  const aos200 = (estercoRapido, direcao) => girar({ ...PADRAO, estercoRapido }, 200 / 3.6, { gas: 0.3, direcao }, 1).c.ang * 180 / Math.PI;
  quase(aos200(0.1, 0.1), 2.2, 0.3, 'a 200 km/h, graus que 10% do volante vira em 1 s'); quase(aos200(0.6, 0.1), 9.8, 0.3, 'a 200 km/h sem reduzir o esterço, graus que 10% do volante vira em 1 s'); quase(aos200(0.6, 1), 9.7, 0.3, 'a 200 km/h sem reduzir o esterço, graus que o volante todo vira em 1 s'); certo(aos200(0.1, 1) > 3 * aos200(0.1, 0.1), 'a 200 km/h o curso do volante não serve para nada');
  certo(r.recupera < 1.05 && neve.recupera < 1.05, `não recupera do drift: ${r.recupera} e ${neve.recupera} s`);
  for (const [piso, m] of [['asfalto', r], ['neve', neve]]) {
    certo(m.derivaNormal < 8 && m.derivaSemGas < 8, `derrapa sozinho no piso ${piso}: ${m.derivaNormal.toFixed(1)}° e ${m.derivaSemGas.toFixed(1)}°`);
    certo(m.soltaNoGas < 1.2, `gás total em curva não solta a traseira no piso ${piso}`);
    certo(m.abuso < 75, `gás total com volante parado termina em rodada no piso ${piso}: ${m.abuso.toFixed(0)}°`);
  }
  certo(neve.drift.min > 20 && neve.drift.max < 30, `o contraesterço não segura o drift na neve: de ${neve.drift.min.toFixed(0)}° a ${neve.drift.max.toFixed(0)}°`);
  const g = Math.max(...[0, 0.5, 1].flatMap((freio) => [0, 1].flatMap((gas) => [0.3, 0.6, 1].map((direcao) => maiorG({ freio, gas, direcao }, PADRAO)))));
  certo(g < PADRAO.aderencia * 1.02, `frear ou acelerar na curva somou mais do que o pneu segura: ${g.toFixed(2)} g com aderência ${PADRAO.aderencia}`);
  const virou = (freio) => girar(PADRAO, 28, { freio, direcao: 0.6 }, 1).c.ang; [[0, 20], [0.5, 12], [1, 2]].forEach(([f, graus]) => quase(virou(f) * 180 / Math.PI, graus, 0.6, `a 100 km/h, graus que vira em 1 s com freio em ${f}`)); certo(virou(1) < virou(0) * 0.6, `frear fundo no meio da curva não custa nada: virou ${virou(1).toFixed(2)} contra ${virou(0).toFixed(2)} rad`);
  // Manobra de estacionar: volante no fundo a 15 km/h. A roda para no batente e a traseira não escorrega.
  let c = { ...novo(), vx: 15 / 3.6 }, roda = 0, solta = 0, centro = 0; for (let i = 0; i < 600; i++) { passo(c, { ...NADA, direcao: 1, gas: Math.max(0, (15 / 3.6 - c.vx) / 3) }); roda = Math.max(roda, Math.abs(c.esterco)); solta = Math.max(solta, Math.abs(deriva(c))); centro = Math.max(centro, Math.abs(Math.atan2(c.vz, c.vx)) * 180 / Math.PI); }
  quase(centro, 17, 0.5, 'manobrando a 15 km/h, ângulo do centro do carro'); quase(solta, 1, 0.3, 'manobrando a 15 km/h, ângulo da traseira');
  certo(c.vx > 3 && roda <= PADRAO.estercoMax && solta < 5, `em manobra lenta a ajuda virou a roda além do batente ou acusou drift: roda a ${roda.toFixed(2)} rad, traseira a ${solta.toFixed(0)}°`);
  for (const freio of [0, 1]) { c = novo(); for (let i = 0; i < 300; i++) passo(c, { ...NADA, direcao: 1, freio }); certo(Math.abs(c.ang) < 1e-6 && Math.hypot(c.x, c.z) < 1e-6, `o carro parado girou ${(c.ang * 180 / Math.PI).toFixed(0)}° só com o volante`); }
  // Em velocidade de manobra o carro segue o arco das rodas da frente, sem tremer, sai do lugar com pouco gás e para de vez.
  for (const vx of [1, 1.5, 2, 3]) for (const direcao of [0.3, 1]) {
    c = { ...novo(), vx }; let antes = 0, treme = 0; for (let i = 0; i < 240; i++) { antes = c.giro; passo(c, { ...NADA, direcao, gas: limitar((vx - c.vx) / 2 + 0.05, 1) }); treme = Math.abs(c.giro - antes); }
    const raio = Math.hypot(c.vx, c.vz) / c.giro, arco = PADRAO.entreEixos / Math.tan(c.esterco); certo(treme < 1e-3 && Math.abs(raio / arco - 1) < 0.1, `a ${vx} m/s o carro treme ou não segue o arco das rodas da frente: raio de ${raio.toFixed(1)} m, arco de ${arco.toFixed(1)} m, tremor de ${treme.toFixed(3)} rad/s`);
  }
  for (const gas of [0.1, 0.3]) { const reto = girar(PADRAO, 0, { gas }, 2).c.vx, curva = girar(PADRAO, 0, { gas, direcao: 1 }, 2).c.vx; certo(curva > reto * 0.9, `com o volante no fundo, ${gas * 100}% de gás quase não tira o carro do lugar: ${curva.toFixed(1)} m/s em 2 s, contra ${reto.toFixed(1)} em linha reta`); }
  for (const aderencia of [1.15, 0.5]) for (const [nome, segundos, entrada] of [['freando', 4, { freio: 1, direcao: 1 }], ['freando com meio volante', 4, { freio: 1, direcao: 0.5 }], ['com os dois pedais', 8, { gas: 1, freio: 1, direcao: 1 }], ['no freio de mão', 12, { mao: true, direcao: 1 }], ['solto', 60, { direcao: 1 }]]) {
    const p = { ...PADRAO, aderencia }, { ang, x, z } = girar(p, 30 / 3.6, entrada, segundos).c; c = girar(p, 30 / 3.6, entrada, segundos + 5).c;
    certo(c.ang === ang && c.x === x && c.z === z, `parou em curva ${nome} e continuou girando: ${((c.ang - ang) * 180 / Math.PI).toFixed(1)}° e ${Math.hypot(c.x - x, c.z - z).toFixed(2)} m em 5 s, com aderência ${aderencia}`);
  }
  // Pneu de corrida: com aderência de 1,6 o passo de 1/60 s treme em manobra lenta, e o de 1/120 s não. Até 1,5 não treme.
  const tremor = (aderencia, dt) => Math.max(...[1, 1.5, 2, 3].flatMap((vx) => [0.3, 1].map((direcao) => { const p = { ...PADRAO, aderencia }, k = { ...novo(), vx }; let antes = 0; for (let i = 0; i < 4 / dt; i++) { antes = k.giro; passo(k, { ...NADA, direcao, gas: limitar((vx - k.vx) / 2 + 0.05, 1) }, p, dt); } return Math.abs(k.giro - antes); })));
  certo(tremor(1.5, 1 / 60) < 1e-3 && tremor(1.6, 1 / 60) > 0.05 && tremor(1.6, 1 / 120) < 1e-3, `tremor com aderência de 1,5 e 1,6: ${tremor(1.5, 1 / 60).toFixed(3)}, ${tremor(1.6, 1 / 60).toFixed(3)} e, com 1/120 s, ${tremor(1.6, 1 / 120).toFixed(3)} rad/s`);
  c = { ...novo(), ang: Math.PI / 2, vx: 10 }; for (let i = 0; i < 60; i++) passo(c, NADA); certo(Math.abs(c.x) < 1e-6 && c.z > 9.5 && c.z < 10, `virado para z, a 10 m/s, em 1 s foi parar em x ${c.x.toFixed(1)} e z ${c.z.toFixed(1)}`);
  const m = noMundo({ ...novo(), ang: Math.PI / 2, vx: 10, vz: 2 }); certo(Math.abs(m.vx + 2) < 1e-9 && Math.abs(m.vz - 10) < 1e-9, `virado 90°, a velocidade no mundo saiu errada: ${m.vx.toFixed(1)} e ${m.vz.toFixed(1)}`);
  c = { ...novo(), vx: 60 }; for (let i = 0; i < 600; i++) passo(c, { ...NADA, gas: 1 }); certo(Math.abs(c.z) < 1e-6, 'não anda reto');
  if (falhas.length) { const uma = new Map(falhas.map((f) => [f.split(':')[0].replace(/[\d.,]+/g, ''), f])); console.error([...uma.values()].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; } // um exemplo de cada falha
  console.log(`ok\n${linha('asfalto', r)}`);
}
const argv = globalThis.process?.argv ?? [], args = argv.slice(2); // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('carro.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (args.includes('--teste')) testar();
  else if (args.includes('--tabela')) { const p = { ...PADRAO }; for (const a of args) { const [k, v] = a.split('='); if (v !== undefined && k in p) p[k] = Number(v); } console.log(linha('seu ajuste', medir(p))); for (const [n, g] of [['asfalto seco', 1.15], ['chuva', 0.8], ['neve', 0.5], ['gelo', 0.3]]) console.log(linha(n, medir({ ...p, aderencia: g }))); }
  else console.log('node carro.mjs --tabela [parametro=valor ...] | --teste');
}
