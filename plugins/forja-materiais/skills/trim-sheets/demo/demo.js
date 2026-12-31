// Fachada com 10 peças de 6 superfícies. Antes: uma textura e um material por superfície. Depois: uma folha só; cada peça usa a sua faixa por UV.
export const meta = { titulo: 'Trim sheets', legendaAntes: '6 texturas, 10 chamadas', legendaDepois: '1 trim sheet, 1 chamada' };

// Faixas da folha, de baixo para cima (v0, v1). A largura inteira repete em U.
// trecho: faixas
export const FAIXAS = { reboco: [0, 0.375], tijolo: [0.375, 0.625], moldura: [0.625, 0.75], calcada: [0.75, 0.875], metal: [0.875, 0.9375], friso: [0.9375, 1] };
// fim: faixas
const FOLHA = 4, PROPRIA = 2; // metros cobertos pela trim sheet e por cada textura própria do "antes"
const altura = (nome) => (FAIXAS[nome][1] - FAIXAS[nome][0]) * FOLHA; // altura da faixa em metros

// Cor da superfície a x metros do começo e y metros da base. Repete a cada 2 m na largura.
function pintar(nome, x, y, util) {
  const t = (y % altura(nome)) / altura(nome), r = util.fbm((x / 2) % 1, (y / 2) % 1, 8);
  const linha = (n, l) => Math.min(1, Math.max(0, (Math.abs((n % 1) - 0.5) * 2 - (1 - l)) / 0.04));
  switch (nome) {
    case 'reboco': { const g = 0.62 + 0.25 * r; return [g, g * 0.92, g * 0.8]; }
    case 'tijolo': { const f = Math.floor(y * 6), j = Math.max(linha(y * 6, 0.12), linha(x * 3 + (f % 2) * 0.5, 0.06)), k = 0.7 + 0.5 * r; return [0.55 * k, 0.24 * k, 0.17 * k].map((c) => c * (1 - j) + 0.6 * j); }
    case 'moldura': { const s = 0.45 + 0.4 * Math.sin(t * Math.PI) + 0.15 * (t > 0.7); return [s * 0.9, s * 0.86, s * 0.78]; }
    case 'calcada': { const j = linha(x * 2, 0.04), g = 0.42 + 0.2 * r; return [g, g, g].map((c) => c * (1 - 0.6 * j)); }
    case 'metal': { const g = 0.2 + 0.12 * r; return [g, g * 1.05, g * 1.1]; }
    default: { const d = Math.abs(((x * 8) % 1) - 0.5) < 0.25 && t > 0.2 && t < 0.8 ? 1 : 0.55; return [0.75 * d, 0.7 * d, 0.6 * d]; }
  }
}

// trecho: mapear
// Projeta cada face da caixa na faixa em tamanho real: 1 m da peça ocupa 1 m da folha, em U e em V.
// escala: a da malha no mundo. Sem ela, a caixa esticada por mesh.scale recebe a textura esticada.
export function mapearFaixa(geo, [v0, v1], metrosPorFolha = 4, escala = { x: 1, y: 1, z: 1 }) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  const ler = { x: (i) => p.getX(i), y: (i) => p.getY(i), z: (i) => p.getZ(i) };
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, tamanho = (eixo) => (max[eixo] - min[eixo]) * Math.abs(escala[eixo]); // em metros de mundo; abs porque peça espelhada tem escala negativa
  const folga = 0.02 * (v1 - v0); // contra vazamento da faixa vizinha nos mipmaps
  const cabe = (v1 - v0 - 2 * folga) * metrosPorFolha + 1e-6;
  for (let i = 0; i < p.count; i++) {
    let [longo, curto] = Math.abs(n.getY(i)) > 0.5 ? ['x', 'z'] : Math.abs(n.getX(i)) > 0.5 ? ['z', 'y'] : ['x', 'y'];
    if (tamanho(curto) > cabe) [longo, curto] = [curto, longo]; // poste ou batente: gira 90° em vez de esticar
    if (tamanho(curto) > cabe) throw new Error(`peça com ${tamanho(curto).toFixed(2)} m não cabe na faixa de ${cabe.toFixed(2)} m: corte a peça ou use outra faixa`);
    const u = ler[longo](i) * Math.abs(escala[longo]) / metrosPorFolha;
    const v = v0 + folga + (ler[curto](i) - min[curto]) * Math.abs(escala[curto]) / metrosPorFolha;
    uv.setXY(i, u, v);
  }
  return geo;
}
// fim: mapear

