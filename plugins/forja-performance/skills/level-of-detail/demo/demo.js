// 80 estátuas detalhadas em fila. A versão usada depende da altura em pixels, não da distância fixa.
// O teste também anda com a câmera: balança em cima da fronteira (não pode piscar) e avança 20 m (a troca não pode saltar).
export const meta = { titulo: 'Level of detail', legendaAntes: 'tudo em detalhe máximo', legendaDepois: 'LOD por tamanho na tela' };

export function setup({ THREE, scene, camera }) {
  scene.background = new THREE.Color(0xc9d4de); scene.fog = new THREE.Fog(0xc9d4de, 40, 160);
  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x6b6259, 2)); const sol = new THREE.DirectionalLight(0xffeed6, 2.6); sol.position.set(6, 8, 5); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x8f928c })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const mat = new THREE.MeshStandardMaterial({ color: 0xc8b090, roughness: 0.6 }), niveis = [[220, 32], [96, 14], [44, 8], [22, 5]].map(([a, b]) => new THREE.TorusKnotGeometry(0.8, 0.26, a, b)), malhas = [];
  for (let i = 0; i < 80; i++) { const m = new THREE.Mesh(niveis[0], mat); m.position.set((i % 2 ? 1 : -1) * (2 + (i % 4)), 1.3, 1 - Math.floor(i / 2) * 3); m.rotation.y = i; scene.add(m); malhas.push(m); }
  camera.position.set(0, 2.4, 7); camera.lookAt(0, 1.2, -12);
  return { malhas, niveis, mat };
}

// trecho: lod
/** Distância a partir da qual um objeto de raio r ocupa menos que px pixels de altura. */
export const distanciaPara = (camera, alturaTela, r, px) => (2 * r * alturaTela) / (px * 2 * Math.tan((camera.fov * Math.PI) / 360));

const LIMITES = [0, 150, 70, 32], HISTERESE = 0.1; // troca abaixo de 150, 70 e 32 px de altura, com 10% de folga na volta

export function criarLOD(THREE, camera, alturaTela, raio, niveis, material) {
  const lod = new THREE.LOD();
  niveis.forEach((geo, i) => {
    const distancia = i ? distanciaPara(camera, alturaTela, raio, LIMITES[i]) : 0;
    lod.addLevel(new THREE.Mesh(geo, material), distancia, HISTERESE); // sem histerese, o objeto na fronteira pisca
  });
  return lod; // o renderer chama lod.update(camera) sozinho
}
// fim: lod

export function apply({ THREE, scene, camera, height }, estado) {
  estado.lods = estado.malhas.map((m) => {
    const lod = criarLOD(THREE, camera, height, 1.1, estado.niveis, estado.mat);
    lod.position.copy(m.position); lod.rotation.copy(m.rotation); scene.remove(m); scene.add(lod);
    return lod;
  });
}

/** Altura, em pixels, de uma bola de raio 1,1 na distância em que o primeiro nível troca. */
function alturaNaTroca({ THREE, renderer, camera, width, height }, distancia) {
  const cena = new THREE.Scene(), cam = camera.clone(), alvo = new THREE.WebGLRenderTarget(width, height), px = new Uint8Array(height * 4);
  cena.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 48), new THREE.MeshBasicMaterial())); cam.position.set(0, 0, distancia); cam.rotation.set(0, 0, 0);
  renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, width / 2, 0, 1, height, px); renderer.setRenderTarget(null); alvo.dispose();
  return px.filter((x, i) => i % 4 === 0 && x > 128).length;
}

export function measure(ctx, { lods }) {
  if (!lods) return {};
  const { THREE, renderer, scene, camera, width, height } = ctx, cam = camera.clone(), r = { alturaNaTroca: alturaNaTroca(ctx, lods[0].levels[1].distance) };
  // Na fronteira: a câmera passa 40 vezes de um lado para o outro da distância de troca, 3% além dela.
  const lod = lods[20], alvoZ = (d) => { cam.position.copy(lod.position); cam.position.z += d; cam.updateMatrixWorld(); lod.updateWorldMatrix(true, false); lod.update(cam); return lod.getCurrentLevel(); };
  const trocas = () => { const d = lod.levels[2].distance; let nivel = alvoZ(d * 0.8), n = 0; for (let i = 0; i < 40; i++) { const novo = alvoZ(d * (i % 2 ? 0.97 : 1.03)); if (novo !== nivel) n++; nivel = novo; } return n; };
  r.trocasNaFronteira = trocas();
  // Passeio de 20 m em linha reta. Na mesma posição, fotografa com o nível velho e com o novo: a diferença é só o salto.
  const alvo = new THREE.WebGLRenderTarget(width, height, { samples: 4 }), n = width * height * 4;
  const foto = () => { const px = new Uint8Array(n); renderer.setRenderTarget(alvo); renderer.render(scene, cam); renderer.readRenderTargetPixels(alvo, 0, 0, width, height, px); renderer.setRenderTarget(null); return px; };
  const dif = (a, b) => { let s = 0; for (let i = 0; i < n; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (n / 4) / 765; };
  const niveis = () => lods.map((l) => l.getCurrentLevel());
  cam.position.copy(camera.position); lods.forEach((l) => { l.autoUpdate = false; l.update(cam); });
  let anterior = foto(); r.salto = 0; r.passo = 0; r.trocasNoPasseio = 0;
  for (let i = 0; i < 40; i++) {
    cam.position.z -= 0.5; cam.updateMatrixWorld();
    const velho = foto(), antes = niveis(); lods.forEach((l) => l.update(cam));
    const mudou = niveis().filter((x, k) => x !== antes[k]).length, novo = mudou ? foto() : velho;
    r.trocasNoPasseio += mudou; r.salto = Math.max(r.salto, dif(velho, novo)); r.passo = Math.max(r.passo, dif(anterior, velho)); anterior = novo;
  }
  lods.forEach((l) => { l.autoUpdate = true; l.update(camera); }); alvo.dispose();
  return r;
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'corta mais de 80% dos triângulos', ok: depois.triangulos < antes.triangulos * 0.2, detalhe: `${antes.triangulos.toLocaleString('pt-BR')} → ${depois.triangulos.toLocaleString('pt-BR')}` },
    { nome: 'a imagem quase não muda', ok: dif.media < 0.006, detalhe: `diferença média ${(dif.media * 100).toFixed(2)}%` },
    { nome: 'a primeira troca acontece com 150 pixels de altura', ok: Math.abs(depois.alturaNaTroca - 150) <= 5, detalhe: `${depois.alturaNaTroca} pixels` },
    { nome: 'na fronteira, o nível não fica trocando', ok: depois.trocasNaFronteira <= 1, detalhe: `${depois.trocasNaFronteira} trocas em 40 passagens` },
    { nome: 'a troca não salta ao andar', ok: depois.trocasNoPasseio > 20 && depois.salto < depois.passo * 0.1, detalhe: `${depois.trocasNoPasseio} trocas; a pior muda ${(depois.salto * 100).toFixed(3)}% da imagem, e um passo de 0,5 m muda ${(depois.passo * 100).toFixed(2)}%` },
  ];
}
