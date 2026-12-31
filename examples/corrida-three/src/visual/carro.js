// O carro: cupê de fibra dos anos 70 inventado aqui. A lataria é uma pele esticada sobre seções, com frente em +X; o resto são peças juntadas por material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { enxertar } from './material.js';
import { desenhar } from './texturas.js';

const EIXO = 1.27, RODA = 0.31, BITOLA = 0.7, { PI } = Math, lerp = (a, b, t) => a + (b - a) * t;

/** Curva suave por pontos [x, valor], para a silhueta. */
function perfil(pontos) {
  const l = new THREE.SplineCurve(pontos.map((p) => new THREE.Vector2(...p))).getPoints(160);
  return (x) => { const i = Math.max(1, l.findIndex((p) => p.x >= x)), a = l[i - 1], b = l[i]; return x >= l.at(-1).x ? l.at(-1).y : lerp(a.y, b.y, Math.max(0, (x - a.x) / (b.x - a.x || 1))); };
}
const TOPO = perfil([[-2.02, 0.6], [-1.93, 0.76], [-1.6, 0.86], [-1.05, 0.9], [-0.3, 0.87], [0.6, 0.86], [1.15, 0.83], [1.6, 0.73], [1.88, 0.6], [2.02, 0.44]]);
const TETO = perfil([[-1.55, 0.86], [-1.2, 0.98], [-0.75, 1.13], [-0.35, 1.21], [0.02, 1.215], [0.3, 1.13], [0.6, 0.97], [0.86, 0.83]]);

/** Pele entre seções. linha(i, t): ponto [x, y, z] da meia seção, de t = 0 na borda de baixo a 1 no meio de cima; o outro lado é espelho. dono(i, t): em que malha cai cada pedaço. */
function pele(seccoes, m, linha, dono) {
  const pos = [], grupos = {}, largura = 2 * m - 1;
  for (let i = 0; i < seccoes; i++) for (let j = 0; j < largura; j++) { const [x, y, z] = linha(i / (seccoes - 1), Math.min(j, largura - 1 - j) / (m - 1)); pos.push(x, y, j < m ? z : -z); }
  for (let i = 0; i < seccoes - 1; i++) for (let j = 0; j < largura - 1; j++) {
    const a = i * largura + j, b = a + largura, nome = dono(i / (seccoes - 1), Math.min(j, largura - 2 - j) / (m - 1));
    (grupos[nome] ??= []).push(a, b, a + 1, b, b + 1, a + 1);
  }
  const inteira = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); 
  inteira.setIndex(Object.values(grupos).flat()); inteira.computeVertexNormals();
  return Object.fromEntries(Object.entries(grupos).map(([nome, idx]) => [nome, inteira.clone().setIndex(idx)])); // normais de antes da separação: vidro e lata continuam a mesma curva
}
const lataria = (fino) => pele(...(fino ? [79, 16] : [45, 10]), (i, t) => {
  const x = 2.02 * Math.sin((i * 2 - 1) * PI / 2), a = Math.abs(x) / 2.05, roda = Math.abs(x) - EIXO, arco = Math.abs(roda) < 0.42 ? Math.sqrt(0.42 ** 2 - roda * roda) + RODA - 0.03 : 0;
  const w = 0.815 * (1 - a ** 5) ** 0.36 + 0.045 * Math.exp(-((roda / 0.42) ** 2)); // meia largura: afina nas pontas e engorda nos para-lamas
  const base = Math.max(0.2 + 0.16 * a ** 8, arco), cintura = Math.max(base + 0.02, 0.5 * TOPO(x) + 0.09); // a borda de baixo sobe em volta da roda, e isso já é a caixa de roda
  if (t < 0.3) return [x, lerp(base, cintura, t / 0.3), w * (0.955 + 0.045 * Math.sin((t / 0.3) * PI / 2))];
  const f = ((t - 0.3) / 0.7) * PI / 2; return [x, lerp(cintura, TOPO(x), Math.sin(f) ** 0.62), w * Math.max(0, Math.cos(f)) ** 0.5];
}, () => 'tinta').tinta;
const cabine = (fino) => pele(...(fino ? [61, 19] : [37, 11]), (i, t) => {
  const x = -1.55 + 2.41 * i, base = Math.min(TOPO(x) - 0.05, TETO(x) - 0.02), alto = TETO(x) - base, w = 0.7 - 0.09 * ((x + 0.35) / 1.2) ** 2, f = t * PI / 2, c = Math.max(0, Math.cos(f));
  return [x, base + alto * Math.sin(f) ** 0.8, (w - 0.2 * alto) * c ** 0.42 + 0.2 * alto * c];
}, (i, t) => { // para-brisa, vidro de trás, janela da porta e janelinha
  const x = -1.55 + 2.41 * i, entre = (a, b, de, ate) => x > a && x < b && t > de && t < ate;
  return entre(0.2, 0.76, 0.3, 2) || entre(-1.28, -0.62, 0.42, 2) || entre(-0.52, 0.2, 0.12, 0.5) || entre(-1, -0.62, 0.12, 0.4) ? 'vidro' : 'tinta';
});

