// Mesmos objetos. Antes: céu de cor única e luz ambiente genérica. Depois: céu HDR ilumina, reflete e define o sol.
export const meta = { titulo: 'HDRI sky', legendaAntes: 'cor de fundo + ambiente', legendaDepois: 'céu HDR + sol alinhado' };

const SOL = [0.55, 0.16, -0.8]; // direção do sol desenhado no céu

// trecho: direcao
/** Direção do sol em um equiretangular float, na convenção do three.js: o meio da mancha em volta do pixel mais claro. */
export function direcaoDoSol(THREE, textura) {
  const { data, width: w, height: h } = textura.image; // precisa ser FloatType
  const luz = (n) => 0.2126 * data[n * 4] + 0.7152 * data[n * 4 + 1] + 0.0722 * data[n * 4 + 2];
  let claro = 0;
  for (let n = 1; n < w * h; n++) if (luz(n) > luz(claro)) claro = n;
  const minimo = luz(claro) / 2, fila = [claro], visto = new Uint8Array(w * h), soma = new THREE.Vector3(), p = new THREE.Vector3();
  while (fila.length) { // anda de vizinho em vizinho: nuvem, janela ou brilho na água, longe do sol, ficam de fora
    const n = fila.pop(), x = n % w, v = (Math.floor(n / w) + 0.5) / h;
    if (visto[n] || !(luz(n) > minimo)) continue;
    visto[n] = 1; fila.push(n - w, n + w, n - x + (x + 1) % w, n - x + (x + w - 1) % w); // a imagem emenda nos lados
    const fi = ((x + 0.5) / w) * 2 * Math.PI - Math.PI, lat = ((textura.flipY ? 1 - v : v) - 0.5) * Math.PI; // .hdr carregado vem com flipY
    soma.addScaledVector(p.set(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi)), Math.cos(lat));
  }
  return soma.normalize();
}
// fim: direcao

// trecho: ceu
/** Céu equiretangular HDR sem arquivo nenhum: degradê, halo e disco do sol. direcao aponta da cena para o sol; as cores são lineares e podem passar de 1. */
export function ceuPorCodigo(THREE, { direcao = [0.55, 0.16, -0.8], topo = [0.16, 0.22, 0.5], horizonte = [1.5, 0.75, 0.4], chao = [0.35, 0.33, 0.4], corSol = [1, 0.62, 0.32], sol = 60, w = 512, h = 256, tipo = THREE.HalfFloatType } = {}) {
  const paraOSol = new THREE.Vector3(...direcao).normalize(), v = new THREE.Vector3(), px = new Float32Array(w * h * 4).fill(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const giro = ((x + 0.5) / w - 0.5) * 2 * Math.PI, alto = ((y + 0.5) / h - 0.5) * Math.PI; // o meio da imagem é +X, e a linha de baixo vem primeiro
    v.set(Math.cos(alto) * Math.cos(giro), Math.sin(alto), Math.cos(alto) * Math.sin(giro));
    const perto = Math.max(0, v.dot(paraOSol)), subida = Math.sqrt(Math.max(0, v.y)); // a raiz junta o degradê perto do horizonte
    const brilho = 0.8 * perto ** 24 + sol * THREE.MathUtils.clamp((perto - 0.9965) / 0.0025, 0, 1); // halo largo mais o disco
    const fundo = v.y < 0 ? chao : topo, quanto = v.y < 0 ? Math.min(1, -v.y * 10) : subida; // o chão entra em 6°: de uma vez, sobra um risco entre a névoa e o céu
    for (let k = 0; k < 3; k++) px[(y * w + x) * 4 + k] = THREE.MathUtils.lerp(horizonte[k], fundo[k], quanto) + corSol[k] * brilho;
  }
  const dados = tipo === THREE.HalfFloatType ? new Uint16Array(px.map((x) => THREE.DataUtils.toHalfFloat(x))) : px;
  const ceu = new THREE.DataTexture(dados, w, h, THREE.RGBAFormat, tipo);
  return Object.assign(ceu, { mapping: THREE.EquirectangularReflectionMapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
}
// fim: ceu

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x9ec3dc);
  const ambiente = new THREE.AmbientLight(0xffffff, 1.4);
  const luz = new THREE.DirectionalLight(0xffffff, 1.5); luz.position.set(3, 8, 5);
  scene.add(ambiente, luz);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.8 }));
  chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(90, rng));
  const carro = util.carro(); carro.position.set(-0.4, 0, 0); carro.rotation.y = 0.35; scene.add(carro);
  const bola = new THREE.Mesh(new THREE.SphereGeometry(0.7, 48, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 }));
  bola.position.set(2.4, 0.7, 1.4); scene.add(bola);
  camera.position.set(0.8, 1.9, 6.6); camera.lookAt(0.3, 1.1, -2);
  return { ambiente, luz };
}