// trecho: juntar
// Junta as peças em uma malha só, em coordenadas do mundo. Cada uma diz a sua faixa em userData.faixa.
export function juntarNaFolha(THREE, mergeGeometries, malhas, folha) {
  folha.wrapS = THREE.RepeatWrapping; // o U passa de 1; no padrão do three.js a borda da folha viraria listras
  folha.colorSpace = THREE.SRGBColorSpace; // é cor
  const geos = malhas.map((m) => {
    const geo = m.geometry.clone(); // outra malha pode usar a mesma geometria com outra faixa
    // getWorldScale também atualiza a matrixWorld, mesmo em malha que nunca foi desenhada
    return mapearFaixa(geo, FAIXAS[m.userData.faixa], 4, m.getWorldScale(new THREE.Vector3())).applyMatrix4(m.matrixWorld);
  });
  return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: folha, roughness: 0.85 }));
}
// fim: juntar

export async function setup({ THREE, scene, camera, util }) {
  scene.background = new THREE.Color(0x9fb8cc);
  scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x6a5e50, 1.5));
  const sol = new THREE.DirectionalLight(0xfff0d5, 2.6); sol.position.set(-5, 7, 6); scene.add(sol);
  const pecas = [ // [faixa, largura, altura, fundo, x, y, z]; parede alta e calçada larga viram fiadas que cabem na faixa
    ['tijolo', 8, 0.96, 0.4, 0, 0.98, 0], ['tijolo', 8, 0.96, 0.4, 0, 1.94, 0], ['moldura', 8.2, 0.48, 0.48, 0, 2.66, 0.05], ['reboco', 8, 1.44, 0.4, 0, 3.62, 0],
    ['friso', 8.2, 0.24, 0.24, 0, 4.46, 0.22], ['calcada', 9, 0.3, 0.48, 0, 0.35, 0.44], ['calcada', 9, 0.3, 0.48, 0, 0.35, 0.92], ['calcada', 9, 0.3, 0.48, 0, 0.35, 1.4],
    ['metal', 0.14, 1.92, 0.14, -2.6, 1.46, 1.3], ['metal', 0.14, 1.92, 0.14, 2.6, 1.46, 1.3]];
  // Mesma densidade nos dois casos: 128 px por metro.
  const propria = (nome) => util.textura(256, (u, v) => pintar(nome, u * PROPRIA, v * PROPRIA, util), { cor: true });
  const materiais = Object.fromEntries(Object.keys(FAIXAS).map((f) => [f, new THREE.MeshStandardMaterial({ map: propria(f), roughness: 0.85, userData: { metros: PROPRIA } })]));
  const malhas = pecas.map(([f, l, a, p, x, y, z]) => {
    const cubo = f === 'reboco'; // esta peça é um cubo de 1 m esticado por mesh.scale; as outras têm a medida na geometria
    const m = new THREE.Mesh(cubo ? new THREE.BoxGeometry(1, 1, 1) : new THREE.BoxGeometry(l, a, p), materiais[f]);
    if (cubo) m.scale.set(l, a, p);
    mapearFaixa(m.geometry, [0, altura(f) / PROPRIA], PROPRIA, m.scale);
    m.position.set(x, y, z); m.userData.faixa = f; scene.add(m); return m;
  });
  camera.position.set(1.2, 2.3, 7.4); camera.lookAt(0, 2.35, 0);
  return { malhas };
}

export async function apply({ THREE, scene, addon, util }, { malhas }) {
  const { mergeGeometries } = await addon('utils/BufferGeometryUtils.js');
  const folha = util.textura(512, (u, v) => {
    const [nome, [v0]] = Object.entries(FAIXAS).find(([, [a, b]]) => v >= a && v < b);
    return pintar(nome, u * FOLHA, (v - v0) * FOLHA, util);
  });
  folha.wrapS = folha.wrapT = THREE.ClampToEdgeWrapping; // como a textura sai do TextureLoader: sem repetir e sem espaço de cor
  // trecho: uso
  const rua = juntarNaFolha(THREE, mergeGeometries, malhas, folha);
  scene.add(rua);
  for (const m of malhas) m.removeFromParent(); // senão a rua é desenhada duas vezes
  // fim: uso
  for (const { geometry, material } of malhas) { geometry.dispose(); material.map.dispose(); material.dispose(); }
  rua.material.userData.metros = FOLHA;
}