const por = (g, x, y, z, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z));
const juntar = (l) => mergeGeometries(l.map((geometria) => { const g = geometria.index ? geometria.toNonIndexed() : geometria; g.deleteAttribute('uv'); return g; }));
const dois = (f) => [-1, 1].flatMap(f);

/** fino: a malha de quem joga, que está sempre perto. Os adversários dividem uma com um terço dos triângulos. */
function fabricar(fino) {
  const lados = (n) => (fino ? n : Math.ceil(n * 0.5)), caixa = (l, a, f, r = 0.02) => new RoundedBoxGeometry(l, a, f, fino ? 2 : 1, r);
  const cano = (r) => new THREE.CylinderGeometry(r, r, 0.22, lados(14)).rotateZ(PI / 2), aroEm = (r, grosso) => new THREE.TorusGeometry(r, grosso, lados(8), lados(24)).rotateY(PI / 2);
  const cab = cabine(fino), LANTERNAS = [0.36, 0.58], grelha = (_, i) => por(caixa(0.05, 0.025, 0.72, 0.01), -1.36 - i * 0.085, 0.9 - i * 0.012, 0, 0.1);
  return {
    tinta: juntar([lataria(fino), cab.tinta, ...dois((k) => por(caixa(0.16, 0.09, 0.12, 0.04), 0.42, 0.95, k * 0.8))]), vidro: juntar([cab.vidro]),
    preto: juntar([ // assoalho, grade, respiro do motor, painel das lanternas e saia de trás
      por(caixa(3.3, 0.3, 1.3), 0, 0.3, 0), por(caixa(0.05, 0.1, 0.7), 1.99, 0.44, 0), ...Array.from({ length: 5 }, grelha),
      por(caixa(0.06, 0.17, 1.36, 0.03), -1.965, 0.63, 0), por(caixa(0.16, 0.1, 1.2, 0.03), -1.9, 0.27, 0),
    ]),
    cromo: juntar([ // para-choques, escapes e os aros de farol e lanterna
      por(caixa(0.09, 0.075, 1.5, 0.035), -2.03, 0.46, 0), por(caixa(0.09, 0.07, 1.34, 0.03), 1.99, 0.36, 0),
      ...dois((k) => [por(cano(0.032), -1.98, 0.24, k * 0.34), por(cano(0.032), -1.98, 0.24, k * 0.44), por(aroEm(0.125, 0.018), 1.83, 0.6, k * 0.56)]),
      ...dois((k) => LANTERNAS.map((z) => por(aroEm(0.083, 0.012), -2, 0.635, k * z))),
    ]),
    lanterna: juntar(dois((k) => LANTERNAS.map((z) => por(new THREE.SphereGeometry(0.082, lados(16), lados(8)).scale(0.35, 1, 1), -1.99, 0.635, k * z)))),
    farol: juntar(dois((k) => por(new THREE.SphereGeometry(0.12, lados(18), lados(10)).scale(0.4, 1, 1), 1.81, 0.6, k * 0.56))),
    pneu: juntar([new THREE.TorusGeometry(RODA - 0.095, 0.095, lados(12), lados(36)), new THREE.CylinderGeometry(RODA - 0.1, RODA - 0.1, 0.12, lados(24)).rotateX(PI / 2)]),
    aro: juntar(dois((k) => [
      new THREE.TorusGeometry(RODA - 0.12, 0.014, lados(6), lados(28)).translate(0, 0, k * 0.075), new THREE.CylinderGeometry(0.05, 0.06, 0.03, 14).rotateX(PI / 2).translate(0, 0, k * 0.09),
      ...Array.from({ length: 5 }, (_, i) => new THREE.BoxGeometry(0.17, 0.05, 0.02).translate(0.1, 0, k * 0.075).rotateZ((i * 2 * PI) / 5)),
    ])),
  };
}
const guardadas = new Map(), pecasDe = (fino) => guardadas.get(fino) ?? guardadas.set(fino, fabricar(fino)).get(fino); // cada malha é feita uma vez

