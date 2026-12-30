// A serra em volta: morros, araucárias, ipês-roxos em flor, azaleias, casas de madeira, varais de São João e o pórtico. Tudo repetido por instância e cortado em trechos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MURO, PISTA, ponto, ruido } from '../sim/pista.js';
import { LAGO } from './pista.js';
import { LETREIRO } from './letreiro.js';
import { desenhar, sorteador } from './texturas.js';

const sorteio = sorteador(24), entre = (a, b) => a + (b - a) * sorteio(), cor = (h, s, l) => new THREE.Color().setHSL(h, s, l), TRECHOS = 12;
const longeDaPista = (x, z) => { let m = 1e9; for (let i = 0; i < PISTA.n; i += 3) m = Math.min(m, (PISTA.x[i] - x) ** 2 + (PISTA.z[i] - z) ** 2); return Math.sqrt(m); };
const noLago = (x, z) => Math.hypot((x - LAGO.x) / LAGO.rx, (z - LAGO.z) / LAGO.rz);
const fbm = (x, z, n = 4) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * ruido(x + 900, z + 900); [x, z] = [x * 1.62 + z * 1.18 + 17, z * 1.62 - x * 1.18 + 17]; a *= 0.5; } return s; }, crista = (x, z) => 1 - Math.abs(2 * fbm(x, z) - 0.94); // crista: espigão de serra no lugar de duna

/** Altura do terreno. Plano na pista, morro em volta, fundo de lago no meio. */
function altura(x, z, d) {
  const sobe = Math.max(0, d - 11), fora = Math.max(0, Math.hypot(x / 1.25, z - 150) - 235);
  const morro = sobe * 0.012 + (1 - Math.exp(-sobe / 34)) * (0.4 + 4.6 * fbm(x / 46, z / 46)) + fora * 0.34 * crista(x / 210, z / 210) ** 2.2 + Math.min(1, fora / 60) * 9 * fbm(x / 38, z / 38), l = noLago(x, z);
  return l < 1.45 ? morro * Math.max(0, (l - 1) / 0.45) + 0.35 * Math.min(1, Math.max(0, (l - 1) / 0.1)) * (1.45 - l) / 0.45 - 1.6 * Math.max(0, 1.02 - l) : morro;
}