export function apply({ THREE, scene }, { ambiente, luz }) {
  const ceu = ceuPorCodigo(THREE, { direcao: SOL, sol: 300, tipo: THREE.FloatType }); // faz o papel do arquivo .hdr
  ceu.mapping = THREE.UVMapping;                        // como sai do HDRLoader
  // trecho: uso
  ceu.mapping = THREE.EquirectangularReflectionMapping; // sem isto a imagem vira papel de parede plano
  scene.background = scene.environment = ceu;           // o renderer gera o PMREM sozinho
  scene.remove(ambiente);                               // o céu substitui a luz ambiente fixa
  luz.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(30);
  luz.color.set(0xffb066); luz.intensity = 3;
  // fim: uso
}

/** Radiance .hdr sem compressão: cabeçalho e 4 bytes por pixel, com a linha do topo primeiro. */
function arquivoHDR({ data, width: w, height: h }) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const de = ((h - 1 - y) * w + x) * 4, para = (y * w + x) * 4, e = Math.ceil(Math.log2(Math.max(data[de], data[de + 1], data[de + 2]) + 1e-6));
    for (let k = 0; k < 3; k++) px[para + k] = Math.min(255, data[de + k] / 2 ** e * 256);
    px[para + 3] = e + 128;
  }
  return [`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`, px];
}

