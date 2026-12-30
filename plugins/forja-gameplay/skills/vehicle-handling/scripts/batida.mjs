#!/usr/bin/env node
// Batida de arcade para o carro de carro.mjs: muro, raspada e carro contra carro. O toque fora do centro gira o carro, e é isso que o põe de volta paralelo ao muro.
// Uso: node batida.mjs --teste
import { PADRAO, novo, passo, comandar, deriva, noMundo, empurrar, limitar } from './carro.mjs';

// trecho: trombar
/** Cada carro são dois círculos, um na frente e um atrás, em metros. */
export const FORMA = { raio: 0.95, meio: 1.1 };

/** Um toque no ponto (x, z). n: para onde o carro a é empurrado. fundo: metros que um entrou no outro. b: o outro carro, ou null se for muro.
 *  volta: quanto quica, de 0 a 1. raspa: atrito da lataria. Devolve a velocidade do choque, em m/s, para som, faísca e dano. */
export function trombar(a, b, { x, z, nx, nz, fundo }, { pa = PADRAO, pb = pa, volta = 0.2, raspa = 0.2 } = {}) {
  const corpos = [[a, pa, 1], [b, pb, -1]].filter(([c]) => c).map(([c, p, lado]) => { const { vx, vz } = noMundo(c); return { c, p, lado, vx, vz, rx: x - c.x, rz: z - c.z }; });
  const soma = (f) => corpos.reduce((s, k) => s + f(k), 0), braco = (k, ux, uz) => k.rx * uz - k.rz * ux;
  const rapidez = (ux, uz) => soma((k) => k.lado * (k.vx * ux + k.vz * uz + k.c.giro * braco(k, ux, uz))); // com que velocidade os dois se separam no ponto do toque
  const cede = (ux, uz) => soma((k) => 1 / k.p.massa + braco(k, ux, uz) ** 2 / k.p.inercia);
  const bater = (ux, uz, j) => { for (const k of corpos) { const f = k.lado * j; k.vx += (ux * f) / k.p.massa; k.vz += (uz * f) / k.p.massa; k.c.giro += (f * braco(k, ux, uz)) / k.p.inercia; } };
  const leve = soma((k) => 1 / k.p.massa);
  for (const k of corpos) { const d = (k.lado * fundo) / k.p.massa / leve; k.c.x += nx * d; k.c.z += nz * d; } // desencosta: o mais leve anda mais
  const contra = -rapidez(nx, nz);
  if (contra <= 0) return 0; // já estão se afastando
  const j = ((1 + volta) * contra) / cede(nx, nz);
  bater(nx, nz, j);
  bater(-nz, nx, limitar(-rapidez(-nz, nx) / cede(-nz, nx), raspa * j)); // a raspada tira velocidade ao longo do muro
  for (const k of corpos) empurrar(k.c, k.vx, k.vz);
  return contra;
}

const circulo = (c, ponta) => ({ x: c.x + Math.cos(c.ang) * FORMA.meio * ponta, z: c.z + Math.sin(c.ang) * FORMA.meio * ponta });
/** parede(x, z) devolve { nx, nz, dist }: para que lado fica o livre, e a distância até ela, negativa do outro lado. Chame depois de passo(). */
export function baterNoMuro(c, parede, op) {
  let forca = 0;
  for (const ponta of [1, -1]) {
    const { x, z } = circulo(c, ponta), { nx, nz, dist } = parede(x, z), fundo = FORMA.raio - dist;
    if (fundo > 0) forca = Math.max(forca, trombar(c, null, { x: x - nx * FORMA.raio, z: z - nz * FORMA.raio, nx, nz, fundo }, op));
  }
  return forca;
}
/** Uma vez por par de carros, depois que todos andaram. */
export function baterCarros(a, b, op) {
  let forca = 0;
  if (Math.hypot(a.x - b.x, a.z - b.z) > 2 * (FORMA.meio + FORMA.raio)) return forca;
  for (const i of [1, -1]) for (const j of [1, -1]) {
    const p = circulo(a, i), q = circulo(b, j), d = Math.hypot(p.x - q.x, p.z - q.z), fundo = 2 * FORMA.raio - d;
    if (fundo <= 0) continue;
    const [nx, nz] = d > 1e-6 ? [(p.x - q.x) / d, (p.z - q.z) / d] : [1, 0]; // no mesmo lugar, qualquer lado serve
    forca = Math.max(forca, trombar(a, b, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, nx, nz, fundo }, op));
  }
  return forca;
}
// fim: trombar

