// Asfalto com rachaduras e sulcos de pneu sob sol rasante. Só a normal muda; a malha fica igual.
export const meta = { titulo: 'Normal maps', legendaAntes: 'sem normal map', legendaDepois: 'com normal map' };

// Altura procedural que repete sem emenda: grão, dois sulcos com desenho de banda e rachaduras.
export function gerarAltura(n, rng, sulcos = true) {
  const grade = 32, base = Float32Array.from({ length: grade * grade }, rng);
  const suave = (t) => t * t * (3 - 2 * t);
  const ruido = (u, v, f) => {
    const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y), fx = suave(x - xi), fy = suave(y - yi);
    const p = (a, b) => base[(((b % f) + f) % f % grade) * grade + (((a % f) + f) % f % grade)];
    return (p(xi, yi) * (1 - fx) + p(xi + 1, yi) * fx) * (1 - fy) + (p(xi, yi + 1) * (1 - fx) + p(xi + 1, yi + 1) * fx) * fy;
  };
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    let a = 0.55 + 0.25 * (ruido(u, v, 8) - 0.5) + 0.3 * (ruido(u, v, 32) - 0.5);
    a -= Math.max(0, 1 - Math.abs(ruido(u, v, 4) - 0.5) * 40) * 0.35; // rachadura: curva de nível do ruído
    if (sulcos) for (const c of [0.25, 0.75]) {
      const d = Math.abs(u - c);
      if (d < 0.07) a -= 0.25 + 0.2 * (Math.sin((v * 24 + d * 30) * Math.PI * 2) > 0 ? 1 : 0);
    }
    h[y * n + x] = Math.min(1, Math.max(0, a));
  }
  return h;
}

// trecho: normal
// altura: Float32Array n×n, de 0 (fundo) a 1 (topo). forca: calcule com forcaDoRelevo.
export function normalDeAltura(THREE, altura, n, forca) {
  const px = new Uint8Array(n * n * 4);
  const h = (x, y) => altura[((y + n) % n) * n + ((x + n) % n)]; // % n faz o mapa repetir sem emenda
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h(x - 1, y) - h(x + 1, y)) * forca;
    const dy = (h(x, y - 1) - h(x, y + 1)) * forca;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const i = (y * n + x) * 4;
    px[i] = (dx * inv * 0.5 + 0.5) * 255;
    px[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
    px[i + 2] = (inv * 0.5 + 0.5) * 255;
    px[i + 3] = 255;
  }
  const t = new THREE.DataTexture(px, n, n);
  t.colorSpace = THREE.NoColorSpace; // é dado, não cor
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Força que dá ao relevo a profundidade real. metros: tamanho de uma repetição. O 2 vem dos dois texels da diferença central.
export const forcaDoRelevo = (profundidade, metros, n) => profundidade * n / (2 * metros);
// fim: normal

export function setup({ THREE, scene, camera }) {
  scene.background = new THREE.Color(0xd9a27a);
  scene.add(new THREE.HemisphereLight(0xffd9b8, 0x4a4038, 0.9));
  const sol = new THREE.DirectionalLight(0xffd2a0, 9);
  sol.position.set(-8, 2.2, -3); // cerca de 15° do horizonte
  scene.add(sol);
  const material = new THREE.MeshStandardMaterial({ color: 0x8a8683, roughness: 0.75 });
  const largura = 8, comprimento = 12;
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(largura, comprimento), material);
  chao.rotation.x = -Math.PI / 2;
  scene.add(chao);
  const rocha = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 32), material.clone());
  rocha.position.set(1.7, 0.85, 0.2);
  scene.add(rocha);
  camera.position.set(0, 1.9, 4.2);
  camera.lookAt(0, -0.1, 0.2);
  return { material, rocha, largura, comprimento };
}

export function apply({ THREE, rng }, estado) {
  const { material, rocha, largura, comprimento } = estado;
  const n = 512, metros = 2, profundidade = 0.012; // 12 mm do fundo ao topo, a cada 2 m
  const altura = gerarAltura(n, rng);
  // trecho: uso
  const mapa = normalDeAltura(THREE, altura, n, forcaDoRelevo(profundidade, metros, n));
  mapa.repeat.set(largura / metros, comprimento / metros);
  material.normalMap = mapa;
  material.needsUpdate = true; // o shader precisa ser recompilado ao ganhar o primeiro normalMap
  // fim: uso
  const daRocha = normalDeAltura(THREE, gerarAltura(n, rng, false), n, forcaDoRelevo(0.02, metros, n));
  daRocha.repeat.set(3, 1.5); // volta de 5,7 m e meia-volta de 2,8 m na esfera de 90 cm de raio
  rocha.material.normalMap = daRocha;
  rocha.material.needsUpdate = true;
  Object.assign(estado, { altura, profundidade });
}

