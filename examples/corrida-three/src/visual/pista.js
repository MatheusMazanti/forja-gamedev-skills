// O que é pista: asfalto com faixas, remendos e poças, terra na beira, proteção de metal, lago e o espelho d'água dos dois.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { MEIA, MURO, PISTA, POCAS, agua, ponto } from '../sim/pista.js';
import { RUIDO } from './ceu.js';
import { enxertar } from './material.js';

const { total } = PISTA, f1 = (v) => v.toFixed(2), Vetores = (lista, n) => new THREE.Float32BufferAttribute(lista, n);
export const LAGO = { x: -92, z: 98, rx: 118, rz: 66 };

/** Tira que acompanha a pista. perfil: pontos [lado, altura]. Cada vértice leva lado e s para o shader. */
function tira(perfil, passo = 2) {
  const pos = [], pista = [], uv = [], idx = [], n = Math.ceil(total / passo), m = perfil.length;
  for (let i = 0; i <= n; i++) for (const [lado, y] of perfil) {
    const s = (i / n) * total, [x, z] = ponto(s, lado); pos.push(x, y, z); pista.push(lado, s); uv.push(x / 2.4, z / 2.4);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', Vetores(pos, 3)); g.setAttribute('pista', Vetores(pista, 2)); g.setAttribute('uv', Vetores(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** A água da simulação, assada: uma linha da textura por faixa da pista. O jogador vê exatamente onde a regra diz que está molhado. */
function mapaDaAgua(w = 2048, h = 32) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[(y * w + x) * 4] = 255 * agua(((x + 0.5) / w) * total, ((y + 0.5) / h - 0.5) * 2 * MEIA);
  const t = new THREE.DataTexture(px, w, h);
  return Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, needsUpdate: true });
}
const POCA = /* glsl */`
uniform sampler2D mapaAgua, ruidos; varying vec2 vPista; varying vec3 vMundo;
float poca(vec2 p) { // borda irregular e curta: poça não tem degradê
  float a = texture2D(mapaAgua, vec2(vPista.y / ${f1(total)}, vPista.x / ${f1(2 * MEIA)} + .5)).r * step(abs(vPista.x), ${f1(MEIA)});
  return smoothstep(.42, .56, a + (texture2D(ruidos, p / 9.).g - .5) * .55 * step(.02, a));
}`;

