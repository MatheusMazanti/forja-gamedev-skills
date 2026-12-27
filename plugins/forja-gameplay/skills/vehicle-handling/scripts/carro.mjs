#!/usr/bin/env node
// Modelo de carro arcade: motor com curva, aderência lateral que satura e derrapagem controlável.
// Uso: node carro.mjs --tabela [aderencia=1.1 ...]   |   node carro.mjs --teste

export const PADRAO = { massa: 1200, potencia: 260000, tracaoMax: 13000, arrasto: 0.9, rolamento: 180, freio: 16000, entreEixos: 2.6, centroFrente: 1.25, inercia: 1700, aderencia: 1.15, rigidez: 13, rigidezTras: 17, estercoMax: 0.6, estercoRapido: 0.1, vRef: 55, freioMao: 0.35 };
export const novo = () => ({ x: 0, z: 0, ang: 0, vx: 0, vz: 0, giro: 0, esterco: 0 }); // vx: para a frente, vz: para o lado, no referencial do carro

/** Força lateral: cresce com o ângulo de escorregamento, chega ao pico e cai pouco. A queda suave é o que deixa o drift controlável. */
export const curvaPneu = (alfa, rig) => { const s = alfa * rig; return Math.sin(1.45 * Math.atan(s)); };

/** entrada: { gas: 0..1, freio: 0..1, direcao: -1..1, mao: bool }. dt fixo, de 1/60 ou menor. */
export function passo(c, e, p = PADRAO, dt = 1 / 60) {
  const v = Math.abs(c.vx), alvo = e.direcao * (p.estercoMax + (p.estercoRapido - p.estercoMax) * Math.min(1, v / p.vRef)); // menos esterço em alta: estabilidade
  c.esterco += Math.max(-3.2 * dt, Math.min(3.2 * dt, alvo - c.esterco));
  const a = p.centroFrente, b = p.entreEixos - a, vx = Math.max(v, 2.5) * (c.vx < 0 ? -1 : 1);
  const af = Math.atan2(c.vz + a * c.giro, Math.abs(vx)) - c.esterco * Math.sign(vx), at = Math.atan2(c.vz - b * c.giro, Math.abs(vx));
  const peso = (p.massa * 9.81) / p.entreEixos, limite = p.aderencia * p.massa * 9.81; // o pneu limita também acelerar e frear
  const motor = e.gas * Math.min(p.tracaoMax, p.potencia / Math.max(v, 1), limite * 0.75), freio = Math.min(e.freio * p.freio, limite);
  const lf = -curvaPneu(af, p.rigidez) * p.aderencia * peso * b, lt = -curvaPneu(at, p.rigidezTras) * p.aderencia * peso * a * (e.mao ? p.freioMao : 1);
  const f = motor - Math.sign(c.vx) * (p.arrasto * v * v + p.rolamento + freio + (e.mao ? 2500 : 0));
  let ax = (f - lf * Math.sin(c.esterco)) / p.massa + c.vz * c.giro; const az = (lf * Math.cos(c.esterco) + lt) / p.massa - c.vx * c.giro;
  if (!e.gas && v < Math.abs(ax) * dt) { ax = 0; c.vx = 0; }
  c.vx += ax * dt; c.vz += az * dt; c.giro += ((a * lf * Math.cos(c.esterco) - b * lt) / p.inercia) * dt;
  if (v < 1) { c.vz *= 0.8; c.giro *= 0.8; }                 // em baixa, as fórmulas de pneu tremem
  c.ang += c.giro * dt;
  c.x += (Math.cos(c.ang) * c.vx - Math.sin(c.ang) * c.vz) * dt; c.z += (Math.sin(c.ang) * c.vx + Math.cos(c.ang) * c.vz) * dt;
  return c;
}
export const deriva = (c) => (Math.hypot(c.vx, c.vz) < 1 ? 0 : (Math.atan2(c.vz, Math.abs(c.vx)) * 180) / Math.PI);