// Profundidade que o mapa aplicado no chão representa, nas direções U e V: compara a inclinação gravada em cada pixel com a do height map, em metros.
function profundidadeDoMapa({ material, largura, comprimento, altura }) {
  const { image: { data, width: n }, repeat } = material.normalMap, h = (x, y) => altura[(y % n) * n + x % n];
  return [0, 1].map((c) => { // 0: vermelho, direção U; 1: verde, direção V
    const texel = (c ? comprimento / repeat.y : largura / repeat.x) / n, escala = c ? material.normalScale.y : material.normalScale.x;
    let sg = 0, gg = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, sobe = (c ? h(x, y + 1) - h(x, y + n - 1) : h(x + 1, y) - h(x + n - 1, y)) / (2 * texel);
      const inclinacao = -escala * (data[i + c] - 127) / (data[i + 2] - 127); // tangente do ângulo: -x / z ou -y / z da normal
      sg += inclinacao * sobe; gg += sobe * sobe;
    }
    return 1000 * sg / gg;
  });
}

// Só a primeira e a última linha e coluna: quanto a inclinação gravada foge da altura que repete. 0 é sem emenda.
function erroNaEmenda({ material, largura, comprimento, altura, profundidade }) {
  const { image: { data, width: n }, repeat } = material.normalMap, h = (x, y) => altura[((y + n) % n) * n + (x + n) % n];
  let erro = 0, total = 0;
  for (let k = 0; k < n; k++) for (const borda of [0, n - 1]) for (const c of [0, 1]) {
    const [x, y] = c ? [k, borda] : [borda, k], i = (y * n + x) * 4, texel = (c ? comprimento / repeat.y : largura / repeat.x) / n;
    const sobe = (c ? h(x, y + 1) - h(x, y - 1) : h(x + 1, y) - h(x - 1, y)) / (2 * texel) * profundidade;
    erro += Math.abs(-(data[i + c] - 127) / (data[i + 2] - 127) - sobe); total += Math.abs(sobe);
  }
  return erro / total;
}

// O chão visto de longe, com o mapa da cena e com o mesmo mapa sem mipmaps e sem anisotropia.
// cintila: quanto cada pixel muda, em relação ao brilho médio, quando a câmera anda meio pixel. relevo: quanto resta de contraste rente ao chão.
function aoLonge({ THREE, renderer }, { material, largura, comprimento }) {
  const w = 128, h = 64, alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4);
  const cena = new THREE.Scene(), sol = new THREE.DirectionalLight(0xffffff, 3), chao = new THREE.Mesh(new THREE.PlaneGeometry(largura, comprimento)), camera = new THREE.OrthographicCamera();
  chao.rotation.x = -Math.PI / 2; sol.position.set(-1, 0.35, 0); cena.add(chao, sol);
  // graus: altura da câmera sobre o chão. lado: metros por pixel. O sol fica de lado.
  const foto = (graus, lado, passo) => {
    const a = graus * Math.PI / 180;
    Object.assign(camera, { left: -w / 2 * lado, right: w / 2 * lado, top: h / 2 * lado, bottom: -h / 2 * lado, near: 0, far: 20 }).updateProjectionMatrix();
    camera.position.set(passo * lado, 10 * Math.sin(a), 10 * Math.cos(a)); camera.rotation.x = -a;
    renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px);
    return Float32Array.from({ length: w * h }, (_, i) => px[i * 4 + 1]);
  };
  const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  const [completo, semMip, semAniso] = [{}, { minFilter: THREE.LinearFilter, generateMipmaps: false }, { anisotropy: 1 }].map((troca) => {
    chao.material = material.clone(); const mapa = chao.material.normalMap = material.normalMap.clone(); Object.assign(mapa, troca, { needsUpdate: true });
    const cima = foto(90, 0.03, 0), cimaAoLado = foto(90, 0.03, 0.5), rente = foto(7, 0.004, 0), m = media(rente);
    mapa.dispose(); chao.material.dispose();
    return { cintila: media(cima.map((x, i) => Math.abs(x - cimaAoLado[i]))) / media(cima), relevo: Math.sqrt(media(rente.map((x) => (x - m) ** 2))) / m };
  });
  alvo.dispose(); chao.geometry.dispose(); return { completo, semMip, semAniso };
}

