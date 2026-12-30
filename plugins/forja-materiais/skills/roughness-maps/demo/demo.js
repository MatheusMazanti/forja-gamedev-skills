// Pista depois da chuva: mesma cor e mesma geometria. Só a roughness deixa de ser um número único.
export const meta = { titulo: 'Roughness maps', legendaAntes: 'roughness única (0,75)', legendaDepois: 'roughness map' };

export function setup({ THREE, scene, camera, util }) {
  const sol = [0.15, 0.2, -1];
  scene.background = scene.environment = util.ceuHDR({ direcao: sol, sol: 30 });
  scene.environmentIntensity = 0.8;
  const luz = new THREE.DirectionalLight(0xffd9ad, 2.2);
  luz.position.set(...sol).multiplyScalar(20);
  scene.add(luz);
  const cor = util.textura(512, (u, v) => { const g = 0.2 + 0.1 * util.fbm(u, v, 6) + 0.07 * util.ruido(u, v, 128); return [g, g, g * 1.03]; }, { cor: true });
  cor.repeat.set(2, 4);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(14, 28), new THREE.MeshStandardMaterial({ map: cor, roughness: 0.75 }));
  chao.rotation.x = -Math.PI / 2; chao.position.z = -6;
  scene.add(chao);
  for (const x of [-4.5, 4.5]) for (let i = 0; i < 4; i++) {
    const poste = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 0.25), new THREE.MeshStandardMaterial({ color: 0x26221f }));
    poste.position.set(x, 1.7, 2 - i * 5);
    scene.add(poste);
  }
  camera.position.set(0, 1.5, 6.5);
  camera.lookAt(0, 0.35, -4);
  return { chao, luz, altura: relevo };
}

// trecho: ruido
/** Ruído que se repete sem emenda: u e v de 0 a 1, celulas inteiro, saída de 0 a 1. */
export function ruido(u, v, celulas, semente = 1) {
  const sorte = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(semente, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const x = u * celulas, y = v * celulas, i = Math.floor(x), j = Math.floor(y), suave = (t) => t * t * (3 - 2 * t), a = suave(x - i), b = suave(y - j);
  const canto = (di, dj) => sorte((i + di) % celulas, (j + dj) % celulas); // a última célula olha para a primeira: é o que fecha a emenda
  return (canto(0, 0) * (1 - a) + canto(1, 0) * a) * (1 - b) + (canto(0, 1) * (1 - a) + canto(1, 1) * a) * b;
}
/** Cinco oitavas dele: manchas grandes de borda irregular. Serve de altura para a poça. */
export const relevo = (u, v) => [0, 1, 2, 3, 4].reduce((s, o) => s + ruido(u, v, 4 << o, 11 + o) * 0.5 ** o, 0) / 1.9375;
// fim: ruido

// trecho: pocas
const LIMITE = 0.47, BORDA = 0.06; // altura em que a água para e largura da transição
// altura e grao: funções (u, v) => 0 a 1. A poça fica onde a altura é baixa.
export function mapaDePocas(THREE, altura, grao, n = 512) {
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const seco = THREE.MathUtils.clamp((altura(x / n, y / n) - LIMITE) / BORDA, 0, 1); // 0 na água, 1 no asfalto
    const r = 0.06 + (0.72 + 0.14 * grao(x / n, y / n)) * seco; // água 0,06; asfalto de 0,78 a 0,92
    px.set([0, r * 255, 0, 255], (y * n + x) * 4); // o three.js lê roughness do canal VERDE
  }
  const mapa = new THREE.DataTexture(px, n, n);
  mapa.colorSpace = THREE.NoColorSpace; // é dado, não cor
  mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping;
  mapa.magFilter = THREE.LinearFilter;
  mapa.minFilter = THREE.LinearMipmapLinearFilter;
  mapa.generateMipmaps = true;
  mapa.anisotropy = 8;
  mapa.needsUpdate = true;
  return mapa;
}
// fim: pocas

