// O carro: cupê de fibra dos anos 70 inventado aqui. A lataria é uma pele esticada sobre seções, com frente em +X; o resto são peças juntadas por material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { desenhar } from './texturas.js';

const EIXO = 1.27, RODA = 0.31, BITOLA = 0.7;
/** Curva suave por pontos [x, valor], para a silhueta. */
const perfil = (pts) => { const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))), l = c.getPoints(160); return (x) => { let i = 1; while (i < l.length - 1 && l[i].x < x) i++; const a = l[i - 1], b = l[i]; return a.y + (b.y - a.y) * Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x || 1))); }; };
const TOPO = perfil([[-2.02, 0.6], [-1.93, 0.76], [-1.6, 0.86], [-1.05, 0.9], [-0.3, 0.87], [0.6, 0.86], [1.15, 0.83], [1.6, 0.73], [1.88, 0.6], [2.02, 0.44]]);
const TETO = perfil([[-1.55, 0.86], [-1.2, 0.98], [-0.75, 1.13], [-0.35, 1.21], [0.02, 1.215], [0.3, 1.13], [0.6, 0.97], [0.86, 0.83]]);

/** Pele entre seções: linha(i) devolve a meia seção, da borda de baixo ao meio de cima, e o outro lado é o espelho. dono(i, j) diz em que malha cai cada pedaço. */
function pele(seccoes, m, linha, dono) {
  const pos = [], grupos = {}, largura = 2 * m - 1;
  for (let i = 0; i < seccoes; i++) { const meia = linha(i); for (let j = 0; j < largura; j++) { const k = j < m ? j : largura - 1 - j, [x, y, z] = meia[k]; pos.push(x, y, j < m ? z : -z); } }
  for (let i = 0; i < seccoes - 1; i++) for (let j = 0; j < largura - 1; j++) { const a = i * largura + j, b = a + largura, g = (grupos[dono(i, Math.min(j, largura - 2 - j))] ??= []); g.push(a, b, a + 1, b, b + 1, a + 1); }
  const inteira = new THREE.BufferGeometry(); inteira.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); inteira.setIndex(Object.values(grupos).flat()); inteira.computeVertexNormals();
  return Object.fromEntries(Object.entries(grupos).map(([nome, idx]) => { const g = inteira.clone(); g.setIndex(idx); return [nome, g]; })); // normais calculadas antes de separar: vidro e lata continuam a mesma curva
}
function lataria(detalhe) {
  const n = 26 * detalhe + 1, m = 5 * detalhe + 1;
  return pele(n, m, (i) => {
    const x = 2.02 * Math.sin(((i / (n - 1)) * 2 - 1) * Math.PI / 2) , a = Math.abs(x) / 2.05, roda = Math.abs(x) - EIXO, vao = 0.42, arco = Math.abs(roda) < vao ? Math.sqrt(vao * vao - roda * roda) + RODA - 0.03 : 0;
    const w = 0.815 * (1 - a ** 5) ** 0.36 + 0.045 * Math.exp(-((roda / 0.42) ** 2)), base = Math.max(0.2 + 0.16 * a ** 8, arco), cintura = Math.max(base + 0.02, 0.5 * TOPO(x) + 0.09), topo = TOPO(x);
    return Array.from({ length: m }, (_, j) => { const t = j / (m - 1); if (t < 0.3) { const f = t / 0.3; return [x, base + (cintura - base) * f, w * (0.955 + 0.045 * Math.sin(f * Math.PI / 2))]; } const f = ((t - 0.3) / 0.7) * Math.PI / 2; return [x, cintura + (topo - cintura) * Math.sin(f) ** 0.62, w * Math.cos(f) ** 0.5]; });
  }, () => 'tinta').tinta;
}
function cabine(detalhe) {
  const n = 20 * detalhe + 1, m = 6 * detalhe + 1, xDe = (i) => -1.55 + (2.41 * i) / (n - 1);
  return pele(n, m, (i) => {
    const x = xDe(i), base = Math.min(TOPO(x) - 0.05, TETO(x) - 0.02), alto = TETO(x) - base, w = 0.7 - 0.09 * ((x + 0.35) / 1.2) ** 2 ;
    return Array.from({ length: m }, (_, j) => { const f = (j / (m - 1)) * Math.PI / 2; return [x, base + alto * Math.sin(f) ** 0.8, (w - 0.2 * Math.max(0, alto)) * Math.cos(f) ** 0.42 + 0.2 * Math.max(0, alto) * Math.cos(f)]; });
  }, (i, j) => { const x = xDe(i), t = j / (m - 1), lado = t > 0.12 && t < 0.5; return (x > 0.2 && x < 0.76 && t > 0.3) || (x > -1.28 && x < -0.62 && t > 0.42) || (lado && x > -0.52 && x < 0.2) || (lado && x > -1 && x < -0.62 && t < 0.4) ? 'vidro' : 'tinta'; });
}