// Quantos metros de textura cabem em 1 m de peça, nas duas direções de cada triângulo. Em tamanho real, tudo dá 1.
function esticamento(THREE, malha) {
  const g = malha.geometry, i = g.index.array, [p, uv] = [g.attributes.position, g.attributes.uv], metros = malha.material.userData.metros, r = [];
  const P = (k) => new THREE.Vector3().fromBufferAttribute(p, k).applyMatrix4(malha.matrixWorld), T = (k) => new THREE.Vector2().fromBufferAttribute(uv, k).multiplyScalar(metros);
  for (let k = 0; k < i.length; k += 3) {
    const [a, b, c] = [P(i[k]), P(i[k + 1]), P(i[k + 2])], [ta, tb, tc] = [T(i[k]), T(i[k + 1]), T(i[k + 2])];
    // Eixos do triângulo no plano dele; J leva metros da peça a metros da textura, e os valores singulares são os dois esticamentos.
    const e1 = b.sub(a), x1 = e1.length(), e2 = c.sub(a), x2 = e2.dot(e1) / x1, y2 = Math.sqrt(Math.max(0, e2.lengthSq() - x2 * x2));
    const d1 = tb.sub(ta), d2 = tc.sub(ta), j11 = d1.x / x1, j21 = d1.y / x1, j12 = (d2.x - j11 * x2) / y2, j22 = (d2.y - j21 * x2) / y2;
    const s = j11 ** 2 + j12 ** 2 + j21 ** 2 + j22 ** 2, det = Math.abs(j11 * j22 - j12 * j21), raiz = Math.sqrt(Math.max(0, s * s - 4 * det * det));
    r.push(Math.sqrt((s + raiz) / 2), Math.sqrt(Math.max(0, (s - raiz) / 2)));
  }
  return r;
}

// Folha de 2048 px com a faixa de metal branca e o resto preto, mostrada 4 vezes menor. Devolve o pixel mais escuro da peça: menos de 255 é vazamento da vizinha.
function corNaBorda({ THREE, renderer }) {
  const n = 2048, reducao = 4, [v0, v1] = FAIXAS.metal, px = new Uint8Array(4 * n * 4).map((_, i) => { const v = (Math.floor(i / 16) + 0.5) / n; return i % 4 === 3 || (v > v0 && v < v1) ? 255 : 0; });
  const folha = new THREE.DataTexture(px, 4, n); Object.assign(folha, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, needsUpdate: true });
  const w = 8, h = 64, metade = h * FOLHA * reducao / n / 2, alvo = new THREE.WebGLRenderTarget(w, h), cena = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, metade, -metade, 0, 4), lido = new Uint8Array(w * h * 4);
  const peca = new THREE.Mesh(mapearFaixa(new THREE.BoxGeometry(8, 0.24, 0.24), FAIXAS.metal), new THREE.MeshBasicMaterial({ map: folha }));
  cena.background = new THREE.Color(1, 0, 0); cena.add(peca); camera.position.z = 2;
  let menor = 255;
  for (let k = 0; k < 8; k++) { // a peça cai em frações diferentes de pixel, como com a câmera andando
    peca.position.y = k / 8 * 2 * metade / h;
    renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, lido);
    for (let y = 0; y < h; y++) { const [r, g] = lido.subarray((y * w + 4) * 4); if (r !== 255 || g !== 0) menor = Math.min(menor, g); }
  }
  for (const x of [folha, alvo, peca.geometry, peca.material]) x.dispose();
  return menor;
}