// trecho: agua-visivel
/** Faz a água refletir mais do que a de verdade, para a poça ser vista também de perto. forca: a fração refletida de frente; a física é 0,04. */
export function clarearAgua(material, forca = 0.2) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} água ${forca}`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor = material.specularColorBlended = mix(material.specularColor, vec3(${forca.toFixed(3)}), 1. - smoothstep(.1, .5, roughnessFactor)); // só onde o mapa diz água`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais diferentes dividem o mesmo shader
  material.needsUpdate = true;
}
// fim: agua-visivel

export function apply({ THREE }, { chao }) {
  const { material } = chao;
  // trecho: uso
  const mapa = mapaDePocas(THREE, relevo, (u, v) => ruido(u, v, 96));
  mapa.repeat.set(2, 4); // quantas vezes o mapa cabe na pista: o mesmo da cor, senão a água sai do lugar
  material.roughnessMap = mapa;
  material.roughness = 1; // multiplica o mapa; deixar em 0,5 corta tudo pela metade
  material.needsUpdate = true;
  // fim: uso
}

// Luz média nos pontos da tela que caem com folga na poça e no seco, achados por raio na mesma altura que gera o mapa.
function luzNaPista({ THREE, scene, camera, renderer, width, height }, { chao, altura }) {
  const gl = renderer.getContext(), px = new Uint8Array(width * height * 4), raio = new THREE.Raycaster(), ponto = new THREE.Vector2();
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px); // a linha 0 é a de baixo
  const soma = { poca: 0, seco: 0 }, n = { poca: 0, seco: 0 };
  for (let y = 0; y < height / 2; y += 4) for (let x = 0; x < width; x += 4) {
    raio.setFromCamera(ponto.set((x + 0.5) / width * 2 - 1, (y + 0.5) / height * 2 - 1), camera);
    const [toque] = raio.intersectObjects(scene.children);
    if (toque?.object !== chao) continue; // poste na frente
    const a = altura((toque.uv.x * 2) % 1, (toque.uv.y * 4) % 1), onde = a < LIMITE ? 'poca' : a > LIMITE + BORDA ? 'seco' : null, i = (y * width + x) * 4;
    if (onde) { soma[onde] += (px[i] + px[i + 1] + px[i + 2]) / 765; n[onde]++; }
  }
  return { luzPoca: soma.poca / n.poca, luzSeco: soma.seco / n.seco };
}

// Largura média da borda da poça, em centímetros: a área da faixa entre água e seco dividida pelo comprimento da margem.
function larguraDaBorda({ chao }) {
  const { image: { data, width: n }, repeat } = chao.material.roughnessMap, verde = (x, y) => data[((y % n) * n + x % n) * 4 + 1], meio = (v) => v > 105;
  let faixa = 0, margem = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = verde(x, y); if (v > 16 && v < 195) faixa++; // 15 é água; 198 ou mais é seco
    margem += (meio(v) !== meio(verde(x + 1, y))) + (meio(v) !== meio(verde(x, y + 1)));
  }
  return faixa / (margem * Math.PI / 4) * 100 * chao.geometry.parameters.width / repeat.x / n; // margem em degraus de pixel é 4/π maior que a curva
}

export function measure(ctx, estado) {
  const { scene, camera, render } = ctx, rente = luzNaPista(ctx, estado), { environment } = scene, onde = camera.position.clone(), giro = camera.quaternion.clone();
  const separa = () => { camera.updateMatrixWorld(); render(); const { luzPoca, luzSeco } = luzNaPista(ctx, estado); return luzPoca / luzSeco; };
  scene.environment = null; const semAmbiente = separa(); scene.environment = environment;
  camera.position.set(0, 12, -4); camera.rotation.set(-Math.PI / 2, 0, 0); const deCima = separa();
  camera.position.copy(onde); camera.quaternion.copy(giro); separa();
  const emenda = Math.max(...Array.from({ length: 64 }, (_, i) => Math.max(Math.abs(relevo(0, i / 64) - relevo(1, i / 64)), Math.abs(relevo(i / 64, 0) - relevo(i / 64, 1)))));
  return { ...rente, emenda, semAmbiente, deCima, ...(estado.chao.material.roughnessMap ? pocaNoEntardecer(ctx, estado) : {}), borda: estado.chao.material.roughnessMap && larguraDaBorda(estado) };
}

