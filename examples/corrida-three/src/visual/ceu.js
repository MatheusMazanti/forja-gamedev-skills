// Fim de tarde: o céu é pintado uma vez por um shader e vira fundo, luz ambiente e reflexo. A névoa usa a mesma cor do horizonte.
import * as THREE from 'three';

const azimute = 0.5, altura = 0.155; // o sol: 29° à direita da reta de largada, 9° acima do horizonte
const SOL = new THREE.Vector3(Math.cos(azimute) * Math.cos(altura), Math.sin(altura), Math.sin(azimute) * Math.cos(altura));
const COR_SOL = new THREE.Color(1, 0.56, 0.27);

const v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
/** Cor do ar na linha do horizonte: dourada para o lado do sol, malva para o outro. */
const HORIZONTE = /* glsl */`
vec3 horizonte(vec3 d) {
  float az = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(${v3(SOL)}.xz));
  return mix(vec3(.30, .20, .34), vec3(1.55, .66, .30), pow(az, 3.2));
}`;

/** Troca a névoa de todos os materiais do three.js: ela fica mais densa perto do chão, tem a cor do céu atrás de cada ponto e entra antes do tone mapping. */
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vVista;\n#endif', fog_vertex: '#ifdef USE_FOG\nvVista = mvPosition.xyz;\n#endif', fog_fragment: '',
  fog_pars_fragment: /* glsl */`
#ifdef USE_FOG
varying vec3 vVista; uniform vec3 fogColor; uniform float fogDensity;
${HORIZONTE}
vec3 comNevoa(vec3 cor) {
  vec3 d = (vec4(vVista, 0.) * viewMatrix).xyz; float longe = length(d); d /= longe;
  float olho = abs(cameraPosition.y), sobe = d.y * longe, baixo = max(0., min(olho, olho + sobe)), k = abs(sobe) / 13.;
  float ar = fogDensity * longe * (.16 + exp(-baixo / 13.) * (k > .001 ? (1. - exp(-k)) / k : 1.)); // integral da densidade no caminho do olhar
  return mix(cor, horizonte(d) * .78, 1. - exp(-ar));
}
#endif`,
  // O teto de 9: o sol no verniz passaria de mil, e o brilho cobriria a tela.
  opaque_fragment: THREE.ShaderChunk.opaque_fragment + '\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(9.));\n#ifdef USE_FOG\ngl_FragColor.rgb = comNevoa(gl_FragColor.rgb);\n#endif\n',
});

export const RUIDO = /* glsl */`
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 r = mat2(.8,.6,-.6,.8); for (int i = 0; i < 6; i++) { s += a * ruido(p); p = r * p * 2.03 + 17.; a *= .5; } return s; }`;

const CEU = /* glsl */`
varying vec2 vUv; ${RUIDO} ${HORIZONTE}
void main() {
  float giro = (vUv.x - .5) * 6.2831853, lat = (vUv.y - .5) * 3.14159265; // a convenção equiretangular do three.js: o meio da imagem é +X
  vec3 d = vec3(cos(lat) * cos(giro), sin(lat), cos(lat) * sin(giro)), sol = ${v3(SOL)};
  float h = max(d.y, 0.), perto = max(dot(d, sol), 0.), az = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(sol.xz));
  vec3 meio = mix(vec3(.20, .19, .42), vec3(.92, .46, .40), pow(az, 2.6)), alto = mix(vec3(.030, .055, .17), vec3(.10, .15, .36), az);
  vec3 c = mix(horizonte(d), meio, smoothstep(0., .20, h)); c = mix(c, alto, smoothstep(.10, .72, h));
  c += vec3(2.2, .95, .30) * pow(perto, 22.) * .42 + vec3(3.2, 1.7, .7) * pow(perto, 260.);
  vec2 p = d.xz / (h + .16); // nuvens em um teto plano: finas e esticadas perto do horizonte
  float n = fbm(p * vec2(1.1, 2.3) + 3. * vec2(fbm(p * .7), fbm(p * .7 + 9.))), massa = smoothstep(.50, .78, n) * smoothstep(.015, .16, h) * .9;
  vec3 nuvem = mix(vec3(.17, .13, .27), vec3(1.75, .62, .34), pow(az, 2.) * (.35 + .65 * smoothstep(.85, .5, n)));
  c = mix(c, nuvem, massa);
  c += vec3(26., 17., 9.) * smoothstep(.99935, .99965, perto) * (1. - .8 * massa);
  if (d.y < 0.) c = mix(horizonte(d) * .55, vec3(.035, .036, .045), smoothstep(0., -.22, d.y));
  gl_FragColor = vec4(c, 1.);
}`;

/** Pinta o céu e o liga à cena. Se o navegador perder a placa, chame de novo: o que foi assado nela se perde. */
export function pintarCeu(renderer, scene) {
  const alvo = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ fragmentShader: CEU,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false }));
  renderer.setRenderTarget(alvo); renderer.render(tela, new THREE.Camera()); renderer.setRenderTarget(null);
  alvo.texture.mapping = THREE.EquirectangularReflectionMapping; alvo.texture.wrapS = THREE.RepeatWrapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.background = alvo.texture; scene.environment = pmrem.fromEquirectangular(alvo.texture).texture; pmrem.dispose();
}
/** Céu, névoa e a luz do sol, que é devolvida com a sombra pronta para acompanhar o carro. */
export function criarCeu(renderer, scene) {
  pintarCeu(renderer, scene);
  scene.fog = new THREE.FogExp2(0xd08a60, 0.003);
  const sol = new THREE.DirectionalLight(COR_SOL, 4.4);
  sol.castShadow = true; scene.add(sol, sol.target);
  return sol;
}

const direita = new THREE.Vector3(0, 1, 0).cross(SOL).normalize(), cima = SOL.clone().cross(direita), alvo = new THREE.Vector3();
/** Enquadra a sombra em volta de um ponto, em passos inteiros de texel: sem isso, a borda treme (skill soft-shadows). */
export function acompanharSombra(sol, x, z) {
  const { camera, mapSize } = sol.shadow, texel = (camera.right - camera.left) / mapSize.width;
  const a = Math.round((direita.x * x + direita.z * z) / texel) * texel, b = Math.round((cima.x * x + cima.z * z) / texel) * texel, c = SOL.x * x + SOL.z * z;
  alvo.set(0, 0, 0).addScaledVector(direita, a).addScaledVector(cima, b).addScaledVector(SOL, c);
  sol.target.position.copy(alvo); sol.position.copy(alvo).addScaledVector(SOL, 130);
}
export function ajustarSombra(sol, mapa, lado) { // mapa em pixels, lado em metros cobertos
  Object.assign(sol.shadow.camera, { left: -lado / 2, right: lado / 2, top: lado / 2, bottom: -lado / 2, near: 1, far: 260 }); sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.mapSize.set(mapa, mapa); sol.shadow.radius = 2.5; sol.shadow.normalBias = 3.5 * lado / mapa; sol.shadow.map?.dispose(); sol.shadow.map = null;
}
