// Pista molhada: o reflexo planar só aparece onde há poça, mais forte em ângulo raso.
export const meta = { titulo: 'Planar reflections', legendaAntes: 'poça sem reflexo', legendaDepois: 'reflexo com máscara' };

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
      vec2 onda = (texture2D(ondas, vUv2 * vec2(5., 10.)).rg - .5) * .02;       // a água nunca é um espelho perfeito
      vec3 refl = texture2D(tDiffuse, vProj.xy / vProj.w + onda).rgb;
      float cosV = max(0., normalize(cameraPosition - vMundo).y);
      float fresnel = .02 + .98 * pow(1. - cosV, 5.);                            // água: 2% de frente, quase 100% de raspão
      gl_FragColor = vec4(refl, poca * clamp(fresnel * 1.6 + .12, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0xe8a27c);
  scene.add(new THREE.HemisphereLight(0xffcfae, 0x4c4550, 1.5));
  const sol = new THREE.DirectionalLight(0xffc48a, 2.4); sol.position.set(5, 5, 6); scene.add(sol);
  const mascara = util.textura(256, (u, v) => 1 - Math.min(1, Math.max(0, (util.fbm(u, v, 4, 5, 11) - 0.5) / 0.05)));
  const cor = util.textura(256, (u, v) => { const g = 0.24 + 0.1 * util.fbm(u, v, 8); return [g, g, g]; }, { cor: true }); cor.repeat.set(4, 8);
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(12, 24), new THREE.MeshStandardMaterial({ map: cor, roughness: 0.9 }));
  pista.rotation.x = -Math.PI / 2; pista.position.z = -6; scene.add(pista);
  scene.add(util.floresta(60, rng, { largura: 7, espalha: 14, cor: 0x3a3a34 }));
  const a = util.carro(0x1f55d0); a.position.set(0, 0, 0.8); const b = util.carro(0xe0b020); b.position.set(-2, 0, -7); scene.add(a, b);
  camera.position.set(0.6, 1.7, 7.2); camera.lookAt(0, 0.6, -2);
  return { mascara };
}

export async function apply({ THREE, scene, width, height, addon, util }, { mascara }) {
  const { Reflector } = await addon('objects/Reflector.js');
  const poca = new Reflector(new THREE.PlaneGeometry(12, 24), { textureWidth: width, textureHeight: height, clipBias: 0.003, shader: SHADER_POCA });
  poca.material.transparent = true;
  poca.material.uniforms.mascara.value = mascara;
  poca.material.uniforms.ondas.value = util.textura(128, (u, v) => [util.ruido(u, v, 8, 3), util.ruido(u, v, 8, 4), 0]);
  poca.rotation.x = -Math.PI / 2; poca.position.set(0, 0.012, -6);
  scene.add(poca);
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'o cenário aparece refletido', ok: dif.fracMudou > 0.1 && dif.fracMudou < 0.6, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels, só nas poças` },
    { nome: 'custo: a cena é desenhada duas vezes', ok: depois.chamadas >= antes.chamadas * 1.8, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