// A mesma pista sob um céu de fim de tarde, claro no horizonte e escuro no alto. Primeiro, água e asfalto na pista inteira, com o olhar a 10°, 20° e 40° do chão, sem o sol na frente; depois, uma foto das poças.
function pocaNoEntardecer({ THREE, scene, camera, renderer, util, width: w, height: h }, { chao, altura, luz }) {
  const { material } = chao, sol = [0.55, 0.16, -0.8], guardado = [scene.background, scene.environment, material.map, material.roughnessMap, camera.position.clone(), camera.quaternion.clone(), luz.position.clone(), luz.color.getHex()];
  const alvo = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType }), px = new Float32Array(256), fixo = [material.onBeforeCompile, material.customProgramCacheKey], voltar = () => { [material.onBeforeCompile, material.customProgramCacheKey] = fixo; material.needsUpdate = true; };
  scene.background = scene.environment = util.ceuHDR({ direcao: sol, sol: 20, topo: [0.03, 0.055, 0.17], horizonte: [1.1, 0.5, 0.3], corSol: [1, 0.55, 0.27], chao: [0.12, 0.09, 0.09] }); luz.position.set(...sol).multiplyScalar(20); luz.color.set(0xffa860);
  const cinza = (v) => util.textura(4, () => [v, v, v], { cor: true }), agua = [cinza(0.21), util.textura(4, () => [0, 0.06, 0])], seco = [cinza(0.27), util.textura(4, () => [0, 0.85, 0])]; // 0,21 é 0,6 de 0,27 em linear: o passo 4 da skill
  const brilho = (mapas, graus) => {
    [material.map, material.roughnessMap] = mapas; const g = graus * Math.PI / 180; camera.position.set(6.5, 2.2, -4); camera.lookAt(6.5 - Math.cos(g), 2.2 - Math.sin(g), -4 - 0.3 * Math.cos(g));
    renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 3, 3, 2, 2, px); return 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2];
  };
  const r = { angulos: [10, 20, 40] }, curva = () => r.angulos.map((g) => brilho(agua, g) / brilho(seco, g)), secoAntes = brilho(seco, 40);
  let rodou = 0; r.fisica = curva(); material.onBeforeCompile = () => { rodou++; }; clarearAgua(material, 0.42); r.forte = curva(); r.outraTecnica = rodou; voltar();
  const altoDoCeu = (graus) => { const g = graus * Math.PI / 180; camera.position.set(6.5, 2.2, -4); camera.lookAt(6.5 - Math.cos(g), 2.2 + Math.sin(g), -4 - 0.3 * Math.cos(g)); renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 3, 3, 2, 2, px); return 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]; };
  r.ceu = r.angulos.map(altoDoCeu);

  material.roughnessMap = guardado[3]; material.map = util.textura(512, (u, v) => { const g = (0.2 + 0.1 * util.fbm(u, v, 6) + 0.07 * util.ruido(u, v, 128)) * (0.8 + 0.2 * Math.min(1, Math.max(0, (altura(u, v) - LIMITE) / BORDA))); return [g, g, g * 1.03]; }, { cor: true }); material.map.repeat.set(2, 4);
  camera.position.set(0, 2.2, 6.5); camera.lookAt(-4, -0.4, -4); const p = document.createElement('canvas'), g = p.getContext('2d'); p.width = w * 2 + 4; p.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, p.width, h);
  renderer.render(scene, camera); g.drawImage(renderer.domElement, 0, 0);
  // trecho: uso-agua
  clarearAgua(material, 0.2); // uma vez, depois de pôr o roughnessMap
  // fim: uso-agua
  renderer.render(scene, camera); g.drawImage(renderer.domElement, w + 4, 0); r.paineis = { 'poca-de-perto': p.toDataURL('image/jpeg', 0.85) };
  r.clara = curva(); r.secoIgual = brilho(seco, 40) / secoAntes; voltar();
  [scene.background, scene.environment, material.map, material.roughnessMap] = guardado; camera.position.copy(guardado[4]); camera.quaternion.copy(guardado[5]); camera.updateMatrixWorld(); luz.position.copy(guardado[6]); luz.color.setHex(guardado[7]); alvo.dispose();
  return r;
}

