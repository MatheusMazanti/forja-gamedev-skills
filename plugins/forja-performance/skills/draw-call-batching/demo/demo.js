// 900 objetos de 3 formatos e 6 cores. Antes: 900 malhas. Depois: um BatchedMesh.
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

export function apply({ THREE, scene }, { geos, malhas }) {
  const vert = geos.reduce((s, g) => s + g.attributes.position.count, 0), ind = geos.reduce((s, g) => s + g.index.count, 0);
  const lote = new THREE.BatchedMesh(malhas.length, vert, ind, new THREE.MeshStandardMaterial({ roughness: 0.7 })); // capacidade fixa: objetos, vértices, índices
  const ids = geos.map((g) => lote.addGeometry(g));
  for (const m of malhas) { m.updateMatrix(); const i = lote.addInstance(ids[m.userData.g]); lote.setMatrixAt(i, m.matrix); lote.setColorAt(i, m.material.color); scene.remove(m); }
  scene.add(lote);
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'uma chamada no lugar de centenas', ok: depois.chamadas <= 3 && antes.chamadas > 500, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a imagem é a mesma', ok: dif.media < 0.003, detalhe: `diferença média ${(dif.media * 100).toFixed(3)}%` },
  ];
}
