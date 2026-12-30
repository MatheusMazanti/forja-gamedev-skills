// Cidade vista da rua: quase tudo está atrás da primeira fileira de prédios. O PVS é assado por célula e testado em um passeio.
export const meta = { titulo: 'Occlusion culling', legendaAntes: 'tudo dentro do campo de visão', legendaDepois: 'só o que aparece (PVS)' };

/**
 * PVS: quais objetos aparecem de uma célula. Pinta cada objeto com uma cor-código e lê a imagem
 * em 4 direções, a partir de vários pontos da célula. Rode ao construir a fase e guarde a lista.
 */
export function calcularPVS(THREE, renderer, objetos, pontos, px = 512) {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(100, 1, 0.1, 500);
  cena.background = new THREE.Color(0); // 0 é o fundo, por isso o código de cada objeto é índice + 1
  const alvo = new THREE.WebGLRenderTarget(px, px); // 8 bits e sem antialias: misturar cores criaria códigos falsos
  const buf = new Uint8Array(px * px * 4), visiveis = new Set();
  objetos.forEach((o, i) => {
    const id = i + 1, codigo = new THREE.Vector3(id & 255, (id >> 8) & 255, (id >> 16) & 255).divideScalar(255);
    const copia = new THREE.Mesh(o.geometry, new THREE.ShaderMaterial({ uniforms: { codigo: { value: codigo } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 codigo; void main(){ gl_FragColor = vec4(codigo, 1.); }' }));
    o.updateWorldMatrix(true, false); copia.matrixAutoUpdate = false; copia.matrix.copy(o.matrixWorld);
    cena.add(copia);
  });
  for (const p of pontos) for (let d = 0; d < 4; d++) {
    cam.position.copy(p); cam.rotation.set(0, (d * Math.PI) / 2, 0);
    renderer.setRenderTarget(alvo); renderer.render(cena, cam);
    renderer.readRenderTargetPixels(alvo, 0, 0, px, px, buf);
    for (let i = 0; i < buf.length; i += 4) { const id = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16); if (id) visiveis.add(id - 1); }
  }
  renderer.setRenderTarget(null); alvo.dispose(); cena.traverse((o) => o.material?.dispose());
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

const LADO = 10; // metros por célula; o centro da célula 0,0 fica em (0, 0)
const indice = (p) => [Math.round(p.x / LADO), Math.round(p.z / LADO)];

/** Assa a lista de cada célula por onde o jogador passa. Amostra o centro e a borda, onde a visão muda mais. */
export function assarCelulas(THREE, renderer, objetos, celulas, altura, folga) {
  const pvs = {}, borda = LADO / 2;
  for (const [cx, cz] of celulas) {
    const pontos = [[0, 0], [folga, borda], [-folga, borda], [folga, -borda], [-folga, -borda]].map(([x, z]) => new THREE.Vector3(cx * LADO + x, altura, cz * LADO + z));
    pvs[`${cx},${cz}`] = [...calcularPVS(THREE, renderer, objetos, pontos)]; // vetor, e não Set, para caber em JSON
  }
  return pvs;
}

/** Objetos da célula atual e das 8 vizinhas, ou null se o jogador saiu das células assadas. */
export function visiveisDe(pvs, posicao) {
  const [cx, cz] = indice(posicao), uniao = new Set();
  if (!pvs[`${cx},${cz}`]) return null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const i of pvs[`${cx + dx},${cz + dz}`] ?? []) uniao.add(i);
  return uniao;
}

export function mostrarVisiveis(pvs, posicao, objetos) {
  const v = visiveisDe(pvs, posicao);
  objetos.forEach((o, i) => { o.visible = !v || v.has(i); }); // fora do mapa assado, mostra tudo: lento é melhor que buraco
}

export function apply({ THREE, renderer, camera }, estado) {
  const celulas = [2, 1, 0, -1, -2, -3, -4].map((z) => [0, z]); // a rua, de z = 20 a z = -40
  const arquivo = JSON.stringify(assarCelulas(THREE, renderer, estado.predios, celulas, camera.position.y, 1.2)); // no build
  estado.pvs = JSON.parse(arquivo);                                                                              // no carregamento
  mostrarVisiveis(estado.pvs, camera.position, estado.predios);
}

// Passeio de 49 m pela rua, girando 360° a cada 3,5 m. Em cada parada, compara a imagem com a da cidade inteira.
export function measure({ THREE, renderer, scene, camera }, { predios, pvs }) {
  if (!pvs) return {};
  const alvo = new THREE.WebGLRenderTarget(320, 180), n = 320 * 180 * 4, cheia = new Uint8Array(n), cortada = new Uint8Array(n), cam = camera.clone(), r = { paradas: 0, pior: 0, chamadasCheia: 0, chamadasPVS: 0 };
  const foto = (px) => { const c = renderer.info.render.calls; renderer.setRenderTarget(alvo); renderer.render(scene, cam); renderer.readRenderTargetPixels(alvo, 0, 0, 320, 180, px); renderer.setRenderTarget(null); return renderer.info.render.calls - c; };
  for (let i = 0; i < 60; i++) {
    cam.position.set(Math.sin(i) * 1.2, 1.8, 14 - Math.floor(i / 4) * 3.5); cam.rotation.set(0, (i % 4) * Math.PI / 2, 0); // 15 pontos, 4 direções em cada
    predios.forEach((o) => { o.visible = true; }); r.chamadasCheia += foto(cheia);
    mostrarVisiveis(pvs, cam.position, predios); r.chamadasPVS += foto(cortada);
    let mudou = 0; for (let k = 0; k < n; k += 4) if (Math.abs(cheia[k] - cortada[k]) + Math.abs(cheia[k + 1] - cortada[k + 1]) + Math.abs(cheia[k + 2] - cortada[k + 2]) > 15) mudou++;
    r.pior = Math.max(r.pior, mudou / (n / 4)); r.paradas++;
  }
  mostrarVisiveis(pvs, { x: 500, z: 500 }, predios); r.escondidosFora = predios.filter((o) => !o.visible).length;
  mostrarVisiveis(pvs, camera.position, predios); alvo.dispose();
  return r;
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'menos da metade das chamadas', ok: depois.chamadas < antes.chamadas * 0.5, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'nada visível sumiu', ok: dif.fracMudou < 0.002, detalhe: `${(dif.fracMudou * 100).toFixed(2)}% dos pixels mudaram` },
    { nome: 'nada some no passeio inteiro pela rua', ok: depois.paradas === 60 && depois.pior < 0.0001, detalhe: `pior de ${depois.paradas} fotos: ${(depois.pior * 100).toFixed(2)}% dos pixels` },
    { nome: 'as chamadas também caem no passeio', ok: depois.chamadasPVS < depois.chamadasCheia * 0.5, detalhe: `${depois.chamadasCheia} → ${depois.chamadasPVS} na soma das fotos` },
    { nome: 'fora das células assadas, tudo aparece', ok: depois.escondidosFora === 0, detalhe: `${depois.escondidosFora} escondidos` },
  ];
}
