// As cinco peças que a escada usa. Ficam aqui para a demo abrir com um plugin só; cada skill citada traz a versão explicada e o teste próprio.

// procedural-noise: variação de cor em coordenadas de mundo, dentro do MeshStandardMaterial.
const GLSL_RUIDO = /* glsl */`
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 r = mat2(.8,.6,-.6,.8);
  for (int i = 0; i < 5; i++) { s += a * ruido(p); p = r * p * 2.03 + 17.; a *= .5; } return s; }
`;
export function comRuido(material, corpoGLSL) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} ruído: ${corpoGLSL}`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${GLSL_RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${corpoGLSL}`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais diferentes dividem o mesmo shader
  material.needsUpdate = true;
}

// high-poly-hero: só o carro do jogador ganha chanfro e silhueta. O verniz entra depois, no degrau do reflexo.
export async function carroHeroi({ THREE, addon }, cor) {
  const { RoundedBoxGeometry } = await addon('geometries/RoundedBoxGeometry.js');
  const g = new THREE.Group();
  const M = (c, r, m = 0, e = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...e });
  const tinta = M(cor, 0.45, 0.4), vidro = M(0x0c1016, 0.08), borracha = M(0x101010, 0.95), metal = M(0xb9bec4, 0.25, 1), preto = M(0x15171a, 0.6), luz = M(0x550000, 0.3, 0, { emissive: 0xff1a10, emissiveIntensity: 1.6 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // Perfil lateral: é a silhueta que o jogador reconhece, então recebe curvas de verdade.
  const s = new THREE.Shape(); s.moveTo(-2, 0.42); s.bezierCurveTo(-2.12, 0.72, -2, 0.86, -1.6, 0.9); s.lineTo(-0.7, 0.98); s.lineTo(1.7, 0.98); s.bezierCurveTo(2.02, 0.96, 2.06, 0.8, 2, 0.42);
  for (const cx of [1.25, -1.25]) { s.lineTo(cx + 0.46, 0.42); s.absarc(cx, 0.4, 0.46, 0, Math.PI, false); } s.lineTo(-2, 0.42);
  const corpo = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 4, curveSegments: 20 }); corpo.translate(0, 0, -0.81); add(corpo, tinta, 0, 0, 0, 0, -Math.PI / 2);
  const c = new THREE.Shape(); c.moveTo(-0.85, 0.98); c.lineTo(-0.3, 1.42); c.lineTo(0.75, 1.42); c.lineTo(1.25, 0.98); c.lineTo(-0.85, 0.98);
  const cab = (d, b) => { const x = new THREE.ExtrudeGeometry(c, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.6, bevelSegments: 4 }); x.translate(0, 0, -d / 2); return x; };
  add(cab(1.26, 0.08), vidro, 0, 0, 0, 0, -Math.PI / 2); add(new RoundedBoxGeometry(1.36, 0.07, 1.16, 4, 0.03), tinta, 0, 1.47, 0.22);
  for (const x of [-0.58, 0.58]) { add(new RoundedBoxGeometry(0.46, 0.13, 0.06, 3, 0.025), luz, x, 0.79, 2.06); add(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 20), metal, x * 0.8, 0.4, 2.08, Math.PI / 2); add(new RoundedBoxGeometry(0.2, 0.13, 0.12, 3, 0.04), tinta, x * 1.72, 1.08, -0.45); }
  add(new RoundedBoxGeometry(1.7, 0.2, 0.14, 4, 0.05), preto, 0, 0.45, 2.02); add(new RoundedBoxGeometry(1.5, 0.05, 0.3, 3, 0.02), preto, 0, 1.18, 1.82); for (const x of [-0.55, 0.55]) add(new THREE.BoxGeometry(0.04, 0.2, 0.12), preto, x, 1.07, 1.82);
  add(new RoundedBoxGeometry(0.42, 0.13, 0.03, 2, 0.01), M(0xf2f2ee, 0.6), 0, 0.64, 2.1);
  for (const x of [-0.8, 0.8]) for (const z of [-1.25, 1.25]) { add(new THREE.TorusGeometry(0.28, 0.115, 14, 40), borracha, x, 0.4, z, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 32), preto, x, 0.4, z, 0, 0, Math.PI / 2); for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.03, 0.4, 0.05), metal, x + Math.sign(x) * 0.055, 0.4, z, (k * Math.PI) / 5); }
  g.userData.tinta = tinta;
  return g;
}