function terreno(ruidos) {
  const lado = 1500, n = 190, g = new THREE.PlaneGeometry(lado, lado, n, n).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // mais malha perto da pista: a grade é apertada no meio
    const aperta = (v) => Math.sign(v) * (Math.abs(v) / 750) ** 1.45 * 750, x = aperta(p.getX(i)), z = aperta(p.getZ(i)) + 150, d = longeDaPista(x, z);
    p.setXYZ(i, x, d < 12.5 ? -0.06 : altura(x, z, d), z);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.ruidos = { value: ruidos };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; varying float vPlano;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = position; vPlano = normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; varying float vPlano; uniform sampler2D ruidos;').replace('#include <color_fragment>', /* glsl */`
      vec4 a = texture2D(ruidos, vMundo.xz / 61.), b = texture2D(ruidos, vMundo.xz / 9.), c = texture2D(ruidos, vMundo.xz / 2.3);
      vec3 capim = mix(vec3(.038, .062, .020), vec3(.11, .115, .034), smoothstep(.3, .7, a.r * .6 + b.g * .4)) * (.55 + .5 * b.b + .5 * c.a);
      vec3 barro = mix(vec3(.16, .065, .034), vec3(.23, .105, .055), b.r) * (.7 + .5 * c.b);
      diffuseColor.rgb = mix(barro, capim, smoothstep(.80, .93, vPlano + (b.g - .5) * .18));`);
  };
  const malha = new THREE.Mesh(g, m); malha.receiveShadow = true; return malha;
}

/** Três fileiras de serra ao fundo, só silhueta: quem separa uma da outra é a névoa. */
function serras() {
  return mergeGeometries([[640, 70, 1], [880, 125, 5], [1200, 215, 9]].map(([raio, alto, sem]) => {
    const pos = [], idx = [], n = 360;
    for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI, h = alto * (0.25 + 0.95 * crista(Math.cos(a) * 3.1 + sem, Math.sin(a) * 3.1) ** 1.6 + 0.12 * fbm(Math.cos(a) * 19 + sem, Math.sin(a) * 19)); pos.push(Math.cos(a) * raio, -20, Math.sin(a) * raio + 150, Math.cos(a) * raio * 1.06, h, Math.sin(a) * raio * 1.06 + 150); if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }));
}

// --- Plantas: tronco e galhos de verdade, copa de muitas cartas pequenas com a folha desenhada em texturas.js.
const pintar = (g, c, quadro) => { // quadro: qual desenho da folha usar; sem ele, cor lisa
  const s = g.index ? g.toNonIndexed() : g, n = s.attributes.position.count, cores = new Float32Array(n * 3), uv = s.attributes.uv; for (let i = 0; i < n; i++) { c.toArray(cores, i * 3); if (quadro) uv.setXY(i, (uv.getX(i) + quadro[0]) / 2, 1 - (1 - uv.getY(i) + quadro[1]) / 2); else uv.setXY(i, 0.01, 0.99); }
  s.setAttribute('color', new THREE.BufferAttribute(cores, 3)); return s;
};
const galho = (a, b, r1, r2, c, lados = 5) => { const de = new THREE.Vector3(...a), ate = new THREE.Vector3(...b), d = ate.clone().sub(de), g = new THREE.CylinderGeometry(r2, r1, d.length(), lados, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((de.x + ate.x) / 2, (de.y + ate.y) / 2, (de.z + ate.z) / 2); return pintar(g, c); };
/** Cartas espalhadas em uma bolha. A normal aponta para fora da bolha: assim a luz lê um volume, e não papéis soltos. */
function bolha(cartas, [x, y, z], [rx, ry, rz], tamanho, quadro, tom) {
  const c = new THREE.Vector3(), r = [];
  for (let i = 0; i < cartas; i++) {
    const v = new THREE.Vector3(entre(-1, 1), entre(-1, 1), entre(-1, 1)).normalize(), q = new THREE.PlaneGeometry(1, 1), t = tamanho * entre(0.75, 1.25), fundo = 0.6 + 0.4 * Math.cbrt(sorteio());
    q.rotateZ(entre(0, 6)); q.scale(t, t, t); q.lookAt(c.set(v.x + entre(-0.7, 0.7), v.y + entre(-0.3, 0.9), v.z + entre(-0.7, 0.7))); q.translate(x + v.x * rx * fundo, y + v.y * ry * fundo, z + v.z * rz * fundo);
    const p = pintar(q, tom(v.y * 0.5 + 0.5), quadro); for (let k = 0; k < p.attributes.normal.count; k++) p.attributes.normal.setXYZ(k, v.x, v.y * 0.8 + 0.35, v.z); r.push(p);
  }
  return r;
}
const TRONCO = new THREE.Color(0.115, 0.078, 0.06);
/** Araucária: tronco reto e a copa em taça, com os braços virando para cima na ponta. */
function araucaria(detalhe) {
  const h = 14, l = [galho([0, 0, 0], [0, h, 0], 0.36, 0.17, TRONCO, 7)], verde = (t) => cor(0.29, 0.34, 0.045 + 0.075 * t);
  for (const [y, r, n] of [[10.4, 4.0, 7], [11.5, 4.5, 8], [12.6, 3.7, 7], [13.5, 1.9, 5]]) for (let i = 0; i < n; i++) {
    const a = ((i + (y % 1)) / n) * 2 * Math.PI + entre(-0.2, 0.2), k = r * entre(0.82, 1.1), dx = Math.cos(a), dz = Math.sin(a), meio = [dx * k * 0.62, y + 0.05, dz * k * 0.62], ponta = [dx * k, y + 0.25 + k * 0.27, dz * k];
    if (detalhe) l.push(galho([0, y - 0.35, 0], meio, 0.09, 0.055, TRONCO, 3), galho(meio, ponta, 0.055, 0.03, TRONCO, 3));
    l.push(...bolha(detalhe ? 9 : 4, [ponta[0], ponta[1] + 0.25, ponta[2]], [0.85, 0.42, 0.85], detalhe ? 1.15 : 1.7, [0, 0], verde), ...bolha(detalhe ? 3 : 1, [meio[0], meio[1] + 0.2, meio[2]], [0.5, 0.25, 0.5], detalhe ? 0.8 : 1.1, [0, 0], verde));
  }
  return mergeGeometries(l);
}
function ipe() { // em junho o ipê-roxo perde a folha e vira só flor
  const l = [galho([0, 0, 0], [0.15, 2.6, 0], 0.2, 0.14, TRONCO, 6)], flor = (t) => cor(entre(0.86, 0.905), 0.62, 0.20 + 0.22 * t);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, r = i % 2 ? 1.5 : 1.0, y = 4.2 + (i % 3) * 0.75; l.push(galho([0.15, 2.4, 0], [Math.cos(a) * r, y - 0.3, Math.sin(a) * r], 0.1, 0.04, TRONCO, 4), ...bolha(20, [Math.cos(a) * r, y, Math.sin(a) * r], [1.35, 0.95, 1.35], 0.95, [1, 0], flor)); }
  return mergeGeometries(l);
}
const azaleia = () => mergeGeometries([...bolha(16, [0, 0.42, 0], [0.85, 0.5, 0.6], 0.62, [0, 1], (t) => cor(0.3, 0.36, 0.05 + 0.06 * t)), ...bolha(17, [0, 0.52, 0], [0.95, 0.52, 0.68], 0.48, [1, 0], (t) => new THREE.Color().setScalar(0.45 + 0.55 * t))]); // a flor é branca aqui; a cor vem de cada pé
const capim = () => mergeGeometries([0, 1.05, 2.1].map((a) => { const q = new THREE.PlaneGeometry(0.95, 0.55).translate(0, 0.25, 0).rotateY(a), p = pintar(q, new THREE.Color(0.17, 0.19, 0.06), [1, 1]); for (let i = 0; i < 6; i++) p.attributes.normal.setXYZ(i, 0, 1, 0); return p; }));

/** Junta as cópias por trecho da pista: um lote só é desenhado inteiro ou não é, então cada trecho some sozinho quando sai da tela. */
function semear(scene, geo, material, lista, { sombra = true, alcance = 0, enfeite = false } = {}) {
  const o = new THREE.Object3D(), grupos = new Map(), lotes = [];
  for (const p of lista) { const t = p.trecho ?? 0; if (!grupos.has(t)) grupos.set(t, []); grupos.get(t).push(p); }
  for (const g of grupos.values()) {
    const m = new THREE.InstancedMesh(geo, material, g.length);
    g.forEach((p, i) => { o.position.set(p.x, p.y ?? 0, p.z); o.rotation.set(0, p.giro ?? 0, 0); o.scale.set(p.t ?? 1, (p.t ?? 1) * (p.e ?? 1), p.t ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, p.cor ?? BRANCO); });
    m.castShadow = sombra; m.receiveShadow = !!alcance; m.computeBoundingSphere(); Object.assign(m.userData, { alcance, enfeite }); scene.add(m); lotes.push(m);
  }
  return lotes;
}
const BRANCO = new THREE.Color(1, 1, 1);
/** Um ponto ao lado da pista, com o trecho a que ele pertence. */
const aoLado = (s, lado) => { const [x, z, a] = ponto(s, lado), t = ((s % PISTA.total) + PISTA.total) % PISTA.total; return { x, z, a, trecho: Math.floor((t / PISTA.total) * TRECHOS) }; };

export function criarMundo(scene, { ruidos, folha }) {
  const chao = (p) => { const d = longeDaPista(p.x, p.z); return { ...p, d, y: d < 12.5 ? -0.05 : altura(p.x, p.z, d) - 0.06 }; };
  scene.add(terreno(ruidos)); const fundo = new THREE.Mesh(serras(), new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 1, side: THREE.DoubleSide })); scene.add(fundo);
  const verde = new THREE.MeshStandardMaterial({ map: folha, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95 }), tempo = { value: 0 };
  verde.onBeforeCompile = (sh) => { sh.uniforms.tempo = tempo; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float tempo;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += .010 * position.y * vec2(sin(tempo * 1.3 + instanceMatrix[3].x), cos(tempo * 1.1 + instanceMatrix[3].z)) + .015 * sin(tempo * 4. + position.xz * 3.) * min(1., position.y);'); };

  const perto = [], longe = [], ipes = [], moitas = [], tufos = [], livre = (p, lista, raio) => lista.every((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 > raio * raio);
  for (let i = 0; i < 1500 && perto.length < 150; i++) { const p = chao(aoLado(sorteio() * PISTA.total, (sorteio() < 0.5 ? -1 : 1) * (12.5 + 34 * sorteio() ** 1.6))); if (p.d > 12 && noLago(p.x, p.z) > 1.1 && livre(p, perto, 5.5)) perto.push({ ...p, giro: entre(0, 6.3), t: entre(0.72, 1.2), e: entre(0.9, 1.12), cor: cor(0.25, 0.1, entre(0.62, 0.95)) }); }
  for (let i = 0; i < 4000 && longe.length < 800; i++) { const a = entre(0, 6.283), r = 60 + 520 * Math.sqrt(sorteio()), p = chao({ x: Math.cos(a) * r, z: 150 + Math.sin(a) * r }); if (p.d > 40 && noLago(p.x, p.z) > 1.1) longe.push({ ...p, trecho: Math.floor((a / 6.2832) * TRECHOS), giro: entre(0, 6.3), t: entre(0.8, 1.35), cor: cor(0.25, 0.1, entre(0.55, 0.9)) }); }
  for (let i = 0; i < 900 && ipes.length < 46; i++) { const p = chao(aoLado(sorteio() * PISTA.total, (sorteio() < 0.5 ? -1 : 1) * entre(11.8, 21))); if (p.d > 11.5 && noLago(p.x, p.z) > 1.06 && livre(p, perto, 4) && livre(p, ipes, 12)) ipes.push({ ...p, giro: entre(0, 6.3), t: entre(0.95, 1.5) }); }
  for (let s = 0; s < PISTA.total; s += 1.75) for (const k of [-1, 1]) if (Math.sin(s * 0.043 + k * 1.7) + 0.5 * Math.sin(s * 0.13) > -0.25) moitas.push({ ...aoLado(s + entre(-0.5, 0.5), k * (MURO + entre(0.75, 1.5))), giro: entre(0, 6.3), t: entre(0.75, 1.3), y: -0.05, cor: [cor(0.91, 0.75, 0.36), cor(0.95, 0.72, 0.44), cor(0.87, 0.5, 0.42), cor(0.98, 0.2, 0.74)][Math.floor(((Math.sin(s * 0.021 + k) + 1) * 1.7 + sorteio() * 0.9)) % 4] });
  for (let i = 0; i < 3600; i++) { const k = sorteio() < 0.5 ? -1 : 1, p = aoLado(sorteio() * PISTA.total, k * entre(MURO - 1.1, MURO + 5.5)); tufos.push({ ...p, y: -0.05, giro: entre(0, 6.3), t: entre(0.6, 1.4), cor: cor(entre(0.13, 0.24), entre(0.1, 0.4), entre(0.5, 0.9)) }); }
  for (let i = 0; i < 2600; i++) { const p = chao(aoLado(sorteio() * PISTA.total, (sorteio() < 0.5 ? -1 : 1) * entre(13, 62))); if (p.d > 12.5 && noLago(p.x, p.z) > 1.02) tufos.push({ ...p, giro: entre(0, 6.3), t: entre(1.3, 3.2), cor: cor(entre(0.12, 0.24), entre(0.1, 0.4), entre(0.4, 0.8)) }); }
  tufos.sort(() => sorteio() - 0.5); // embaralhado: tirar os últimos rareia por igual
  const extras = semear(scene, capim(), verde, tufos, { sombra: false, alcance: 90, enfeite: true });
  const arvores = [semear(scene, araucaria(true), verde, perto), semear(scene, araucaria(false), verde, longe, { sombra: false, enfeite: true }), semear(scene, ipe(), verde, ipes), semear(scene, azaleia(), verde, moitas, { alcance: 1 })].flat();

  const { luzes } = festa(scene, chao);
  return { tempo, extras, lotes: [...extras, ...arvores], luzes };
}

// --- Coisas de gente: postes, varais, placas de curva, casas e o pórtico.
const cubo = (l, a, f, x, y, z, c, ry = 0) => pintar(new THREE.BoxGeometry(l, a, f).rotateY(ry).translate(x, y, z), c);
const levar = (g, p, giro = 0, y = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(-p.a + giro).setPosition(p.x, y, p.z));

function casa(tom) {
  const parede = cor(...tom), branco = new THREE.Color(0.62, 0.58, 0.5), telha = new THREE.Color(0.16, 0.055, 0.035), l = [cubo(7, 3, 5.4, 0, 1.9, 0, parede), cubo(7.3, 0.5, 5.7, 0, 0.2, 0, new THREE.Color(0.1, 0.09, 0.085))];
  for (let i = -8; i <= 8; i++) l.push(cubo(0.05, 3, 0.04, i * 0.42, 1.9, 2.72, parede.clone().multiplyScalar(0.6)), cubo(0.05, 3, 0.04, i * 0.42, 1.9, -2.72, parede.clone().multiplyScalar(0.6)));
  const frente = new THREE.Shape([[-3.1, 0], [0, 2.5], [3.1, 0]].map((p) => new THREE.Vector2(...p))); l.push(pintar(new THREE.ExtrudeGeometry(frente, { depth: 7, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-3.5, 3.4, 0), parede));
  for (const k of [-1, 1]) l.push(pintar(new THREE.BoxGeometry(8, 0.14, 4.35).rotateX(k * 0.68).translate(0, 4.62, k * 1.66), telha)); // telhado de duas águas, bem inclinado
  for (const z of [-2.75, 2.75]) for (const x of [-2.1, 2.1]) l.push(cubo(1.35, 1.35, 0.06, x, 2.1, z, branco)); l.push(cubo(1.05, 2.1, 0.08, 0, 1.45, 2.74, branco), cubo(0.7, 2.2, 0.7, 2.2, 6, -0.9, new THREE.Color(0.2, 0.1, 0.07)));
  const acesas = [-2.75, 2.75].flatMap((z) => [-2.1, 2.1].flatMap((x) => [-0.29, 0.29].flatMap((d) => [-0.29, 0.29].map((e) => new THREE.PlaneGeometry(0.5, 0.5).rotateY(z > 0 ? 0 : Math.PI).translate(x + d, 2.1 + e, z + Math.sign(z) * 0.045)))));
  return [l, acesas];
}

function festa(scene, chao) {
  const solido = [], aceso = [], panos = [], bulbos = [], ferro = new THREE.Color(0.07, 0.075, 0.08), madeira = new THREE.Color(0.17, 0.10, 0.06);
  for (let s = 24; s < PISTA.total - 20; s += 48) { // mesma conta da poça de luz no shader da pista
    const k = (Math.floor(s / 48) % 2) * 2 - 1, p = aoLado(s, k * (MURO + 0.7));
    solido.push(levar(mergeGeometries([galho([0, 0, 0], [0, 6.4, 0], 0.09, 0.06, ferro, 7), galho([0, 6.3, 0], [0, 6.75, -k * 2.1], 0.045, 0.04, ferro, 5), cubo(0.26, 0.09, 0.62, 0, 6.76, -k * 2.3, ferro)]), p)); aceso.push(levar(new THREE.BoxGeometry(0.2, 0.05, 0.5).translate(0, 6.7, -k * 2.3), p));
  }
  const cores = [[0.0, 0.75, 0.30], [0.12, 0.9, 0.42], [0.58, 0.7, 0.32], [0.37, 0.6, 0.25], [0.08, 0.1, 0.75], [0.91, 0.7, 0.42]].map((c) => cor(...c)), varal = (s, alto = 6.6) => {
    const a = aoLado(s, -(MURO + 0.5)), b = aoLado(s + 3, MURO + 0.5), n = 25, onde = (t) => [a.x + (b.x - a.x) * t, alto - 1.5 * 4 * t * (1 - t), a.z + (b.z - a.z) * t], u = [(b.x - a.x) / 20, (b.z - a.z) / 20];
    for (const p of [a, b]) solido.push(levar(galho([0, 0, 0], [0, alto + 0.1, 0], 0.075, 0.05, madeira, 6), p));
    for (let i = 0; i < n; i++) { const [x, y, z] = onde((i + 0.5) / n), l = 0.27, c = cores[Math.floor(sorteio() * 6)], q = new THREE.BufferGeometry(); // bandeirinha: retângulo com o bico cortado para dentro
      const v = [[-l, 0], [l, 0], [-l, -0.62], [l, -0.62], [0, -0.4]].map(([m, d]) => [x + u[0] * m, y + d, z + u[1] * m]); q.setAttribute('position', new THREE.Float32BufferAttribute([0, 4, 1, 0, 2, 4, 1, 4, 3].flatMap((j) => v[j]), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(18, 2)); q.computeVertexNormals(); panos.push(pintar(q, c));
      const de = onde(i / n), ate = onde((i + 1) / n); solido.push(galho(de, ate, 0.012, 0.012, ferro, 3)); if (i % 2) bulbos.push({ x: de[0], y: de[1] - 0.09, z: de[2] }); }
  };
  for (let s = 14; s < 260; s += 22) varal(s); for (const s of [-60, -38, -18, 690, 712, 760, 1096, 1118, 1140, 1500, 1522]) varal(s);

  const seta = desenhar(128, 128, (g) => { g.fillStyle = '#f2b713'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#15130f'; g.beginPath(); [[34, 8], [66, 8], [104, 64], [66, 120], [34, 120], [72, 64]].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.fill(); }), placas = [];
  for (let s = 0; s < PISTA.total; s += 13) { const k = PISTA.k[Math.round(s / PISTA.passo) % PISTA.n]; if (Math.abs(k) < 0.0125) continue; const l = -Math.sign(k), p = aoLado(s, l * (MURO + 0.55)), g = new THREE.PlaneGeometry(0.85, 0.85); if (l > 0) { const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); } placas.push(levar(g.rotateY(-Math.PI / 2 + l * 0.45).translate(0, 1.35, 0), p)); solido.push(levar(cubo(0.07, 1.1, 0.07, 0.05, 0.5, 0, ferro), p)); } // a seta aponta para dentro da curva

  const casas = [[62, 27, 0], [96, -30, 1], [148, 31, 2], [210, -27, 3], [470, -27, 1], [648, 30, 2], [840, -29, 0], [1010, -30, 3], [1180, -31, 2], [1420, -28, 0], [1590, -27, 1]], tons = [[0.52, 0.28, 0.24], [0.11, 0.5, 0.34], [0.03, 0.45, 0.24], [0.33, 0.2, 0.26]];
  for (const [s, l, t] of casas) { const p = chao(aoLado(s, l)), [corpo, janelas] = casa(tons[t]), giro = l > 0 ? Math.PI : 0; for (const g of corpo) solido.push(levar(g, p, giro + 0.2, p.y - 0.1)); for (const g of janelas) aceso.push(levar(g, p, giro + 0.2, p.y - 0.1)); }

  // Pórtico da largada: duas torres de enxaimel e o nome do jogo em luz.
  const q = aoLado(0, 0), cal = new THREE.Color(0.55, 0.50, 0.41), viga = new THREE.Color(0.10, 0.045, 0.028), telha = new THREE.Color(0.17, 0.055, 0.035), portico = [];
  for (const k of [-1, 1]) { const z = k * 11; portico.push(cubo(2.4, 7.4, 2.4, 0, 3.7, z, cal)); for (const y of [0.1, 2.5, 4.9, 7.3]) portico.push(cubo(2.52, 0.2, 2.52, 0, y, z, viga)); for (const a of [-1.17, 0, 1.17]) for (const b of [-1.17, 0, 1.17]) if (a || b) portico.push(cubo(0.18, 7.4, 0.18, a * 1.02, 3.7, z + b * 1.02, viga)); portico.push(pintar(new THREE.ConeGeometry(2.3, 2.6, 4).rotateY(Math.PI / 4).translate(0, 8.7, z), telha)); }
  portico.push(cubo(1.1, 2.1, 20, 0, 7.0, 0, viga), cubo(1.5, 0.16, 20.4, 0, 8.12, 0, telha), cubo(1.3, 0.14, 20.2, 0, 5.92, 0, telha)); for (const g of portico) solido.push(levar(g, q));
  const nome = desenhar(1024, 160, (g, w, h) => { g.translate(w / 2, h / 2); LETREIRO(g, 118, ['#ffb35c']); }); nome.anisotropy = 8;
  const letreiro = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: nome, emissiveIntensity: 5, roughness: 0.6 }), faixa = new THREE.Mesh(mergeGeometries([-1, 1].map((k) => levar(new THREE.PlaneGeometry(13.4, 2.1).rotateY(k * Math.PI / 2).translate(k * 0.57, 7.0, 0), q))), letreiro);

  const luz = new THREE.MeshStandardMaterial({ color: 0x201408, emissive: 0xffa84e, emissiveIntensity: 7 }), limpo = (g) => { const s = g.index ? g.toNonIndexed() : g; s.deleteAttribute('uv'); s.deleteAttribute('color'); return s; };
  const fosco = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), pano = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x2a1408 });
  const tudo = new THREE.Mesh(mergeGeometries(solido), fosco), bandeiras = new THREE.Mesh(mergeGeometries(panos), pano), lampadas = new THREE.Mesh(mergeGeometries(aceso.map(limpo)), luz), delineadores = new THREE.Mesh(mergeGeometries(placas), new THREE.MeshStandardMaterial({ map: seta, emissiveMap: seta, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.6 }));
  tudo.castShadow = tudo.receiveShadow = bandeiras.castShadow = true; scene.add(tudo, bandeiras, lampadas, delineadores, faixa);
  semear(scene, new THREE.IcosahedronGeometry(0.085, 1), luz, bulbos.map((b) => ({ ...b, trecho: 0 })), { sombra: false });
  return { luzes: [luz, letreiro] };
}
