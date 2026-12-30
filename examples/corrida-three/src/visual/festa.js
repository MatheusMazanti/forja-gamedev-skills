// Coisas de gente na beira da pista: postes, varais de São João, placas de curva, casas de madeira e o pórtico da largada. Vira meia dúzia de malhas no fim.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MURO, PISTA } from '../sim/pista.js';
import { LETREIRO } from './letreiro.js';
import { cor, galho, pintar, sorteio } from './plantas.js';
import { desenhar } from './texturas.js';

const rgb = (...c) => new THREE.Color(...c), FERRO = rgb(0.07, 0.075, 0.08), MADEIRA = rgb(0.17, 0.1, 0.06), VIGA = rgb(0.1, 0.045, 0.028), TELHA = rgb(0.17, 0.055, 0.035), CAL = rgb(0.6, 0.55, 0.46);
const cubo = (l, a, f, x, y, z, c) => pintar(new THREE.BoxGeometry(l, a, f).translate(x, y, z), c);
/** Leva a peça, feita na origem, até um ponto da beira da pista, virada com ela. */
const levar = (g, p, giro = 0, y = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(giro - p.a).setPosition(p.x, y, p.z));
const doisLados = [-1, 1];

function poste(k) { // k: lado da pista
  return [galho([0, 0, 0], [0, 6.4, 0], 0.09, 0.06, FERRO, 7), galho([0, 6.3, 0], [0, 6.75, -k * 2.1], 0.045, 0.04, FERRO), cubo(0.26, 0.09, 0.62, 0, 6.76, -k * 2.3, FERRO)];
}

