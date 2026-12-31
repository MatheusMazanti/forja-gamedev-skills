// Quem dirige sem gente: os três adversários e os robôs do teste. Devolvem os mesmos comandos que o teclado devolve.
import { CARRO, estercoEm, limitar } from './carro.js';
import { LINHA, PISTA, agua, giroCurto, ponto } from './pista.js';

const em = (lista, s) => { const f = ((s / PISTA.passo) % PISTA.n + PISTA.n) % PISTA.n, i = Math.floor(f); return lista[i] + (lista[(i + 1) % PISTA.n] - lista[i]) * (f - i); };

/** Persegue um ponto à frente na linha ideal e respeita a velocidade de cada curva. habilidade: 1 é o limite do pneu com pouca folga. */
export function pilotar(c, { habilidade = 0.95, desvio = 0 } = {}) {
  const v = Math.hypot(c.vx, c.vz), frente = 5 + v * 0.38, [x, z] = ponto(c.s + frente, limitar(em(LINHA.lado, c.s + frente) + desvio, 5.2));
  // o pneu escorrega: em alta, pede mais volante
  const falta = giroCurto(Math.atan2(z - c.z, x - c.x) - c.ang), roda = Math.atan((2 * CARRO.entreEixos * Math.sin(falta)) / frente) * (1 + (v * v) / 520);
  const limite = em(LINHA.vel, c.s + v * 0.12) * habilidade * (1 - 0.18 * agua(c.s + v * 0.5, c.lado));
  return { direcao: limitar(roda / estercoEm(v), 1), gas: v < limite ? Math.min(1, (limite - v) * 0.5 + 0.2) : 0,
    freio: v > limite + 0.6 ? Math.min(1, (v - limite) * 0.35) : 0, mao: false };
}

/** Puxa o freio de mão nas curvas longas e segura o ângulo: é ele que prova que derrapar compensa. */
export function pilotarDerrapando(c, { habilidade = 0.98, angulo = 28 } = {}) {
  const m = pilotar(c, { habilidade }), v = Math.hypot(c.vx, c.vz), agora = em(PISTA.k, c.s + 4), logo = em(PISTA.k, c.s + v * 0.55), lado = Math.sign(agora);
  if (v < 12 || Math.abs(agora) < 0.009 || Math.abs(logo) < 0.007 || Math.sign(logo) !== lado) return m; // reta, ou a curva está acabando
  if (-c.deriva * lado < angulo) return { gas: 1, freio: 0, direcao: limitar(m.direcao + lado * 0.35, 1), mao: true };
  return { ...m, gas: Math.max(m.gas, 0.5) };
}
