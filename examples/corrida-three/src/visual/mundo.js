// A serra em volta: morros, araucárias, ipês em flor, azaleias e capim, tudo repetido por instância e cortado em trechos. As coisas de gente estão em festa.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MURO, PISTA, ponto, ruido } from '../sim/pista.js';
import { enfeitar } from './festa.js';
import { enxertar } from './material.js';
import { LAGO } from './pista.js';
import { araucaria, azaleia, capim, cor, entre, ipe, sorteio } from './plantas.js';

const TRECHOS = 12, BRANCO = new THREE.Color(1, 1, 1);

function longeDaPista(x, z) {
  let m = 1e9; for (let i = 0; i < PISTA.n; i += 3) m = Math.min(m, (PISTA.x[i] - x) ** 2 + (PISTA.z[i] - z) ** 2);
  return Math.sqrt(m);
}
/** 1 na margem do lago, menos dentro, mais fora. */
const noLago = (x, z) => Math.hypot((x - LAGO.x) / LAGO.rx, (z - LAGO.z) / LAGO.rz);
function fbm(x, z) {
  let s = 0, a = 0.5;
  for (let i = 0; i < 4; i++) { s += a * ruido(x + 900, z + 900); [x, z] = [x * 1.62 + z * 1.18 + 17, z * 1.62 - x * 1.18 + 17]; a *= 0.5; }
  return s;
}
const crista = (x, z) => 1 - Math.abs(2 * fbm(x, z) - 0.94); // espigão de serra, no lugar de duna

/** Altura do terreno, com d a distância até a pista: plano na pista, morro em volta, fundo de lago no meio. */
function altura(x, z, d) {
  const sobe = Math.max(0, d - 11), fora = Math.max(0, Math.hypot(x / 1.25, z - 150) - 235), l = noLago(x, z);
  const colina = sobe * 0.012 + (1 - Math.exp(-sobe / 34)) * (0.4 + 4.6 * fbm(x / 46, z / 46));
  const morro = colina + fora * 0.34 * crista(x / 210, z / 210) ** 2.2 + Math.min(1, fora / 60) * 9 * fbm(x / 38, z / 38);
  if (l >= 1.75) return morro;
  return morro * Math.max(0, (l - 1.1) / 0.65) + 0.16 * Math.min(1, Math.max(0, (l - 1) / 0.06)) - 1.6 * Math.max(0, 1.02 - l);
}
/** Um ponto ao lado da pista, com o trecho a que ele pertence. */
function aoLado(s, lado) {
  const [x, z, a] = ponto(s, lado); return { x, z, a, trecho: Math.floor((((s / PISTA.total) % 1 + 1) % 1) * TRECHOS) };
}
/** Assenta um ponto no terreno. */
function chao(p) { const d = longeDaPista(p.x, p.z); return { ...p, d, y: d < 12.5 ? -0.05 : altura(p.x, p.z, d) - 0.06 }; }

function terreno(ruidos) {
  const g = new THREE.PlaneGeometry(1500, 1500, 190, 190).rotateX(-Math.PI / 2), p = g.attributes.position;
  const aperta = (v) => Math.sign(v) * (Math.abs(v) / 750) ** 1.45 * 750; // mais malha no meio, onde se corre
  for (let i = 0; i < p.count; i++) {
    const x = aperta(p.getX(i)), z = aperta(p.getZ(i)) + 150, d = longeDaPista(x, z); p.setXYZ(i, x, d < 12.5 ? -0.06 : altura(x, z, d), z);
  }
  g.computeVertexNormals();
  const material = enxertar(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    uniforms: { ruidos: { value: ruidos } },
    vertice: { common: 'varying vec3 vMundo; varying float vPlano;', begin_vertex: 'vMundo = position; vPlano = normal.y;' },
    fragmento: { common: 'varying vec3 vMundo; varying float vPlano; uniform sampler2D ruidos;', color_fragment: /* glsl */`
      vec4 a = texture2D(ruidos, vMundo.xz / 61.), b = texture2D(ruidos, vMundo.xz / 9.), c = texture2D(ruidos, vMundo.xz / 2.3);
      vec3 capim = mix(vec3(.038, .062, .020), vec3(.11, .115, .034), smoothstep(.3, .7, a.r * .6 + b.g * .4)) * (.55 + .5 * b.b + .5 * c.a);
      vec3 barro = mix(vec3(.16, .065, .034), vec3(.23, .105, .055), b.r) * (.7 + .5 * c.b);
      diffuseColor.rgb = mix(barro, capim, smoothstep(.80, .93, vPlano + (b.g - .5) * .18)); // barranco íngreme mostra a terra` },
  });
  const m = new THREE.Mesh(g, material); m.receiveShadow = true; return m;
}

/** Três fileiras de serra ao fundo, só silhueta: quem separa uma da outra é a névoa. */
function serras() {
  const n = 360, fileiras = [[640, 70, 1], [880, 125, 5], [1200, 215, 9]].map(([raio, alto, semente]) => {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), h = 0.25 + 0.95 * crista(c * 3.1 + semente, s * 3.1) ** 1.6 + 0.12 * fbm(c * 19 + semente, s * 19);
      pos.push(c * raio, -20, s * raio + 150, c * raio * 1.06, alto * h, s * raio * 1.06 + 150);
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  });
  return new THREE.Mesh(mergeGeometries(fileiras), new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 1, side: THREE.DoubleSide }));
}