const por = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const caixa = (l, a, f, r = 0.02) => new RoundedBoxGeometry(l, a, f, 2, r), disco = (r, h, n = 20) => new THREE.CylinderGeometry(r, r, h, n).rotateZ(Math.PI / 2);
const juntar = (l) => mergeGeometries(l.map((g) => { const s = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(s.attributes)) if (a !== 'position' && a !== 'normal') s.deleteAttribute(a); return s; }));
const dois = (f) => [-1, 1].flatMap(f);

let pecas; // as geometrias são as mesmas para os quatro carros e o fantasma
function fabricar() {
  const cab = cabine(3), lata = lataria(3);
  const tinta = juntar([lata, cab.tinta, ...dois((k) => [por(caixa(0.16, 0.09, 0.12, 0.04), 0.42, 0.95, k * 0.8)])]);
  const vidro = juntar([cab.vidro]);
  const preto = juntar([por(caixa(3.3, 0.3, 1.3), 0, 0.3, 0), por(caixa(0.05, 0.1, 0.7), 1.99, 0.44, 0), ...Array.from({ length: 5 }, (_, i) => por(caixa(0.05, 0.025, 0.72, 0.01), -1.36 - i * 0.085, 0.9 - i * 0.012, 0, 0, 0, 0.1)), por(caixa(0.06, 0.17, 1.36, 0.03), -1.965, 0.63, 0), por(caixa(0.16, 0.1, 1.2, 0.03), -1.9, 0.27, 0)]);
  const cromo = juntar([por(caixa(0.09, 0.075, 1.5, 0.035), -2.03, 0.46, 0), por(caixa(0.09, 0.07, 1.34, 0.03), 1.99, 0.36, 0), ...dois((k) => [por(disco(0.032, 0.22, 14), -1.98, 0.24, k * 0.34), por(disco(0.034, 0.22, 14), -1.98, 0.24, k * 0.44), por(new THREE.TorusGeometry(0.125, 0.018, 8, 24).rotateY(Math.PI / 2), 1.83, 0.6, k * 0.56), ...[0.36, 0.58].map((z) => por(new THREE.TorusGeometry(0.083, 0.012, 8, 22).rotateY(Math.PI / 2), -2.0, 0.635, k * z))])]);
  const lanterna = juntar(dois((k) => [0.36, 0.58].map((z) => por(new THREE.SphereGeometry(0.082, 16, 8).scale(0.35, 1, 1), -1.99, 0.635, k * z)))), farol = juntar(dois((k) => [por(new THREE.SphereGeometry(0.12, 18, 10).scale(0.4, 1, 1), 1.81, 0.6, k * 0.56)]));
  const pneu = juntar([new THREE.TorusGeometry(RODA - 0.095, 0.095, 12, 32), new THREE.CylinderGeometry(RODA - 0.1, RODA - 0.1, 0.12, 24).rotateX(Math.PI / 2)]);
  const aro = juntar([...dois((k) => [new THREE.TorusGeometry(RODA - 0.12, 0.014, 6, 28).translate(0, 0, k * 0.075), new THREE.CylinderGeometry(0.05, 0.06, 0.03, 14).rotateX(Math.PI / 2).translate(0, 0, k * 0.09)]), ...Array.from({ length: 5 }, (_, i) => dois((k) => [new THREE.BoxGeometry(0.17, 0.05, 0.02).translate(0.1, 0, k * 0.075).rotateZ((i * 2 * Math.PI) / 5)])).flat()]);
  return { tinta, vidro, preto, cromo, lanterna, farol, pneu, aro };
}
const comum = {
  vidro: new THREE.MeshPhysicalMaterial({ color: 0x0a0e14, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide }), preto: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.75 }), cromo: new THREE.MeshStandardMaterial({ color: 0xd5d9de, roughness: 0.14, metalness: 1 }),
  farol: new THREE.MeshStandardMaterial({ color: 0xfff2dc, emissive: 0xffdca0, emissiveIntensity: 4.2, roughness: 0.2 }), pneu: new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.92 }), aro: new THREE.MeshStandardMaterial({ color: 0xb9bdc4, roughness: 0.25, metalness: 0.95 }),
};
const placa = (texto, larg, alt, pintar) => new THREE.Mesh(new THREE.PlaneGeometry(larg, alt), new THREE.MeshStandardMaterial({ map: desenhar(256, Math.round((256 * alt) / larg), pintar ?? ((g, w, h) => { g.fillStyle = '#e8e6df'; g.fillRect(0, 0, w, h); g.fillStyle = '#23407e'; g.fillRect(0, 0, w, h * 0.2); g.fillStyle = '#16181c'; g.font = `700 ${h * 0.62}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(texto, w / 2, h * 0.86); })), roughness: 0.5, transparent: true }));

/** cor: tinta da lataria. O grupo devolvido tem a frente em +X e recebe pose() a cada quadro. */
export function criarCarro(cor, numero, faixa) {
  pecas ??= fabricar();
  const grupo = new THREE.Group(), corpo = new THREE.Group(), tinta = new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0.35, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.11 }); // tinta por baixo, verniz por cima (skill clear-coat)
  tinta.onBeforeCompile = (sh) => { // frestas de porta e tampas, soleira e, no carro do jogador, duas listras de corrida: desenho em vez de malha
    sh.uniforms.faixa = { value: new THREE.Color(faixa ?? 0) }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAqui;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAqui = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAqui; uniform vec3 faixa;\nfloat fresta(float d) { return 1. - smoothstep(.004, .004 + fwidth(d), abs(d)); }').replace('#include <color_fragment>', /* glsl */`
      vec3 q = vAqui; float lado = abs(q.z), flanco = step(.6, lado) * step(.27, q.y), listra = abs(lado - .17) - .095;
      ${faixa ? 'diffuseColor.rgb = mix(faixa, diffuseColor.rgb, smoothstep(-fwidth(q.z), fwidth(q.z), listra));' : ''}
      float risco = max(flanco * step(q.y, .84) * max(fresta(q.x - .58 + (q.y - .5) * .12), fresta(q.x + .52)), step(lado, .6) * max(fresta(q.x - 1.02) * step(.7, q.y), max(fresta(lado - .585) * step(.75, q.y) * step(1.02, q.x), fresta(q.x + 1.24) * step(.7, q.y))));
      diffuseColor.rgb *= 1. - .85 * risco; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), smoothstep(.262, .25, q.y));`);
  };
  tinta.customProgramCacheKey = () => `tinta ${!!faixa}`;
  const lanterna = new THREE.MeshStandardMaterial({ color: 0x5a0606, emissive: 0xff2a12, emissiveIntensity: 1, roughness: 0.25 });
  for (const [nome, mat] of Object.entries({ tinta, lanterna, vidro: comum.vidro, preto: comum.preto, cromo: comum.cromo, farol: comum.farol })) { const m = new THREE.Mesh(pecas[nome], mat); m.castShadow = nome !== 'lanterna' && nome !== 'farol'; m.receiveShadow = nome === 'tinta'; corpo.add(m); }
  const chapa = placa(`LF${numero}`, 0.4, 0.125); chapa.position.set(-2.04, 0.62, 0); chapa.rotation.y = -Math.PI / 2; corpo.add(chapa);
  for (const k of [-1, 1]) { const n = placa('', 0.42, 0.42, (g, w) => { g.fillStyle = '#f3efe4'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.48, 0, 7); g.fill(); g.fillStyle = '#17181b'; g.font = `800 ${w * 0.6}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(numero, w / 2, w * 0.71); }); n.position.set(-0.12, 0.56, k * 0.836); n.rotation.y = k > 0 ? 0 : Math.PI; corpo.add(n); }
  const rodas = new THREE.InstancedMesh(pecas.pneu, comum.pneu, 4), aros = new THREE.InstancedMesh(pecas.aro, comum.aro, 4); rodas.castShadow = true; rodas.frustumCulled = aros.frustumCulled = false;
  grupo.add(corpo, rodas, aros);
  const o = new THREE.Object3D(); let giro = 0, inclina = 0, mergulha = 0, antes = 0;
  /** c: { x, z, ang, vx, vz, esterco, giro }. A carroceria inclina e mergulha só no desenho; a simulação é plana. */
  grupo.userData = { tinta, lanterna, corpo, pose(c, dt) {
    grupo.position.set(c.x, 0, c.z); grupo.rotation.y = -c.ang; giro = (giro + (c.vx * dt) / RODA) % (2 * Math.PI);
    const acelera = dt > 0 ? (c.vx - antes) / dt : 0, k = 1 - Math.exp(-9 * dt); antes = c.vx;
    inclina += (Math.max(-0.075, Math.min(0.075, -c.vx * c.giro * 0.0045)) - inclina) * k; mergulha += (Math.max(-0.04, Math.min(0.045, acelera * 0.0026)) - mergulha) * k;
    corpo.rotation.set(inclina, 0, mergulha); corpo.position.y = Math.abs(inclina) * 0.2;
    [[1, -1], [1, 1], [-1, -1], [-1, 1]].forEach(([f, l], i) => { o.position.set(f * EIXO, RODA, l * BITOLA); o.rotation.set(0, f > 0 ? -c.esterco : 0, -giro, 'YXZ'); o.updateMatrix(); rodas.setMatrixAt(i, o.matrix); aros.setMatrixAt(i, o.matrix); });
    rodas.instanceMatrix.needsUpdate = aros.instanceMatrix.needsUpdate = true;
  } };
  return grupo;
}

/** O fantasma é feito de luz: só a borda do carro, sem peso nenhum na tela. */
export function criarFantasma() {
  pecas ??= fabricar();
  const luz = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { forca: { value: 1 } },
    vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float forca; varying vec3 n, v; void main(){ float b = pow(1. - abs(dot(normalize(n), normalize(v))), 2.2); gl_FragColor = vec4(vec3(1., .74, .34) * (.10 + 1.5 * b) * forca, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const g = new THREE.Group(); for (const nome of ['tinta', 'vidro']) g.add(new THREE.Mesh(pecas[nome], luz)); g.userData.luz = luz; g.visible = false; return g;
}
