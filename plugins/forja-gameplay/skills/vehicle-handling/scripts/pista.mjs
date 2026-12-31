#!/usr/bin/env node
// A pista como código: linha central fechada, projeção, linha ideal, velocidade de cada curva, muro, volta que não se frauda e quem dirige sem gente.
// Uso: node pista.mjs minha-pista.json [arco=1 aderencia=1.3 ...]   mede a pista e corre com o rival que adere e com o que derrapa
//      node pista.mjs --teste
// minha-pista.json: [{ "x": 0, "z": 0, "largura": 12, "piso": "asfalto" }, ...] em metros, na ordem da volta, ou { "pista": [...] }.
import { PADRAO, novo, passo, comandar, deriva, estercoEm, curvaMaxima, limitar } from './carro.mjs';
import { baterNoMuro } from './batida.mjs';

export const PISOS = { asfalto: 1.15, chuva: 0.8, terra: 0.65, neve: 0.5, gelo: 0.3 }; // aderência de cada piso, com o carro padrão
export const giroCurto = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Catmull-Rom centrípeta: passa por todos os pontos e não dá laço onde eles ficam perto um do outro. */
function curva([a, b, c, d], t) {
  const nos = [0]; for (const [p, q] of [[a, b], [b, c], [c, d]]) nos.push(nos.at(-1) + Math.sqrt(Math.hypot(q.x - p.x, q.z - p.z)));
  const u = nos[1] + (nos[2] - nos[1]) * t;
  const mix = (p, q, i, j) => { const f = (u - nos[i]) / (nos[j] - nos[i]); return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f }; };
  const ab = mix(a, b, 0, 1), bc = mix(b, c, 1, 2), cd = mix(c, d, 2, 3);
  return mix(mix(ab, bc, 0, 2), mix(bc, cd, 1, 3), 1, 2);
}
/** Dos pontos de quem desenhou para listas com um valor a cada 2 m, na distância de verdade: x, z, ang, k (1 ÷ raio, positivo à direita), meia (largura) e piso. */
export function tracar(pontos, { cada = 2, largura = 12, piso = 'asfalto' } = {}) {
  const m = pontos.length, fina = [];
  for (let i = 0; i < m; i++) for (let t = 0; t < 1; t += 1 / 40) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => pontos[(i + j + m) % m]), deste = b.largura ?? largura, doOutro = c.largura ?? largura;
    fina.push({ ...curva([a, b, c, d], t), meia: (deste + (doOutro - deste) * t) / 2, piso: b.piso ?? piso });
  }
  const ate = [0]; fina.forEach((p, i) => { const q = fina[(i + 1) % fina.length]; ate.push(ate[i] + Math.hypot(q.x - p.x, q.z - p.z)); });
  const total = ate.at(-1), n = Math.round(total / cada), trecho = total / n, pista = { n, trecho, total, x: [], z: [], ang: [], k: [], meia: [], piso: [] };
  for (let i = 0, j = 0; i < n; i++) {
    while (ate[j + 1] < i * trecho) j++;
    const p = fina[j], q = fina[(j + 1) % fina.length], f = (i * trecho - ate[j]) / (ate[j + 1] - ate[j]);
    for (const e of ['x', 'z', 'meia']) pista[e].push(p[e] + (q[e] - p[e]) * f); pista.piso.push(p.piso);
  }
  const em = (lista, i) => lista[(i + n) % n];
  for (let i = 0; i < n; i++) pista.ang.push(Math.atan2(em(pista.z, i + 1) - em(pista.z, i - 1), em(pista.x, i + 1) - em(pista.x, i - 1)));
  for (let i = 0; i < n; i++) pista.k.push(giroCurto(em(pista.ang, i + 2) - em(pista.ang, i - 2)) / (4 * trecho));
  return pista;
}
const casa = (pista, s) => { const f = (((s / pista.trecho) % pista.n) + pista.n) % pista.n, i = Math.floor(f) % pista.n; return [i, (i + 1) % pista.n, f - Math.floor(f)]; };
/** O valor de uma das listas em qualquer s. */
export const em = (pista, lista, s) => { const [i, j, f] = casa(pista, s); return lista[i] + (lista[j] - lista[i]) * f; };
/** De s (metros desde a largada) e lado (metros do meio, positivo à direita) para o mundo. */
export function ponto(pista, s, lado = 0) {
  const [i, j, f] = casa(pista, s), ang = pista.ang[i] + giroCurto(pista.ang[j] - pista.ang[i]) * f;
  return { x: pista.x[i] + (pista.x[j] - pista.x[i]) * f - Math.sin(ang) * lado, z: pista.z[i] + (pista.z[j] - pista.z[i]) * f + Math.cos(ang) * lado, ang };
}
/** Do mundo para s e lado. Procura só a partir de i, o último lugar: na pista inteira, ele pularia de trecho onde ela passa perto de si mesma. */
export function projetar(pista, x, z, i) {
  const { n, trecho } = pista, longe = (j) => (x - pista.x[j]) ** 2 + (z - pista.z[j]) ** 2;
  for (;;) { const f = (i + 1) % n, t = (i - 1 + n) % n, d = longe(i); if (longe(f) < d) i = f; else if (longe(t) < d) i = t; else break; }
  const a = pista.ang[i], dx = x - pista.x[i], dz = z - pista.z[i], adiante = Math.cos(a) * dx + Math.sin(a) * dz;
  return { i, s: (i * trecho + adiante + pista.total) % pista.total, lado: Math.cos(a) * dz - Math.sin(a) * dx, ang: a + pista.k[i] * adiante };
}
/** O muro acompanha a pista, a `fora` metros do asfalto. Serve para baterNoMuro(). */
export const parede = (pista, c, fora = 2.5) => (x, z) => {
  const p = projetar(pista, x, z, c.i), l = Math.sign(p.lado) || 1;
  return { nx: Math.sin(p.ang) * l, nz: -Math.cos(p.ang) * l, dist: pista.meia[p.i] + fora - Math.abs(p.lado) };
};
/** Traz a câmera para o lado de cá do muro. Na batida o carro vira, e ela, 6 m atrás dele, passaria para trás da proteção. onde: { x, z }. i: o do carro. */
export function paraDentro(pista, onde, i, fora = 2) {
  const p = projetar(pista, onde.x, onde.z, i), sobra = p.lado - limitar(p.lado, pista.meia[p.i] + fora);
  onde.x += Math.sin(p.ang) * sobra; onde.z -= Math.cos(p.ang) * sobra;
}
/** Um carro novo em s, virado para a frente. andou conta desde a linha de chegada, e quem larga atrás dela começa negativo: assim a colocação vale desde a largada. */
export function largar(pista, s = 0, lado = 0, vx = 0) {
  const p = ponto(pista, s, lado), onde = projetar(pista, p.x, p.z, casa(pista, s)[0]);
  return { ...novo(), ...p, vx, ...onde, ang: p.ang, andou: onde.s > pista.total / 2 ? onde.s - pista.total : onde.s };
}
/** Atualiza i, s, lado e andou, a distância que vale para a colocação e para a volta: de ré ela diminui, então ninguém ganha volta indo e voltando na chegada. */
export function avancar(pista, c) {
  const p = projetar(pista, c.x, c.z, c.i);
  c.andou += giroCurto(((p.s - c.s) / pista.total) * 2 * Math.PI) * pista.total / (2 * Math.PI);
  c.i = p.i; c.s = p.s; c.lado = p.lado;
}