/** Junta as cópias por trecho: um lote só é desenhado inteiro ou não é, então cada trecho some sozinho quando sai da tela. */
function semear(scene, geo, material, lista, { sombra = true, alcance = 0, enfeite = false } = {}) {
  const o = new THREE.Object3D(), grupos = {}; for (const p of lista) (grupos[p.trecho ?? 0] ??= []).push(p);
  return Object.values(grupos).map((g) => {
    const m = new THREE.InstancedMesh(geo, material, g.length);
    g.forEach(({ x, y = -0.05, z, giro = entre(0, 6.3), t = 1, estica = 1, cor: c = BRANCO }, i) => {
      o.position.set(x, y, z); o.rotation.y = giro; o.scale.set(t, t * estica, t); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c);
    });
    m.castShadow = sombra; m.receiveShadow = alcance > 0; Object.assign(m.userData, { alcance, enfeite }); m.computeBoundingSphere(); scene.add(m); return m;
  });
}

/** Sorteia lugares até ter o bastante. tentar() devolve um ponto, ou nada se ali não serve. */
function espalhar(quantos, tentativas, tentar) {
  const l = []; for (let i = 0; i < tentativas && l.length < quantos; i++) { const p = tentar(l); if (p) l.push(p); }
  return l;
}
const beira = (de, ate, curva = 1) => chao(aoLado(sorteio() * PISTA.total, (sorteio() < 0.5 ? -1 : 1) * (de + (ate - de) * sorteio() ** curva)));
const livre = (p, lista, raio) => lista.every((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 > raio * raio);

export function criarMundo(scene, { ruidos, folha }) {
  scene.add(terreno(ruidos), serras());
  const tempo = { value: 0 }, verde = enxertar(new THREE.MeshStandardMaterial({ map: folha, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95 }), {
    uniforms: { tempo },
    vertice: { common: 'uniform float tempo;', begin_vertex: /* glsl */`
      transformed.xz += .010 * position.y * vec2(sin(tempo * 1.3 + instanceMatrix[3].x), cos(tempo * 1.1 + instanceMatrix[3].z)); // o tronco balança
      transformed.xz += .015 * sin(tempo * 4. + position.xz * 3.) * min(1., position.y);                                         // a folha treme` },
    fragmento: {
      normal_fragment_begin: 'normal = nonPerturbedNormal = normalize(vNormal);', // o three.js vira a normal no verso da carta, e metade da copa ficaria preta
      lights_physical_fragment: 'material.specularColor = material.specularColorBlended = vec3(0.); material.specularF90 = 0.;', // normal de costas para a câmera daria brilho rasante: folha creme
    },
  });

  const perto = espalhar(150, 1500, (l) => {
    const p = beira(12.5, 46.5, 1.6); if (p.d > 12 && noLago(p.x, p.z) > 1.1 && livre(p, l, 5.5)) return { ...p, t: entre(0.72, 1.2), estica: entre(0.9, 1.12), cor: cor(0.25, 0.1, entre(0.62, 0.95)) };
  });
  const longe = espalhar(800, 4000, () => {
    const a = entre(0, 2 * Math.PI), r = 60 + 520 * Math.sqrt(sorteio()), p = chao({ x: Math.cos(a) * r, z: 150 + Math.sin(a) * r });
    if (p.d > 40 && noLago(p.x, p.z) > 1.1) return { ...p, trecho: Math.floor((a / (2 * Math.PI)) * TRECHOS), t: entre(0.8, 1.35), cor: cor(0.25, 0.1, entre(0.55, 0.9)) };
  });
  const ipes = espalhar(46, 900, (l) => {
    const p = beira(11.8, 21); if (p.d > 11.5 && noLago(p.x, p.z) > 1.06 && livre(p, perto, 4) && livre(p, l, 12)) return { ...p, t: entre(0.95, 1.5) };
  });
  const FLORES = [cor(0.91, 0.75, 0.36), cor(0.95, 0.72, 0.44), cor(0.87, 0.5, 0.42), cor(0.98, 0.2, 0.74)], moitas = [];
  for (let s = 0; s < PISTA.total; s += 1.75) for (const k of [-1, 1]) { // canteiros ao longo da proteção, cada um puxando para uma cor
    if (Math.sin(s * 0.043 + k * 1.7) + 0.5 * Math.sin(s * 0.13) < -0.25) continue;
    const qual = Math.floor((Math.sin(s * 0.021 + k) + 1) * 1.7 + sorteio() * 0.9) % 4;
    moitas.push({ ...aoLado(s + entre(-0.5, 0.5), k * (MURO + entre(0.75, 1.5))), t: entre(0.75, 1.3), cor: FLORES[qual] });
  }
  const tufos = [
    ...espalhar(3600, 3600, () => ({ ...beira(MURO - 1.1, MURO + 5.5), y: -0.05, t: entre(0.6, 1.4) })),
    ...espalhar(2600, 2600, () => { const p = beira(13, 62); if (p.d > 12.5 && noLago(p.x, p.z) > 1.02) return { ...p, t: entre(1.3, 3.2) }; }),
  ].map((p) => ({ ...p, cor: cor(entre(0.12, 0.24), entre(0.1, 0.4), entre(0.3, 0.6)) })).sort(() => sorteio() - 0.5); // embaralhado: tirar os últimos rareia por igual

  const mato = semear(scene, capim(), verde, tufos, { sombra: false, alcance: 90, enfeite: true }), azaleias = semear(scene, azaleia(), verde, moitas, { alcance: 1 });
  const arvores = [
    ...semear(scene, araucaria(true), verde, perto), ...semear(scene, araucaria(false), verde, longe, { sombra: false, enfeite: true }), ...semear(scene, ipe(), verde, ipes),
  ];
  const { luz, bulbos } = enfeitar(scene, aoLado, chao);
  semear(scene, new THREE.IcosahedronGeometry(0.085, 1), luz, bulbos, { sombra: false });
  return { tempo, mato, azaleias, lotes: [...mato, ...azaleias, ...arvores] };
}
