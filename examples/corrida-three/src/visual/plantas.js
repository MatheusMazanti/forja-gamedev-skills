// Plantas por código: tronco e galhos de verdade, e a copa em muitas cartas pequenas com a folha desenhada em texturas.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sorteador } from './texturas.js';

export const sorteio = sorteador(24); // semente fixa: a serra é igual para todo mundo
export const entre = (a, b) => a + (b - a) * sorteio();
export const cor = (h, s, l) => new THREE.Color().setHSL(h, s, l);
const TRONCO = new THREE.Color(0.115, 0.078, 0.06), GRIMPA = [0, 0], FLOR = [1, 0], FOLHA = [0, 1], CAPIM = [1, 1]; // quadros da textura de folhas

/** Põe a mesma cor em todos os vértices e aponta a UV para um quadro da textura. Sem quadro, para o canto liso. */
export function pintar(geometria, c, quadro) {
  const g = geometria.index ? geometria.toNonIndexed() : geometria, n = g.attributes.position.count, cores = new Float32Array(n * 3), { uv } = g.attributes;
  for (let i = 0; i < n; i++) {
    c.toArray(cores, i * 3);
    if (quadro) uv.setXY(i, (uv.getX(i) + quadro[0]) / 2, (1 + uv.getY(i) - quadro[1]) / 2); else uv.setXY(i, 0.01, 0.99);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  return g;
}

/** Cilindro de um ponto a outro. */
export function galho(de, ate, raioDe, raioAte, c, lados = 5) {
  const a = new THREE.Vector3(...de), b = new THREE.Vector3(...ate), d = b.clone().sub(a), meio = a.clone().lerp(b, 0.5);
  const g = new THREE.CylinderGeometry(raioAte, raioDe, d.length(), lados, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return pintar(g.translate(meio.x, meio.y, meio.z), c);
}

/** Cartas espalhadas em uma bolha. A normal aponta para fora da bolha: assim a luz lê um volume, e não papéis soltos. */
function bolha(cartas, [x, y, z], [rx, ry, rz], tamanho, quadro, tom) {
  return Array.from({ length: cartas }, () => {
    const v = new THREE.Vector3(entre(-1, 1), entre(-1, 1), entre(-1, 1)).normalize(), t = tamanho * entre(0.75, 1.25), fundo = 0.6 + 0.4 * Math.cbrt(sorteio());
    const g = new THREE.PlaneGeometry(t, t).rotateZ(entre(0, 6));
    g.lookAt(new THREE.Vector3(v.x + entre(-0.7, 0.7), v.y + entre(-0.3, 0.9), v.z + entre(-0.7, 0.7)));
    g.translate(x + v.x * rx * fundo, y + v.y * ry * fundo, z + v.z * rz * fundo);
    const carta = pintar(g, tom(v.y * 0.5 + 0.5), quadro), { normal } = carta.attributes;
    for (let k = 0; k < normal.count; k++) normal.setXYZ(k, v.x, v.y * 0.8 + 0.35, v.z);
    return carta;
  });
}

/** Araucária: tronco reto e a copa em taça, com os braços virando para cima na ponta. perto: com galhos e mais folha. */
export function araucaria(perto) {
  const l = [galho([0, 0, 0], [0, 14, 0], 0.36, 0.17, TRONCO, 7)], verde = (t) => cor(0.29, 0.34, 0.045 + 0.075 * t);
  for (const [y, raio, n] of [[10.4, 4, 7], [11.5, 4.5, 8], [12.6, 3.7, 7], [13.5, 1.9, 5]]) for (let i = 0; i < n; i++) {
    const a = ((i + (y % 1)) / n) * 2 * Math.PI + entre(-0.2, 0.2), r = raio * entre(0.82, 1.1), em = (f, alto) => [Math.cos(a) * r * f, alto, Math.sin(a) * r * f];
    const curva = em(0.62, y + 0.05), ponta = em(1, y + 0.25 + r * 0.27);
    if (perto) l.push(galho([0, y - 0.35, 0], curva, 0.09, 0.055, TRONCO, 3), galho(curva, ponta, 0.055, 0.03, TRONCO, 3));
    l.push(...bolha(perto ? 9 : 4, em(1, ponta[1] + 0.25), [0.85, 0.42, 0.85], perto ? 1.15 : 1.7, GRIMPA, verde));
    l.push(...bolha(perto ? 3 : 1, em(0.62, y + 0.25), [0.5, 0.25, 0.5], perto ? 0.8 : 1.1, GRIMPA, verde));
  }
  return mergeGeometries(l);
}
/** Ipê-roxo: em junho ele perde a folha e vira só flor. */
export function ipe() {
  const l = [galho([0, 0, 0], [0.15, 2.6, 0], 0.2, 0.14, TRONCO, 6)], flor = (t) => cor(entre(0.86, 0.905), 0.62, 0.2 + 0.22 * t);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3, r = i % 2 ? 1.5 : 1, x = Math.cos(a) * r, y = 4.2 + (i % 3) * 0.75, z = Math.sin(a) * r;
    l.push(galho([0.15, 2.4, 0], [x, y - 0.3, z], 0.1, 0.04, TRONCO, 4), ...bolha(30, [x, y, z], [1.35, 0.95, 1.35], 0.85, FLOR, flor));
  }
  return mergeGeometries(l);
}
/** Azaleia: a flor é branca aqui, e a cor vem de cada pé. */
export const azaleia = () => mergeGeometries([
  ...bolha(16, [0, 0.42, 0], [0.85, 0.5, 0.6], 0.62, FOLHA, (t) => cor(0.3, 0.36, 0.05 + 0.06 * t)),
  ...bolha(17, [0, 0.52, 0], [0.95, 0.52, 0.68], 0.48, FLOR, (t) => new THREE.Color().setScalar(0.45 + 0.55 * t)),
]);
export const capim = () => mergeGeometries([0, 1.05, 2.1].map((giro) => {
  const g = pintar(new THREE.PlaneGeometry(0.95, 0.55).translate(0, 0.25, 0).rotateY(giro), new THREE.Color(0.08, 0.092, 0.03), CAPIM);
  g.attributes.normal.array.fill(0); for (let i = 0; i < 6; i++) g.attributes.normal.setY(i, 1); // luz igual à do chão embaixo dele
  return g;
}));
