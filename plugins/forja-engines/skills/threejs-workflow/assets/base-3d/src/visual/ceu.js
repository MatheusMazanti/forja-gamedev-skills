// Fim de tarde por código: o céu é pintado uma vez e vira fundo, luz ambiente e reflexo. A névoa usa a cor dele, e a sombra acompanha quem joga.
import * as THREE from 'three';
import { RUIDO } from './material.js';

export const SOL = new THREE.Vector3(-0.45, 0.34, -0.83).normalize(); // da cena para o sol: 20° acima do horizonte, no fundo e à esquerda. Muda céu, luz, névoa e sombra juntos
const COR_DO_SOL = new THREE.Color(1, 0.63, 0.36), v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
const HORIZONTE = /* glsl */`
vec3 horizonte(vec3 d) { float az = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(${v3(SOL)}.xz)); return mix(vec3(.36, .27, .46), vec3(1.45, .74, .42), pow(az, 3.)); }`;

// A névoa de todos os materiais, inclusive o ShaderMaterial com fog: true. No lugar original, ela entra depois da curva de luz: a qualidade leve, sem passes, e a alta sairiam com névoas diferentes.
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vVista;\n#endif', fog_vertex: '#ifdef USE_FOG\nvVista = mvPosition.xyz;\n#endif', fog_fragment: '',
  fog_pars_fragment: `#ifdef USE_FOG\nvarying vec3 vVista; uniform float fogDensity;\n${HORIZONTE}\n#endif`,
  tonemapping_fragment: `// nevoa\n#ifdef USE_FOG\ngl_FragColor.rgb = mix(horizonte((vec4(vVista, 0.) * viewMatrix).xyz), gl_FragColor.rgb, exp(-fogDensity * length(vVista)));\n#endif\n${THREE.ShaderChunk.tonemapping_fragment}`,
});

const CEU = /* glsl */`
varying vec2 vUv; ${RUIDO} ${HORIZONTE}
void main() {
  float giro = (vUv.x - .5) * 6.2831853, lat = (vUv.y - .5) * 3.1415927; // a convenção equiretangular do three.js: o meio da imagem é +X
  vec3 d = vec3(cos(lat) * cos(giro), sin(lat), cos(lat) * sin(giro)), sol = ${v3(SOL)}, c;
  float h = max(d.y, 0.), perto = max(dot(d, sol), 0.);
  c = mix(horizonte(d), vec3(.09, .14, .38), smoothstep(0., .55, h));
  c += vec3(1.9, .85, .32) * pow(perto, 18.) * .45;
  vec2 p = d.xz / (h + .18); // nuvens em um teto plano: finas e esticadas perto do horizonte
  float massa = smoothstep(.48, .74, nuvem(p * vec2(.9, 1.9))) * smoothstep(.02, .22, h) * .8;
  c = mix(c, mix(vec3(.30, .22, .38), vec3(1.7, .72, .42), pow(perto, 1.5)), massa);
  c += vec3(30., 20., 11.) * smoothstep(.9982, .9990, perto) * (1. - massa);
  if (d.y < 0.) c = mix(horizonte(d), vec3(.17, .13, .25), smoothstep(0., .45, -d.y));
  gl_FragColor = vec4(c, 1.);
}`;

export class Ceu {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.alvo = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }); // half float: em 8 bits, o sol não ilumina
    this.alvo.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ fragmentShader: CEU, depthTest: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' }));
    this.pintar();
    scene.background = scene.environment = this.alvo.texture; scene.environmentIntensity = 0.75;
    scene.fog = new THREE.FogExp2(0xffffff, 0.006);              // só a densidade vale, por metro: a cor sai de horizonte()
    this.sol = new THREE.DirectionalLight(COR_DO_SOL, 4.2);
    this.sol.castShadow = true; scene.add(this.sol, this.sol.target); // sem o alvo na cena, movê-lo não tem efeito
    this.direita = new THREE.Vector3(0, 1, 0).cross(SOL).normalize(); this.cima = SOL.clone().cross(this.direita); this.centro = new THREE.Vector3();
  }
  /** Só ao criar, e quando o navegador devolve o contexto WebGL: o que foi pintado some com ele. */
  pintar() { const { renderer: r } = this; r.setRenderTarget(this.alvo); r.render(this.tela, new THREE.Camera()); r.setRenderTarget(null); }
  /** mapa em pixels, lado em metros cobertos. */
  sombra(mapa, lado) {
    const { shadow } = this.sol;
    Object.assign(shadow.camera, { left: -lado / 2, right: lado / 2, top: lado / 2, bottom: -lado / 2, near: 1, far: 80 }); shadow.camera.updateProjectionMatrix();
    shadow.mapSize.set(mapa, mapa); shadow.radius = 3; shadow.normalBias = 4 * lado / mapa; // (raio + 1) × texel. O three.js refaz o mapa sozinho
  }
  /** Todo quadro: leva a sombra até o alvo em passos inteiros de texel, nos eixos da luz. Sem o arredondamento, a borda treme. */
  seguir({ x, z }) {
    const { sol, direita, cima, centro } = this, { camera, mapSize } = sol.shadow, texel = (camera.right - camera.left) / mapSize.width;
    const preso = (eixo) => Math.round((eixo.x * x + eixo.z * z) / texel) * texel;
    centro.set(0, 0, 0).addScaledVector(direita, preso(direita)).addScaledVector(cima, preso(cima)).addScaledVector(SOL, preso(SOL));
    sol.target.position.copy(centro); sol.position.copy(centro).addScaledVector(SOL, 40);
  }
}
