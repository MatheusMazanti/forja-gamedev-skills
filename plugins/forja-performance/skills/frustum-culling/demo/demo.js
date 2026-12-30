// 6 mil pedras em volta da câmera. O frustum culling já está ligado nos dois casos; muda o tamanho do que ele consegue descartar.
export const meta = { titulo: 'Frustum culling', legendaAntes: '1 lote gigante', legendaDepois: 'dividido em células de 25 m' };
const N = 6000, RAIO = 150, CELULA = 25, VENTO = 7;

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xbfd3e6); scene.fog = new THREE.Fog(0xbfd3e6, 30, 150);
  scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x6a604f, 2)); const sol = new THREE.DirectionalLight(0xfff0d8, 2.4); sol.position.set(5, 8, 3); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x9a9a78, roughness: 1 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const geo = new THREE.IcosahedronGeometry(0.6, 2), mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), o = new THREE.Object3D(), itens = [];
  for (let i = 0; i < N; i++) { const a = rng() * 6.283, d = 4 + Math.sqrt(rng()) * RAIO, e = 0.4 + rng() * 1.6; o.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); o.scale.set(e, e * 0.7, e); o.rotation.y = rng() * 6; o.updateMatrix(); itens.push({ m: o.matrix.clone(), x: o.position.x, z: o.position.z, c: new THREE.Color().setHSL(0.09, 0.1, 0.35 + rng() * 0.3) }); }
  const lote = (lista) => criarLote(THREE, geo, mat, lista), unico = lote(itens); scene.add(unico);
  // Bandeira presa fora da tela, à esquerda. O vento, no shader, leva o pano 7 m para dentro dela.
  const pano = new THREE.MeshStandardMaterial({ color: 0xc0392b, side: THREE.DoubleSide, roughness: 0.8 });
  pano.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-cos(uv.x * 14.), .3, 1.));')
    .replace('#include <begin_vertex>', `vec3 transformed = position; transformed.x += uv.x * ${VENTO - 1}.; transformed.y += sin(uv.x * 14.) * .22 * uv.x;`); };
  const bandeira = new THREE.Mesh(malhaDoPano(THREE), pano); bandeira.position.set(-10.5, 3.9, -9); bandeira.frustumCulled = false; scene.add(bandeira); // o "conserto" comum: desligar o culling
  camera.position.set(0, 2.2, 0); camera.lookAt(0, 1.2, -20);
  return { itens, lote, unico, bandeira };
}

const malhaDoPano = (THREE) => new THREE.PlaneGeometry(1, 1.5, 48, 4);

function criarLote(THREE, geo, mat, lista) {
  const im = new THREE.InstancedMesh(geo, mat, lista.length);
  lista.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, p.c); });
  im.computeBoundingSphere(); // depois de posicionar as instâncias, e a cada mudança
  return im;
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

export function apply({ THREE, scene }, estado) {
  const { itens, lote, unico, bandeira } = estado;
  scene.remove(unico);
  for (const lista of dividirEmCelulas(itens, CELULA)) scene.add(lote(lista)); // um InstancedMesh por célula, cada um com a própria esfera
  bandeira.geometry = malhaDoPano(THREE); // como uma malha que acaba de ser criada ou carregada: ainda sem limite
  try { darFolga(bandeira.geometry, VENTO); bandeira.frustumCulled = true; } catch (e) { estado.erro = e.message; }
}

/** Conta se a bandeira é desenhada olhando para frente e de costas. */
export function measure({ THREE, camera }, { bandeira, erro }) {
  const tronco = new THREE.Frustum(), ve = (giro) => { const c = camera.clone(); c.rotateY(giro); c.updateMatrixWorld(); tronco.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); return !bandeira.frustumCulled || tronco.intersectsObject(bandeira); };
  bandeira.updateWorldMatrix(true, false);
  return { bandeiraNaFrente: ve(0), bandeiraDeCostas: ve(Math.PI), erroFolga: erro ?? '' };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'menos da metade dos triângulos', ok: depois.triangulos < antes.triangulos * 0.5, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'as chamadas não explodiram', ok: depois.chamadas < 100, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a imagem é a mesma', ok: dif.media < 0.002, detalhe: `diferença média ${(dif.media * 100).toFixed(3)}%` },
    { nome: 'folga em geometria recém-criada', ok: !depois.erroFolga && depois.bandeiraNaFrente && !depois.bandeiraDeCostas, detalhe: depois.erroFolga || `bandeira desenhada de frente: ${depois.bandeiraNaFrente}, de costas: ${depois.bandeiraDeCostas}` },
  ];
}