/** Linha ideal: a faixa mais reta que cabe na largura, achada de longe para perto. folga: do meio do carro até a beira, em metros. */
export function linhaIdeal(pista, folga = 1.7) {
  const { n, x, z, ang, meia } = pista, lado = new Array(n).fill(0), v = (i) => ((i % n) + n) % n;
  const px = (i) => x[i] - Math.sin(ang[i]) * lado[i], pz = (i) => z[i] + Math.cos(ang[i]) * lado[i];
  for (const h of [24, 12, 6, 3]) for (let vez = 0; vez < 160; vez++) for (let i = 0; i < n; i++) {
    const a = v(i - 2 * h), b = v(i - h), c = v(i + h), d = v(i + 2 * h), reta = (q) => (4 * (q(b) + q(c)) - q(a) - q(d)) / 6;
    const quer = Math.cos(ang[i]) * (reta(pz) - z[i]) - Math.sin(ang[i]) * (reta(px) - x[i]), cabe = meia[i] - folga;
    lado[i] = limitar(lado[i] + (quer - lado[i]) * 0.5, cabe);
  }
  return lado;
}
// trecho: velocidades
/** A velocidade que cada ponto da linha aguenta, em m/s. entrega: a parte da aderência que o carro usa na curva, curvaMaxima(p) ÷ p.aderencia. */
export function velocidades(pista, p = PADRAO, { entrega = curvaMaxima(p) / p.aderencia, max = 65, freia = 0.7 } = {}) {
  const { n } = pista, v = (i) => ((i % n) + n) % n, onde = (i) => ponto(pista, i * pista.trecho, pista.lado[v(i)]);
  const g = pista.piso.map((piso) => 9.81 * aderenciaDe(piso, p));
  const raio = pista.lado.map((_, i) => {
    const a = onde(i - 4), b = onde(i), c = onde(i + 4), vira = giroCurto(Math.atan2(c.z - b.z, c.x - b.x) - Math.atan2(b.z - a.z, b.x - a.x));
    return (Math.hypot(b.x - a.x, b.z - a.z) + Math.hypot(c.x - b.x, c.z - b.z)) / 2 / Math.max(1e-4, Math.abs(vira));
  });
  const vel = raio.map((r, i) => Math.min(max, Math.sqrt(r * g[i] * entrega)));
  for (let k = 2 * n - 1; k >= 0; k--) { // de trás para a frente: a freada começa antes da curva, e quem já está virando tem menos pneu para frear
    const i = k % n, j = (i + 1) % n, usa = Math.min(1, vel[j] ** 2 / (raio[j] * g[j] * entrega));
    vel[i] = Math.min(vel[i], Math.sqrt(vel[j] ** 2 + 2 * freia * g[i] * Math.sqrt(1 - usa * usa) * pista.trecho));
  }
  return vel;
}
// fim: velocidades
const aderenciaDe = (piso, p) => (p.aderencia * (PISOS[piso] ?? PISOS.asfalto)) / PISOS.asfalto;
/** O carro neste piso. */
export const noPiso = (pista, i, p) => (pista.piso[i] === 'asfalto' ? p : { ...p, aderencia: aderenciaDe(pista.piso[i], p) });
/** Pontos viram pista com linha ideal (lado), velocidade de quem adere (vel) e de quem derrapa (velDrift). */
export function preparar(pontos, p = PADRAO, op) {
  const pista = tracar(pontos, op); pista.lado = linhaIdeal(pista);
  pista.vel = velocidades(pista, p); pista.velDrift = velocidades(pista, p, { entrega: 1.05 });
  return pista;
}

