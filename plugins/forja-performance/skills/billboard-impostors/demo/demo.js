// Floresta distante: cada árvore real tem milhares de triângulos. O impostor é um retângulo com a foto dela, em 8 ângulos.
export const meta = { titulo: 'Billboard impostors', legendaAntes: 'árvores 3D', legendaDepois: 'impostors a mais de 30 m' };
const ANG = 8, PX = 128;

/** Fotografa o objeto em ANG ângulos e devolve um atlas de cor com alfa. luzes: cópias das luzes da fase. */
export function capturarAtlas(THREE, renderer, objeto, raio, altura, luzes = []) {
  const alvo = new THREE.WebGLRenderTarget(PX * ANG, PX, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-raio, raio, altura, 0, 0.1, raio * 4);
  cena.add(objeto.clone(), ...luzes);
  const cor = renderer.getClearColor(new THREE.Color()), alfa = renderer.getClearAlpha(), { autoClear, toneMapping } = renderer;
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0); // com alfa 0, o fundo é preto qualquer que seja a cor: quem limpa a borda é a divisão no shader
  renderer.setRenderTarget(alvo); renderer.clear();
  for (let i = 0; i < ANG; i++) {
    const a = (i / ANG) * Math.PI * 2;
    cam.position.set(Math.sin(a) * raio * 2, 0, Math.cos(a) * raio * 2); cam.lookAt(0, 0, 0);
    alvo.viewport.set(i * PX, 0, PX, PX); alvo.scissor.set(i * PX, 0, PX, PX); alvo.scissorTest = true;
    renderer.setRenderTarget(alvo); renderer.render(cena, cam);
  }
  renderer.setRenderTarget(null); renderer.setClearColor(cor, alfa); Object.assign(renderer, { autoClear, toneMapping });
  return alvo.texture;
}

/** Um lote de retângulos. arvores: objetos com posição, escala uniforme e giro em Y. */
export function criarImpostores(THREE, atlas, arvores, raio, altura) {
  const base = new THREE.PlaneGeometry(raio * 2, altura); base.translate(0, altura / 2, 0);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  geo.setAttribute('pos', new THREE.InstancedBufferAttribute(new Float32Array(arvores.flatMap((a) => [...a.position.toArray(), a.scale.x])), 4));
  geo.setAttribute('giro', new THREE.InstancedBufferAttribute(new Float32Array(arvores.map((a) => a.rotation.y)), 1));
  geo.instanceCount = arvores.length;
  const material = new THREE.ShaderMaterial({ defines: { ANG: `${ANG}.` }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { atlas: { value: null } }]), fog: true,
    vertexShader: /* glsl */`
      attribute vec4 pos; attribute float giro; varying vec2 vUv; // pos.w é a escala
      #include <fog_pars_vertex>
      void main(){
        vec2 paraCam = cameraPosition.xz - pos.xz; float a = atan(paraCam.x, paraCam.y);
        vec3 lado = vec3(cos(a), 0., -sin(a)); // gira só no eixo vertical
        vec3 p = pos.xyz + (lado * position.x + vec3(0., position.y, 0.)) * pos.w;
        float quadro = mod(floor((a - giro) / 6.2831853 * ANG + .5), ANG); // foto mais próxima do ângulo de visão
        vUv = vec2((quadro + uv.x) / ANG, uv.y);
        vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D atlas; varying vec2 vUv;
      #include <fog_pars_fragment>
      void main(){
        vec4 c = texture2D(atlas, vUv);
        if (c.a < .5) discard; // recorte: não precisa ordenar
        gl_FragColor = vec4(c.rgb / c.a, 1.); // na borda, a cor vem misturada com o fundo preto na proporção do alfa; dividir desfaz
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  material.uniforms.atlas.value = atlas; // fora do merge, que copiaria a textura
  const malha = new THREE.Mesh(geo, material); malha.frustumCulled = false; // o limite do retângulo não cobre as instâncias
  return malha;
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
  const RAIO = 1.9, ALTURA = 4.8, luzes = scene.children.filter((o) => o.isLight).map((l) => l.clone());
  const atlas = capturarAtlas(THREE, renderer, modelo, RAIO, ALTURA, luzes);
  scene.add(criarImpostores(THREE, atlas, longe, RAIO, ALTURA));
  scene.remove(...longe);
}

/** Impostor de uma bola lisa. Sobre um fundo da mesma cor, a imagem precisa ser uma cor só; sobre um fundo branco, a bola precisa aparecer. */
export function measure({ THREE, renderer }) {
  const verde = new THREE.Color(0x6f9a4a), bola = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: verde })); bola.position.y = 1;
  const cena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100); cam.position.set(0, 1, 14); cam.lookAt(0, 1, 0);
  cena.add(criarImpostores(THREE, capturarAtlas(THREE, renderer, bola, 1.2, 2.4), [new THREE.Object3D()], 1.2, 2.4));
  const n = 128, alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4);
  const foto = (fundo) => { cena.background = new THREE.Color(fundo); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); renderer.setRenderTarget(null); };
  foto(verde); const claro = px[1]; let escuro = 0; for (let i = 0; i < px.length; i += 4) escuro = Math.max(escuro, claro - px[i + 1]);
  foto(0xffffff); let bola2d = 0; for (let i = 0; i < px.length; i += 4) bola2d += Math.abs(px[i + 1] - claro) < 3 ? 1 : 0;
  alvo.dispose();
  return { contorno: escuro / claro, pixelsDaBola: bola2d };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'corta mais de 80% dos triângulos', ok: depois.triangulos < antes.triangulos * 0.2, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'corta as chamadas', ok: depois.chamadas < antes.chamadas * 0.3, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a floresta continua parecida', ok: dif.media < 0.01, detalhe: `diferença média ${(dif.media * 100).toFixed(1)}%` },
    { nome: 'a borda do recorte não escurece', ok: depois.contorno < 0.02 && depois.pixelsDaBola > 800, detalhe: `pixel mais escuro da borda: ${(depois.contorno * 100).toFixed(1)}% abaixo da cor do objeto, em uma bola de ${depois.pixelsDaBola} pixels` },
  ];
}
