// Cena HDR com sol, metal e chamas muito acima de 1,0. Sem curva, tudo que passa de 1 vira branco chapado.
export const meta = { titulo: 'Tone mapping', legendaAntes: 'corte em 1,0', legendaDepois: 'ACES filmic' };

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.NoToneMapping;
  scene.background = scene.environment = util.ceuHDR({ direcao: [0.25, 0.14, -1], sol: 60, topo: [0.35, 0.4, 0.8], horizonte: [2.6, 1.3, 0.55], corSol: [3, 1.8, 0.8], w: 512, h: 256 });
  const sol = new THREE.DirectionalLight(0xffb070, 5); sol.position.set(5, 3, -8); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x77726c, roughness: 0.45 }));
  chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(70, rng));
  const c = util.carro(0x1f55d0); scene.add(c);
  for (const x of [-0.5, 0.5]) for (let i = 0; i < 3; i++) { // chama em três camadas de intensidade
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.2 - i * 0.055, 1.6 - i * 0.4, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color([2.2, 5, 12][i], [0.7, 2, 9][i], [0.12, 0.5, 6][i]) }));
    m.rotation.x = Math.PI / 2; m.position.set(x, 0.5, 2.8 - i * 0.18 + i * 0.001); m.renderOrder = i; m.material.depthTest = i === 0; scene.add(m);
  }
  camera.position.set(1.2, 2, 7); camera.lookAt(0, 1, -2);
}

export function apply({ THREE, renderer }) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
}

// Mede as três curvas mais usadas na mesma cena, para a tabela da skill.
export function measure({ THREE, renderer, scene, camera, width, height }) {
  const antes = [renderer.toneMapping, renderer.toneMappingExposure], c = document.createElement('canvas'); c.width = width; c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true }), r = {};
  for (const [nome, tipo] of [['Corte', THREE.NoToneMapping], ['ACES', THREE.ACESFilmicToneMapping], ['AgX', THREE.AgXToneMapping], ['Neutral', THREE.NeutralToneMapping]]) {
    renderer.toneMapping = tipo; renderer.toneMappingExposure = 0.8; renderer.render(scene, camera); g.drawImage(renderer.domElement, 0, 0);
    const p = g.getImageData(0, 0, width, height).data; let e = 0, s = 0; const n = p.length / 4;
    for (let i = 0; i < p.length; i += 4) { const mx = Math.max(p[i], p[i + 1], p[i + 2]), mn = Math.min(p[i], p[i + 1], p[i + 2]); if (mx >= 254) e++; s += mx ? (mx - mn) / mx : 0; }
    r[`canalEstourado${nome}`] = +(e / n * 100).toFixed(1); r[`saturacao${nome}`] = +(s / n).toFixed(3);
  }
  [renderer.toneMapping, renderer.toneMappingExposure] = antes; renderer.render(scene, camera);
  return r;
}

export function check({ antes, depois }) {
  return [
    { nome: 'a imagem final perdeu o branco chapado', ok: depois.fracEstourada < antes.fracEstourada * 0.6, detalhe: `${(antes.fracEstourada * 100).toFixed(1)}% → ${(depois.fracEstourada * 100).toFixed(1)}% dos pixels` },
    { nome: 'sobra detalhe onde antes era branco', ok: depois.canalEstouradoACES < depois.canalEstouradoCorte * 0.5, detalhe: `canal no máximo: corte ${depois.canalEstouradoCorte}%, ACES ${depois.canalEstouradoACES}%, AgX ${depois.canalEstouradoAgX}%, Neutral ${depois.canalEstouradoNeutral}%` },
    { nome: 'saturação por curva', ok: depois.saturacaoAgX < depois.saturacaoACES, detalhe: `ACES ${depois.saturacaoACES}, AgX ${depois.saturacaoAgX}, Neutral ${depois.saturacaoNeutral}` },
  ];
}
