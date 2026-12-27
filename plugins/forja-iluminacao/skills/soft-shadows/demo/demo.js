// Carros flutuando contra carros no chão. Sol baixo projeta a floresta na pista.
export const meta = { titulo: 'Soft shadows', legendaAntes: 'sem sombra', legendaDepois: 'sombra suave, sol baixo' };

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0xe9c9a6);
  scene.fog = new THREE.Fog(0xe9c9a6, 25, 70);
  scene.add(new THREE.HemisphereLight(0xbcd0ee, 0x8a7a70, 1.3));
  const sol = new THREE.DirectionalLight(0xffc98a, 3.4);
  sol.position.set(-15, 7, -5); // ~24° acima do horizonte
  scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: 0xc9c6c4, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; scene.add(chao);
  scene.add(util.floresta(130, rng, { largura: 5.5, espalha: 13, fundo: 50 }));
  const a = util.carro(0xd8641e); a.position.set(0, 0, 0.6); const b = util.carro(0x2b5fc4); b.position.set(-1.6, 0, -8); scene.add(a, b);
  camera.position.set(1, 3.6, 8); camera.lookAt(0, 0.2, -3);
  return { sol };
}

export function apply({ THREE, scene, renderer }, { sol }) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 });
  sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.radius = 4;          // em texels: 4 × (36 m / 2048) ≈ 7 cm de penumbra
  sol.shadow.normalBias = 0.03;   // em metros; tira listras sem descolar a sombra
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'há sombra na pista', ok: dif.fracMudou > 0.12 && depois.luzMedia < antes.luzMedia, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels escureceram` },
    { nome: 'a sombra não ficou preta', ok: depois.fracPreta < 0.03, detalhe: `${(depois.fracPreta * 100).toFixed(1)}% preto` },
    { nome: 'custo: a cena é desenhada de novo do ponto de vista do sol', ok: depois.chamadas > antes.chamadas, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
