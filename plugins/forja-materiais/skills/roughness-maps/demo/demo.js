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
  return { chao, altura: (u, v) => util.fbm(u, v, 4, 5, 11) };
}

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

export function apply({ THREE, util }, { chao, altura }) {
  const { material } = chao, mapa = mapaDePocas(THREE, altura, (u, v) => util.ruido(u, v, 96));
  mapa.repeat.set(2, 4);
  // trecho: uso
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
  return { ...rente, semAmbiente, deCima, borda: estado.chao.material.roughnessMap && larguraDaBorda(estado) };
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
    { nome: 'só um mapa a mais', ok: depois.texturas - antes.texturas === 1, detalhe: `+${depois.texturas - antes.texturas} textura` },
    { nome: 'mesma geometria', ok: antes.triangulos === depois.triangulos },
  ];
}
