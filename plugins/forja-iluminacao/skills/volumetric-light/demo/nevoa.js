// Névoa barata: calculada dentro de cada material do three.js, sem passe de tela.

// trecho: nevoa
/** Troca a névoa de todos os materiais do three.js por uma que afina com a altura e tem a cor do céu atrás de cada ponto.
 *  Chame uma vez, antes do primeiro quadro. Quem liga e dá a densidade continua sendo scene.fog, e precisa ser FogExp2.
 *  altura e chao em metros; geral é a parte da densidade que não afina; cor e corSol em linear, as mesmas do céu; direcao aponta para o sol. */
export function nevoaPorAltura(THREE, { altura = 12, chao = 0, geral = 0.15, cor = [1.5, 0.75, 0.4], corSol = [1, 0.62, 0.32], direcao = [0.55, 0.16, -0.8] } = {}) {
  // Float32Array, e não Color: o three.js copia os uniforms para cada material, mas este tipo passa por referência. Mexer no valor devolvido muda todos.
  const f = (lista) => ({ value: new Float32Array(lista) }), sol = new THREE.Vector3(...direcao).normalize();
  const nevoa = { nevoaCor: f(cor), nevoaCorSol: f(corSol), nevoaSol: f(sol), nevoaForma: f([altura, chao, geral]) };
  for (const uniforms of [THREE.UniformsLib.fog, ...Object.values(THREE.ShaderLib).map((s) => s.uniforms)]) if (uniforms.fogColor) Object.assign(uniforms, nevoa);
  Object.assign(THREE.ShaderChunk, {
    fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vVista;\n#endif',
    fog_vertex: '#ifdef USE_FOG\nvVista = mvPosition.xyz;\n#endif',
    fog_pars_fragment: /* glsl */`#ifdef USE_FOG
varying vec3 vVista; uniform float fogDensity; uniform vec3 nevoaCor, nevoaCorSol, nevoaSol, nevoaForma;
vec3 comNevoa(vec3 cor) {
  vec3 raio = (vec4(vVista, 0.) * viewMatrix).xyz;                          // do olho ao ponto, em metros, nos eixos do mundo
  float longe = length(raio), piso = cameraPosition.y - nevoaForma.y;
  float a = max(0., piso) / nevoaForma.x, b = max(0., piso + raio.y) / nevoaForma.x;
  float media = abs(b - a) > .001 ? (exp(-a) - exp(-b)) / (b - a) : exp(-a); // densidade média entre as duas alturas
  media = mix(media, 1., min(1., (max(0., -piso) + max(0., -piso - raio.y)) / max(.001, abs(raio.y)))); // abaixo do chão, em um vale, ela é inteira
  float ar = fogDensity * longe * mix(media, 1., nevoaForma.z);
  vec3 ceu = nevoaCor + nevoaCorSol * .8 * pow(max(0., dot(raio / longe, nevoaSol)), 24.); // a conta do céu de hdri-sky, na linha do horizonte
  return mix(cor, ceu, 1. - exp(-ar));
}
#endif`,
    // Antes do tone mapping, enquanto a luz é linear, e no pedaço que o seu ShaderMaterial também inclui. O fog_fragment do three.js roda depois dele e do sRGB, e por isso sai esvaziado.
    tonemapping_fragment: [`// nevoa\n#ifdef USE_FOG\ngl_FragColor.rgb = comNevoa(gl_FragColor.rgb);\n#endif\n`, THREE.ShaderChunk.tonemapping_fragment.replace(/\/\/ nevoa[^]*?#endif\n/, '')].join(''), // o replace tira a de uma chamada anterior
    fog_fragment: '',
  });
  return nevoa;
}
// fim: nevoa
