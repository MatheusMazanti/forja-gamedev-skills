// Floresta distante: cada árvore real tem milhares de triângulos. O impostor é um retângulo com a foto dela, em 8 ângulos.
export const meta = { titulo: 'Billboard impostors', legendaAntes: 'árvores 3D', legendaDepois: 'impostors a mais de 30 m' };
const ANG = 8, PX = 128;

/** Fotografa o objeto em ANG ângulos e devolve um atlas com alfa: em cima a cor, sem luz; embaixo a normal, vista por cada câmera. */
export function capturarAtlas(THREE, renderer, objeto, raio, altura) {
  const alvo = new THREE.WebGLRenderTarget(PX * ANG, PX * 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-raio, raio, altura, 0, 0.1, raio * 4);
  cena.add(objeto.clone(), new THREE.AmbientLight(0xffffff, Math.PI)); // luz ambiente de intensidade PI devolve a cor pura do material
  const cor = renderer.getClearColor(new THREE.Color()), alfa = renderer.getClearAlpha(), { autoClear, toneMapping } = renderer, normais = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0); // com alfa 0, o fundo é preto qualquer que seja a cor: quem limpa a borda é a divisão no shader
  renderer.setRenderTarget(alvo); renderer.clear();
  for (let i = 0; i < ANG * 2; i++) {
    const a = (i / ANG) * Math.PI * 2, x = (i % ANG) * PX, y = i < ANG ? PX : 0;
    cam.position.set(Math.sin(a) * raio * 2, 0, Math.cos(a) * raio * 2); cam.lookAt(0, 0, 0);
    cena.overrideMaterial = i < ANG ? null : normais;
    alvo.viewport.set(x, y, PX, PX); alvo.scissor.set(x, y, PX, PX); alvo.scissorTest = true;
    renderer.setRenderTarget(alvo); renderer.render(cena, cam);
  }
  renderer.setRenderTarget(null); renderer.setClearColor(cor, alfa); Object.assign(renderer, { autoClear, toneMapping }); normais.dispose();
  return alvo.texture;
}

/** Um lote de retângulos. arvores: objetos com posição, escala uniforme e giro em Y. sol: DirectionalLight. ceu: HemisphereLight. */
export function criarImpostores(THREE, atlas, arvores, raio, altura, sol, ceu) {
  const base = new THREE.PlaneGeometry(raio * 2, altura); base.translate(0, altura / 2, 0);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  geo.setAttribute('pos', new THREE.InstancedBufferAttribute(new Float32Array(arvores.flatMap((a) => [...a.position.toArray(), a.scale.x])), 4));
  geo.setAttribute('giro', new THREE.InstancedBufferAttribute(new Float32Array(arvores.map((a) => a.rotation.y)), 1));
  geo.instanceCount = arvores.length;
  const cor = (c, luz) => ({ value: c.clone().multiplyScalar(luz.intensity) });
  const material = new THREE.ShaderMaterial({ defines: { ANG: `${ANG}.` }, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), atlas: { value: atlas },
    solCor: cor(sol.color, sol), solDir: { value: sol.position.clone().sub(sol.target.position).normalize() }, ceuCor: cor(ceu.color, ceu), chaoCor: cor(ceu.groundColor, ceu) },
    vertexShader: /* glsl */`
      attribute vec4 pos; attribute float giro; varying vec2 vUv; varying float vAngulo; // pos.w é a escala
      #include <fog_pars_vertex>
      void main(){
        // trecho: vertice
        vec2 paraCam = cameraPosition.xz - pos.xz; float a = atan(paraCam.x, paraCam.y);
        vec3 lado = vec3(cos(a), 0., -sin(a)); // gira só no eixo vertical
        vec3 p = pos.xyz + (lado * position.x + vec3(0., position.y, 0.)) * pos.w;
        float quadro = mod(floor((a - giro) / 6.2831853 * ANG + .5), ANG); // foto mais próxima do ângulo de visão
        vUv = vec2((quadro + uv.x) / ANG, .5 + .5 * uv.y); // a cor está na metade de cima do atlas
        vAngulo = giro + quadro / ANG * 6.2831853; // de que lado do mundo esta foto foi tirada
        // fim: vertice
        vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D atlas; uniform vec3 solCor, solDir, ceuCor, chaoCor; varying vec2 vUv; varying float vAngulo;
      #include <fog_pars_fragment>
      void main(){
        // trecho: fragmento
        vec4 c = texture2D(atlas, vUv), n = texture2D(atlas, vUv - vec2(0., .5));
        if (c.a < .5) discard; // recorte: não precisa ordenar
        vec3 v = normalize(n.rgb / n.a * 2. - 1.); // normal como a câmera da foto a viu
        vec3 normal = vec3(v.x * cos(vAngulo) + v.z * sin(vAngulo), v.y, v.z * cos(vAngulo) - v.x * sin(vAngulo)); // de volta ao mundo
        vec3 luz = mix(chaoCor, ceuCor, .5 + .5 * normal.y) + solCor * max(dot(normal, solDir), 0.);
        gl_FragColor = vec4(c.rgb / c.a * luz / 3.14159265, 1.); // na borda, a cor vem misturada com o fundo preto na proporção do alfa; dividir desfaz
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        // fim: fragmento
      }` });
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
  const RAIO = 1.9, ALTURA = 4.8, sol = scene.children.find((o) => o.isDirectionalLight), ceu = scene.children.find((o) => o.isHemisphereLight);
  const atlas = capturarAtlas(THREE, renderer, modelo, RAIO, ALTURA);
  scene.add(criarImpostores(THREE, atlas, longe, RAIO, ALTURA, sol, ceu));
  scene.remove(...longe);
}

