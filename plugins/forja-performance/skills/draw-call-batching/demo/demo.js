import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 900 objetos de 3 formatos e 6 cores. Antes: 900 malhas. Depois: um BatchedMesh, que começa com 256 lugares e cresce.
export const meta = { titulo: 'Draw call batching', legendaAntes: '900 malhas', legendaDepois: '1 BatchedMesh' };

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xd8dde4); scene.fog = new THREE.Fog(0xd8dde4, 18, 60);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x77706a, 2)); const sol = new THREE.DirectionalLight(0xfff0dd, 2.4); sol.position.set(4, 8, 6); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x8a8d92 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const geos = [new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.CylinderGeometry(0.35, 0.35, 1, 20), new THREE.ConeGeometry(0.4, 1.1, 20)], cores = [0xc0503a, 0x3a78b5, 0xd6a531, 0x4b8f5a, 0x7a5aa0, 0xd9d4c8], malhas = [];
  for (let i = 0; i < 900; i++) { const g = Math.floor(rng() * 3), m = new THREE.Mesh(geos[g], new THREE.MeshStandardMaterial({ color: cores[Math.floor(rng() * 6)], roughness: 0.7 })); m.position.set((i % 30) * 1.3 - 19 + rng() * 0.4, 0.5, 4 - Math.floor(i / 30) * 1.4 + rng() * 0.4); m.rotation.y = rng() * 6; m.userData.g = g; scene.add(m); malhas.push(m); }
  camera.position.set(0, 4, 11); camera.lookAt(0, 0, -5);
  return { geos, malhas };
}

export function apply({ THREE, scene }, estado) {
  const { geos, malhas: objetos } = estado, material = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  // trecho: lote
  const vert = (lista) => lista.reduce((s, g) => s + g.attributes.position.count, 0);
  const ind = (lista) => lista.reduce((s, g) => s + g.index.count, 0);
  const [caixa, cilindro, cone] = geos;
  const lote = new THREE.BatchedMesh(256, vert([caixa, cilindro]), ind([caixa, cilindro]), material); // capacidade inicial: objetos, vértices, índices
  const ids = [caixa, cilindro].map((g) => lote.addGeometry(g)); // cada formato entra uma vez
  lote.setGeometrySize(vert(geos), ind(geos));                   // chegou um formato novo: abra espaço antes de adicionar
  ids.push(lote.addGeometry(cone));
  for (const o of objetos) {
    if (lote.instanceCount === lote.maxInstanceCount) lote.setInstanceCount(lote.maxInstanceCount * 2); // não cresce sozinho: addInstance daria erro
    o.updateMatrix();
    const i = lote.addInstance(ids[o.userData.g]);               // cada objeto aponta para um formato
    lote.setMatrixAt(i, o.matrix);
    lote.setColorAt(i, o.material.color);
    scene.remove(o);
  }
  scene.add(lote);
  // fim: lote
  estado.lote = lote;
}

/** Mexe em um lote pequeno e conta triângulos (caixa: 12, visível só dentro da tela). Depois compara três malhas soltas com a fusão delas. */
function depoisDeAgrupar(THREE, renderer) {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100), caixa = new THREE.BoxGeometry(), material = new THREE.MeshNormalMaterial(), m = new THREE.Matrix4(); cam.position.z = 6;
  const n = 96, alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4), info = renderer.info.render;
  const foto = () => { const { triangles, calls } = info; renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); renderer.setRenderTarget(null); return { triangulos: info.triangles - triangles, chamadas: info.calls - calls, px: px.slice() }; };
  const lote = new THREE.BatchedMesh(3, 24, 36, material), g = lote.addGeometry(caixa), [i, j] = [0, 1, 2].map((k) => { const id = lote.addInstance(g); lote.setMatrixAt(id, m.makeTranslation(k * 1.5 - 1.5, 0, 0)); return id; });
  cena.add(lote); const passos = [foto().triangulos];
  m.makeTranslation(500, 0, 0);
  // trecho: mexer
  lote.setMatrixAt(i, m);        // move
  // fim: mexer
  passos.push(foto().triangulos);
  // trecho: mexer
  lote.setVisibleAt(i, false);   // esconde, sem sair do lote
  // fim: mexer
  lote.setMatrixAt(i, m.makeTranslation(0, 1.5, 0)); passos.push(foto().triangulos); lote.setVisibleAt(i, true); passos.push(foto().triangulos);
  // trecho: mexer
  lote.deleteInstance(j);        // tira do lote: a próxima addInstance usa este lugar
  // fim: mexer
  passos.push(foto().triangulos); const reusou = lote.addInstance(g) === j;
  cena.remove(lote);
  const objetos = [caixa, new THREE.CylinderGeometry(0.4, 0.4, 1, 12), new THREE.ConeGeometry(0.4, 1, 12)].map((geo, k) => { const o = new THREE.Mesh(geo, material); o.position.x = k * 1.5 - 1.5; o.rotation.set(k, k, 0); return o; });
  cena.add(...objetos); const soltas = foto(); cena.remove(...objetos);
  // trecho: fundir
  const pecas = objetos.map((o) => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); }); // a posição de cada peça vai para os vértices
  const fundida = new THREE.Mesh(mergeGeometries(pecas), material);
  // fim: fundir
  cena.add(fundida); const juntas = foto(); alvo.dispose();
  return { passos, reusou, fundidas: [soltas.chamadas, juntas.chamadas], difFusao: soltas.px.reduce((s, x, k) => s + Math.abs(x - juntas.px[k]), 0) / soltas.px.length / 255 };
}

export function measure({ THREE, renderer }, { lote }) {
  if (!lote) return {};
  return { instancias: lote.instanceCount, capacidade: lote.maxInstanceCount, ...depoisDeAgrupar(THREE, renderer) };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'uma chamada no lugar de centenas', ok: depois.chamadas <= 3 && antes.chamadas > 500, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'o lote cresce de 256 até caber os 900 objetos', ok: depois.instancias === 900 && depois.capacidade >= 900, detalhe: `${depois.instancias} objetos, capacidade ${depois.capacidade}` },
    { nome: 'a imagem é a mesma', ok: dif.media < 0.003, detalhe: `diferença média ${(dif.media * 100).toFixed(3)}%` },
    { nome: 'mover, esconder e tirar um objeto do lote funciona', ok: depois.passos?.join() === '36,24,24,36,24' && depois.reusou, detalhe: `triângulos: ${depois.passos?.join(', ')}; lugar reaproveitado: ${depois.reusou}` },
    { nome: 'fundidas, as malhas dão a mesma imagem em uma chamada', ok: depois.fundidas?.join() === '3,1' && depois.difFusao < 0.002, detalhe: `${depois.fundidas?.join(' → ')} chamadas, diferença média ${(depois.difFusao * 100).toFixed(3)}%` },
  ];
}
