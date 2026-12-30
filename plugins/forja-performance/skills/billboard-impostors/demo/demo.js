// Floresta distante: cada árvore real tem milhares de triângulos. O impostor é um retângulo com a foto dela, em 8 ângulos.
export const meta = { titulo: 'Billboard impostors', legendaAntes: 'árvores 3D', legendaDepois: 'impostors a mais de 30 m' };
const ANG = 8, PX = 128;

// trecho: normal
/** Cópia do material que grava a normal no lugar da cor. Parte dele mesmo, e não de um MeshNormalMaterial, para manter o recorte da folha e o que o onBeforeCompile dele faz com a normal. */
function gravarNormal(THREE, material) {
  if (material.isMeshBasicMaterial) return new THREE.MeshNormalMaterial({ side: material.side }); // este não calcula normal
  const m = material.clone();
  m.onBeforeCompile = (sh, renderer) => { material.onBeforeCompile(sh, renderer); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(normalize(normal) * .5 + .5, 1.);'); };
  m.customProgramCacheKey = () => `normal ${material.customProgramCacheKey()}`;
  return m;
}
// fim: normal

/** Fotografa o objeto em ANG ângulos e devolve um atlas com alfa: em cima a cor, sem luz; embaixo a normal, vista por cada câmera. */
export function capturarAtlas(THREE, renderer, objeto, raio, altura) {
  const alvo = new THREE.WebGLRenderTarget(PX * ANG, PX * 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-raio, raio, altura, 0, 0.1, raio * 4), copia = objeto.clone(), malhas = [];
  copia.traverse((o) => { if (o.material) malhas.push([o, Array.isArray(o.material) ? o.material.map((m) => gravarNormal(THREE, m)) : gravarNormal(THREE, o.material)]); });
  cena.add(copia, new THREE.AmbientLight(0xffffff, Math.PI)); // luz ambiente de intensidade PI devolve a cor pura do material
  const cor = renderer.getClearColor(new THREE.Color()), alfa = renderer.getClearAlpha(), { autoClear, toneMapping } = renderer;
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0); // com alfa 0, o fundo é preto qualquer que seja a cor: quem limpa a borda é a divisão no shader
  renderer.setRenderTarget(alvo); renderer.clear();
  for (let i = 0; i < ANG * 2; i++) {
    const a = (i / ANG) * Math.PI * 2, x = (i % ANG) * PX, y = i < ANG ? PX : 0;
    cam.position.set(Math.sin(a) * raio * 2, 0, Math.cos(a) * raio * 2); cam.lookAt(0, 0, 0);
    if (i === ANG) for (const [o, normais] of malhas) o.material = normais; // da nona foto em diante, a normal
    alvo.viewport.set(x, y, PX, PX); alvo.scissor.set(x, y, PX, PX); alvo.scissorTest = true;
    renderer.setRenderTarget(alvo); renderer.render(cena, cam);
  }
  renderer.setRenderTarget(null); renderer.setClearColor(cor, alfa); Object.assign(renderer, { autoClear, toneMapping }); for (const [, normais] of malhas) for (const m of [normais].flat()) m.dispose();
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

/** Caixa com uma cor em cada lado e com o sol de lado, com névoa e tone mapping, em 8 giros. Maior diferença de cor, de 0 a 255, entre o modelo e o impostor dele. */
function corDoModelo(THREE, renderer, width, height) {
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), [0xff5533, 0x33cc55, 0xffffff, 0x222222, 0x4466ff, 0xffdd33].map((color) => new THREE.MeshLambertMaterial({ color }))); caixa.position.y = 1;
  const modelo = new THREE.Group(), girado = new THREE.Group(), cena = new THREE.Scene(); modelo.add(caixa); girado.add(caixa.clone());
  const sol = new THREE.DirectionalLight(0xfff0d8, 3), ceu = new THREE.HemisphereLight(0xcfe4ff, 0x6a604f, 1); sol.position.set(4, 2, 1); cena.add(sol, ceu);
  cena.background = new THREE.Color(0xbcd2e4); cena.fog = new THREE.Fog(0xbcd2e4, 20, 100);
  const cam = new THREE.PerspectiveCamera(4, width / height, 0.1, 100), gl = renderer.getContext(), px = new Uint8Array(4), { toneMapping } = renderer; cam.position.set(0, 1, 40); cam.lookAt(0, 1, 0);
  const atlas = capturarAtlas(THREE, renderer, modelo, 1.2, 2.4), r = { difDeCor: 0, difDosLados: 0 };
  const cores = (o) => { cena.add(o); renderer.render(cena, cam); cena.remove(o); return [-40, 40].flatMap((dx) => { gl.readPixels(width / 2 + dx, height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [...px.subarray(0, 3)]; }); };
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // na tela, e não em um alvo: é onde a curva é aplicada
  for (const graus of [30, 60, 120, 150, 210, 240, 300, 330]) { // a quina da caixa fica perto do meio: um lado à esquerda, outro à direita
    girado.rotation.y = (graus * Math.PI) / 180;
    const real = cores(girado), foto = cores(criarImpostores(THREE, atlas, [girado], 1.2, 2.4, sol, ceu)), d = Math.max(...real.map((x, i) => Math.abs(x - foto[i])));
    if (d >= r.difDeCor) Object.assign(r, { giro: graus, corReal: real, corImpostor: foto, difDeCor: d });
    r.difDosLados = Math.max(r.difDosLados, ...[0, 1, 2].map((i) => Math.abs(real[i] - real[i + 3])));
  }
  renderer.toneMapping = toneMapping;
  return r;
}

