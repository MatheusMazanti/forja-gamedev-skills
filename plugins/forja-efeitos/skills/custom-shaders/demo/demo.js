// Três shaders de jogo na mesma cena: dissolver, contorno por casca invertida e água com espuma na margem.
export const meta = { titulo: 'Custom shaders', legendaAntes: 'materiais padrão', legendaDepois: 'dissolver, contorno e água' };

const RUIDO = 'float h(vec3 p){ p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }';

/** Dissolve com borda em brasa, sem perder luz e sombra do material. quanto: 0 inteiro, 1 sumiu. */
export function dissolver(material, uniforms) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocal; uniform float quanto; uniform vec3 brasa;\n${RUIDO}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float d = n3(vLocal * 5.) * .7 + n3(vLocal * 13.) * .3 - quanto; if (d < 0.) discard;
        totalEmissiveRadiance += brasa * smoothstep(.07, 0., d);`);
  };
  material.customProgramCacheKey = () => 'dissolver'; material.needsUpdate = true;
}

/** Contorno: a mesma malha, inflada pela normal e vista por dentro. A espessura fica constante em pixels. */
export function contorno(THREE, malha, px, altura, cor = 0x10131a) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { cor: { value: new THREE.Color(cor) }, px: { value: px / altura } },
    vertexShader: 'uniform float px; void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.); vec2 n = normalize((projectionMatrix * vec4(normalMatrix * normal, 0.)).xy); c.xy += n * px * 2. * c.w; gl_Position = c; }',
    fragmentShader: 'uniform vec3 cor; void main(){ gl_FragColor = vec4(cor, 1.);\n#include <colorspace_fragment>\n}' });
  const casca = new THREE.Mesh(malha.geometry, m); malha.add(casca); return casca;
}

export function setup({ THREE, scene, camera, util }) {
  scene.background = new THREE.Color(0xb7d3e4); scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x7a6f60, 2)); const sol = new THREE.DirectionalLight(0xfff0d8, 2.6); sol.position.set(-4, 7, 5); scene.add(sol);
  const g = new THREE.PlaneGeometry(16, 12, 120, 90), p = g.attributes.position; // praia que desce para a água
  for (let i = 0; i < p.count; i++) p.setZ(i, -0.28 * p.getY(i) * -1 - 0.35 + 0.5 * (util.fbm(p.getX(i) / 16 + 0.5, p.getY(i) / 12 + 0.5, 5) - 0.5)); g.computeVertexNormals();
  const areia = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd9c08e, roughness: 1 })); areia.rotation.x = Math.PI / -2; areia.rotation.z = Math.PI; scene.add(areia);
  const agua = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.MeshStandardMaterial({ color: 0x2f86ad, transparent: true, opacity: 0.8 })); agua.rotation.x = -Math.PI / 2; agua.position.y = -0.25; scene.add(agua);
  const a = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.23, 160, 24), new THREE.MeshStandardMaterial({ color: 0x7c5cc4, roughness: 0.5 })); a.position.set(-1.7, 1.35, 0);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 32), new THREE.MeshStandardMaterial({ color: 0xe0683a, roughness: 0.7 })); b.position.set(1.7, 1.2, 0); scene.add(a, b);
  camera.position.set(0, 2.6, 6.2); camera.lookAt(0, 0.6, 0);
  return { a, b, agua, areia };
}

export function apply(ctx, { a, b, agua, areia }) {
  const { THREE, renderer, scene, camera, width: w, height: h, util } = ctx;
  dissolver(a.material, { quanto: { value: 0.42 }, brasa: { value: new THREE.Color(6, 2, 0.4) } }); a.material.side = THREE.DoubleSide;
  contorno(THREE, b, 3, h);
  const fundo = util.alvo(w, h, { profundidade: true, samples: 0 });
  agua.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { prof: { value: fundo.depthTexture }, tela: { value: new THREE.Vector2(w, h) }, near: { value: camera.near }, far: { value: camera.far }, t: { value: 0 } },
    vertexShader: 'varying vec3 vM; varying float vZ; void main(){ vec4 m = modelMatrix * vec4(position, 1.); vM = m.xyz; vec4 v = viewMatrix * m; vZ = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `#include <packing>
      uniform sampler2D prof; uniform vec2 tela; uniform float near, far, t; varying vec3 vM; varying float vZ; ${RUIDO}
      void main(){
        float fundo = -perspectiveDepthToViewZ(texture2D(prof, gl_FragCoord.xy / tela).r, near, far), agua = max(0., fundo - vZ);   // metros de água na linha de visão
        float onda = n3(vec3(vM.xz * 3., t * .6)), espuma = step(agua, .16 + .34 * onda) * step(.32, n3(vec3(vM.xz * 7., t)) + .25);
        vec3 c = mix(vec3(.36,.78,.76), vec3(.03,.22,.38), 1. - exp(-agua * 1.1)); c = mix(c + .10 * smoothstep(.62,.7,onda), vec3(1.), espuma);
        gl_FragColor = vec4(c, mix(clamp(.25 + agua * .7, 0., .94), 1., espuma));
        #include <colorspace_fragment>
      }` });
  ctx.render = () => { agua.visible = false; renderer.setRenderTarget(fundo); renderer.render(scene, camera); renderer.setRenderTarget(null); agua.visible = true; renderer.render(scene, camera); };
}

export function check({ dif, pxDepois }) {
  let brancos = 0, brasas = 0; for (let i = 0; i < pxDepois.length; i += 4) { if (pxDepois[i] > 245 && pxDepois[i + 1] > 245 && pxDepois[i + 2] > 245) brancos++; if (pxDepois[i] > 230 && pxDepois[i + 2] < 160 && pxDepois[i + 1] > 90 && pxDepois[i + 1] < 235) brasas++; }
  return [
    { nome: 'a imagem mudou', ok: dif.fracMudou > 0.15, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'há espuma na margem', ok: brancos > 300, detalhe: `${brancos} pixels brancos` },
    { nome: 'há brasa na borda dissolvida', ok: brasas > 100, detalhe: `${brasas} pixels` },
  ];
}
