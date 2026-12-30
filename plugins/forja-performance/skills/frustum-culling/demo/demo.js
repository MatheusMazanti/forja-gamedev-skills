// 6 mil pedras em volta da câmera. O frustum culling já está ligado nos dois casos; muda o tamanho do que ele consegue descartar.
export const meta = { titulo: 'Frustum culling', legendaAntes: '1 lote gigante', legendaDepois: 'dividido em células de 25 m' };
const N = 6000, RAIO = 150, CELULA = 25, VENTO = 7;

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xbfd3e6); scene.fog = new THREE.Fog(0xbfd3e6, 30, 150);
  scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x6a604f, 2)); const sol = new THREE.DirectionalLight(0xfff0d8, 2.4); sol.position.set(5, 8, 3); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x9a9a78, roughness: 1 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const geo = new THREE.IcosahedronGeometry(0.6, 2), mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), o = new THREE.Object3D(), itens = [];
  for (let i = 0; i < N; i++) { const a = rng() * 6.283, d = 4 + Math.sqrt(rng()) * RAIO, e = 0.4 + rng() * 1.6; o.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); o.scale.set(e, e * 0.7, e); o.rotation.y = rng() * 6; o.updateMatrix(); itens.push({ m: o.matrix.clone(), x: o.position.x, z: o.position.z, c: new THREE.Color().setHSL(0.09, 0.1, 0.35 + rng() * 0.3) }); }
  const unico = new THREE.InstancedMesh(geo, mat, N); itens.forEach((p, i) => { unico.setMatrixAt(i, p.m); unico.setColorAt(i, p.c); }); scene.add(unico); // sem criarLote: a imagem de antes confere a função
  // Bandeira presa fora da tela, à esquerda. O vento, no shader, leva o pano 7 m para dentro dela.
  const pano = new THREE.MeshStandardMaterial({ color: 0xc0392b, side: THREE.DoubleSide, roughness: 0.8 });
  pano.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-cos(uv.x * 14.), .3, 1.));')
    .replace('#include <begin_vertex>', `vec3 transformed = position; transformed.x += uv.x * ${VENTO - 1}.; transformed.y += sin(uv.x * 14.) * .22 * uv.x;`); };
  const bandeira = new THREE.Mesh(malhaDoPano(THREE), pano); bandeira.position.set(-10.5, 3.9, -9); bandeira.frustumCulled = false; scene.add(bandeira); // o "conserto" comum: desligar o culling
  camera.position.set(0, 2.2, 0); camera.lookAt(0, 1.2, -20);
  return { itens, geo, mat, unico, bandeira };
}

const malhaDoPano = (THREE) => new THREE.PlaneGeometry(1, 1.5, 48, 4);

// trecho: celulas
function criarLote(THREE, geo, mat, lista) {
  const im = new THREE.InstancedMesh(geo, mat, lista.length);
  lista.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, p.c); });
  return im; // o limite do lote é calculado sozinho no primeiro quadro, com as instâncias já no lugar
}

function dividirEmCelulas(itens, lado) {
  const celulas = new Map();
  for (const p of itens) {
    const k = `${Math.floor(p.x / lado)},${Math.floor(p.z / lado)}`;
    (celulas.get(k) ?? celulas.set(k, []).get(k)).push(p);
  }
  return [...celulas.values()];
}

/** Aumenta o limite de uma malha que o shader desloca até `metros` para fora da forma original. */
function darFolga(geometry, metros) {
  geometry.computeBoundingSphere(); // em geometria nova o limite é null até alguém calcular
  geometry.boundingSphere.radius += metros;
}
// fim: celulas

export function apply({ THREE, scene }, estado) {
  const { itens, geo, mat, unico, bandeira } = estado;
  scene.remove(unico);
  // trecho: uso
  for (const lista of dividirEmCelulas(itens, CELULA)) scene.add(criarLote(THREE, geo, mat, lista)); // um InstancedMesh por célula, cada um com o próprio limite
  // fim: uso
  bandeira.geometry = malhaDoPano(THREE); // como uma malha que acaba de ser criada ou carregada: ainda sem limite
  try { darFolga(bandeira.geometry, VENTO); bandeira.frustumCulled = true; } catch (e) { estado.erro = e.message; }
}

/** Uma pedra já desenhada vai para o outro lado da câmera, e a câmera se vira para ela. Devolve os triângulos e o brilho do meio da tela, antes e depois. */
function moverPedra({ THREE, renderer, width, height }, { geo, mat, itens }) {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(5, 1, 0.1, 100), gl = renderer.getContext(), px = new Uint8Array(4), i = 0, ceu = new THREE.HemisphereLight(0xffffff, 0xffffff, 3), matriz = new THREE.Matrix4();
  const lote = criarLote(THREE, geo, mat, [{ ...itens[0], m: new THREE.Matrix4().makeTranslation(0, 0, -20) }]); cena.add(lote, ceu);
  const conta = () => { const n = renderer.info.render.triangles; renderer.render(cena, cam); gl.readPixels(width / 2, height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return { triangulos: renderer.info.render.triangles - n, brilho: px[0] }; };
  const antes = conta(); matriz.makeTranslation(0, 0, 20); cam.rotation.y = Math.PI;
  // trecho: mover
  lote.setMatrixAt(i, matriz);
  lote.instanceMatrix.needsUpdate = true;
  lote.computeBoundingSphere(); // sem isto o limite continua no lugar antigo, e a pedra some com ele
  // fim: mover
  return [antes, conta()];
}

/** Conta se a bandeira é desenhada olhando para frente e de costas. */
export function measure(ctx, estado) {
  const { THREE, camera } = ctx, { bandeira, erro } = estado;
  const tronco = new THREE.Frustum(), ve = (giro) => { const c = camera.clone(); c.rotateY(giro); c.updateMatrixWorld(); tronco.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); return !bandeira.frustumCulled || tronco.intersectsObject(bandeira); };
  bandeira.updateWorldMatrix(true, false);
  return { bandeiraNaFrente: ve(0), bandeiraDeCostas: ve(Math.PI), erroFolga: erro ?? '', pedraMovida: moverPedra(ctx, estado) };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'menos da metade dos triângulos', ok: depois.triangulos < antes.triangulos * 0.5, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'as chamadas não explodiram', ok: depois.chamadas < 100, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a imagem é a mesma', ok: dif.media < 0.002, detalhe: `diferença média ${(dif.media * 100).toFixed(3)}%` },
    { nome: 'folga em geometria recém-criada', ok: !depois.erroFolga && depois.bandeiraNaFrente && !depois.bandeiraDeCostas, detalhe: depois.erroFolga || `bandeira desenhada de frente: ${depois.bandeiraNaFrente}, de costas: ${depois.bandeiraDeCostas}` },
    { nome: 'a pedra movida aparece no lugar novo', ok: depois.pedraMovida.every((x) => x.triangulos === 180 && x.brilho > 40), detalhe: depois.pedraMovida.map((x) => `${x.triangulos} triângulos, brilho ${x.brilho}`).join(' → ') },
  ];
}