// hdri-sky: direção do ponto mais brilhante do céu, para o sol da cena sair do mesmo lugar.
export function direcaoDoSol(THREE, textura) {
  const { data, width: w, height: h } = textura.image; // precisa ser FloatType
  const luz = (n) => 0.2126 * data[n * 4] + 0.7152 * data[n * 4 + 1] + 0.0722 * data[n * 4 + 2];
  let claro = 0;
  for (let n = 1; n < w * h; n++) if (luz(n) > luz(claro)) claro = n;
  const minimo = luz(claro) / 2, fila = [claro], visto = new Uint8Array(w * h), soma = new THREE.Vector3(), p = new THREE.Vector3();
  while (fila.length) { // anda de vizinho em vizinho: nuvem, janela ou brilho na água, longe do sol, ficam de fora
    const n = fila.pop(), x = n % w, v = (Math.floor(n / w) + 0.5) / h;
    if (visto[n] || !(luz(n) > minimo)) continue;
    visto[n] = 1; fila.push(n - w, n + w, n - x + (x + 1) % w, n - x + (x + w - 1) % w); // a imagem emenda nos lados
    const fi = ((x + 0.5) / w) * 2 * Math.PI - Math.PI, lat = ((textura.flipY ? 1 - v : v) - 0.5) * Math.PI; // .hdr carregado vem com flipY
    soma.addScaledVector(p.set(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi)), Math.cos(lat));
  }
  return soma.normalize();
}

// planar-reflections: o reflexo só aparece onde a máscara diz que há poça, mais forte de raspão.
export const SHADER_POCA = {
  name: 'PocaRefletora',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, mascara: { value: null }, ondas: { value: null } },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; varying vec4 vProj; varying vec2 vUv2; varying vec3 vMundo;
    void main(){ vProj = textureMatrix * vec4(position, 1.); vUv2 = uv; vMundo = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, mascara, ondas; varying vec4 vProj; varying vec2 vUv2; varying vec3 vMundo;
    void main(){
      float poca = texture2D(mascara, vUv2 * vec2(2., 4.)).r;
      vec2 onda = (texture2D(ondas, vUv2 * vec2(5., 10.)).rg - .5) * .02;
      vec3 refl = texture2D(tDiffuse, vProj.xy / vProj.w + onda).rgb;
      float cosV = max(0., normalize(cameraPosition - vMundo).y);
      float fresnel = .02 + .98 * pow(1. - cosV, 5.); // água: 2% de frente, quase 100% de raspão
      gl_FragColor = vec4(refl, poca * clamp(fresnel * 1.6 + .12, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// color-grading: sombra fria, luz quente, preto levemente erguido.
const mistura = (a, b, t) => a + (b - a) * t, limite = (x) => Math.min(1, Math.max(0, x));
export function grade(r, g, b) {
  const curva = (x) => mistura(x, x * x * (3 - 2 * x), 0.35);
  let c = [r, g, b].map(curva);
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sombra = [0.80, 0.98, 1.22], luz = [1.14, 1.0, 0.80], pivo = 0.64;
  const claro = limite(0.5 + (l - pivo) / 0.6); // 0 = tom de sombra, 1 = tom de luz, com passagem gradual em torno do pivô
  c = c.map((x, i) => x * mistura(sombra[i], luz[i], claro));
  c = c.map((x) => mistura(l, x, 1.12));
  return c.map((x) => limite(0.02 + x * 0.98));
}