/** Impostor de uma bola lisa. Sobre um fundo da mesma cor, a imagem precisa ser uma cor só; sobre um fundo branco, a bola precisa aparecer. */
function bordaDaBola(THREE, renderer) {
  const verde = new THREE.Color(0x6f9a4a), bola = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: verde })); bola.position.y = 1;
  const cena = new THREE.Scene(), semSol = new THREE.DirectionalLight(0xffffff, 0), igual = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI); // luz por igual: a bola fica com a cor do material
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100); cam.position.set(0, 1, 14); cam.lookAt(0, 1, 0);
  cena.add(criarImpostores(THREE, capturarAtlas(THREE, renderer, bola, 1.2, 2.4), [new THREE.Object3D()], 1.2, 2.4, semSol, igual));
  const n = 128, alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4);
  const foto = (fundo) => { cena.background = new THREE.Color(fundo); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); renderer.setRenderTarget(null); };
  foto(verde); const claro = px[1]; let escuro = 0; for (let i = 0; i < px.length; i += 4) escuro = Math.max(escuro, claro - px[i + 1]);
  foto(0xffffff); let bola2d = 0; for (let i = 0; i < px.length; i += 4) bola2d += Math.abs(px[i + 1] - claro) < 3 ? 1 : 0;
  alvo.dispose();
  return { contorno: escuro / claro, pixelsDaBola: bola2d };
}

/** Caixa com uma cor em cada lado, girada 240° e com o sol de lado, com névoa e tone mapping. Maior diferença de cor, de 0 a 255, entre o modelo e o impostor dele. */
function corDoModelo(THREE, renderer, width, height) {
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), [0xff5533, 0x33cc55, 0xffffff, 0x222222, 0x4466ff, 0xffdd33].map((color) => new THREE.MeshLambertMaterial({ color }))); caixa.position.y = 1;
  const modelo = new THREE.Group(), girado = new THREE.Group(), cena = new THREE.Scene(); modelo.add(caixa); girado.add(caixa.clone()); girado.rotation.y = (240 * Math.PI) / 180;
  const sol = new THREE.DirectionalLight(0xfff0d8, 3), ceu = new THREE.HemisphereLight(0xcfe4ff, 0x6a604f, 1); sol.position.set(4, 2, 1); cena.add(sol, ceu);
  cena.background = new THREE.Color(0xbcd2e4); cena.fog = new THREE.Fog(0xbcd2e4, 20, 100);
  const cam = new THREE.PerspectiveCamera(4, width / height, 0.1, 100), gl = renderer.getContext(), px = new Uint8Array(4), { toneMapping } = renderer; cam.position.set(0, 1, 40); cam.lookAt(0, 1, 0);
  const impostor = criarImpostores(THREE, capturarAtlas(THREE, renderer, modelo, 1.2, 2.4), [girado], 1.2, 2.4, sol, ceu);
  const cores = (o) => { cena.add(o); renderer.render(cena, cam); cena.remove(o); return [-40, 40].flatMap((dx) => { gl.readPixels(width / 2 + dx, height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [...px.subarray(0, 3)]; }); };
  renderer.toneMapping = THREE.ACESFilmicToneMapping; const real = cores(girado), foto = cores(impostor); renderer.toneMapping = toneMapping; // na tela, e não em um alvo: é onde a curva é aplicada
  return { corReal: real, corImpostor: foto, difDeCor: Math.max(...real.map((x, i) => Math.abs(x - foto[i]))), difDosLados: Math.max(...[0, 1, 2].map((i) => Math.abs(real[i] - real[i + 3]))) };
}

export function measure({ THREE, renderer, width, height }) {
  return { ...bordaDaBola(THREE, renderer), ...corDoModelo(THREE, renderer, width, height) };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'corta mais de 80% dos triângulos', ok: depois.triangulos < antes.triangulos * 0.2, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'corta as chamadas', ok: depois.chamadas < antes.chamadas * 0.3, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a floresta continua parecida', ok: dif.media < 0.01, detalhe: `diferença média ${(dif.media * 100).toFixed(1)}%` },
    { nome: 'girada, a cópia tem a cor e a luz do modelo', ok: depois.difDeCor <= 6 && depois.difDosLados > 60, detalhe: `lado esquerdo e direito: modelo ${depois.corReal.join(' ')}, impostor ${depois.corImpostor.join(' ')}` },
    { nome: 'a borda do recorte não escurece', ok: depois.contorno < 0.02 && depois.pixelsDaBola > 800, detalhe: `pixel mais escuro da borda: ${(depois.contorno * 100).toFixed(1)}% abaixo da cor do objeto, em uma bola de ${depois.pixelsDaBola} pixels` },
  ];
}