// Contraste entre vizinhos na metade de baixo da imagem, onde está a pista.
const contraste = (px, w, h) => {
  let s = 0, n = 0;
  for (let y = h >> 1; y < h; y++) for (let x = 1; x < w; x++, n++) s += Math.abs(px[(y * w + x) * 4 + 1] - px[(y * w + x - 1) * 4 + 1]);
  return s / n;
};

export function check({ antes, depois, dif, pxAntes, pxDepois, width, height }) {
  const a = contraste(pxAntes, width, height), d = contraste(pxDepois, width, height);
  const poca = depois.luzPoca / antes.luzPoca, seco = depois.luzSeco / antes.luzSeco, rente = depois.luzPoca / depois.luzSeco;
  return [
    { nome: 'molhado e seco se separam', ok: d > a * 1.4 && dif.fracMudou > 0.2, detalhe: `contraste na pista ${a.toFixed(2)} → ${d.toFixed(2)}` },
    { nome: 'a poça reflete o céu e o seco continua fosco', ok: poca > 1.25 && seco > 0.85 && seco < 1, detalhe: `luz na poça ×${poca.toFixed(2)}, no seco ×${seco.toFixed(2)}` },
    { nome: 'rente ao chão a poça se destaca; de cima, quase não', ok: rente > 1.4 && Math.abs(depois.deCima - 1) < 0.15, detalhe: `poça ÷ seco: ${rente.toFixed(2)} rente, ${depois.deCima.toFixed(2)} de cima` },
    { nome: 'a borda da poça é curta', ok: depois.borda < 25, detalhe: `${depois.borda.toFixed(0)} cm entre a água e o seco` },
    { nome: 'sem environment map a poça escurece em vez de brilhar', ok: depois.semAmbiente < 0.6, detalhe: `poça ÷ seco: ${depois.semAmbiente.toFixed(2)} sem ele` },
    { nome: 'ao entardecer, a poça de perto fica mais escura que o asfalto', ok: depois.fisica?.[2] < 0.9 && depois.fisica[0] > 2 && depois.ceu[0] > depois.ceu[2] * 2, detalhe: `poça ÷ seco com o olhar a 10°, 20° e 40° do chão: ${depois.fisica?.map((x) => x.toFixed(2)).join(', ')}; luz do céu nesses mesmos ângulos: ${depois.ceu?.map((x) => x.toFixed(2)).join(', ')}` },
    { nome: 'clarearAgua mantém o código que outra técnica já pôs no material', ok: depois.outraTecnica > 0, detalhe: `ele rodou ${depois.outraTecnica} vez` },
    { nome: 'com clarearAgua a poça se destaca também de perto, e o seco não muda', ok: depois.clara?.[2] > 1.5 && depois.clara[2] < depois.forte[2] * 0.7 && Math.abs(depois.secoIgual - 1) < 0.01, detalhe: `com 0,2: ${depois.clara?.map((x) => x.toFixed(2)).join(', ')}; com 0,42: ${depois.forte?.map((x) => x.toFixed(2)).join(', ')}` },
    { nome: 'o ruído se repete sem emenda', ok: depois.emenda < 1e-6 && antes.luzPoca > 0, detalhe: `diferença entre as bordas: ${depois.emenda.toFixed(6)}` },
    { nome: 'só um mapa a mais', ok: depois.texturas - antes.texturas === 1, detalhe: `+${depois.texturas - antes.texturas} textura` },
    { nome: 'mesma geometria', ok: antes.triangulos === depois.triangulos },
  ];
}
