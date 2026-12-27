// Pista depois da chuva: mesma cor e mesma geometria. Só a roughness deixa de ser um número único.
export const meta = { titulo: 'Roughness maps', legendaAntes: 'roughness única (0,75)', legendaDepois: 'roughness map' };

export function setup({ THREE, scene, camera, util }) {
  const sol = [0.15, 0.2, -1];
  scene.background = scene.environment = util.ceuHDR({ direcao: sol, sol: 30 });
  scene.environmentIntensity = 0.8;
  const luz = new THREE.DirectionalLight(0xffd9ad, 2.2);
  luz.position.set(...sol).multiplyScalar(20);
  scene.add(luz);
  const cor = util.textura(512, (u, v) => { const g = 0.2 + 0.1 * util.fbm(u, v, 6) + 0.07 * util.ruido(u, v, 128); return [g, g, g * 1.03]; }, { cor: true });
  cor.repeat.set(2, 4);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(14, 28), new THREE.MeshStandardMaterial({ map: cor, roughness: 0.75 }));
  chao.rotation.x = -Math.PI / 2; chao.position.z = -6;
  scene.add(chao);
  for (const x of [-4.5, 4.5]) for (let i = 0; i < 4; i++) {
    const poste = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 0.25), new THREE.MeshStandardMaterial({ color: 0x26221f }));
    poste.position.set(x, 1.7, 2 - i * 5);
    scene.add(poste);
  }
  camera.position.set(0, 1.5, 6.5);
  camera.lookAt(0, 0.35, -4);
  return { chao };
}

export function apply({ util }, { chao }) {
  // Poça onde o terreno é baixo: borda estreita (0,06 de transição) separa molhado de seco.
  const rough = util.textura(512, (u, v) => {
    const baixo = util.fbm(u, v, 4, 5, 11), seco = Math.min(1, Math.max(0, (baixo - 0.47) / 0.06));
    const r = 0.06 + (0.78 + 0.14 * util.ruido(u, v, 96)) * seco;
    return [0, r, 0]; // o three.js lê roughness do canal verde
  });
  rough.repeat.set(2, 4);
  chao.material.roughnessMap = rough;
  chao.material.roughness = 1; // o valor multiplica o mapa
  chao.material.needsUpdate = true;
}

// Contraste entre vizinhos na metade de baixo da imagem, onde está a pista.
const contraste = (px, w, h) => {
  let s = 0, n = 0;
  for (let y = h >> 1; y < h; y++) for (let x = 1; x < w; x++, n++) s += Math.abs(px[(y * w + x) * 4 + 1] - px[(y * w + x - 1) * 4 + 1]);
  return s / n;
};

export function check({ antes, depois, dif, pxAntes, pxDepois, width, height }) {
  const a = contraste(pxAntes, width, height), d = contraste(pxDepois, width, height);
  return [
    { nome: 'molhado e seco se separam', ok: d > a * 1.4 && dif.fracMudou > 0.2, detalhe: `contraste na pista ${a.toFixed(2)} → ${d.toFixed(2)}` },
    { nome: 'só um mapa a mais', ok: depois.texturas - antes.texturas === 1, detalhe: `+${depois.texturas - antes.texturas} textura` },
    { nome: 'mesma geometria', ok: antes.triangulos === depois.triangulos },
  ];
}