const M = (color, roughness, metalness = 0, mais) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...mais });
const COMUM = { // o que é igual em todos os carros
  vidro: M(0x0a0e14, 0.06, 0.1, { side: THREE.DoubleSide }), preto: M(0x0b0c0e, 0.75), cromo: M(0xd5d9de, 0.14, 1), pneu: M(0x101012, 0.92), aro: M(0xb9bdc4, 0.25, 0.95),
  farol: M(0xfff2dc, 0.2, 0, { emissive: 0xffdca0, emissiveIntensity: 4.2 }),
};

/** Tinta com verniz por cima (skill clear-coat). Fresta, soleira e listra são desenho no shader, e não malha. */
function pintura(cor, faixa) {
  return enxertar(new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0.35, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.11 }), {
    uniforms: { faixa: { value: new THREE.Color(faixa ?? 0) } },
    vertice: { common: 'varying vec3 vAqui;', begin_vertex: 'vAqui = position;' },
    fragmento: { common: 'varying vec3 vAqui; uniform vec3 faixa; float fresta(float d) { return 1. - smoothstep(.004, .004 + fwidth(d), abs(d)); }', color_fragment: /* glsl */`
      vec3 q = vAqui; float lado = abs(q.z);
      ${faixa ? 'diffuseColor.rgb = mix(faixa, diffuseColor.rgb, smoothstep(-fwidth(q.z), fwidth(q.z), abs(lado - .17) - .095));' : ''}
      float porta = step(.6, lado) * step(.27, q.y) * step(q.y, .84) * max(fresta(q.x - .58 + (q.y - .5) * .12), fresta(q.x + .52));
      float capo = max(fresta(q.x - 1.02) * step(.7, q.y), fresta(lado - .585) * step(.75, q.y) * step(1.02, q.x)), mala = fresta(q.x + 1.24) * step(.7, q.y);
      diffuseColor.rgb *= 1. - .85 * max(porta, step(lado, .6) * max(capo, mala));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012), smoothstep(.262, .25, q.y)); // soleira` },
  });
}
/** Chapa com desenho, para placa e número de porta. */
function adesivo(largura, altura, desenho, x, y, z, giro) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(largura, altura), M(0xffffff, 0.5, 0, { map: desenhar(256, Math.round((256 * altura) / largura), desenho), transparent: true }));
  m.position.set(x, y, z); m.rotation.y = giro; return m;
}
function escrever(g, texto, cor, corpo, x, y) { g.fillStyle = cor; g.font = `800 ${corpo}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(texto, x, y); }

/** cor: tinta da lataria; faixa: listras de corrida, só no carro de quem joga. O grupo devolvido tem a frente em +X e recebe pose() a cada quadro. */
export function criarCarro(cor, numero, faixa) {
  const pecas = pecasDe(!!faixa), grupo = new THREE.Group(), corpo = new THREE.Group(), lanterna = M(0x5a0606, 0.25, 0, { emissive: 0xff2a12 }), { vidro, preto, cromo, farol } = COMUM;
  for (const [nome, material] of Object.entries({ tinta: pintura(cor, faixa), lanterna, vidro, preto, cromo, farol })) {
    const m = new THREE.Mesh(pecas[nome], material); m.castShadow = nome !== 'lanterna' && nome !== 'farol'; m.receiveShadow = nome === 'tinta'; corpo.add(m);
  }
  corpo.add(adesivo(0.4, 0.125, (g, w, h) => {
    g.fillStyle = '#e8e6df'; g.fillRect(0, 0, w, h); g.fillStyle = '#23407e'; g.fillRect(0, 0, w, h * 0.2); escrever(g, `LF${numero}`, '#16181c', h * 0.62, w / 2, h * 0.86);
  }, -2.04, 0.62, 0, -PI / 2));
  for (const k of [-1, 1]) corpo.add(adesivo(0.42, 0.42, (g, w) => {
    g.fillStyle = '#f3efe4'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.48, 0, 7); g.fill(); escrever(g, numero, '#17181b', w * 0.6, w / 2, w * 0.71);
  }, -0.12, 0.56, k * 0.836, k > 0 ? 0 : PI));
  const rodas = ['pneu', 'aro'].map((nome) => { const m = new THREE.InstancedMesh(pecas[nome], COMUM[nome], 4); m.castShadow = nome === 'pneu'; m.frustumCulled = false; return m; });
  grupo.add(corpo, ...rodas);

  const o = new THREE.Object3D(), prender = (v, a, b) => Math.max(a, Math.min(b, v)); let giro = 0, inclina = 0, mergulha = 0, antes = 0;
  /** c: { x, z, ang, vx, vz, esterco, giro }. A carroceria inclina e mergulha só no desenho; a simulação é plana. */
  const pose = (c, dt) => {
    grupo.position.set(c.x, 0, c.z); grupo.rotation.y = -c.ang; giro = (giro + (c.vx * dt) / RODA) % (2 * PI);
    const acelera = dt > 0 ? (c.vx - antes) / dt : 0, k = 1 - Math.exp(-9 * dt); antes = c.vx;
    inclina += (prender(-c.vx * c.giro * 0.0045, -0.075, 0.075) - inclina) * k; mergulha += (prender(acelera * 0.0026, -0.04, 0.045) - mergulha) * k;
    corpo.rotation.set(inclina, 0, mergulha); corpo.position.y = Math.abs(inclina) * 0.2;
    [[1, -1], [1, 1], [-1, -1], [-1, 1]].forEach(([frente, lado], i) => {
      o.position.set(frente * EIXO, RODA, lado * BITOLA); o.rotation.set(0, frente > 0 ? -c.esterco : 0, -giro, 'YXZ'); o.updateMatrix(); for (const r of rodas) r.setMatrixAt(i, o.matrix);
    });
    for (const r of rodas) r.instanceMatrix.needsUpdate = true;
  };
  grupo.userData = { lanterna, pose };
  return grupo;
}

/** O fantasma é feito de luz: só a borda do carro, sem peso nenhum na tela. */
export function criarFantasma() {
  const pecas = pecasDe(false), luz = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { forca: { value: 1 } },
    vertexShader: /* glsl */`varying vec3 n, v; varying float y;
      void main() { y = position.y; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */`uniform float forca; varying vec3 n, v; varying float y;
      void main() {
        float borda = pow(1. - abs(dot(normalize(n), normalize(v))), 3.); gl_FragColor = vec4(vec3(1., .62, .26) * (.05 + 1.3 * borda) * (.75 + .25 * sin(y * 60.)) * forca, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const g = new THREE.Group(); g.add(...['tinta', 'vidro'].map((nome) => new THREE.Mesh(pecas[nome], luz))); g.userData.luz = luz; g.visible = false; return g;
}
