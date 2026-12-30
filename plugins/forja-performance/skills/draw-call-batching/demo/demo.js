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
  estado.lote = lote;
}

export function measure(ctx, { lote }) { return { instancias: lote?.instanceCount ?? 0, capacidade: lote?.maxInstanceCount ?? 0 }; }

export function check({ antes, depois, dif }) {
  return [
    { nome: 'uma chamada no lugar de centenas', ok: depois.chamadas <= 3 && antes.chamadas > 500, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'o lote cresce de 256 até caber os 900 objetos', ok: depois.instancias === 900 && depois.capacidade >= 900, detalhe: `${depois.instancias} objetos, capacidade ${depois.capacidade}` },
    { nome: 'a imagem é a mesma', ok: dif.media < 0.003, detalhe: `diferença média ${(dif.media * 100).toFixed(3)}%` },
  ];
}
