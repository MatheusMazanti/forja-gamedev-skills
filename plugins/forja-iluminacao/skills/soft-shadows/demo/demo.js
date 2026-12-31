// Carros flutuando contra carros no chão. Sol baixo projeta a floresta na pista.
export const meta = { titulo: 'Soft shadows', legendaAntes: 'sem sombra', legendaDepois: 'sombra suave, sol baixo' };

// trecho: acompanhar
/** Leva a câmera de sombra até o jogador em passos inteiros de texel, medidos nos eixos dela. paraOSol é unitário. */
export function acompanhar(THREE, sol, jogador, paraOSol, distancia = 30) {
  const { camera: cam, mapSize } = sol.shadow, largo = (cam.right - cam.left) / mapSize.width, alto = (cam.top - cam.bottom) / mapSize.height;
  const direita = new THREE.Vector3(0, 1, 0).cross(paraOSol).normalize(), cima = paraOSol.clone().cross(direita);
  const alvo = new THREE.Vector3(); // a grade de texels fica presa ao mundo, e a borda da sombra não muda de texel
  for (const [eixo, texel] of [[direita, largo], [cima, alto], [paraOSol, largo]]) alvo.addScaledVector(eixo, Math.round(jogador.dot(eixo) / texel) * texel);
  sol.target.position.copy(alvo);
  sol.position.copy(alvo).addScaledVector(paraOSol, distancia);
}
// fim: acompanhar

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0xe9c9a6);
  scene.fog = new THREE.Fog(0xe9c9a6, 25, 70);
  scene.add(new THREE.HemisphereLight(0xbcd0ee, 0x8a7a70, 1.3));
  const sol = new THREE.DirectionalLight(0xffc98a, 3.4);
  sol.position.set(-15, 7, -5); // ~24° acima do horizonte
  scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: 0xc9c6c4, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2; scene.add(chao);
  const arvores = util.floresta(130, rng, { largura: 5.5, espalha: 13, fundo: 50 }); scene.add(arvores);
  const a = util.carro(0xd8641e); a.position.set(0, 0, 0.6); const b = util.carro(0x2b5fc4); b.position.set(-1.6, 0, -8); scene.add(a, b);
  camera.position.set(1, 3.6, 8); camera.lookAt(0, 0.2, -3);
  scene.traverse((o) => { o.castShadow = o.receiveShadow = false; }); // como em uma cena recém-carregada: nada marcado
  return { sol, jogador: a, chao, objetos: [arvores, a, b] };
}

export function apply({ THREE, scene, renderer }, { sol, jogador, chao, objetos }) {
  // trecho: sombra
  renderer.shadowMap.enabled = true;
  sol.castShadow = true;
  for (const o of objetos) o.traverse((m) => { m.castShadow = m.receiveShadow = true; }); // em cada malha: marcar só o grupo não vale
  chao.receiveShadow = true;     // sem estas duas linhas não aparece sombra nenhuma, e sem aviso
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
  sol.shadow.radius = 4;         // em texels de 1,8 cm: a borda medida tem 10 cm
  sol.shadow.normalBias = 0.08;  // em metros: perto de (radius + 1) × texel
  scene.add(sol.target);         // sem isto, mover o alvo não tem efeito
  const paraOSol = sol.position.clone().normalize();
  acompanhar(THREE, sol, jogador.position, paraOSol); // repita a cada quadro
  // fim: sombra
}

// Anda 2 s com o jogador. Devolve o maior desvio de um ponto parado do mundo dentro do texel da sombra e a maior distância entre o jogador e o alvo.
function tremor(THREE, scene, sol, paraOSol, velocidade) {
  const ponto = new THREE.Vector3(1, 0, 2), jogador = new THREE.Vector3(), { width, height } = sol.shadow.mapSize;
  let ref, pior = 0, longe = 0;
  for (let q = 0; q < 120; q++) {
    acompanhar(THREE, sol, jogador.set(0.6, 0, -0.8).multiplyScalar(velocidade * q / 60), paraOSol);
    longe = Math.max(longe, sol.target.position.distanceTo(jogador));
    scene.updateMatrixWorld(); sol.shadow.updateMatrices(sol); // o que o renderer faz: só atualiza o que está na cena
    const p = ponto.clone().applyMatrix4(sol.shadow.matrix).multiply({ x: width, y: height, z: 1 }); ref ??= p;
    for (const d of [p.x - ref.x, p.y - ref.y]) pior = Math.max(pior, Math.abs(d - Math.round(d)));
  }
  return [pior, longe];
}

