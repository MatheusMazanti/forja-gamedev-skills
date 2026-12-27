// 80 estátuas detalhadas em fila. A versão usada depende da altura em pixels, não da distância fixa.
export const meta = { titulo: 'Level of detail', legendaAntes: 'tudo em detalhe máximo', legendaDepois: 'LOD por tamanho na tela' };

/** Distância a partir da qual um objeto de raio r ocupa menos que px pixels de altura. */
export const distanciaPara = (camera, alturaTela, r, px) => (2 * r * alturaTela) / (px * 2 * Math.tan((camera.fov * Math.PI) / 360));

export function setup({ THREE, scene, camera }) {
  scene.background = new THREE.Color(0xc9d4de); scene.fog = new THREE.Fog(0xc9d4de, 40, 160);
  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x6b6259, 2)); const sol = new THREE.DirectionalLight(0xffeed6, 2.6); sol.position.set(6, 8, 5); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x8f928c })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const mat = new THREE.MeshStandardMaterial({ color: 0xc8b090, roughness: 0.6 }), niveis = [[220, 32], [96, 14], [44, 8], [22, 5]].map(([a, b]) => new THREE.TorusKnotGeometry(0.8, 0.26, a, b)), malhas = [];
  for (let i = 0; i < 80; i++) { const m = new THREE.Mesh(niveis[0], mat); m.position.set((i % 2 ? 1 : -1) * (2 + (i % 4)), 1.3, 1 - Math.floor(i / 2) * 3); m.rotation.y = i; scene.add(m); malhas.push(m); }
  camera.position.set(0, 2.4, 7); camera.lookAt(0, 1.2, -12);
  return { malhas, niveis, mat };
}

export function apply({ THREE, scene, camera, height }, { malhas, niveis, mat }) {
  const limites = [0, 150, 70, 32]; // abaixo de 150, 70 e 32 px de altura, troca de nível
  for (const m of malhas) {
    const lod = new THREE.LOD(); lod.position.copy(m.position); lod.rotation.copy(m.rotation);
    niveis.forEach((g, i) => lod.addLevel(new THREE.Mesh(g, mat), i ? distanciaPara(camera, height, 1.1, limites[i]) : 0, 0.1)); // 10% de histerese evita piscar na fronteira
    scene.remove(m); scene.add(lod);
  }
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'corta mais de 80% dos triângulos', ok: depois.triangulos < antes.triangulos * 0.2, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'a imagem quase não muda', ok: dif.media < 0.006, detalhe: `diferença média ${(dif.media * 100).toFixed(2)}%` },
  ];
}