export async function measure({ THREE, renderer, scene, addon }) {
  const malhas = scene.children.filter((o) => o.isMesh), mapas = [...new Set(malhas.map((m) => m.material.map))];
  const conteudo = (t) => t.image.data.reduce((h, v) => (Math.imul(h, 31) + v) | 0, 7), s = malhas.flatMap((m) => esticamento(THREE, m));
  let recusou = false;
  try { mapearFaixa(new THREE.BoxGeometry(8, 2, 2), FAIXAS.tijolo); } catch { recusou = true; }
  // Kit modular: duas malhas com a mesma geometria e faixas diferentes. Cada uma precisa cair na sua.
  const { mergeGeometries } = await addon('utils/BufferGeometryUtils.js'), modulo = new THREE.BoxGeometry(1, 0.2, 0.2);
  const par = ['metal', 'reboco'].map((faixa) => Object.assign(new THREE.Mesh(modulo), { userData: { faixa } })), { uv } = juntarNaFolha(THREE, mergeGeometries, par, new THREE.Texture()).geometry.attributes;
  const naFaixa = par.every(({ userData: { faixa } }, k) => { const [v0, v1] = FAIXAS[faixa]; for (let i = k * 24; i < k * 24 + 24; i++) if (uv.getY(i) < v0 || uv.getY(i) > v1) return false; return true; });
  // Um poste espelhado nos três eixos, na faixa mais estreita.
  const [m0, m1] = FAIXAS.metal, espelhado = mapearFaixa(new THREE.BoxGeometry(0.14, 1.92, 0.14), FAIXAS.metal, FOLHA, { x: -1, y: -1, z: -1 }).attributes.uv, v = Array.from({ length: espelhado.count }, (_, i) => espelhado.getY(i));
  // Módulo novo, dentro de um grupo e nunca desenhado: precisa sair no lugar dele no mundo.
  const grupo = new THREE.Group(), novo = Object.assign(new THREE.Mesh(modulo), { userData: { faixa: 'metal' } }); grupo.add(novo); grupo.position.x = 5; novo.position.x = 2;
  const { geometry } = juntarNaFolha(THREE, mergeGeometries, [novo], new THREE.Texture()); geometry.computeBoundingBox();
  const centro = (geometry.boundingBox.min.x + geometry.boundingBox.max.x) / 2;
  return { bordaDaFaixa: corNaBorda({ THREE, renderer }), centro, imagensDistintas: new Set(mapas.map(conteudo)).size, bytes: mapas.reduce((b, t) => b + t.image.width * t.image.height * 4 * 4 / 3, 0), menor: Math.min(...s), maior: Math.max(...s), recusou, naFaixa, espelhada: v.every((x) => x > m0 && x < m1), vEspelhada: [Math.min(...v), Math.max(...v)] };
}

export function check({ antes, depois, dif }) {
  const mb = (b) => (b / 2 ** 20).toFixed(1);
  return [
    { nome: 'antes, cada superfície tem a própria textura', ok: antes.imagensDistintas === 6 && depois.imagensDistintas === 1, detalhe: `imagens diferentes: ${antes.imagensDistintas} → ${depois.imagensDistintas}; memória com mipmaps: ${mb(antes.bytes)} → ${mb(depois.bytes)} MB` },
    { nome: 'uma chamada de desenho', ok: antes.chamadas - depois.chamadas === 9, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a imagem não mudou', ok: dif.media < 0.005, detalhe: `diferença média ${(dif.media * 100).toFixed(2)}%` },
    { nome: '1 m de peça ocupa 1 m de textura', ok: depois.menor > 0.8 && depois.maior < 1.25, detalhe: `esticamento de ${depois.menor.toFixed(2)} a ${depois.maior.toFixed(2)} vez` },
    { nome: 'a folga segura a faixa vizinha', ok: depois.bordaDaFaixa > 250, detalhe: `faixa branca entre pretas, 4 vezes menor: pixel mais escuro ${depois.bordaDaFaixa} de 255` },
    { nome: 'módulo novo dentro de um grupo sai no lugar certo', ok: Math.abs(depois.centro - 7) < 1e-6, detalhe: `centro em x = ${depois.centro}` },
    { nome: 'peça maior que a faixa é recusada', ok: depois.recusou },
    { nome: 'malhas que dividem a geometria ficam cada uma na sua faixa', ok: depois.naFaixa },
    { nome: 'peça espelhada não sai da faixa dela', ok: depois.espelhada, detalhe: `V de ${depois.vEspelhada.map((x) => x.toFixed(4)).join(' a ')}, faixa de ${FAIXAS.metal.join(' a ')}` },
  ];
}