export function medir(p = PADRAO) {
  const nada = { gas: 0, freio: 0, direcao: 0, mao: false }, r = {}; let c = novo(), t = 0;
  while (c.vx < 100 / 3.6 && t < 60) { passo(c, { ...nada, gas: 1 }, p); t += 1 / 60; } r.zeroCem = t;
  for (let i = 0; i < 60 * 60; i++) passo(c, { ...nada, gas: 1 }, p); r.maxKmh = c.vx * 3.6;
  c = { ...novo(), vx: 100 / 3.6 }; const x0 = c.x; for (let i = 0; i < 1200 && c.vx > 0.1; i++) passo(c, { ...nada, freio: 1 }, p); r.frenagem = c.x - x0;
  c = { ...novo(), vx: 22 }; for (let i = 0; i < 240; i++) passo(c, { ...nada, gas: 0.45, direcao: 0.6 }, p); r.raio80 = Math.hypot(c.vx, c.vz) / Math.abs(c.giro); r.derivaNormal = Math.abs(deriva(c));
  c = { ...novo(), vx: 25 }; let pico = 0; for (let i = 0; i < 40; i++) { passo(c, { ...nada, direcao: 1, mao: true }, p); pico = Math.max(pico, Math.abs(deriva(c))); } r.derivaMao = pico;
  let volta = 0; for (; volta < 300 && Math.abs(deriva(c)) > 3; volta++) passo(c, { ...nada, gas: 0.4, direcao: Math.max(-1, Math.min(1, -deriva(c) / -20)) }, p); r.recupera = volta / 60; r.finito = Object.values(c).every(Number.isFinite);
  return r;
}
const linha = (n, r) => `${n.padEnd(18)} 0-100 ${r.zeroCem.toFixed(1)} s | máx ${r.maxKmh.toFixed(0)} km/h | freia em ${r.frenagem.toFixed(0)} m | raio após 4 s ${r.raio80.toFixed(0)} m | drift ${r.derivaMao.toFixed(0)}° | recupera em ${r.recupera.toFixed(1)} s`;

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, r = medir();
  certo(r.finito, 'a simulação explodiu'); certo(r.zeroCem > 2.5 && r.zeroCem < 7, `0-100 em ${r.zeroCem}`); certo(r.maxKmh > 180 && r.maxKmh < 280, `máxima ${r.maxKmh}`);
  certo(r.derivaNormal < 8, `derrapa sozinho: ${r.derivaNormal}°`); certo(r.derivaMao > 12, `freio de mão não solta a traseira: ${r.derivaMao}°`); certo(r.recupera < 3, 'não recupera do drift');
  const gelo = medir({ ...PADRAO, aderencia: 0.35 }); certo(gelo.raio80 > r.raio80 * 1.3 && gelo.frenagem > r.frenagem * 2, 'gelo deveria abrir a curva e alongar a freada');
  const c = { ...novo(), vx: 60 }; for (let i = 0; i < 600; i++) passo(c, { gas: 1, freio: 0, direcao: 0, mao: false }); certo(Math.abs(c.z) < 1e-6, 'não anda reto');
  console.log(`ok\n${linha('asfalto', r)}`);
}
const args = process.argv.slice(2);
if (args.includes('--teste')) testar();
else if (args.includes('--tabela')) { const p = { ...PADRAO }; for (const a of args) { const [k, v] = a.split('='); if (v !== undefined && k in p) p[k] = Number(v); } console.log(linha('seu ajuste', medir(p))); for (const [n, g] of [['asfalto seco', 1.15], ['chuva', 0.8], ['neve', 0.5], ['gelo', 0.3]]) console.log(linha(n, medir({ ...p, aderencia: g }))); }
else if (process.argv[1]?.endsWith('carro.mjs')) console.log('node carro.mjs --tabela [parametro=valor ...] | --teste');