// Cúpula conhecida vista de frente, com o sol vindo de um lado. Mais de 1: o lado voltado para o sol é o claro.
function ladoDoSol({ THREE, renderer }, material, [sx, sy]) {
  const n = 64, r = (x, y) => Math.hypot(x / n - 0.5, y / n - 0.5) / 0.35;
  const cupula = Float32Array.from({ length: n * n }, (_, i) => Math.max(0, 1 - r(i % n, Math.floor(i / n)) ** 2));
  const m = material.clone(); m.normalMap = normalDeAltura(THREE, cupula, n, 4); // o clone herda o normalScale da cena
  const cena = new THREE.Scene(), sol = new THREE.DirectionalLight(0xffffff, 3), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  sol.position.set(sx, sy, 0.4); cena.add(sol, quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2), alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4);
  camera.position.z = 1;
  renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null);
  renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); // a primeira linha é a de baixo, como no V da textura
  for (const x of [alvo, m.normalMap, m, quad.geometry]) x.dispose();
  let perto = 0, longe = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (r(x, y) < 1) {
    const lado = (x / n - 0.5) * sx + (y / n - 0.5) * sy;
    if (lado > 0.05) perto += px[(y * n + x) * 4 + 1]; else if (lado < -0.05) longe += px[(y * n + x) * 4 + 1];
  }
  return perto / Math.max(1, longe);
}

export function measure(ctx, estado) {
  if (!estado.material.normalMap) return {};
  return { profundidadeMm: profundidadeDoMapa(estado), profundidadePedidaMm: 1000 * estado.profundidade,
    emenda: erroNaEmenda(estado), longe: aoLonge(ctx, estado), solDaDireita: ladoDoSol(ctx, estado.material, [1, 0]), solDeCima: ladoDoSol(ctx, estado.material, [0, 1]) };
}

export function check({ antes, depois, dif }) {
  const { profundidadeMm: mm = [0, 0], profundidadePedidaMm: pedida, solDaDireita = 0, solDeCima = 0, emenda, longe } = depois, pct = (x) => `${(x * 100).toFixed(1)}%`;
  return [
    { nome: 'o relevo aparece na luz', ok: dif.fracMudou > 0.1 && depois.luzDesvio > antes.luzDesvio, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'o relevo tem a profundidade pedida', ok: mm.every((x) => Math.abs(x / pedida - 1) < 0.1), detalhe: `no mapa do chão, ${mm[0].toFixed(1)} mm em U e ${mm[1].toFixed(1)} mm em V` },
    { nome: 'o mapa repete sem emenda', ok: emenda < 0.25, detalhe: `na borda, a inclinação foge ${pct(emenda)} da altura que repete` },
    { nome: 'com mipmaps, o chão ao longe não cintila', ok: longe.completo.cintila < 0.5 * longe.semMip.cintila, detalhe: `andar meio pixel muda ${pct(longe.completo.cintila)} do brilho; sem mipmaps, ${pct(longe.semMip.cintila)}` },
    { nome: 'com anisotropia, o relevo não some rente ao chão', ok: longe.completo.relevo > 1.3 * longe.semAniso.relevo, detalhe: `contraste a 7° do chão: ${pct(longe.completo.relevo)}; sem anisotropia, ${pct(longe.semAniso.relevo)}` },
    { nome: 'o lado da saliência voltado para o sol é o claro', ok: solDaDireita > 1.3 && solDeCima > 1.3, detalhe: `claro ÷ escuro: ${solDaDireita.toFixed(1)} com sol da direita, ${solDeCima.toFixed(1)} com sol de cima` },
    { nome: 'a malha continua igual', ok: antes.triangulos === depois.triangulos, detalhe: `${depois.triangulos} triângulos` },
    { nome: 'o brilho médio não disparou', ok: Math.abs(antes.luzMedia - depois.luzMedia) < 0.12, detalhe: `${antes.luzMedia.toFixed(2)} → ${depois.luzMedia.toFixed(2)}` },
  ];
}