/** Pixels de uma caixa ampliada 1,4 vez, vista de frente, de quina e de lado: [ângulo, modelo, impostor]. */
function tamanhoNaTela(THREE, renderer) {
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshBasicMaterial({ color: 0x000000 })); caixa.position.y = 1;
  const modelo = new THREE.Group(), grande = new THREE.Group(), cena = new THREE.Scene(); modelo.add(caixa); grande.add(caixa.clone()); grande.scale.setScalar(1.4); cena.background = new THREE.Color(0xffffff);
  const semLuz = [new THREE.DirectionalLight(0xffffff, 0), new THREE.HemisphereLight(0xffffff, 0xffffff, 0)], impostor = criarImpostores(THREE, capturarAtlas(THREE, renderer, modelo, 1.2, 2.4), [grande], 1.2, 2.4, ...semLuz);
  const n = 128, alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4), cam = new THREE.PerspectiveCamera(6, 1, 0.1, 100);
  const conta = (o) => { cena.add(o); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); renderer.setRenderTarget(null); cena.remove(o); let q = 0; for (let i = 0; i < px.length; i += 4) q += px[i] < 128 ? 1 : 0; return q; };
  const r = [0, 45, 90].map((graus) => { const a = (graus * Math.PI) / 180; cam.position.set(Math.sin(a) * 40, 1.4, Math.cos(a) * 40); cam.lookAt(0, 1.4, 0); return [graus, conta(grande), conta(impostor)]; });
  alvo.dispose();
  return r;
}

