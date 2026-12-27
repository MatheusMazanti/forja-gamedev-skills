// Cidade vista da rua: quase tudo está atrás da primeira fileira de prédios.
export const meta = { titulo: 'Occlusion culling', legendaAntes: 'tudo dentro do campo de visão', legendaDepois: 'só o que aparece (PVS)' };

/**
 * PVS: quais objetos aparecem de uma célula. Pinta cada objeto com uma cor-código e lê a imagem
 * em 4 direções, a partir de vários pontos da célula. Rode ao construir a fase e guarde a lista.
 */
export function calcularPVS(THREE, renderer, objetos, pontos, px = 256) {
  const cena = new THREE.Scene(); cena.background = new THREE.Color(0);
  const cam = new THREE.PerspectiveCamera(100, 1, 0.1, 500), alvo = new THREE.WebGLRenderTarget(px, px), buf = new Uint8Array(px * px * 4), visiveis = new Set();
  objetos.forEach((o, i) => { const id = i + 1, m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector3((id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255) } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.); }' });
    const c = new THREE.Mesh(o.geometry, m); c.matrixAutoUpdate = false; o.updateWorldMatrix(true, false); c.matrix.copy(o.matrixWorld); cena.add(c); });
  for (const p of pontos) for (let d = 0; d < 4; d++) {
    cam.position.copy(p); cam.rotation.set(0, (d * Math.PI) / 2, 0);
    renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, px, px, buf);
    for (let i = 0; i < buf.length; i += 4) { const id = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16); if (id) visiveis.add(id - 1); }
  }
  renderer.setRenderTarget(null); alvo.dispose(); cena.traverse((o) => o.material?.dispose?.());
  return visiveis;
}

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xc8d2de); scene.fog = new THREE.Fog(0xc8d2de, 30, 160);
  scene.add(new THREE.HemisphereLight(0xf0f5ff, 0x6a625a, 2.2)); const sol = new THREE.DirectionalLight(0xffe8c8, 2.2); sol.position.set(6, 9, 4); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x5e6066 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const predios = [];
  for (let x = -8; x < 8; x++) for (let z = -16; z < 2; z++) { const h = 6 + rng() * 14, m = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7, 4, 8, 4), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.06 + rng() * 0.05, 0.2, 0.4 + rng() * 0.25), roughness: 0.9 })); m.position.set(x * 10 + 5, h / 2, z * 10 + 5); scene.add(m); predios.push(m); }
  camera.position.set(0, 1.8, 14); camera.lookAt(0.6, 3, -10);
  return { predios };
}

export function apply({ THREE, renderer, camera }, { predios }) {
  const p = camera.position, pontos = [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => new THREE.Vector3(p.x + a, p.y, p.z + b));
  const visiveis = calcularPVS(THREE, renderer, predios, pontos);
  predios.forEach((m, i) => { m.visible = visiveis.has(i); });
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'menos da metade das chamadas', ok: depois.chamadas < antes.chamadas * 0.5, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'nada visível sumiu', ok: dif.fracMudou < 0.002, detalhe: `${(dif.fracMudou * 100).toFixed(2)}% dos pixels mudaram` },
  ];
}
