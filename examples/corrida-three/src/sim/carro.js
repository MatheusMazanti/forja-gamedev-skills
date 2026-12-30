// O carro: modelo de dois eixos da skill vehicle-handling, com acréscimos daqui: marcha à ré, turbo, traseira firme, arco e teto da derrapagem, e a volta da velocidade do mundo para o carro.
export const CARRO = {
  massa: 1200, potencia: 350000, tracaoMax: 17000, tracaoTras: 0.66, arrasto: 1.05, rolamento: 180, freio: 19000, freioFrente: 0.6, freioMao: 0.26,
  entreEixos: 2.6, centroFrente: 1.25, inercia: 1700, aderencia: 1.7, sobra: 0.38, firmezaFrente: 0.88, rigidez: 13, rigidezTras: 17,
  // arco e turbo, em m/s²: quanto a derrapagem fecha a curva e quanto o impulso empurra. firme: quanto a traseira segura a mais sem freio de mão.
  // teto, em radianos: passou desse ângulo, o carro resiste a girar. Com 0,2 s de reflexo, sem ele a pessoa roda.
  estercoMax: 0.6, estercoRapido: 0.1, vRef: 55, ajuda: 0.7, alinha: 0.25, arco: 30, turbo: 7.5, firme: 1.6, teto: 0.5,
};
export const novoCarro = () => ({ x: 0, z: 0, ang: 0, vx: 0, vz: 0, giro: 0, esterco: 0 }); // vx: para a frente, vz: para a direita, nos eixos do carro
export const limitar = (v, m) => Math.max(-m, Math.min(m, v));

/** Quanto a traseira escorrega, em graus: é o ângulo que o jogador chama de derrapagem. */
export const deriva = (c, p = CARRO) => (Math.hypot(c.vx, c.vz) < 1 ? 0 : (Math.atan2(c.vz - (p.entreEixos - p.centroFrente) * c.giro, Math.abs(c.vx)) * 180) / Math.PI);
/** Velocidade nos eixos do mundo, para câmera, som e batida. */
export const velocidade = (c) => [Math.cos(c.ang) * c.vx - Math.sin(c.ang) * c.vz, Math.sin(c.ang) * c.vx + Math.cos(c.ang) * c.vz];
/** O caminho de volta: põe no carro uma velocidade dada nos eixos do mundo. */
export function empurrar(c, mx, mz) { c.vx = Math.cos(c.ang) * mx + Math.sin(c.ang) * mz; c.vz = -Math.sin(c.ang) * mx + Math.cos(c.ang) * mz; }

/** Quanto a roda vira com o volante no fundo: menos em alta velocidade. */
export const estercoEm = (v, p = CARRO) => p.estercoMax + (p.estercoRapido - p.estercoMax) * Math.min(1, v / p.vRef);
const curvaPneu = (alfa, rig) => Math.sin(1.45 * Math.atan(alfa * rig)); // chega ao pico e cai pouco: é o que deixa a derrapagem controlável
/** O pneu tem um limite só: o que ele gasta em fx, acelerando ou freando, falta para segurar de lado. */
const lateral = (alfa, rig, fx, limite) => -curvaPneu(alfa, rig) * Math.sqrt(limite * limite - fx * fx);

/** entrada: { gas: -1..1 (negativo é ré), freio: 0..1, direcao: -1..1, mao: bool, turbo: bool, firme: bool }; piso: aderência que sobra, de 0 a 1. */
export function andar(c, e, piso, dt, p = CARRO) {
  const v = Math.abs(c.vx), rapidez = Math.hypot(c.vx, c.vz), sentido = Math.sign(c.vx) || 1, a = p.centroFrente, b = p.entreEixos - a, desvio = (deriva(c, p) * Math.PI) / 180;
  const alvo = e.direcao * estercoEm(v, p) + p.ajuda * desvio; // as rodas já viram sozinhas para onde a traseira desliza
  c.esterco += limitar(alvo - c.esterco, 3.2 * dt);
  const peso = (p.aderencia * piso * p.massa * 9.81) / p.entreEixos, limF = peso * b, limT = peso * a, uso = Math.sqrt(1 - p.sobra ** 2);
  const motor = e.gas * Math.min(p.tracaoMax, p.potencia / Math.max(v, 1), uso * limT / p.tracaoTras, uso * limF / (1 - p.tracaoTras));
  const xf = limitar(motor * (1 - p.tracaoTras) - sentido * e.freio * p.freio * p.freioFrente, uso * limF);
  const xt = limitar(motor * p.tracaoTras - sentido * (e.freio * p.freio * (1 - p.freioFrente) + (e.mao ? 2500 : 0)), uso * limT);
  const cos = Math.cos(c.esterco), sen = Math.sin(c.esterco), vf = c.vz + a * c.giro, vt = c.vz - b * c.giro;
  const af = Math.atan2(vf * cos - c.vx * sen, Math.max(Math.abs(c.vx * cos + vf * sen), 4)), at = Math.atan2(vt, Math.max(v, 4));
  const lf = lateral(af, p.rigidez, xf, limF) * p.firmezaFrente, lt = lateral(at, p.rigidezTras, xt, limT) * (e.mao ? p.freioMao : e.firme ? p.firme : 1);
  const zf = xf * sen + lf * cos; // a roda da frente puxa para onde aponta
  const ax = (xf * cos - lf * sen + xt - sentido * (p.arrasto * v * v + p.rolamento)) / p.massa + c.vz * c.giro + (e.turbo ? p.turbo : 0);
  const az = (zf + lt) / p.massa - c.vx * c.giro;
  const alinhar = p.alinha * p.aderencia * piso * p.massa * 9.81 * (Math.sin(desvio) * (1 + 12 * Math.max(0, Math.abs(desvio) - p.teto)) + 0.6 * az / Math.max(v, 5)); // leva a frente para onde o carro anda
  if (!e.gas && rapidez + Math.abs(c.giro) < -ax * sentido * dt) { c.vx = c.vz = c.giro = 0; return; } // o freio para o carro, não o empurra para trás
  c.vx += ax * dt; c.vz += az * dt; c.giro += ((a * zf - b * lt + alinhar) / p.inercia) * dt;
  if (c.vx > 0 && Math.abs(desvio) > 0.12) { // arco: a derrapagem fecha a curva em vez de abrir, e não rouba velocidade
    const v2 = Math.hypot(c.vx, c.vz), torto = Math.atan2(c.vz, c.vx), novo = torto - limitar(torto, p.arco * piso * Math.abs(Math.sin(desvio)) * dt / v2);
    c.vx = Math.cos(novo) * v2; c.vz = Math.sin(novo) * v2;
  }
  c.ang += c.giro * dt;
  const [mx, mz] = velocidade(c); c.x += mx * dt; c.z += mz * dt;
}