/** Copa de cartas de folha com recorte, normal apontando para fora e DoubleSide, com o sol de lado. Brilho médio de cada metade da copa, no modelo e no impostor, em 4 lados. */
function copaDeFolhas(THREE, renderer, criarRng) {
  const rng = criarRng(5), n = 128, copa = new THREE.Group(), px8 = new Uint8Array(64 * 4).fill(255), girado = new THREE.Group(); // folha: o miolo de 4 × 4 de uma textura de 8 × 8
  for (let i = 0; i < 64; i++) if (Math.abs((i % 8) - 3.5) > 2 || Math.abs((i >> 3) - 3.5) > 2) px8[i * 4 + 3] = 0;
  const map = new THREE.DataTexture(px8, 8, 8); map.needsUpdate = true;
  const material = new THREE.MeshLambertMaterial({ color: 0x6f9a3a, map, alphaTest: 0.5, side: THREE.DoubleSide });
  material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  for (let i = 0; i < 160; i++) {
    const v = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), g = new THREE.PlaneGeometry(0.8, 0.8).rotateZ(rng() * 6).lookAt(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5)).translate(v.x, 1.4 + v.y, v.z);
    for (let k = 0; k < 4; k++) g.attributes.normal.setXYZ(k, v.x, v.y, v.z); copa.add(new THREE.Mesh(g, material));
  }
  const cena = new THREE.Scene(), sol = new THREE.DirectionalLight(0xffffff, 3), ceu = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.4), cam = new THREE.PerspectiveCamera(5, 1, 0.1, 100), alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4);
  sol.position.set(5, 1, 0); cena.add(sol, ceu); cena.background = new THREE.Color(1, 0, 1);
  const impostor = criarImpostores(THREE, capturarAtlas(THREE, renderer, copa, 1.6, 3), [girado], 1.6, 3, sol, ceu);
  const metades = (o) => { cena.add(o); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); renderer.setRenderTarget(null); cena.remove(o); const s = [0, 0], q = [0, 0]; for (let i = 0; i < n * n; i++) if (px[i * 4 + 2] < 200) { const k = i % n < n / 2 ? 0 : 1; s[k] += px[i * 4 + 1]; q[k]++; } return s.map((x, k) => Math.round(x / q[k])); };
  const r = [0, 90, 180, 270].map((graus) => { const a = (graus * Math.PI) / 180; cam.position.set(Math.sin(a) * 40, 1.4, Math.cos(a) * 40); cam.lookAt(0, 1.4, 0); return [metades(copa), metades(impostor)]; });
  alvo.dispose(); return r;
}

export function measure({ THREE, renderer, criarRng, width, height }) {
  return { copa: copaDeFolhas(THREE, renderer, criarRng), ...bordaDaBola(THREE, renderer), ...corDoModelo(THREE, renderer, width, height), tamanhos: tamanhoNaTela(THREE, renderer) };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'corta mais de 80% dos triângulos', ok: depois.triangulos < antes.triangulos * 0.2, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'corta as chamadas', ok: depois.chamadas < antes.chamadas * 0.3, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a floresta continua parecida', ok: dif.media < 0.01, detalhe: `diferença média ${(dif.media * 100).toFixed(1)}%` },
    { nome: 'girada, a cópia tem a cor e a luz do modelo', ok: depois.difDeCor <= 3 && depois.difDosLados > 60, detalhe: `pior de 8 giros, ${depois.giro}°, lado esquerdo e direito: modelo ${depois.corReal.join(' ')}, impostor ${depois.corImpostor.join(' ')}` },
    { nome: 'de frente, de quina e de lado, o impostor tem o tamanho do modelo', ok: depois.tamanhos.every(([, real, foto]) => real > 500 && Math.abs(foto / real - 1) < 0.05), detalhe: depois.tamanhos.map(([g, real, foto]) => `${g}°: ${real} e ${foto} pixels`).join('; ') },
    { nome: 'copa de cartas de folha: o impostor tem a luz do modelo', ok: depois.copa.flat(2).length === 16 && depois.copa.every(([real, foto]) => real.every((x, k) => Math.abs(x - foto[k]) < 12)), detalhe: `brilho médio da metade esquerda e da direita, em 4 lados: modelo ${depois.copa.map(([m]) => m.join('/')).join(', ')}; impostor ${depois.copa.map(([, f]) => f.join('/')).join(', ')}` },
    { nome: 'a borda do recorte não escurece', ok: depois.contorno < 0.02 && depois.pixelsDaBola > 800, detalhe: `pixel mais escuro da borda: ${(depois.contorno * 100).toFixed(1)}% abaixo da cor do objeto, em uma bola de ${depois.pixelsDaBola} pixels` },
  ];
}
