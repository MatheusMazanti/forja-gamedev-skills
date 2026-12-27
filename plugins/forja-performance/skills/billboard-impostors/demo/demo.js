// Floresta distante: cada árvore real tem milhares de triângulos. O impostor é um retângulo com a foto dela, em 8 ângulos.
export const meta = { titulo: 'Billboard impostors', legendaAntes: 'árvores 3D', legendaDepois: 'impostors a mais de 30 m' };
const ANG = 8, PX = 128;

/** Fotografa o objeto em ANG ângulos e devolve um atlas de cor (sem luz) com alfa. */
export function capturarAtlas(THREE, renderer, objeto, raio, altura) {
  const alvo = new THREE.WebGLRenderTarget(PX * ANG, PX, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-raio, raio, altura, 0, 0.1, raio * 4), copia = objeto.clone(); cena.add(copia);
  const sol = new THREE.DirectionalLight(0xfff0d8, 2.2); sol.position.set(5, 8, 3); cena.add(sol, new THREE.HemisphereLight(0xeaf2ff, 0x6a604f, 2)); // a mesma luz da fase
  const antes = [renderer.autoClear, renderer.getClearAlpha(), renderer.toneMapping]; renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x2c3a22, 0); renderer.setRenderTarget(alvo); renderer.clear();
  for (let i = 0; i < ANG; i++) { const a = (i / ANG) * Math.PI * 2; cam.position.set(Math.sin(a) * raio * 2, 0, Math.cos(a) * raio * 2); cam.lookAt(0, 0, 0); alvo.viewport.set(i * PX, 0, PX, PX); alvo.scissor.set(i * PX, 0, PX, PX); alvo.scissorTest = true; renderer.setRenderTarget(alvo); renderer.render(cena, cam); }
  renderer.setRenderTarget(null); [renderer.autoClear, , renderer.toneMapping] = antes; renderer.setClearAlpha(antes[1]);
  return alvo.texture;
}

export function criarArvore(THREE, rng) {
  const g = new THREE.Group(), folha = new THREE.MeshStandardMaterial({ color: 0x4a6b32, roughness: 1, flatShading: true });
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 })); t.position.y = 1.1; g.add(t);
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 + rng() * 0.45, 3), folha); b.position.set((rng() - 0.5) * 1.5, 2.3 + rng() * 1.6, (rng() - 0.5) * 1.5); g.add(b); }
  return g;
}

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xbcd2e4); scene.fog = new THREE.Fog(0xbcd2e4, 40, 170);
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x6a604f, 2)); const sol = new THREE.DirectionalLight(0xfff0d8, 2.2); sol.position.set(5, 8, 3); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x8a9a5e, roughness: 1 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const modelo = criarArvore(THREE, rng), longe = [];
  for (let i = 0; i < 260; i++) { const z = -4 - Math.sqrt(rng()) * 115, x = (rng() - 0.5) * (16 + -z * 1.1), a = modelo.clone(); if (Math.abs(x) < 2.5 && z > -40) continue; a.position.set(x, 0, z); a.rotation.y = rng() * 6.28; const e = 0.8 + rng() * 0.6; a.scale.setScalar(e); scene.add(a); if (z < -24) longe.push(a); }
  camera.position.set(0, 2.2, 6); camera.lookAt(0, 2.2, -20);
  return { modelo, longe };
}

export function apply({ THREE, renderer, scene }, { modelo, longe }) {
  const RAIO = 1.9, ALT = 4.8, atlas = capturarAtlas(THREE, renderer, modelo, RAIO, ALT);
  const base = new THREE.PlaneGeometry(RAIO * 2, ALT); base.translate(0, ALT / 2, 0);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const d = new Float32Array(longe.length * 4), r = new Float32Array(longe.length); longe.forEach((a, i) => { d.set([a.position.x, a.position.y, a.position.z, a.scale.x], i * 4); r[i] = a.rotation.y; scene.remove(a); });
  geo.setAttribute('pos', new THREE.InstancedBufferAttribute(d, 4)); geo.setAttribute('giro', new THREE.InstancedBufferAttribute(r, 1)); geo.instanceCount = longe.length;
  const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { atlas: { value: null } }]), fog: true,
    vertexShader: /* glsl */`
      attribute vec4 pos; attribute float giro; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){
        vec2 paraCam = cameraPosition.xz - pos.xz; float a = atan(paraCam.x, paraCam.y);
        vec3 lado = vec3(cos(a), 0., -sin(a));                                       // gira só no eixo vertical
        vec3 p = pos.xyz + (lado * position.x + vec3(0., position.y, 0.)) * pos.w;
        float quadro = mod(floor((a - giro) / 6.2831853 * ${ANG}. + .5), ${ANG}.);    // foto mais próxima do ângulo de visão
        vUv = vec2((quadro + uv.x) / ${ANG}., uv.y);
        vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D atlas; varying vec2 vUv;
      #include <fog_pars_fragment>
      void main(){ vec4 c = texture2D(atlas, vUv); if (c.a < .5) discard; gl_FragColor = vec4(c.rgb / c.a, 1.);   // recorte: não precisa ordenar
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  mat.uniforms.atlas.value = atlas;
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; scene.add(m);
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'corta mais de 80% dos triângulos', ok: depois.triangulos < antes.triangulos * 0.2, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'corta as chamadas', ok: depois.chamadas < antes.chamadas * 0.3, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a floresta continua parecida', ok: dif.media < 0.03, detalhe: `diferença média ${(dif.media * 100).toFixed(1)}%` },
  ];
}