// trecho: pilotar
/** O rival: persegue um ponto à frente na linha ideal e respeita a velocidade de cada curva. habilidade: 1 é o limite do carro. desvio: metros para o lado, para ultrapassar. */
export function pilotar(c, pista, p, { habilidade = 1, desvio = 0 } = {}) {
  const v = Math.hypot(c.vx, c.vz), frente = 5 + v * 0.38, s = c.s + frente, cabe = em(pista, pista.meia, s) - 1.7;
  const alvo = ponto(pista, s, limitar(em(pista, pista.lado, s) + desvio, cabe)); // o desvio não passa da beira do asfalto
  const falta = giroCurto(Math.atan2(alvo.z - c.z, alvo.x - c.x) - c.ang), roda = Math.atan((2 * p.entreEixos * Math.sin(falta)) / frente);
  const escorrega = 1 + (v * v) / (250 * p.aderencia); // em alta, o pneu anda de lado: pede mais volante
  const limite = em(pista, pista.vel, c.s + v * 0.12) * habilidade, solta = 1 - limitar(Math.max(0, Math.abs(deriva(c, p)) - 5) / 8, 1); // a traseira saiu: alivia
  return { direcao: limitar((roda * escorrega) / estercoEm(v, p), 1), gas: solta * limitar(Math.max(0, (limite - v) * 0.5 + 0.2), 1), freio: limitar(Math.max(0, (v - limite) * 0.35 - 0.2), 1), mao: false };
}
// fim: pilotar
/** O rival não sabe dar ré: de frente para o muro, fica ali para sempre. Chame depois de cada passo dele, com a corrida valendo. Com 2 s quase parado, volta à linha ideal, de frente. Devolve true no passo em que isso acontece. */
export function desencalhar(c, pista, dt, espera = 2) {
  c.parado = Math.hypot(c.vx, c.vz) < 1 ? (c.parado ?? 0) + dt : 0;
  if (c.parado < espera) return false;
  Object.assign(c, largar(pista, c.s, em(pista, pista.lado, c.s)), { andou: c.andou, parado: 0 });
  return true;
}
/** O que derrapa: puxa o freio de mão nas curvas que ainda viram mais de 35° à frente e escolhe o ângulo pelo tanto que falta virar. No resto, é o rival de cima. */
export function derrapar(c, pista, p, op) {
  const v = Math.hypot(c.vx, c.vz), vira = (t) => giroCurto(ponto(pista, c.s + v * t).ang - ponto(pista, c.s).ang), logo = vira(0.3), longe = vira(1.6);
  if (!c.solto && v > 12 && Math.abs(longe) > 0.6 && Math.abs(logo) > 0.1 && logo * longe > 0) c.solto = Math.sign(logo);
  if (c.solto && (v < 10 || logo * c.solto < 0.1)) c.solto = 0;
  const angulo = -deriva(c, p) * (c.solto || 1), abre = (angulo - (c.antes ?? angulo)) * 60; c.antes = angulo;
  if (!c.solto) return pilotar(c, pista, p, op);
  const frente = 4 + v * 0.35, alvo = ponto(pista, c.s + frente, em(pista, pista.lado, c.s + frente)), falta = giroCurto(Math.atan2(alvo.z - c.z, alvo.x - c.x) - c.ang - Math.atan2(c.vz, c.vx));
  const pede = (c.solto * 2 * v * v * Math.sin(falta)) / frente / (p.aderencia * 9.81), quer = limitar(Math.max(16, (pede - 0.3) / 0.025), 40), limite = em(pista, pista.velDrift, c.s + v * 0.12);
  return { gas: v < limite ? 1 : 0.2, freio: v > limite + 3 ? 0.4 : 0, direcao: limitar(c.solto * ((quer - angulo) / 12 - abre * 0.03), 1), mao: angulo < 15 };
}
/** Gente no teclado: tecla é tudo ou nada, e a resposta sai com atraso. Prevê o próprio atraso, como a gente faz. */
export function teclar({ atraso = 0.15, dt = 1 / 60 } = {}) {
  const fila = []; let tecla = 0, volante = 0;
  return (c, pista, p, op) => {
    const v = Math.hypot(c.vx, c.vz), daqui = atraso + 0.12, rumo = c.ang + Math.atan2(c.vz, c.vx);
    const quer = pilotar({ ...c, x: c.x + Math.cos(rumo) * v * daqui, z: c.z + Math.sin(rumo) * v * daqui, ang: c.ang + c.giro * daqui, s: c.s + v * daqui }, pista, p, op);
    const limite = em(pista, pista.vel, c.s + v * (daqui + 0.12)) * (op?.habilidade ?? 1);
    tecla = Math.abs(quer.direcao) > (tecla ? 0.15 : 0.25) ? Math.sign(quer.direcao) : 0;
    fila.push({ tecla, gas: v < limite ? 1 : 0, freio: v > limite + 1.5 ? 1 : 0 });
    const a = fila.length > atraso / dt ? fila.shift() : { tecla: 0, gas: 1, freio: 0 };
    volante += limitar(a.tecla - volante, (a.tecla && a.tecla * volante >= 0 ? 4.2 : 8) * dt); // a rampa de volante.mjs
    return { gas: a.gas, freio: a.freio, direcao: volante, mao: false };
  };
}