const ASFALTO = { // l: metros do meio da pista; s: metros desde a largada
  common: /* glsl */`uniform vec4 farol; uniform float ceuNaPoca; ${POCA} ${RUIDO}
    float molhado, umido, asfalto, grao; vec3 luzNoChao;
    float traco(float d, float meia) { float f = fwidth(d) + .004; return 1. - smoothstep(meia - f, meia + f, abs(d)); }`,
  color_fragment: /* glsl */`
    vec2 p = vMundo.xz; float l = vPista.x, s = vPista.y, al = abs(l);
    vec4 longe = texture2D(ruidos, p / 47.), meio = texture2D(ruidos, p / 11.), perto = texture2D(ruidos, p / 1.9); grao = perto.a - .5;
    asfalto = 1. - smoothstep(-.12, .12, al - ${f1(MEIA + 0.1)} + (meio.b - .5) * .5); molhado = poca(p); umido = smoothstep(.42, .62, longe.g * .6 + meio.r * .4);

    // Piche: manchas de 10 m, de 2 m e grão; trilha escura onde o pneu passa, remendo retangular e rachadura.
    float trilha = smoothstep(.75, .1, abs(al - 2.3)), racha = smoothstep(.030, .0, abs(meio.r - .5)) * step(.52, longe.b);
    float remendo = step(.80, hash12(vec2(floor(s / 7.), floor(l / 3.2)))) * step(.12, fract(l / 3.2)) * step(.05, fract(s / 7.));
    vec3 piche = vec3(.082, .080, .086) * (.5 + .75 * longe.r + .45 * meio.g + .55 * grao + .35 * (perto.b - .5));
    piche *= (1. - .28 * trilha) * (1. - .34 * remendo) * (1. - .55 * racha);

    // Faixas: branca na beira, dupla amarela no meio, com um lado tracejado, e o xadrez da largada. Todas gastas.
    float gasta = smoothstep(.28, .5, perto.b * .5 + meio.b * .6), tracejado = step(0., sin(s * .5236 + .6) + .35 + step(l, 0.) * 2.);
    vec3 tinta = mix(vec3(.62, .42, .05), vec3(.60, .58, .54), step(1., al));
    piche = mix(piche, tinta, min(1., traco(al - 6.05, .075) + traco(al - .13, .055) * tracejado) * gasta * .85);
    if (s < 2.6 && al < 6.) piche = mix(piche, vec3(.62 * mod(floor(l / .65) + floor(s / .65), 2.) + .02), .8 * gasta + .1);

    vec3 terra = mix(vec3(.17, .072, .038), vec3(.25, .12, .06), meio.g) * (.65 + .6 * perto.b);
    vec3 grama = mix(vec3(.040, .062, .020), vec3(.085, .10, .03), meio.r) * (.6 + .7 * perto.a);
    terra = mix(terra, grama, smoothstep(.0, 1.6, al - 7.6 + (meio.g - .5) * 2.6));
    diffuseColor.rgb = mix(terra, piche * mix(1., .72, umido), asfalto) * mix(1., .38, molhado); // molhado escurece

    // A luz dos postes e a dos faróis de quem joga: contas no chão, em vez de dezenas de luzes de verdade.
    float poste = mod(s, 48.) - 24., bordo = l - (mod(floor(s / 48.), 2.) * 2. - 1.) * 5.4;
    luzNoChao = vec3(1., .55, .22) * .9 * exp(-(poste * poste * .030 + bordo * bordo * .075));
    vec2 q = p - farol.xy, r = vec2(dot(q, farol.zw), abs(dot(q, vec2(-farol.w, farol.z))) - .5);
    luzNoChao += vec3(1., .82, .55) * 1.1 * smoothstep(1., 5., r.x) * exp(-r.x * .075 - r.y * r.y / (.35 + r.x * r.x * .035)) * step(0., r.x);`,
  roughnessmap_fragment: 'roughnessFactor = mix(mix(.96, mix(.84, .54, umido) + .12 * grao, asfalto), .045, molhado);',
  normal_fragment_maps: 'normal = normalize(mix(normal, nonPerturbedNormal, max(molhado, .55 * umido * asfalto))); // a água cobre a brita',
  // Sem o espelho, a poça mostra mais céu do que a água de verdade: ela é a regra do jogo, e precisa ser vista de longe até na qualidade leve.
  lights_physical_fragment: 'material.specularColor = material.specularColorBlended = mix(material.specularColor, vec3(ceuNaPoca), molhado);',
  emissivemap_fragment: 'totalEmissiveRadiance += diffuseColor.rgb * luzNoChao * 5.;',
};

export function criarPista(scene, { ruidos, relevo }) {
  const comuns = { mapaAgua: { value: mapaDaAgua() }, ruidos: { value: ruidos }, farol: { value: new THREE.Vector4() }, ceuNaPoca: { value: 0 } }, M = (opcoes) => new THREE.MeshStandardMaterial(opcoes);
  const asfalto = enxertar(M({ normalMap: relevo }), {
    uniforms: comuns, fragmento: ASFALTO, vertice: { common: 'attribute vec2 pista; varying vec2 vPista; varying vec3 vMundo;', begin_vertex: 'vPista = pista; vMundo = position;' },
  });
  const chao = new THREE.Mesh(tira([-10.5, -MURO, -MEIA, -2, 2, MEIA, MURO, 10.5].map((l) => [l, 0])), asfalto); chao.receiveShadow = true;

  // Proteção: chapa em W dos dois lados e um poste a cada 4 m.
  const metal = M({ color: 0x8f959c, metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide });
  for (const k of [-1, 1]) {
    const chapa = new THREE.Mesh(tira([[0, 0.44], [0.07, 0.5], [0, 0.56], [0, 0.6], [0.07, 0.68], [0, 0.76]].map(([d, y]) => [k * (MURO - d), y]), 2.5), metal);
    chapa.castShadow = chapa.receiveShadow = true; scene.add(chapa);
  }
  const quantos = 2 * Math.floor(total / 4), estaca = new THREE.BoxGeometry(0.1, 0.78, 0.14).translate(0, 0.39, 0), o = new THREE.Object3D();
  const estacas = new THREE.InstancedMesh(estaca, M({ color: 0x6b6f75, roughness: 0.7, metalness: 0.4 }), quantos);
  for (let i = 0; i < quantos; i++) {
    const [x, z, a] = ponto((i >> 1) * 4, (i % 2 ? 1 : -1) * (MURO + 0.1)); o.position.set(x, 0, z); o.rotation.y = -a; o.updateMatrix(); estacas.setMatrixAt(i, o.matrix);
  }

  // O lago sem espelho: é o que a qualidade leve mostra.
  const lago = new THREE.Mesh(new THREE.CircleGeometry(1, 48).scale(LAGO.rx, LAGO.rz, 1).rotateX(-Math.PI / 2), M({ color: 0x0a1216, roughness: 0.07 }));
  lago.position.set(LAGO.x, 0.004, LAGO.z); scene.add(chao, estacas, lago);
  return comuns;
}

