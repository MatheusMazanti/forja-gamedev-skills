// Dia nublado: quase só luz ambiente, a condição em que a falta de oclusão mais aparece.
export const meta = { titulo: 'Ambient occlusion', legendaAntes: 'sem oclusão', legendaDepois: 'SSAO' };

// Para cada pixel, sorteia 16 pontos no hemisfério da normal e conta quantos estão atrás de algo.
const AO = /* glsl */`
varying vec2 vUv; uniform sampler2D prof; uniform mat4 proj, projInv; uniform vec2 px; uniform float raio;
vec3 vista(vec2 uv){ vec4 c = projInv * vec4(vec3(uv, texture2D(prof, uv).r) * 2. - 1., 1.); return c.xyz / c.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  if (texture2D(prof, vUv).r >= 1.) { gl_FragColor = vec4(1.); return; }
  vec3 p = vista(vUv);
  // Usa o vizinho mais próximo em cada eixo: evita normal errada na silhueta.
  vec3 l = p - vista(vUv - vec2(px.x, 0.)), r = vista(vUv + vec2(px.x, 0.)) - p, b = p - vista(vUv - vec2(0., px.y)), t = vista(vUv + vec2(0., px.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  vec3 u = normalize(abs(n.y) < .99 ? cross(n, vec3(0, 1, 0)) : vec3(1, 0, 0)), v = cross(n, u);
  float giro = ign(gl_FragCoord.xy) * 6.2831853, oc = 0.;
  for (int i = 0; i < 16; i++) {
    float k = (float(i) + .5) / 16., a = float(i) * 2.399963 + giro;    // giro por pixel: troca faixas por grão
    vec3 d = vec3(cos(a) * sqrt(k), sin(a) * sqrt(k), sqrt(1. - k));    // direção no hemisfério da normal
    vec3 q = p + n * .02 + (u * d.x + v * d.y + n * d.z) * raio * mix(.1, 1., k * k);
    vec4 c = proj * vec4(q, 1.);
    float cena = vista(c.xy / c.w * .5 + .5).z;                         // superfície visível naquele pixel
    float perto = 1. - smoothstep(raio, 2. * raio, abs(p.z - cena));    // o que está longe deste ponto não o cerca
    oc += step(q.z + .02, cena) * perto;                                // a amostra está atrás da superfície?
  }
  gl_FragColor = vec4(vec3(1. - oc / 16.), 1.);
}`;
const JUNTAR = /* glsl */`
varying vec2 vUv; uniform sampler2D cor, ao; uniform vec2 px; uniform float forca;
void main(){
  float s = 0.; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) s += texture2D(ao, vUv + (vec2(x, y) + .5) * px).r; // 4x4 apaga o padrão do sorteio
  gl_FragColor = vec4(texture2D(cor, vUv).rgb * pow(s / 16., forca), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0xcfd8df);
  scene.add(new THREE.HemisphereLight(0xf2f6ff, 0xa9a29a, 2.6));
  const luz = new THREE.DirectionalLight(0xffffff, 0.4); luz.position.set(2, 6, 4); scene.add(luz);
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat(0xb9b4ac)); chao.rotation.x = -Math.PI / 2;
  const muro = new THREE.Mesh(new THREE.BoxGeometry(16, 4, 0.5), mat(0xc4b7a6)); muro.position.set(0, 2, -3);
  scene.add(chao, muro);
  const c = util.carro(0xd8641e); c.position.set(-1.5, 0, 0); c.rotation.y = 1.2; scene.add(c);
  for (let i = 0; i < 14; i++) {
    const t = 0.55 + rng() * 0.35, k = new THREE.Mesh(new THREE.BoxGeometry(t, t, t), mat([0x9c7b52, 0x8b6b45, 0xad8c60][i % 3]));
    k.position.set(1.4 + (i % 4) * 0.95, t / 2 + Math.floor(i / 8) * 0.8, -2.1 + (Math.floor(i / 4) % 2) * 0.95); k.rotation.y = rng() * 0.4; scene.add(k);
  }
  camera.position.set(0.6, 2.2, 4.9); camera.lookAt(0.6, 0.8, -1.5);
}

export function apply(ctx) {
  const { THREE, scene, camera, renderer, width: w, height: h, util } = ctx;
  const cena = util.alvo(w, h, { profundidade: true }), oclusao = util.alvo(w, h, { samples: 0 });
  const px = new THREE.Vector2(1 / w, 1 / h);
  const calcular = util.passe(renderer, AO, { prof: { value: cena.depthTexture }, proj: { value: camera.projectionMatrix }, projInv: { value: camera.projectionMatrixInverse }, px: { value: px }, raio: { value: 0.8 } });
  const juntar = util.passe(renderer, JUNTAR, { cor: { value: cena.texture }, ao: { value: oclusao.texture }, px: { value: px }, forca: { value: 1.6 } });
  ctx.render = () => {
    renderer.setRenderTarget(cena); renderer.render(scene, camera);
    calcular.desenhar(oclusao);
    juntar.desenhar();
  };
}

// Parede logo acima do teto do carro, que está mais de 2 m à frente dela: ali não há canto nenhum.
const claridade = (px, w, x0, x1, y0, y1) => { let s = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) s += px[(y * w + x) * 4 + k]; return s; };
export function check({ antes, depois, dif, pxAntes, pxDepois, width: w, height: h }) {
  const parede = [w, (w * 0.28) | 0, (w * 0.34) | 0, (h * 0.37) | 0, (h * 0.405) | 0], halo = 1 - claridade(pxDepois, ...parede) / claridade(pxAntes, ...parede);
  return [
    { nome: 'os cantos escureceram', ok: depois.luzMedia < antes.luzMedia - 0.01 && dif.fracMudou > 0.15, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'sem halo escuro na parede atrás do carro', ok: Math.abs(halo) < 0.02, detalhe: `parede ${(halo * 100).toFixed(1)}% mais escura junto à silhueta` },
    { nome: 'o resto da imagem ficou parecido', ok: dif.media < 0.12, detalhe: `diferença média ${(dif.media * 100).toFixed(1)}%` },
    { nome: 'a cena é desenhada uma vez, mais 2 passes de tela', ok: depois.chamadas === antes.chamadas + 2, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