// trecho: correr
/** Uma corrida sem tela. Devolve o tempo de cada volta, os segundos com o carro fora do asfalto e a parte do tempo derrapando. */
export function correr(pista, piloto, p = PADRAO, { voltas = 2, dt = 1 / 60, ...op } = {}) {
  const c = largar(pista, 0, pista.lado[0], pista.vel[0] * 0.9), r = { voltas: [], fora: 0, solto: 0, batidas: 0 }; let t = 0, cruzou = 0;
  for (; r.voltas.length < voltas && t < 200 * voltas; t += dt) {
    const q = noPiso(pista, c.i, p), comandos = comandar(c, piloto(c, pista, q, op), q);
    passo(c, comandos, q, dt);
    if (baterNoMuro(c, parede(pista, c)) > 2) r.batidas++;
    avancar(pista, c);
    if (c.andou >= pista.total * (r.voltas.length + 1)) { r.voltas.push(t - cruzou); cruzou = t; }
    if (Math.abs(c.lado) > pista.meia[c.i] - 0.95) r.fora += dt;
    if (Math.abs(deriva(c, q)) > 15) r.solto += dt;
  }
  return { ...r, volta: r.voltas.length === voltas ? r.voltas.at(-1) : Infinity, solto: r.solto / t, carro: c };
}
// fim: correr