/** Casa de madeira do Sul: tábua na vertical, telhado inclinado e janela branca. Devolve as peças e os vidros acesos. */
function casa(tom) {
  const parede = cor(...tom), sombra = parede.clone().multiplyScalar(0.6), branco = rgb(0.62, 0.58, 0.5), vidros = [];
  const l = [cubo(7, 3, 5.4, 0, 1.9, 0, parede), cubo(7.3, 0.5, 5.7, 0, 0.2, 0, FERRO), cubo(0.7, 2.2, 0.7, 2.2, 6, -0.9, VIGA), cubo(1.05, 2.1, 0.08, 0, 1.45, 2.74, branco)];
  const oitao = new THREE.Shape([[-3.1, 0], [0, 2.5], [3.1, 0]].map((p) => new THREE.Vector2(...p)));
  l.push(pintar(new THREE.ExtrudeGeometry(oitao, { depth: 7, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-3.5, 3.4, 0), parede));
  for (const k of doisLados) {
    l.push(pintar(new THREE.BoxGeometry(8, 0.14, 4.35).rotateX(k * 0.68).translate(0, 4.62, k * 1.66), TELHA));
    for (let i = -8; i <= 8; i++) l.push(cubo(0.05, 3, 0.04, i * 0.42, 1.9, k * 2.72, sombra));
    for (const x of [-2.1, 2.1]) {
      l.push(cubo(1.35, 1.35, 0.06, x, 2.1, k * 2.75, branco));
      for (const [dx, dy] of [[-0.29, -0.29], [0.29, -0.29], [-0.29, 0.29], [0.29, 0.29]]) vidros.push(cubo(0.5, 0.5, 0.02, x + dx, 2.1 + dy, k * 2.79, branco));
    }
  }
  return [l, vidros];
}

/** Pórtico da largada: duas torres de enxaimel e a viga do letreiro. */
function portico() {
  const l = [cubo(1.1, 2.1, 20, 0, 7, 0, VIGA), cubo(1.5, 0.16, 20.4, 0, 8.12, 0, TELHA), cubo(1.3, 0.14, 20.2, 0, 5.92, 0, TELHA)];
  for (const z of [-11, 11]) {
    l.push(cubo(2.4, 7.4, 2.4, 0, 3.7, z, CAL), pintar(new THREE.ConeGeometry(2.3, 2.6, 4).rotateY(Math.PI / 4).translate(0, 8.7, z), TELHA));
    for (const y of [0.1, 2.5, 4.9, 7.3]) l.push(cubo(2.52, 0.2, 2.52, 0, y, z, VIGA));
    for (const a of [-1.17, 0, 1.17]) for (const b of [-1.17, 0, 1.17]) if (a || b) l.push(cubo(0.18, 7.4, 0.18, a, 3.7, z + b, VIGA));
  }
  return l;
}

/** aoLado(s, lado) e chao(ponto) vêm de mundo.js. Devolve o material das lâmpadas e onde vai cada bulbo dos varais. */
export function enfeitar(scene, aoLado, chao) {
  const solido = [], aceso = [], panos = [], placas = [], bulbos = [];
  for (let s = 24; s < PISTA.total - 20; s += 48) { // a mesma conta da mancha de luz no shader da pista
    const k = (Math.floor(s / 48) % 2) * 2 - 1, p = aoLado(s, k * (MURO + 0.7));
    solido.push(...poste(k).map((g) => levar(g, p))); aceso.push(levar(cubo(0.2, 0.05, 0.5, 0, 6.7, -k * 2.3, FERRO), p));
  }

  const CORES = [[0, 0.75, 0.3], [0.12, 0.9, 0.42], [0.58, 0.7, 0.32], [0.37, 0.6, 0.25], [0.08, 0.1, 0.75], [0.91, 0.7, 0.42]].map((c) => cor(...c));
  const varal = (s) => {
    const a = aoLado(s, -(MURO + 0.5)), b = aoLado(s + 3, MURO + 0.5), n = 25, dx = (b.x - a.x) / 20, dz = (b.z - a.z) / 20;
    const onde = (t) => [a.x + (b.x - a.x) * t, 6.6 - 6 * t * (1 - t), a.z + (b.z - a.z) * t]; // a barriga da corda
    for (const p of [a, b]) solido.push(levar(galho([0, 0, 0], [0, 6.7, 0], 0.075, 0.05, MADEIRA, 6), p));
    for (let i = 0; i < n; i++) {
      const [x, y, z] = onde((i + 0.5) / n), canto = [[-1, 0], [1, 0], [-1, -0.62], [1, -0.62], [0, -0.4]].map(([l, d]) => [x + dx * l * 0.27, y + d, z + dz * l * 0.27]);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 4, 1, 0, 2, 4, 1, 4, 3].flatMap((c) => canto[c]), 3)); // bandeirinha: o bico é cortado para dentro
      g.setAttribute('uv', new THREE.Float32BufferAttribute(18, 2)); g.computeVertexNormals(); panos.push(pintar(g, CORES[Math.floor(sorteio() * 6)]));
      const de = onde(i / n); solido.push(galho(de, onde((i + 1) / n), 0.012, 0.012, FERRO, 3)); if (i % 2) bulbos.push({ x: de[0], y: de[1] - 0.09, z: de[2] });
    }
  };
  for (let s = 14; s < 260; s += 22) varal(s);
  for (const s of [-62, -44, -26, 690, 712, 760, 1096, 1118, 1140, 1500, 1522]) varal(s); // -26: visto da largada, passa por cima do letreiro, e não na frente

  for (let s = 0; s < PISTA.total; s += 13) { // placas do lado de fora das curvas, com a seta para dentro
    const k = PISTA.k[Math.round(s / PISTA.passo) % PISTA.n], l = -Math.sign(k), p = aoLado(s, l * (MURO + 0.55)), g = new THREE.PlaneGeometry(0.85, 0.85); if (Math.abs(k) < 0.0125) continue;
    if (l > 0) for (let i = 0; i < 4; i++) g.attributes.uv.setX(i, 1 - g.attributes.uv.getX(i));
    placas.push(levar(g.rotateY(l * 0.45 - Math.PI / 2).translate(0, 1.35, 0), p)); solido.push(levar(cubo(0.07, 1.1, 0.07, 0.05, 0.5, 0, FERRO), p));
  }

  const TONS = [[0.52, 0.28, 0.24], [0.11, 0.5, 0.34], [0.03, 0.45, 0.24], [0.33, 0.2, 0.26]]; // s, lado e tom de cada casa
  for (const [s, l, t] of [[62, 27, 0], [96, -30, 1], [148, 31, 2], [210, -27, 3], [470, -27, 1], [648, 30, 2], [840, -29, 0], [1010, -30, 3], [1180, -31, 2], [1420, -28, 0], [1590, -27, 1]]) {
    const p = chao(aoLado(s, l)), giro = (l > 0 ? Math.PI : 0) + 0.2, [corpo, vidros] = casa(TONS[t]);
    solido.push(...corpo.map((g) => levar(g, p, giro, p.y - 0.1))); aceso.push(...vidros.map((g) => levar(g, p, giro, p.y - 0.1)));
  }

  const largada = aoLado(0, 0); solido.push(...portico().map((g) => levar(g, largada)));
  const nome = desenhar(1024, 160, (g, w, h) => { g.translate(w / 2, h / 2); LETREIRO(g, 118, ['#ffb35c']); });
  const seta = desenhar(128, 128, (g) => {
    g.fillStyle = '#f2b713'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#15130f';
    g.beginPath(); for (const p of [[34, 8], [66, 8], [104, 64], [66, 120], [34, 120], [72, 64]]) g.lineTo(...p); g.fill();
  });
  const fachada = doisLados.map((k) => levar(new THREE.PlaneGeometry(13.4, 2.1).rotateY(k * Math.PI / 2).translate(k * 0.57, 7, 0), largada));

  const M = (opcoes) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...opcoes }), malha = (pecas, material) => new THREE.Mesh(mergeGeometries(pecas), material);
  const luz = M({ color: 0x201408, emissive: 0xffa84e, emissiveIntensity: 7 }), casas = malha(solido, M({ vertexColors: true }));
  const bandeiras = malha(panos, M({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2a1408 }));
  casas.castShadow = casas.receiveShadow = bandeiras.castShadow = true;
  scene.add(casas, bandeiras, malha(aceso, luz), malha(placas, M({ map: seta, emissiveMap: seta, emissive: 0xffffff, emissiveIntensity: 0.55 })));
  scene.add(malha(fachada, M({ color: 0x000000, emissive: 0xffffff, emissiveMap: nome, emissiveIntensity: 5 })));
  return { luz, bulbos };
}