export function measure({ THREE, scene, camera, renderer, width: w, height: h }, { sol, jogador }) {
  if (!sol.castShadow) return {};
  const noQuadro = { alvo: sol.target.position.distanceTo(jogador.position), sol: sol.position.distanceTo(sol.target.position) }; // como a cena saiu do apply, antes de mover qualquer coisa
  const paraOSol = sol.position.clone().sub(sol.target.position).normalize(), alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType });
  const foto = (cena, cam) => { const px = new Float32Array(w * h * 4); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); return px; };
  const [tremor5] = tremor(THREE, scene, sol, paraOSol, 5), [tremor20, longe] = tremor(THREE, scene, sol, paraOSol, 20), r = { tremor5, tremor20, longe, noQuadro };
  // Cobertura mais baixa que larga e mapa retangular: o texel deixa de ser quadrado, e cada eixo precisa do seu passo. Depois do primeiro quadro, mudar a cobertura pede updateProjectionMatrix().
  const sombra = sol.shadow, comTexel = (meiaAltura, linhas) => { Object.assign(sombra.camera, { top: meiaAltura, bottom: -meiaAltura }).updateProjectionMatrix(); sombra.mapSize.height = linhas; return tremor(THREE, scene, sol, paraOSol, 20)[0]; };
  r.tremorRetangular = Math.max(comTexel(14, 2048), comTexel(18, 1024)); comTexel(18, 2048); // o último volta ao que era
  // A câmera do jogo fica parada e só a de sombra anda um quadro a 5 m/s: só a beira do mapa pode mudar.
  acompanhar(THREE, sol, jogador.position, paraOSol); const q1 = foto(scene, camera);
  // O chão logo atrás do carro, visto do sol, com e sem ele na cena: 1 é nenhuma sombra a mais.
  jogador.visible = false; const semCarro = foto(scene, camera); jogador.visible = true;
  r.chaoSobOCarro = Math.min(...[-1, -0.5, 0, 0.5, 1].map((z) => {
    const p = new THREE.Vector3(-paraOSol.x, 0, -paraOSol.z).setLength(1.6).add(jogador.position); p.z += z; p.project(camera);
    const i = (Math.round((p.y + 1) / 2 * h) * w + Math.round((p.x + 1) / 2 * w)) * 4; return q1[i] / semCarro[i];
  }));
  acompanhar(THREE, sol, jogador.position.clone().add(new THREE.Vector3(0.05, 0, -0.067)), paraOSol); const q2 = foto(scene, camera);
  const raio = new THREE.Raycaster(), tela = new THREE.Vector2(); r.piscaram = r.piscaramDentro = 0;
  for (let n = 0; n < w * h; n++) if (Math.abs(q1[n * 4] - q2[n * 4]) > 0.02) {
    raio.setFromCamera(tela.set((n % w + 0.5) / w * 2 - 1, (Math.floor(n / w) + 0.5) / h * 2 - 1), camera);
    const p = raio.intersectObject(scene)[0].point.applyMatrix4(sol.shadow.matrix); // de 0 a 1 dentro do shadow map
    r.piscaram++; if (Math.min(p.x, p.y, 1 - p.x, 1 - p.y) > 0.02) r.piscaramDentro++;
  }

  // Um caixote de 1 m em um terreno que também projeta sombra, visto de cima e alinhado ao sol: a sombra vira um retângulo.
  const prova = new THREE.Scene(), mat = (side) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side }), rumo = Math.atan2(paraOSol.z, -paraOSol.x);
  const terreno = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), mat(THREE.DoubleSide)), caixa = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(THREE.FrontSide));
  terreno.rotation.x = -Math.PI / 2; caixa.position.y = 0.5; caixa.rotation.y = rumo;
  for (const o of [terreno, caixa]) o.castShadow = o.receiveShadow = true;
  acompanhar(THREE, sol, new THREE.Vector3(), paraOSol); prova.add(terreno, caixa, sol, sol.target);
  const m = 4.4, meio = 1.4, x = new THREE.Vector3(Math.cos(rumo), 0, -Math.sin(rumo)), cam = new THREE.OrthographicCamera(-m / 2, m / 2, m / 2 * h / w, -m / 2 * h / w, 0.1, 20);
  cam.up.set(0, 1, 0).cross(x); cam.position.copy(x).multiplyScalar(meio).setY(10); cam.lookAt(cam.position.x, 0, cam.position.z);
  const px = foto(prova, cam); scene.add(sol, sol.target); acompanhar(THREE, sol, jogador.position, paraOSol); alvo.dispose();

  const cm = m * 100 / w, col = (metros) => Math.round((metros - meio) * 100 / cm + w / 2), pleno = sol.color.r * sol.intensity * paraOSol.y / Math.PI, luz = (i, j) => px[(j * w + i) * 4] / pleno;
  const media = (j, i0, i1) => { let s = 0; for (let i = i0; i < i1; i++) s += luz(i, j); return s / (i1 - i0); };
  r.penumbra = 0; for (let j = h >> 1; j < h; j++) { const v = media(j, col(1), col(1.6)); if (v > 0.1 && v < 0.9) r.penumbra += cm; } // borda lateral, de 10% a 90%
  let fim = col(0.52); while (fim < w - 1 && luz(fim, h >> 1) < 0.5) fim++;
  r.comprimento = (fim - col(0.5)) * cm / 100; r.comprimentoCerto = Math.hypot(paraOSol.x, paraOSol.z) / paraOSol.y;
  let n = 0; r.listras = 0; for (let j = 0; j < h; j++) for (let i = col(2.95); i < w; i++, n++) if (luz(i, j) < 0.9) r.listras++;
  r.listras /= n;
  return r;
}