/** O que reprova no papel: curva mais fechada que a pista, e trechos que se encostam. */
export function conferir(pista, fora = 2.5) {
  const avisos = [], { n, x, z, k, meia, trecho } = pista;
  const pior = k.reduce((a, v, i) => ((meia[i] + fora) * Math.abs(v) > (meia[a] + fora) * Math.abs(k[a]) ? i : a), 0), raio = 1 / Math.max(1e-6, Math.abs(k[pior]));
  if (raio < meia[pior] + fora) avisos.push(`em s ${Math.round(pior * trecho)}, a curva tem raio de ${raio.toFixed(0)} m, e a pista com o muro ocupa ${(meia[pior] + fora).toFixed(0)} m para cada lado: o lado de dentro dobra sobre si mesmo`);
  let perto = Infinity, onde = [0, 0]; const longe = Math.ceil((4 * Math.max(...meia) + 40) / trecho);
  for (let i = 0; i < n; i += 2) for (let j = i + longe; j < n && i + n - j >= longe; j += 2) { const d = Math.hypot(x[i] - x[j], z[i] - z[j]) - meia[i] - meia[j] - 2 * fora; if (d < perto) { perto = d; onde = [i, j]; } }
  if (perto < 0) avisos.push(`os trechos em s ${Math.round(onde[0] * trecho)} e ${Math.round(onde[1] * trecho)} se encostam ou se cruzam: sem ponte, separe-os`);
  return avisos;
}
/** As curvas, para placa, freada e conversa com quem desenha: { s, lado, graus, raio, vel }. */
export function curvas(pista, minimo = 1 / 200) {
  const { n, k, trecho } = pista, lista = [], comeco = k.findIndex((v) => Math.abs(v) < minimo);
  for (let a = 0, atual = null; a <= n; a++) {
    const i = (comeco + a) % n, dentro = a < n && Math.abs(k[i]) >= minimo;
    if (atual && (!dentro || Math.sign(k[i]) !== atual.sinal)) { if (atual.vira > 0.25) lista.push(atual); atual = null; }
    if (dentro) { atual ??= { sinal: Math.sign(k[i]), s: Math.round(i * trecho), vira: 0, k: 0, vel: Infinity }; atual.vira += Math.abs(k[i]) * trecho; atual.k = Math.max(atual.k, Math.abs(k[i])); atual.vel = Math.min(atual.vel, pista.vel[i]); }
  }
  return lista.sort((a, b) => a.s - b.s).map((c) => ({ s: c.s, lado: c.sinal > 0 ? 'direita' : 'esquerda', graus: Math.round(c.vira * 180 / Math.PI), raio: Math.round(1 / c.k), vel: Math.round(c.vel * 3.6) }));
}

/** Uma pista de teste: 1,4 km, uma reta, curvas de frear e uma sequência de esses. */
export const EXEMPLO = [[0, 0], [90, 0], [180, 4], [236, 34], [250, 92], [208, 136], [140, 132], [96, 160], [110, 214], [170, 236], [196, 286], [150, 330], [70, 318], [10, 270], [-50, 250], [-110, 266], [-160, 226], [-150, 160], [-100, 120], [-110, 60], [-70, 10]].map(([x, z]) => ({ x, z }));

