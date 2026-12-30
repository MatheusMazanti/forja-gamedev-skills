// Código próprio dentro dos materiais do three.js. É aqui que entram as receitas de shader das skills de materiais, e todas passam por enxertar().
import * as THREE from 'three';

// trecho: enxertar
/** Junta uma ou mais partes no material, sem perder luz, sombra e névoa.
 *  parte: { uniforms, vertice: { nome: glsl }, fragmento: { nome: glsl } }. nome é o pedaço do three.js depois do qual o código entra: common, color_fragment, roughnessmap_fragment... */
export function enxertar(material, ...partes) {
  const juntar = (shader, qual) => {
    for (const nome of new Set(partes.flatMap((p) => Object.keys(p[qual] ?? {})))) {
      if (!shader.includes(`#include <${nome}>`)) throw new Error(`${material.type} não tem o pedaço ${nome}`); // o replace falharia calado
      shader = shader.replace(`#include <${nome}>`, (pedaco) => [pedaco, ...partes.map((p) => p[qual]?.[nome] ?? '')].join('\n')); // na ordem das partes: a segunda usa o que a primeira declarou
    }
    return shader;
  };
  material.onBeforeCompile = (sh) => {
    for (const p of partes) Object.assign(sh.uniforms, p.uniforms);
    sh.vertexShader = juntar(sh.vertexShader, 'vertice'); sh.fragmentShader = juntar(sh.fragmentShader, 'fragmento');
  };
  material.customProgramCacheKey = () => JSON.stringify(partes.map((p) => [p.vertice, p.fragmento])); // sem isto, dois materiais diferentes dividiriam o mesmo shader
  return material;
}
// fim: enxertar

export const RUIDO = /* glsl */`
float sorte(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sorte(i), sorte(i + vec2(1, 0)), f.x), mix(sorte(i + vec2(0, 1)), sorte(i + vec2(1, 1)), f.x), f.y); }
float nuvem(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * ruido(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 17.; a *= .5; } return s; }`;

export const vento = { value: 0 }; // segundos. mundo.js avança, e todo material com BALANCO acompanha

/** O lugar do ponto no mundo, em metros: ruído por ele não pede UV e não estica. */
const LUGAR = { vertice: { common: 'varying vec3 vLugar;', project_vertex: 'vLugar = (modelMatrix * vec4(transformed, 1.)).xyz;' }, fragmento: { common: `varying vec3 vLugar; ${RUIDO}` } };
const RELVA = { fragmento: {
  color_fragment: 'float mancha = nuvem(vLugar.xz * .35), fio = nuvem(vLugar.xz * 6.); diffuseColor.rgb = mix(vec3(.035, .11, .03), vec3(.17, .25, .05), smoothstep(.3, .75, mancha)) * (.6 + .8 * fio);',
  roughnessmap_fragment: 'roughnessFactor *= mix(.75, 1., fio);' } };
const PEDREIRA = { fragmento: { color_fragment: 'float camada = nuvem(vec2(vLugar.x + vLugar.z, vLugar.y * 3.)); diffuseColor.rgb = mix(vec3(.09, .065, .06), vec3(.30, .20, .15), smoothstep(.25, .75, camada));' } };
/** Balança o que está longe do chão da própria peça: 1 cm na ponta do capim, 17 na do pinheiro. Mais que isso, e se nota que a sombra fica parada. Cada peça instanciada tem o seu tempo. */
const BALANCO = { uniforms: { vento }, vertice: { common: 'uniform float vento;', begin_vertex: 'float fase = 0., y2 = position.y * position.y;\n#ifdef USE_INSTANCING\nfase = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .5;\n#endif\ntransformed.x += sin(vento * 1.7 + fase) * .2 * y2 / (3.3 + y2);' } };

export const relva = () => enxertar(new THREE.MeshStandardMaterial(), LUGAR, RELVA);
export const rocha = () => enxertar(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), LUGAR, PEDREIRA);
export const folha = (cor) => enxertar(new THREE.MeshStandardMaterial({ color: cor, roughness: 1 }), BALANCO);