export function check({ antes, depois, dif }) {
  const { chaoSobOCarro, tremor5, tremor20, tremorRetangular, longe, piscaram, piscaramDentro, penumbra, comprimento, comprimentoCerto, listras, noQuadro } = depois;
  return [
    { nome: 'há sombra na pista', ok: dif.fracMudou > 0.12 && depois.luzMedia < antes.luzMedia, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels escureceram` },
    { nome: 'o carro projeta sombra ao lado dele', ok: chaoSobOCarro < 0.6, detalhe: `o chão fica com ${(chaoSobOCarro * 100).toFixed(0)}% da luz` },
    { nome: 'a borda não treme quando a câmera de sombra segue o jogador', ok: tremor5 < 0.01 && tremor20 < 0.01 && piscaram < 200, detalhe: `desvio de ${tremor5?.toFixed(2)} texel a 5 m/s e ${tremor20?.toFixed(2)} a 20 m/s; ${piscaram} pixels mudaram na imagem` },
    { nome: 'também não treme quando a cobertura ou o mapa não é quadrado', ok: tremorRetangular < 0.01, detalhe: `desvio de ${tremorRetangular?.toFixed(2)} texel` },
    { nome: 'a câmera de sombra acompanha o jogador', ok: longe < 0.05, detalhe: `alvo a no máximo ${(longe * 100).toFixed(1)} cm do jogador` },
    { nome: 'a câmera de sombra já nasce em volta do jogador', ok: noQuadro.alvo < 0.05 && Math.abs(noQuadro.sol - 30) < 0.01, detalhe: `alvo a ${(noQuadro.alvo * 100).toFixed(1)} cm dele, sol a ${noQuadro.sol.toFixed(1)} m do alvo` },
    { nome: 'nenhuma sombra pisca no meio do mapa', ok: piscaramDentro === 0, detalhe: `${piscaramDentro} de ${piscaram} pixels longe da beira` },
    { nome: 'a borda da sombra é macia', ok: penumbra > 6 && penumbra < 15, detalhe: `${penumbra?.toFixed(1)} cm de penumbra` },
    { nome: 'a sombra não descolou', ok: comprimento > comprimentoCerto * 0.88 && comprimento < comprimentoCerto * 1.05, detalhe: `caixote de 1 m: ${comprimento?.toFixed(2)} m de sombra, ${comprimentoCerto?.toFixed(2)} m pela altura do sol` },
    { nome: 'não há listras no terreno', ok: listras < 0.01, detalhe: `${(listras * 100).toFixed(0)}% do terreno ao sol escurecido` },
    { nome: 'a sombra não ficou preta', ok: depois.fracPreta < 0.03, detalhe: `${(depois.fracPreta * 100).toFixed(1)}% preto` },
    { nome: 'custo: a cena é desenhada de novo do ponto de vista do sol', ok: depois.chamadas >= antes.chamadas * 1.9, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