/** Muro reto em z = 5, com o lado livre em z menor. */
const MURO = (x, z) => ({ nx: 0, nz: -1, dist: 5 - z });
/** Vai contra o muro neste ângulo, em graus, com o gás no fundo e o volante solto. */
function ir(graus, v, segundos = 3) {
  const ang = graus * Math.PI / 180, c = { ...novo(), ang, vx: v, z: 3.9 - FORMA.meio * Math.sin(ang) }; let forca = 0, fundo = 0;
  for (let i = 0; i < segundos * 60; i++) { passo(c, comandar(c, { gas: 1 })); forca = Math.max(forca, baterNoMuro(c, MURO)); fundo = Math.max(fundo, ...[1, -1].map((p) => circulo(c, p).z + FORMA.raio - 5)); if (i === 29) c.logo = Math.hypot(c.vx, c.vz); }
  return { c, forca, fundo, torto: Math.abs(c.ang) * 180 / Math.PI };
}
function testar() {
  const falhas = [], certo = (ok, m) => { if (!ok) falhas.push(m); };
  // Raspada: até 55°, o carro fica paralelo ao muro sozinho e segue em frente. A pancada perde mais quanto mais de frente ela é.
  const angulos = [10, 20, 30, 45, 55], raspou = angulos.map((g) => ir(g, 25));
  for (const [i, r] of raspou.entries()) certo(r.torto < 3 && r.c.vx > 30 && r.fundo < 1e-6, `raspando a ${angulos[i]}°, o carro deveria se endireitar e seguir: ${r.torto.toFixed(0)}° e ${r.c.vx.toFixed(0)} m/s, ${(r.fundo * 100).toFixed(0)} cm dentro do muro`);
  certo(raspou.every((r, i) => !i || r.c.logo < raspou[i - 1].c.logo - 1.5) && raspou[0].c.logo > 25 && raspou[3].c.logo < 19, `bater mais de frente deveria custar mais: ${raspou.map((r) => r.c.logo.toFixed(0)).join(', ')} m/s depois de 0,5 s`);
  certo(Math.abs(raspou[2].forca - 25 * Math.sin(Math.PI / 6)) < 1, `a força da batida a 30° deveria ser a velocidade contra o muro: ${raspou[2].forca.toFixed(1)} m/s`);
  // De frente: o gás não tira ninguém dali. A ré tira.
  const preso = ir(90, 25, 6).c; certo(Math.abs(preso.vx) < 0.2 && preso.x < 1, 'de frente para o muro, o gás deveria deixar o carro preso: se mudou, corrija o texto');
  for (let i = 0; i < 180; i++) { passo(preso, comandar(preso, i < 90 ? { freio: 1, direcao: -1 } : { gas: 1, direcao: 1 })); baterNoMuro(preso, MURO); }
  certo(Math.hypot(preso.vx, preso.vz) > 5 && Math.abs(preso.ang * 180 / Math.PI - 90) > 45, `1,5 s de ré e 1,5 s de gás não tiraram o carro do muro: ${Math.hypot(preso.vx, preso.vz).toFixed(1)} m/s, a ${(preso.ang * 180 / Math.PI).toFixed(0)}°`);
  // Carro contra carro: o que um perde o outro ganha, e a batida não cria energia.
  const leve = PADRAO, pesado = { ...PADRAO, massa: 6000, inercia: 12000 };
  const conta = (cs) => cs.reduce((s, [c, p]) => { const m = noMundo(c); return { x: s.x + p.massa * m.vx, z: s.z + p.massa * m.vz, e: s.e + p.massa * (m.vx ** 2 + m.vz ** 2) / 2 + p.inercia * c.giro ** 2 / 2 }; }, { x: 0, z: 0, e: 0 });
  for (const [nome, pb, b] of [['na traseira', leve, { x: 3.9, z: 0.3, vx: 15 }], ['de lado', leve, { x: 1.2, z: 1.7, ang: -0.4, vx: 26 }], ['em um caminhão', pesado, { x: 3.9, z: -0.4, vx: 10 }]]) {
    const a = { ...novo(), vx: 25 }, c = { ...novo(), ...b }, antes = conta([[a, leve], [c, pb]]), va = a.vx, vb = c.vx, forca = baterCarros(a, c, { pa: leve, pb }), depois = conta([[a, leve], [c, pb]]);
    certo(forca > 1 && Math.abs(depois.x - antes.x) < 1 && Math.abs(depois.z - antes.z) < 1, `batida ${nome}: o empurrão não foi dividido: sobraram ${(depois.x - antes.x).toFixed(0)} e ${(depois.z - antes.z).toFixed(0)} kg·m/s`);
    certo(depois.e < antes.e, `batida ${nome} criou energia: ${(antes.e / 1000).toFixed(0)} e ${(depois.e / 1000).toFixed(0)} kJ`);
    if (nome !== 'de lado') { const perdeu = va - noMundo(a).vx, ganhou = noMundo(c).vx - vb; certo(Math.abs(perdeu / ganhou / (pb.massa / leve.massa) - 1) < 0.02 && perdeu > 1, `batida ${nome}: quem é mais leve deveria sentir mais: um perdeu ${perdeu.toFixed(1)} m/s e o outro ganhou ${ganhou.toFixed(1)}`); }
    for (let i = 0; i < 60; i++) { passo(a, NADA, leve); passo(c, NADA, pb); baterCarros(a, c, { pa: leve, pb }); }
    const perto = Math.min(...[1, -1].flatMap((i) => [1, -1].map((j) => { const p = circulo(a, i), q = circulo(c, j); return Math.hypot(p.x - q.x, p.z - q.z); }))); certo(perto > 2 * FORMA.raio - 0.06, `batida ${nome}: 1 s depois, os carros ainda estão ${((2 * FORMA.raio - perto) * 100).toFixed(0)} cm um dentro do outro`);
  }
  const p1 = { ...novo(), vx: 20 }, p2 = { ...novo(), z: 6, vx: 20 }; certo(baterCarros(p1, p2) === 0 && p1.vx === 20, 'carros a 6 m de distância bateram');
  const juntos = [novo(), novo()]; for (let i = 0; i < 30; i++) baterCarros(...juntos); certo(juntos.every((c) => Object.values(c).every(Number.isFinite)) && Math.hypot(juntos[0].x - juntos[1].x, juntos[0].z - juntos[1].z) > 1.8, 'dois carros largados no mesmo lugar não se separaram, ou viraram NaN');
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: a 25 m/s, 0,5 s depois de raspar a 10, 20, 30, 45 e 55°, sobram ${raspou.map((r) => r.c.logo.toFixed(0)).join(', ')} m/s; de frente só a ré solta`);
}
const NADA = { gas: 0, freio: 0, direcao: 0, mao: false };
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('batida.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node batida.mjs --teste');
}