function testar() {
  const falhas = [], certo = (ok, m) => { if (!ok) falhas.push(m); }, com = (x) => ({ ...PADRAO, ...x }), pista = preparar(EXEMPLO), f1 = (v) => v.toFixed(1);
  // Linha central: s e lado vão e voltam, e o cruzamento não engana a projeção.
  for (const s of [0.5, 333, 901, pista.total - 0.5]) for (const lado of [-4, 0, 4]) { const p = ponto(pista, s, lado), q = projetar(pista, p.x, p.z, Math.round(s / pista.trecho) % pista.n); certo(Math.abs(q.s - s) < 0.35 && Math.abs(q.lado - lado) < 0.15, `s ${s} e lado ${lado} voltaram como ${f1(q.s)} e ${f1(q.lado)}`); }
  const camera = [-14, 3, 14].map((lado) => { const c = ponto(pista, 200, lado); paraDentro(pista, c, 96); return projetar(pista, c.x, c.z, 100).lado; }); certo(Math.abs(camera[0] + 8) < 0.1 && Math.abs(camera[1] - 3) < 0.1 && Math.abs(camera[2] - 8) < 0.1, `a câmera além do muro deveria voltar para 2 m do asfalto, e a de dentro, ficar: ${camera.map(f1).join(', ')} m do meio`);
  const oito = tracar(Array.from({ length: 16 }, (_, i) => ({ x: 120 * Math.sin((i * Math.PI) / 8), z: 70 * Math.sin((i * Math.PI) / 4) }))), quem = largar(oito, 0); let pulo = 0;
  for (let s = 0; s < oito.total; s += 0.5) { Object.assign(quem, ponto(oito, s, 2)); const antes = quem.andou; avancar(oito, quem); pulo = Math.max(pulo, Math.abs(quem.andou - antes)); } certo(pulo < 2 && Math.abs(quem.andou - oito.total) < 2, `na pista em oito, a projeção pulou de trecho no cruzamento: ${f1(pulo)} m de uma vez`);
  certo(!conferir(pista).length && conferir(oito).some((a) => a.includes('se cruzam')) && conferir(tracar([[0, 0], [100, 0], [108, 6], [100, 12], [0, 12], [-60, 6]].map(([x, z]) => ({ x, z })))).some((a) => a.includes('dobra')), 'conferir() não achou a curva fechada demais ou o cruzamento, ou reprovou a pista boa');
  const cs = curvas(pista); certo(cs.length > 6 && cs[0].lado === 'direita' && cs.every((c) => c.raio >= 15 && c.vel > 30), `a lista de curvas saiu errada: ${JSON.stringify(cs)}`);
  // Volta: dar ré na chegada não ganha volta.
  const re = largar(pista, 5); for (let i = 0; i < 600; i++) { passo(re, comandar(re, { freio: 1 })); avancar(pista, re); } certo(re.andou < -40, `de ré, a distância deveria diminuir: ${f1(re.andou)} m`);
  const grade = [10, pista.total - 10].map((s) => largar(pista, s).andou); certo(Math.abs(grade[0] - 10) < 0.1 && Math.abs(grade[1] + 10) < 0.1, `quem larga 10 m depois e 10 m antes da linha deveria começar com 10 e -10 em andou: ${grade.map(f1).join(' e ')}`);
  // De frente para o muro, o rival não sai sozinho. desencalhar() o devolve à pista sem mexer na distância, e deixa em paz quem está andando.
  const encalhar = (graus, lado, ajuda) => { const c = largar(pista, 300, lado * 7); c.ang += lado * graus * Math.PI / 180; c.andou += pista.total; const de = c.andou; let vezes = 0, pulo = 0; for (let i = 0; i < 900; i++) { const antes = c.andou; passo(c, comandar(c, pilotar(c, pista, PADRAO))); baterNoMuro(c, parede(pista, c)); avancar(pista, c); if (ajuda && desencalhar(c, pista, 1 / 60)) vezes++; pulo = Math.max(pulo, Math.abs(c.andou - antes)); } return { foi: c.andou - de, vezes, pulo }; };
  const preso = [90, 120].flatMap((g) => [1, -1].map((l) => [encalhar(g, l, false), encalhar(g, l, true)])), livre = encalhar(30, 1, true);
  certo(preso.every(([sem]) => sem.foi < 20), 'sem desencalhar(), o rival virado para o muro deveria ficar preso: se mudou, corrija o texto'); certo(preso.every(([, com]) => com.foi > 200 && com.vezes === 1 && com.pulo < 2) && livre.vezes === 0, `o rival de frente para o muro não voltou à pista: ${preso.map(([, c]) => `${f1(c.foi)} m, ${c.vezes} vez(es), pulo de ${f1(c.pulo)} m`).join('; ')}; andando, foi mexido ${livre.vezes} vez(es)`);
  // Velocidade: pela linha ideal, com a parte da aderência que o carro entrega. A conta com a aderência inteira põe o rival fora da pista.
  const rival = (h, p = PADRAO) => correr(pista, pilotar, p, { habilidade: h }), r = [0.85, 0.9, 0.95, 1].map((h) => rival(h)), r103 = rival(1.03);
  certo(r.every((x) => x.fora === 0 && !x.batidas), `o rival saiu da pista: ${r.map((x) => f1(x.fora)).join(', ')} s`); certo(r.every((x, i) => !i || x.volta < r[i - 1].volta - 1.4) && r103.volta > r[3].volta, `mais habilidade deveria dar volta mais rápida, até 1: ${[...r, r103].map((x) => f1(x.volta)).join(', ')} s`);
  certo(Math.abs(r[0].volta - 59.7) < 0.5 && Math.abs(r[3].volta - 52.7) < 0.5, `volta do rival com habilidade 0,85 e 1: ${f1(r[0].volta)} e ${f1(r[3].volta)} s, no texto 59,7 e 52,7`);
  const desviado = [3, -3].map((desvio) => correr(pista, pilotar, PADRAO, { habilidade: 0.9, desvio })); certo(desviado.every((x) => x.fora < 2 && !x.batidas), `3 m fora da linha ideal, o rival saiu do asfalto: ${desviado.map((x) => f1(x.fora)).join(' e ')} s em duas voltas`);
  const boa = pista.vel; pista.vel = velocidades(pista, PADRAO, { entrega: 1 }); const inteira = rival(1); pista.vel = boa; certo(inteira.fora > 5 && inteira.batidas > 1, `com a aderência inteira na conta, o rival deveria sair da pista: ${f1(inteira.fora)} s e ${inteira.batidas} batidas`);
  const meio = { ...pista, lado: pista.lado.map(() => 0) }; meio.vel = velocidades(meio); const semLinha = correr(meio, pilotar); certo(semLinha.volta > r[3].volta * 1.08, `a linha ideal não ganhou do meio da pista: ${f1(r[3].volta)} contra ${f1(semLinha.volta)} s`);
  const mista = preparar(EXEMPLO.map((p, i) => (i >= 6 && i < 10 ? { ...p, piso: 'neve' } : p))), gelada = correr(mista, pilotar), naNeve = mista.piso.indexOf('neve'); certo(gelada.volta > r[3].volta * 1.1 && gelada.fora < 1 && !gelada.batidas && mista.vel[naNeve - 5] < pista.vel[naNeve - 5] - 3, `trecho de neve: ${f1(gelada.volta)} s, ${f1(gelada.fora)} s fora da pista; o rival precisa frear antes dele`);
  certo(correr(pista, () => ({}), PADRAO, { voltas: 1 }).volta === Infinity, 'quem não pisa no gás completou a volta');
  // Derrapar compensa? A mesma pista, dos dois jeitos: rival no limite contra quem derrapa. Sem o arco, é mais lento.
  const ganho = (arco) => { const p = com({ arco }), d = correr(pista, derrapar, p); return { ...d, por: (rival(1, p).volta / d.volta - 1) * 100 }; }, [sem, um, dois, tres] = [0, 1, 2, 3].map(ganho);
  certo(sem.por < -4 && sem.batidas > 5, `sem o arco, derrapar deveria custar tempo: ${f1(sem.por)}%, ${sem.batidas} batidas`); certo(Math.abs(um.por) < 1, `com arco em 1, derrapar deveria empatar: ${f1(um.por)}%`);
  certo(dois.por > 2.7 && dois.solto > 0.2 && dois.fora < 0.5, `derrapar não compensa: volta ${f1(dois.por)}% mais rápida, ${Math.round(dois.solto * 100)}% do tempo derrapando e ${f1(dois.fora)} s fora da pista`); certo(tres.por > 4.5 && tres.solto > 0.2, `com arco em 3, derrapar deveria render 5%: ${f1(tres.por)}%`);
  // Outras pistas, sem mexer em nada: um feijão de 1,1 km, um trevo de 1,2 km e um oval de 0,6 km.
  const oval = [[0, 0], [120, 0], [180, 60], [120, 120], [0, 120], [-60, 60]].map(([x, z]) => ({ x, z })), torta = (rx, rz, n, onda) => Array.from({ length: n }, (_, i) => { const t = (i * 2 * Math.PI) / n, r = 1 + onda * Math.sin(3 * t); return { x: rx * r * Math.cos(t), z: rz * r * Math.sin(t) }; });
  const fora = [torta(180, 120, 18, 0.25), torta(160, 160, 24, 0.35), oval].map((pontos) => { const q = preparar(pontos), a = correr(q, pilotar), d = correr(q, derrapar); return { m: q.total, fora: a.fora, por: (a.volta / d.volta - 1) * 100 }; });
  certo(fora.every((x) => x.fora === 0), `em outra pista, o rival saiu do asfalto: ${fora.map((x) => f1(x.fora)).join(', ')} s`); certo(fora.every((x) => x.por > -0.5 && x.por < 2.5), `em outras pistas, derrapar deveria render de 0 a 2%: ${fora.map((x) => `${f1(x.por)}% em ${x.m.toFixed(0)} m`).join(', ')}`);
  // Teclado: tecla tudo ou nada e atraso de gente. Sem o corte do gás, a traseira solta sem querer.
  const tecla = (corte) => [0.1, 0.15, 0.2].map((atraso) => correr(pista, teclar({ atraso }), com({ corte }), { habilidade: 0.9 })).reduce((s, x) => ({ solto: s.solto + x.solto / 3, fora: s.fora + x.fora / 3, volta: s.volta + x.volta / 3 }), { solto: 0, fora: 0, volta: 0 }), comCorte = tecla(PADRAO.corte), semCorte = tecla(0);
  certo(comCorte.solto < 0.02 && semCorte.solto > 0.1 && comCorte.fora < semCorte.fora * 0.5 && comCorte.volta < semCorte.volta * 1.03, `no teclado, derrapou sem querer em ${f1(comCorte.solto * 100)}% do tempo e ficou ${f1(comCorte.fora)} s fora da pista; sem o corte, ${f1(semCorte.solto * 100)}% e ${f1(semCorte.fora)} s; voltas de ${f1(comCorte.volta)} e ${f1(semCorte.volta)} s`);
  // Ninguém atravessa o muro nem quebra a conta: comandos ao acaso, com semente fixa.
  let semente = 7; const sorte = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
  for (let vez = 0; vez < 8; vez++) { const c = largar(pista, vez * 170, 0, 20); let e = {}, pior = 0; for (let i = 0; i < 1200; i++) { if (i % 24 === 0) e = { gas: sorte() < 0.8 ? 1 : 0, freio: sorte() < 0.2 ? 1 : 0, direcao: sorte() * 2 - 1, mao: sorte() < 0.25 }; passo(c, comandar(c, e)); baterNoMuro(c, parede(pista, c)); avancar(pista, c); pior = Math.max(pior, Math.abs(c.lado) - pista.meia[c.i]); } certo(Object.values(c).every(Number.isFinite) && pior < 2.5 - 0.9, `com comandos ao acaso, o carro atravessou o muro ou virou NaN: ${f1(pior)} m além do asfalto`); }
  // O comando com o arquivo da pessoa.
  const texto = relatar({ pista: oval }, ['arco=0']), recusa = (dado) => { try { relatar(dado); return ''; } catch (e) { return e.message; } };
  certo(texto[0] === '597 m, 2 curvas' && /^  s +86  direita  vira 167°/.test(texto[1]) && texto.at(-1).endsWith('mais lento') && relatar(oval, ['arco=3']).at(-1).endsWith('mais rápido'), `o relatório da pista saiu errado, ou não leu o arco: ${texto.join(' / ')}`);
  certo(recusa({ marcos: [] }).includes('4 pontos') && recusa(oval.map((p) => ({ ...p, piso: 'lama' }))).includes('piso "lama" não existe'), 'pista sem pontos ou com piso que não existe passou calada');
  const saltos = pista.x.map((x, i) => Math.hypot(pista.x[(i + 1) % pista.n] - x, pista.z[(i + 1) % pista.n] - pista.z[i])); certo(Math.min(...saltos) > 1.95 && Math.max(...saltos) < 2.05, `os pontos não estão a 2 m um do outro: de ${Math.min(...saltos).toFixed(2)} a ${Math.max(...saltos).toFixed(2)} m`);
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: o rival faz ${f1(r[3].volta)} s; quem derrapa, ${f1(dois.volta)} (${f1(dois.por)}%), ${f1(tres.volta)} com arco 3 (${f1(tres.por)}%) e ${f1(sem.volta)} sem arco (${f1(sem.por)}%). No teclado, ${f1(comCorte.solto * 100)}% do tempo derrapando sem querer, contra ${f1(semCorte.solto * 100)}% sem o corte; fora da pista, ${f1(comCorte.fora)} s contra ${f1(semCorte.fora)}`);
}
/** O relatório, em linhas. dado: o conteúdo do arquivo. args: parâmetros do carro, como 'arco=3'. */
function relatar(dado, args = []) {
  const pontos = Array.isArray(dado) ? dado : dado.pista, p = { ...PADRAO };
  if (!Array.isArray(pontos) || pontos.length < 4 || !pontos.every((q) => Number.isFinite(q?.x) && Number.isFinite(q?.z))) throw new Error('a pista precisa de pelo menos 4 pontos com x e z, em metros');
  const estranho = pontos.find((q) => q.piso && !(q.piso in PISOS)); if (estranho) throw new Error(`piso "${estranho.piso}" não existe: use ${Object.keys(PISOS).join(', ')}`);
  for (const a of args) { const [k, v] = a.split('='); if (v !== undefined && k in p) p[k] = Number(v); }
  const pista = preparar(pontos, p), adere = correr(pista, pilotar, p), solta = correr(pista, derrapar, p), t = (r) => (Number.isFinite(r.volta) ? `${r.volta.toFixed(1)} s` : 'não completou');
  return [`${pista.total.toFixed(0)} m, ${curvas(pista).length} curvas`,
    ...curvas(pista).map((c) => `  s ${String(c.s).padStart(4)}  ${c.lado.padEnd(8)} vira ${String(c.graus).padStart(3)}°, raio ${String(c.raio).padStart(3)} m, a ${c.vel} km/h`),
    `rival: ${t(adere)} por volta, ${adere.fora.toFixed(1)} s fora do asfalto`,
    `derrapando: ${t(solta)}, ${solta.fora.toFixed(1)} s fora, ${Math.round(solta.solto * 100)}% do tempo solto: ${Math.abs((adere.volta / solta.volta - 1) * 100).toFixed(1)}% ${solta.volta < adere.volta ? 'mais rápido' : 'mais lento'}`,
    ...conferir(pista).map((a) => `AVISO: ${a}`)];
}
const argv = globalThis.process?.argv ?? [], args = argv.slice(2); // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('pista.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (args.includes('--teste')) testar();
  else if (args[0]?.endsWith('.json')) { try { console.log(relatar(JSON.parse((await import('node:fs')).readFileSync(args[0], 'utf8')), args.slice(1)).join('\n')); } catch (e) { console.error(`ERRO: ${e.message}`); process.exitCode = 1; } }
  else console.log('node pista.mjs minha-pista.json [parametro=valor ...] | --teste');
}