// Aponta uma câmera para onde a luz vem e mede a quantos graus do centro está o sol que aparece no céu.
export async function measure({ THREE, scene, camera, renderer, addon }, { luz }) {
  const n = 256, abertura = 40, alvo = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), px = new Float32Array(n * n * 4);
  const cam = new THREE.PerspectiveCamera(abertura, 1, 0.1, 1); cam.position.set(0, 100, 0);
  const procurarOSol = (paraOnde) => { // graus entre a direção dada e o disco que aparece no céu, ou null se ele não aparece
    cam.lookAt(new THREE.Vector3(...paraOnde).add(cam.position)); renderer.setRenderTarget(alvo); renderer.render(scene, cam); renderer.setRenderTarget(null);
    renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px);
    let sx = 0, sy = 0, s = 0;
    for (let i = 0; i < n * n; i++) if (px[i * 4] > 50) { sx += i % n; sy += Math.floor(i / n); s++; } // só o disco do sol passa de 50
    return s ? Math.atan(Math.hypot(sx / s - (n - 1) / 2, sy / s - (n - 1) / 2) / (n / 2) * Math.tan(abertura / 2 * Math.PI / 180)) * 180 / Math.PI : null;
  }, desvioDoSol = procurarOSol(luz.position);
  // O mesmo sol, agora com um brilho forte na água, 27° abaixo dele. A média dos dois apontaria para o vazio no meio.
  const comSol = (direcao, sol) => ceuPorCodigo(THREE, { direcao, sol, w: 256, h: 128, tipo: THREE.FloatType }), ceu = comSol(SOL, 300), agua = comSol([0.55, -0.3, -0.8], 200);
  ceu.image.data.forEach((v, i, d) => { d[i] = v + agua.image.data[i]; });
  const comBrilho = direcaoDoSol(THREE, ceu).angleTo(new THREE.Vector3(...SOL).normalize()) * 180 / Math.PI;
  // Um sol na borda da imagem fica metade em cada lado dela.
  const naBorda = [-1, 0.16, 0.001], desvioNaBorda = direcaoDoSol(THREE, comSol(naBorda, 300)).angleTo(new THREE.Vector3(...naBorda).normalize()) * 180 / Math.PI;
  // Esfera cinza fosca, com o sol à direita da tela. De cada lado, a cor com a luz direcional ligada e desligada.
  const paraOSol = luz.position.clone().normalize(), outros = scene.children.filter((o) => !o.isLight && o.visible); outros.forEach((o) => { o.visible = false; });
  const esfera = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 1 })), frente = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  frente.position.set(-paraOSol.z, 0, paraOSol.x).normalize().multiplyScalar(5); frente.lookAt(0, 0, 0); scene.add(esfera);
  const alvo2 = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), lados = () => {
    renderer.setRenderTarget(alvo2); renderer.render(scene, frente); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo2, 0, 0, n, n, px);
    return [0.1, 0.9].map((x) => { const i = (n / 2 * n + Math.floor(x * n)) * 4; return [px[i], px[i + 1], px[i + 2]]; });
  };
  const [frio, quente] = lados(); luz.visible = false; const [escuro, claro] = lados(); luz.visible = true;
  scene.remove(esfera); outros.forEach((o) => { o.visible = true; }); for (const x of [alvo2, esfera.geometry, esfera.material]) x.dispose();
  // O mesmo céu, gravado como arquivo .hdr e lido de volta pelo HDRLoader.
  const { HDRLoader } = await addon('loaders/HDRLoader.js'), url = URL.createObjectURL(new Blob(arquivoHDR(ceu.image)));
  const doArquivo = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(url), semTipo = await new HDRLoader().loadAsync(url);
  const erro = (t) => direcaoDoSol(THREE, t).angleTo(new THREE.Vector3(...SOL).normalize()) * 180 / Math.PI;
  // O céu por código direto na cena, em half float, com a luz na mesma direção. Ele precisa ficar igual ao mesmo céu em float.
  const guardado = [scene.background, scene.environment, luz.position.clone()], codigo = {};
  if (scene.background.isTexture) {
    luz.position.set(3, 8, 5); // de volta para longe do sol
    // trecho: por-codigo
    const direcao = [0.55, 0.16, -0.8];                       // da cena para o sol, 9° acima do horizonte
    scene.background = scene.environment = ceuPorCodigo(THREE, { direcao });
    luz.position.set(...direcao).multiplyScalar(30);          // a luz sai do mesmo lugar: não é preciso procurar o sol na imagem
    // fim: por-codigo
    const alvo3 = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), foto = () => { renderer.setRenderTarget(alvo3); renderer.render(scene, camera); renderer.setRenderTarget(null); const p = new Float32Array(n * n * 4); renderer.readRenderTargetPixels(alvo3, 0, 0, n, n, p); return p; };
    codigo.desvioPorCodigo = procurarOSol(luz.position); const meio = foto(), usados = [scene.background];
    scene.background = scene.environment = ceuPorCodigo(THREE, { direcao, tipo: THREE.FloatType }); const inteiro = foto(); usados.push(scene.background);
    codigo.difDoHalf = meio.reduce((m, v, i) => i % 4 === 3 ? m : Math.max(m, Math.abs(v - inteiro[i]) / Math.max(0.05, inteiro[i])), 0);
    const { data, width: larg, height: alto } = usados[1].image, degrau = (linha) => { let pior = 0; for (let x = 0; x < larg * 4; x++) if (x % 4 < 3) pior = Math.max(pior, Math.abs(data[linha * larg * 4 + x] / data[(linha - 1) * larg * 4 + x] - 1)); return pior; };
    codigo.risco = Math.max(...[-2, -1, 0, 1, 2].map((d) => degrau(alto / 2 + d))); // a maior diferença entre uma linha da imagem e a de baixo, em volta do horizonte
    codigo.kbPorCodigo = usados[0].image.data.byteLength / 1024;
    [scene.background, scene.environment] = guardado; luz.position.copy(guardado[2]); alvo3.dispose(); usados.forEach((t) => t.dispose());
  }
  alvo.dispose();
  return { ...codigo, quente: quente[0] / quente[2], frio: frio[0] / frio[2], escuro: escuro[0], volume: claro[0] / escuro[0], desvioDoArquivo: erro(doArquivo), desvioEmHalf: erro(semTipo), desvioDoSol, desvioComBrilho: comBrilho, desvioNaBorda };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'a luz vem do sol que aparece no céu', ok: depois.desvioDoSol !== null && depois.desvioDoSol < 1, detalhe: depois.desvioDoSol === null ? 'o sol não está onde a luz aponta' : `${depois.desvioDoSol.toFixed(2)}° de desvio` },
    { nome: 'o céu por código põe o sol na direção pedida', ok: depois.desvioPorCodigo != null && depois.desvioPorCodigo < 0.5, detalhe: `${depois.desvioPorCodigo?.toFixed(2)}° de desvio` },
    { nome: 'o céu por código não tem risco no horizonte', ok: depois.risco < 0.15, detalhe: `de uma linha da imagem para a outra, a cor muda no máximo ${(depois.risco * 100).toFixed(0)}%` },
    { nome: 'em half float, o céu por código dá a mesma imagem', ok: depois.difDoHalf < 0.02, detalhe: `${(depois.difDoHalf * 100).toFixed(1)}% de diferença no pior pixel, com ${depois.kbPorCodigo} KB` },
    { nome: 'um brilho forte na água não desvia o sol', ok: depois.desvioComBrilho < 1, detalhe: `${depois.desvioComBrilho.toFixed(2)}° de desvio` },
    { nome: 'o sol partido na emenda da imagem é achado inteiro', ok: depois.desvioNaBorda < 0.5, detalhe: `${depois.desvioNaBorda.toFixed(2)}° de desvio` },
    { nome: 'o sol também é achado em arquivo .hdr', ok: depois.desvioDoArquivo < 1 && depois.desvioEmHalf > 5, detalhe: `${depois.desvioDoArquivo.toFixed(2)}° de desvio em FloatType e ${depois.desvioEmHalf.toFixed(0)}° no padrão, half float` },
    { nome: 'sem a luz direcional, o céu ainda ilumina e dá volume', ok: depois.escuro > 0.05 && depois.volume > 2.6, detalhe: `na esfera fosca, o lado do sol é ${antes.volume.toFixed(1)} → ${depois.volume.toFixed(1)} vezes mais claro que o outro` },
    { nome: 'há um lado quente e um lado frio', ok: depois.quente > depois.frio * 2, detalhe: `vermelho ÷ azul: ${depois.quente.toFixed(1)} do lado do sol e ${depois.frio.toFixed(1)} do outro; antes, ${antes.quente.toFixed(1)} e ${antes.frio.toFixed(1)}` },
    { nome: 'a luz da cena inteira mudou', ok: dif.fracMudou > 0.8, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'há mais contraste', ok: depois.luzDesvio > antes.luzDesvio, detalhe: `${antes.luzDesvio.toFixed(3)} → ${depois.luzDesvio.toFixed(3)}` },
    { nome: 'nenhum objeto novo', ok: depois.geometrias <= antes.geometrias + 2, detalhe: `${antes.geometrias} → ${depois.geometrias}` },
  ];
}
