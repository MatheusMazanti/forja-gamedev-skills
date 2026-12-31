// Câmera de perseguição da skill camera-systems: a mola segura o ângulo e o recuo, nunca a posição no mundo. Assim o carro não foge dela a 200 km/h.
import { limitar } from './sim/carro.js';
import { MURO, projetar } from './sim/pista.js';

const VMAX = 60;
/** Mola com amortecimento crítico: chega rápido, não passa do ponto e responde igual em qualquer FPS. */
function seguir(atual, alvo, estado, tempo, dt) {
  const w = 2 / Math.max(1e-4, tempo), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = atual - alvo, t = (estado.v + w * d) * dt;
  estado.v = (estado.v - w * t) * e;
  return alvo + (d + t) * e;
}
export const novaPerseguicao = (alvo) => ({ ang: alvo.ang, recuo: 5.4, fov: 60, molaAng: { v: 0 }, molaRecuo: { v: 0 }, molaFov: { v: 0 } });
/** alvo: { x, z, ang, vx, vz }, já interpolado, com a velocidade nos eixos do mundo. */
export function perseguir(cam, alvo, dt) {
  const v = Math.hypot(alvo.vx, alvo.vz), vai = v > 6 ? Math.atan2(alvo.vz, alvo.vx) : alvo.ang, curto = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // na derrapagem ela fica entre o bico e o caminho, e mostra a saída da curva
  const olha = alvo.ang + curto(vai - alvo.ang) * 0.55 * Math.min(1, v / 14) * (Math.abs(curto(vai - alvo.ang)) < 1.5 ? 1 : 0);
  cam.ang = seguir(cam.ang, cam.ang + curto(olha - cam.ang), cam.molaAng, 0.2, dt);
  cam.recuo = seguir(cam.recuo, 5.4 + 1.3 * Math.min(1, v / VMAX), cam.molaRecuo, 0.25, dt);
}
/** Leva o resultado para a câmera do three.js. alvo.i: o trecho da pista. treme: 0 a 1, somado por cima da posição, nunca acumulado. */
export function enquadrar(camera, cam, alvo, turbo, dt, treme, tempo) {
  const v = Math.min(1, Math.hypot(alvo.vx, alvo.vz) / VMAX), onda = (a, b) => Math.sin(tempo * a) * 0.6 + Math.sin(tempo * b + 1.7) * 0.4;
  cam.fov = seguir(cam.fov, 60 + 17 * v ** 1.5 + 9 * turbo, cam.molaFov, 0.25, dt);
  camera.position.set(alvo.x - Math.cos(cam.ang) * cam.recuo + onda(41, 67) * treme * 0.35, 1.95 - 0.25 * v + onda(53, 79) * treme * 0.35,
    alvo.z - Math.sin(cam.ang) * cam.recuo + onda(47, 71) * treme * 0.35);
  const p = projetar(camera.position.x, camera.position.z, alvo.i), fora = p.lado - limitar(p.lado, MURO - 0.6); // atrás da proteção, a chapa riscaria o carro
  camera.position.x += Math.sin(p.ang) * fora; camera.position.z -= Math.cos(p.ang) * fora;
  camera.lookAt(alvo.x + alvo.vx * 0.12 + Math.cos(cam.ang) * 4, 0.95, alvo.z + alvo.vz * 0.12 + Math.sin(cam.ang) * 4);
  camera.rotateZ(onda(37, 59) * treme * 0.03); camera.fov = cam.fov * (camera.aspect < 1 ? 1.2 : 1); camera.updateProjectionMatrix();
}
