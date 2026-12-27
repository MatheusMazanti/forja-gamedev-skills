// Mesmos objetos. Antes: céu de cor única e luz ambiente genérica. Depois: céu HDR ilumina, reflete e define o sol.
export const meta = { titulo: 'HDRI sky', legendaAntes: 'cor de fundo + ambiente', legendaDepois: 'céu HDR + sol alinhado' };

/** Acha a direção do ponto mais brilhante de um equiretangular float, na convenção do three.js. */
export function direcaoDoSol(THREE, textura) {
  const { data, width: w, height: h } = textura.image;
  let max = -1, ix = 0, iy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (l > max) { max = l; ix = x; iy = y; }
  }
  const fi = ((ix + 0.5) / w) * 2 * Math.PI - Math.PI, v = (iy + 0.5) / h, lat = ((textura.flipY ? 1 - v : v) - 0.5) * Math.PI; // .hdr carregado vem com flipY
  return new THREE.Vector3(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi));
}

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x9ec3dc);
  const ambiente = new THREE.AmbientLight(0xffffff, 1.4);
  const luz = new THREE.DirectionalLight(0xffffff, 1.5); luz.position.set(3, 8, 5);
  scene.add(ambiente, luz);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.8 }));
  chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(90, rng));
  const carro = util.carro(); carro.position.set(-0.4, 0, 0); carro.rotation.y = 0.35; scene.add(carro);
  const bola = new THREE.Mesh(new THREE.SphereGeometry(0.7, 48, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 }));
  bola.position.set(2.4, 0.7, 1.4); scene.add(bola);
  camera.position.set(0.8, 1.9, 6.6); camera.lookAt(0.3, 1.1, -2);
  return { ambiente, luz };
}

export function apply({ THREE, scene, util }, { ambiente, luz }) {
  const ceu = util.ceuHDR({ direcao: [0.55, 0.16, -0.8], sol: 300, topo: [0.16, 0.22, 0.5], horizonte: [1.5, 0.75, 0.4], chao: [0.35, 0.33, 0.4], corSol: [1, 0.62, 0.32], w: 512, h: 256 });
  scene.background = scene.environment = ceu; // o renderer converte em PMREM sozinho
  scene.remove(ambiente);                     // o céu substitui a luz ambiente
  luz.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(30);
  luz.color.set(0xffb066); luz.intensity = 3;
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'a luz da cena inteira mudou', ok: dif.fracMudou > 0.8, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'há mais contraste', ok: depois.luzDesvio > antes.luzDesvio, detalhe: `${antes.luzDesvio.toFixed(3)} → ${depois.luzDesvio.toFixed(3)}` },
    { nome: 'nenhum objeto novo', ok: depois.geometrias <= antes.geometrias + 2, detalhe: `${antes.geometrias} → ${depois.geometrias}` },
  ];
}
