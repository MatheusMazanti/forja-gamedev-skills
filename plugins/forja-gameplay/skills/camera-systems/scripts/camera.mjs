#!/usr/bin/env node
// Seguimento de câmera independente do FPS: zona morta, antecipação e amortecimento crítico.   Uso: node camera.mjs --teste

/** Mola com amortecimento crítico: chega rápido e não passa do ponto. estado = { v: 0 }; tempo ≈ segundos até alcançar. */
export function seguir(atual, alvo, estado, tempo, dt) {
  const w = 2 / Math.max(1e-4, tempo), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = atual - alvo, t = (estado.v + w * d) * dt;
  estado.v = (estado.v - w * t) * e;
  return alvo + (d + t) * e;
}
/** Dentro da zona morta a câmera não se mexe; fora dela, segue só o excesso. */
export const zonaMorta = (camera, alvo, meia) => (Math.abs(alvo - camera) <= meia ? camera : alvo - Math.sign(alvo - camera) * meia);
/** Olha à frente na direção do movimento, limitado. */
export const antecipar = (velocidade, segundos = 0.4, max = 3) => Math.max(-max, Math.min(max, velocidade * segundos));
/** FOV que abre com a velocidade. */
export const fovPorVelocidade = (v, vmax, min = 60, max = 78) => min + (max - min) * Math.min(1, Math.max(0, v / vmax)) ** 1.5;

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  const rodar = (fps) => { let x = 0, maior = 0; const s = { v: 0 }; for (let i = 0; i < fps * 0.3; i++) { x = seguir(x, 10, s, 0.25, 1 / fps); maior = Math.max(maior, x); } return [x, maior]; };
  const [a, ma] = rodar(30), [b, mb] = rodar(240);
  certo(Math.abs(a - b) < 0.35, `depende do FPS: ${a} e ${b}`); certo(Math.max(ma, mb) <= 10.0001, 'passou do alvo');
  const ingenuo = (fps) => { let x = 0; for (let i = 0; i < fps * 0.3; i++) x += (10 - x) * 0.1; return x; };
  certo(Math.abs(ingenuo(30) - ingenuo(240)) > 3, 'o lerp por quadro deveria variar');
  certo(zonaMorta(0, 0.4, 0.5) === 0 && zonaMorta(0, 2, 0.5) === 1.5 && zonaMorta(0, -2, 0.5) === -1.5, 'zona morta');
  certo(antecipar(100) === 3 && fovPorVelocidade(0, 50) === 60 && fovPorVelocidade(99, 50) === 78, 'limites');
  console.log(`ok: depois de 0,3 s, a 30 e 240 FPS: mola ${a.toFixed(2)} e ${b.toFixed(2)}; lerp por quadro ${ingenuo(30).toFixed(2)} e ${ingenuo(240).toFixed(2)}`);
}
if (process.argv.includes('--teste')) testar(); else if (process.argv[1]?.endsWith('camera.mjs')) console.log('node camera.mjs --teste');