const ESPELHO = {
  name: 'EspelhoDagua',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tempo: { value: 0 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; attribute vec2 pista; varying vec2 vPista; varying vec4 vProj; varying vec3 vMundo;
    #include <fog_pars_vertex>
    void main() {
      vPista = pista; vProj = textureMatrix * vec4(position, 1.); vMundo = (modelMatrix * vec4(position, 1.)).xyz;
      vec4 mvPosition = viewMatrix * vec4(vMundo, 1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float tempo; varying vec4 vProj;
    #include <common>
    #include <fog_pars_fragment>
    ${POCA}
    void main() {
      float lago = step(50., vPista.x), agua = lago > .5 ? 1. : poca(vMundo.xz); if (agua < .01) discard;
      vec2 onda = texture2D(ruidos, vMundo.xz / 3.1 + tempo * .02).rb + texture2D(ruidos, vMundo.zx / 2.3 - tempo * .017).gr - 1.;
      vec3 refl = texture2D(tDiffuse, vProj.xy / vProj.w + onda * mix(.010, .035, lago)).rgb;
      float cosV = max(0., normalize(cameraPosition - vMundo).y), fresnel = .02 + .98 * pow(1. - cosV, 5.); // água: 2% de frente, quase 100% de raspão
      gl_FragColor = vec4(comNevoa(refl * vec3(.96, .97, 1.)), agua * clamp(fresnel * 1.5 + .16, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
/** Espelho d'água (skill planar-reflections): a cena é desenhada de novo, de baixo para cima, e só aparece nas poças e no lago. */
export function criarEspelho(scene, comuns, largura, altura, borrao) {
  const pos = [], pista = [], idx = [], borda = (l) => Math.max(-MEIA, Math.min(MEIA, l));
  const vertice = (x, z, l, s) => { pos.push(x, -z, 0); pista.push(l, s); return pos.length / 3 - 1; }; // no plano do Reflector, a normal é +Z
  for (const [s0, l0, comprida, larga] of POCAS) for (let i = 0; i < 12; i++) { // uma tira por poça, com 40% de folga
    const [a, b, c, d] = [0, 1].flatMap((f) => [-1.4, 1.4].map((k) => { const s = s0 + ((i + f) / 6 - 1) * comprida * 1.4, l = borda(l0 + k * larga); return vertice(...ponto(s, l).slice(0, 2), l, s); }));
    idx.push(a, b, c, b, d, c);
  }
  const margem = (_, i) => { const a = (i / 48) * 2 * Math.PI; return vertice(LAGO.x + Math.cos(a) * LAGO.rx, LAGO.z + Math.sin(a) * LAGO.rz, 99, 0); }; // lado 99 quer dizer lago
  const meio = vertice(LAGO.x, LAGO.z, 99, 0), roda = Array.from({ length: 49 }, margem);
  for (let i = 0; i < 48; i++) idx.push(meio, roda[i + 1], roda[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', Vetores(pos, 3)); g.setAttribute('pista', Vetores(pista, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const espelho = new Reflector(g, { textureWidth: largura, textureHeight: altura, multisample: 0, shader: ESPELHO });
  Object.assign(espelho.material.uniforms, comuns); // os mesmos objetos da pista: mapa da água e ruído
  Object.assign(espelho.material, { transparent: true, depthWrite: false, fog: true });
  if (borrao) Object.assign(espelho.material, { blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); // marca no alfa onde há reflexo, para o borrão deixar nítido
  espelho.rotation.x = -Math.PI / 2; espelho.position.y = 0.012; scene.add(espelho);
  return espelho;
}
