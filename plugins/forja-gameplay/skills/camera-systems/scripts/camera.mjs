#!/usr/bin/env node
// Seguimento de câmera independente do FPS: zona morta, antecipação, amortecimento crítico e perseguição de veículo.   Uso: node camera.mjs --teste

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
/** Personagem a pé, um eixo: zona morta, antecipação e mola na posição. cam: { x, mola: { v: 0 } }. */
export function acompanhar(cam, jogador, dt, tempo = 0.2) {
  const alvo = zonaMorta(cam.x, jogador.x + antecipar(jogador.vx), 0.8);
  cam.x = seguir(cam.x, alvo, cam.mola, tempo, dt); // a velocidade da mola fica guardada em cam.mola.v
}

/** Veículo: amortece o ângulo e o recuo no referencial do alvo, e a posição sai deles. alvo: { x, z, ang, vx, vz } já interpolado, com a frente em (cos ang, sen ang) e a velocidade nos eixos do mundo. */
export function perseguir(cam, alvo, dt, { tempo = 0.25, recuo = 6, folga = 1.5, altura = 2.2, olhar = 0.4, vmax = 64 } = {}) {
  const falta = Math.atan2(Math.sin(alvo.ang - cam.ang), Math.cos(alvo.ang - cam.ang)); // pelo lado curto, senão ela dá a volta ao cruzar 180°
  cam.ang = seguir(cam.ang, cam.ang + falta, cam.molaAng, tempo, dt);
  const rapidez = Math.min(1, Math.hypot(alvo.vx, alvo.vz) / vmax);
  cam.recuo = seguir(cam.recuo, recuo + folga * rapidez, cam.molaRecuo, tempo, dt); // recua um pouco com a velocidade, até a folga
  cam.x = alvo.x - Math.cos(cam.ang) * cam.recuo;
  cam.y = (alvo.y ?? 0) + altura;
  cam.z = alvo.z - Math.sin(cam.ang) * cam.recuo;
  cam.mira = { x: alvo.x + alvo.vx * olhar, z: alvo.z + alvo.vz * olhar }; // para onde apontar
}
export const novaPerseguicao = (alvo, recuo = 6) => ({ x: alvo.x, y: 0, z: alvo.z, ang: alvo.ang, recuo, molaAng: { v: 0 }, molaRecuo: { v: 0 } });

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  const rodar = (fps) => { let x = 0, maior = 0; const s = { v: 0 }; for (let i = 0; i < fps * 0.3; i++) { x = seguir(x, 10, s, 0.25, 1 / fps); maior = Math.max(maior, x); } return [x, maior]; };
  const [a, ma] = rodar(30), [b, mb] = rodar(240);
  certo(Math.abs(a - b) < 0.35, `depende do FPS: ${a} e ${b}`); certo(Math.max(ma, mb) <= 10.0001, 'passou do alvo');
  const ingenuo = (fps) => { let x = 0; for (let i = 0; i < fps * 0.3; i++) x += (10 - x) * 0.1; return x; };
  certo(Math.abs(ingenuo(30) - ingenuo(240)) > 3, 'o lerp por quadro deveria variar');
  certo(zonaMorta(0, 0.4, 0.5) === 0 && zonaMorta(0, 2, 0.5) === 1.5 && zonaMorta(0, -2, 0.5) === -1.5, 'zona morta');
  certo(antecipar(100) === 3 && fovPorVelocidade(0, 50) === 60 && fovPorVelocidade(99, 50) === 78, 'limites');
  // A pé, a 6 m/s: parada ela não se mexe, e correndo o jogador fica perto do centro.
  const pe = { x: 0, mola: { v: 0 } }, eu = { x: 0.5, vx: 0 }; for (let i = 0; i < 60; i++) acompanhar(pe, eu, 1 / 60); certo(pe.x === 0, 'a câmera andou com o jogador dentro da zona morta');
  eu.vx = 6; for (let i = 0; i < 180; i++) { eu.x += 0.1; acompanhar(pe, eu, 1 / 60); } certo(Math.abs(eu.x - pe.x) < 1, `a pé, o jogador saiu do centro: ${(eu.x - pe.x).toFixed(2)} m`);
  const curto = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Corrida: arranca até 64 m/s (230 km/h), faz uma curva e freia. A distância até o carro fica na faixa pedida, de 6 a 7,5 m.
  const correr = (fps) => {
    const alvo = { x: 0, z: 0, ang: 0, vx: 0, vz: 0 }, cam = novaPerseguicao(alvo), dt = 1 / fps; let min = 99, max = 0, atraso = 0, rumo = 0, mira, erroMira = 0;
    for (let i = 0; i < fps * 20; i++) {
      const t = i * dt, v = t < 8 ? t * 8 : t < 16 ? 64 : Math.max(0, 64 - (t - 16) * 20); if (t > 10 && t < 13) rumo += 1.4 * dt; // 1,4 rad/s: passa de 180° no meio da curva
      alvo.ang = curto(rumo); // de -180° a 180°, como as engines devolvem
      alvo.vx = Math.cos(alvo.ang) * v; alvo.vz = Math.sin(alvo.ang) * v; alvo.x += alvo.vx * dt; alvo.z += alvo.vz * dt;
      perseguir(cam, alvo, dt); const d = Math.hypot(alvo.x - cam.x, alvo.z - cam.z); min = Math.min(min, d); max = Math.max(max, d); atraso = Math.max(atraso, Math.abs(curto(alvo.ang - cam.ang)));
      if (i === Math.round(fps * 14)) mira = cam.mira; if (i === Math.round(fps * 14.4)) erroMira = Math.hypot(alvo.x - mira.x, alvo.z - mira.z);
    }
    return { min, max, atraso, erroMira };
  };
  for (const fps of [30, 60, 240]) {
    const r = correr(fps); certo(r.min > 5.9 && r.max < 7.6, `a câmera ficou para trás em alta velocidade: de ${r.min.toFixed(1)} a ${r.max.toFixed(1)} m do carro a ${fps} FPS`);
    certo(r.atraso > 0.2 && r.atraso < 0.5, `na curva, a câmera deveria abrir um pouco e não dar a volta ao cruzar 180°: ${r.atraso.toFixed(2)} rad`);
    certo(r.erroMira < 1, `a câmera não aponta para onde o carro vai estar: erro de ${r.erroMira.toFixed(1)} m`); // mira de 0,4 s antes, com o carro virado e em velocidade constante
  }
  let cam = -6, x = 0; const m = { v: 0 }; for (let i = 0; i < 600; i++) { x += 64 / 60; cam = seguir(cam, x - 6, m, 0.25, 1 / 60); }
  certo(Math.abs(x - 6 - cam - 15.5) < 0.2, `a mola na posição do mundo deveria ficar 15,5 m para trás: ${x - 6 - cam}`);
  console.log(`ok: depois de 0,3 s, a 30 e 240 FPS: mola ${a.toFixed(2)} e ${b.toFixed(2)}; lerp por quadro ${ingenuo(30).toFixed(2)} e ${ingenuo(240).toFixed(2)}`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv.includes('--teste')) testar(); else if (argv[1]?.endsWith('camera.mjs')) console.log('node camera.mjs --teste');
