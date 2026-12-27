// 6 mil pedras em volta da câmera. O frustum culling já está ligado nos dois casos; muda o tamanho do que ele consegue descartar.
export const meta = { titulo: 'Frustum culling', legendaAntes: '1 lote gigante', legendaDepois: 'dividido em células de 25 m' };
const N = 6000, RAIO = 150, CELULA = 25;

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xbfd3e6); scene.fog = new THREE.Fog(0xbfd3e6, 30, 150);
  scene.add(new THREE.HemisphereLight(0xeaf3ff, 0x6a604f, 2)); const sol = new THREE.DirectionalLight(0xfff0d8, 2.4); sol.position.set(5, 8, 3); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x9a9a78, roughness: 1 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const geo = new THREE.IcosahedronGeometry(0.6, 2), mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), o = new THREE.Object3D(), itens = [];
  for (let i = 0; i < N; i++) { const a = rng() * 6.283, d = 4 + Math.sqrt(rng()) * RAIO, e = 0.4 + rng() * 1.6; o.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); o.scale.set(e, e * 0.7, e); o.rotation.y = rng() * 6; o.updateMatrix(); itens.push({ m: o.matrix.clone(), x: o.position.x, z: o.position.z, c: new THREE.Color().setHSL(0.09, 0.1, 0.35 + rng() * 0.3) }); }
  const lote = (lista) => { const im = new THREE.InstancedMesh(geo, mat, lista.length); lista.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, p.c); }); im.computeBoundingSphere(); return im; };
  const unico = lote(itens); scene.add(unico);
  camera.position.set(0, 2.2, 0); camera.lookAt(0, 1.2, -20);
  return { itens, lote, unico };
}

export function apply({ scene }, { itens, lote, unico }) {
  const celulas = new Map();
  for (const p of itens) { const k = `${Math.floor(p.x / CELULA)},${Math.floor(p.z / CELULA)}`; (celulas.get(k) ?? celulas.set(k, []).get(k)).push(p); }
  scene.remove(unico);
  for (const lista of celulas.values()) scene.add(lote(lista)); // cada célula tem a própria bounding sphere
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'menos da metade dos triângulos', ok: depois.triangulos < antes.triangulos * 0.5, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'as chamadas não explodiram', ok: depois.chamadas < 100, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a imagem é a mesma', ok: dif.media < 0.002, detalhe: `diferença média ${(dif.media * 100).toFixed(3)}%` },
  ];
}
