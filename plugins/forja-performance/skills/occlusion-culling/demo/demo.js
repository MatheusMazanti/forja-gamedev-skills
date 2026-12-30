// Cidade vista da rua: quase tudo está atrás da primeira fileira de prédios. O PVS é assado por célula e testado em um passeio.
export const meta = { titulo: 'Occlusion culling', legendaAntes: 'tudo dentro do campo de visão', legendaDepois: 'só o que aparece (PVS)' };

/**
 * PVS: quais objetos aparecem de uma célula. Pinta cada objeto com uma cor-código e lê a imagem
 * em 4 direções, a partir de vários pontos da célula. Rode ao construir a fase e guarde a lista.
 */
// trecho: pvs
export function calcularPVS(THREE, renderer, objetos, pontos, px = 512) {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(100, 1, 0.1, 500);
  cena.background = new THREE.Color(0); // 0 é o fundo, por isso o código de cada objeto é índice + 1
  const alvo = new THREE.WebGLRenderTarget(px, px); // 8 bits e sem antialias: misturar cores criaria códigos falsos
  const buf = new Uint8Array(px * px * 4), visiveis = new Set();
  objetos.forEach((o, i) => {
    const id = i + 1, codigo = new THREE.Color((id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255);
    const pintar = (original) => new THREE.MeshBasicMaterial({ color: codigo, side: original.side }); // o mesmo lado: a placa DoubleSide conta também vista por trás
    o.updateWorldMatrix(true, true);
    const copiar = (m) => { // prédio que vem de um GLB costuma ser um Group com as malhas dentro
      if (m.isMesh) {
        const material = Array.isArray(m.material) ? m.material.map(pintar) : pintar(m.material);
        const copia = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, material, m.count) : new THREE.Mesh(m.geometry, material);
        if (m.isInstancedMesh) copia.instanceMatrix = m.instanceMatrix;
        copia.matrixAutoUpdate = false; copia.matrix.copy(m.matrixWorld);
        cena.add(copia);
      }
      for (const filho of m.children) if (filho.visible) copiar(filho); // o que está escondido, como o colisor ou a pasta dele, não tapa a vista
    };
    copiar(o);
  });
  for (const p of pontos) for (let d = 0; d < 4; d++) {
    cam.position.copy(p); cam.rotation.set(0, (d * Math.PI) / 2, 0);
    renderer.setRenderTarget(alvo); renderer.render(cena, cam);
    renderer.readRenderTargetPixels(alvo, 0, 0, px, px, buf);
    for (let i = 0; i < buf.length; i += 4) { const id = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16); if (id) visiveis.add(id - 1); }
  }
  renderer.setRenderTarget(null); alvo.dispose(); cena.traverse((o) => [o.material].flat().forEach((m) => m?.dispose()));
  return visiveis;
}
// fim: pvs

export function setup({ THREE, scene, camera, rng }) {
  scene.background = new THREE.Color(0xc8d2de); scene.fog = new THREE.Fog(0xc8d2de, 30, 160);
  scene.add(new THREE.HemisphereLight(0xf0f5ff, 0x6a625a, 2.2)); const sol = new THREE.DirectionalLight(0xffe8c8, 2.2); sol.position.set(6, 9, 4); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x5e6066 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const predios = [];
  for (let x = -8; x < 8; x++) for (let z = -16; z < 2; z++) { const h = 6 + rng() * 14, m = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7, 4, 8, 4), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.06 + rng() * 0.05, 0.2, 0.4 + rng() * 0.25), roughness: 0.9 })); m.position.set(x * 10 + 5, h / 2, z * 10 + 5); scene.add(m); predios.push(m); }
  camera.position.set(0, 1.8, 14); camera.lookAt(0.6, 3, -10);
  return { predios };
}

// trecho: celulas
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
// fim: celulas

// trecho: jogo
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
// fim: jogo

export function apply({ THREE, renderer, camera }, estado) {
  const celulas = [2, 1, 0, -1, -2, -3, -4].map((z) => [0, z]); // a rua, de z = 20 a z = -40
  const arquivo = JSON.stringify(assarCelulas(THREE, renderer, estado.predios, celulas, camera.position.y, 1.2)); // no build
  estado.pvs = JSON.parse(arquivo);                                                                              // no carregamento
  mostrarVisiveis(estado.pvs, camera.position, estado.predios);
}

/** Um objeto de cada tipo em volta de um ponto. Devolve os nomes dos que entraram na lista. */
function listaPorTipo(THREE, renderer) {
  const caixa = new THREE.BoxGeometry(2, 2, 2), parede = new THREE.PlaneGeometry(6, 6), pintura = (side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ side });
  const em = (o, nome, x, z, giro = 0) => { o.name = nome; o.position.set(x, 1, z); o.rotation.y = giro; return o; };
  const grupo = new THREE.Group(), colisor = new THREE.Mesh(caixa, pintura()), copias = new THREE.InstancedMesh(caixa, pintura(), 2);
  colisor.visible = false; colisor.scale.setScalar(2); colisor.position.set(-4, 0, 8); grupo.add(new THREE.Mesh(caixa, pintura()), colisor); // o colisor escondido fica entre a câmera e a placa
  const pasta = new THREE.Group(), dentro = colisor.clone(); pasta.visible = false; dentro.visible = true; dentro.position.set(0, 0, 12); grupo.add(pasta.add(dentro)); // e a pasta escondida, entre a câmera e as cópias
  copias.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 8)); copias.setMatrixAt(1, new THREE.Matrix4().makeTranslation(2, 0, 8));
  const objetos = [
    em(grupo, 'grupo', 0, -8), em(new THREE.Mesh(parede, pintura()), 'muro visto por trás', 0, -5, Math.PI), // muro de um lado só não aparece por trás, nem tapa o grupo
    em(new THREE.Mesh(parede, pintura(THREE.DoubleSide)), 'placa vista por trás', -8, 0, -Math.PI / 2),
    em(copias, 'cópias', 0, 0),
    em(new THREE.Mesh(caixa, [0, 1, 2, 3, 4, 5].map(() => pintura())), 'caixa de 6 materiais', 5, 0), em(new THREE.Mesh(caixa, pintura()), 'escondida', 12, 0),
  ];
  const fundo = renderer.getClearColor(new THREE.Color()); renderer.setClearColor(new THREE.Color(6 / 255, 0, 0)); // o jogo tem cor de fundo própria: aqui, a do código da caixa escondida
  const lista = [...calcularPVS(THREE, renderer, objetos, [new THREE.Vector3(0, 1, 0)])].sort().map((i) => objetos[i].name).join(', ');
  renderer.setClearColor(fundo); return lista;
}

// Passeio de 49 m pela rua, girando 360° a cada 3,5 m. Em cada parada, compara a imagem com a da cidade inteira.
export function measure({ THREE, renderer, scene, camera }, { predios, pvs }) {
  if (!pvs) return {};
  const alvo = new THREE.WebGLRenderTarget(320, 180), n = 320 * 180 * 4, cheia = new Uint8Array(n), cortada = new Uint8Array(n), cam = camera.clone(), r = { paradas: 0, pior: 0, chamadasCheia: 0, chamadasPVS: 0, porTipo: listaPorTipo(THREE, renderer) };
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
    { nome: 'grupo, placa vista por trás e cópias entram na lista', ok: depois.porTipo === 'grupo, placa vista por trás, cópias, caixa de 6 materiais', detalhe: depois.porTipo },
    { nome: 'fora das células assadas, tudo aparece', ok: depois.escondidosFora === 0, detalhe: `${depois.escondidosFora} escondidos` },
  ];
}
