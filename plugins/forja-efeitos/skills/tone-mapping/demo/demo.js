// Cena HDR com sol, metal e chamas muito acima de 1,0. Sem curva, tudo que passa de 1 vira branco chapado.
export const meta = { titulo: 'Tone mapping', legendaAntes: 'corte em 1,0', legendaDepois: 'ACES filmic' };

// trecho: calibrar
/** Exposição que faz um cartão cinza de 18%, virado para o sol, aparecer com 46% na tela. */
export function calibrarExposicao({ THREE, renderer, scene }, sol, curva) {
  const cartao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.18, 0.18, 0.18), roughness: 1 }));
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 5), frente = sol.position.clone().sub(sol.target.position).normalize();
  cartao.position.set(0, 500, 0); cam.position.copy(cartao.position).add(frente); // longe da cena, com a mesma luz
  cartao.lookAt(cam.position); cam.lookAt(cartao.position); scene.add(cartao);
  const gl = renderer.getContext(), px = new Uint8Array(4), tela = renderer.getDrawingBufferSize(new THREE.Vector2());
  renderer.toneMapping = curva;
  let min = 0.01, max = 100;
  for (let i = 0; i < 16; i++) { // busca binária: 16 fotos do cartão, uma vez por fase
    renderer.toneMappingExposure = Math.sqrt(min * max); renderer.render(scene, cam);
    gl.readPixels(tela.x >> 1, tela.y >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const claro = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2] > 0.46 * 255;
    if (claro) max = renderer.toneMappingExposure; else min = renderer.toneMappingExposure;
  }
  scene.remove(cartao);
  return renderer.toneMappingExposure;
}
// fim: calibrar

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
  return { sol };
}

export function apply(ctx, { sol }) {
  const { THREE, renderer } = ctx;
  // trecho: uso
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // ou AgXToneMapping, NeutralToneMapping
  renderer.toneMappingExposure = calibrarExposicao(ctx, sol, renderer.toneMapping);
  // fim: uso
}

// Mede as curvas na mesma cena, cada uma com a exposição que ela pede, para a tabela da skill.
export async function measure(ctx, { sol }) {
  const { THREE, renderer, scene, camera, width: w, height: h, addon } = ctx, r = {};
  const antes = [renderer.toneMapping, renderer.toneMappingExposure], c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), foto = () => { g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const estourado = (p) => { let e = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(p[i], p[i + 1], p[i + 2]) >= 254) e++; return +(e / p.length * 400).toFixed(1); };
  // Outro cartão de 18%, só para conferir a calibração: 118 de 255 são os 46% que ela promete.
  const cartao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.18, 0.18, 0.18), roughness: 1 })), deFrente = new THREE.PerspectiveCamera(30, 1, 0.1, 5);
  cartao.position.set(0, 300, 0); deFrente.position.copy(cartao.position).add(sol.position.clone().normalize()); cartao.lookAt(deFrente.position); deFrente.lookAt(cartao.position);
  const cinza = () => { scene.add(cartao); renderer.render(scene, deFrente); scene.remove(cartao); const p = foto(), i = ((h >> 1) * w + (w >> 1)) * 4; return Math.round(0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]); };
  for (const [nome, tipo] of [['Corte', THREE.LinearToneMapping], ['ACES', THREE.ACESFilmicToneMapping], ['AgX', THREE.AgXToneMapping], ['Neutral', THREE.NeutralToneMapping]]) {
    calibrarExposicao(ctx, sol, tipo); renderer.render(scene, camera);
    r[`exposicao${nome}`] = +renderer.toneMappingExposure.toFixed(2); // a que valeu na foto
    const p = foto(); let s = 0; for (let i = 0; i < p.length; i += 4) { const mx = Math.max(p[i], p[i + 1], p[i + 2]); s += mx ? (mx - Math.min(p[i], p[i + 1], p[i + 2])) / mx : 0; }
    r[`canalEstourado${nome}`] = estourado(p); r[`saturacao${nome}`] = +(s / p.length * 4).toFixed(3);
    r[`cartao${nome}`] = cinza();
  }
  // A mesma curva com composer: o renderer não a aplica no alvo interno, e o OutputPass a aplica uma vez.
  const [{ EffectComposer }, { RenderPass }, { OutputPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));
  calibrarExposicao(ctx, sol, THREE.ACESFilmicToneMapping); renderer.render(scene, camera); const direto = foto();
  // trecho: composer
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass()); // aplica renderer.toneMapping e converte para sRGB
  // fim: composer
  const comComposer = () => { composer.render(0); return foto(); };
  const mudou = (a, b, conta = () => true) => { let n = 0, total = 0; for (let i = 0; i < a.length; i += 4) if (conta(a, i)) { total++; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 15) n++; } return n / total; };
  r.composerMudou = mudou(direto, comComposer());
  // Fundo de cor única: no render direto ele sai como foi escolhido; com composer, passa pela curva junto com a cena.
  const ceu = scene.background, noFundo = (p, i) => p[i] === 159 && p[i + 1] === 182 && p[i + 2] === 208;
  scene.background = new THREE.Color(0x9fb6d0); renderer.render(scene, camera); const claro = foto(), curvo = comComposer(); scene.background = ceu;
  r.fundoMudou = mudou(claro, curvo, noFundo); r.objetosMudaram = mudou(claro, curvo, (p, i) => !noFundo(p, i));
  // Placa que cobre a tela, com e sem toneMapped: a cor escolhida é 200 de 255.
  const olho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2), cena = new THREE.Scene(), placa = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0xc8c8c8, toneMapped: false }));
  cena.add(placa); olho.position.z = 1;
  const nivel = (desenhar) => { desenhar(); return foto()[1]; }, direta = () => renderer.render(cena, olho);
  r.placaFora = nivel(direta);
  composer.passes[0].scene = cena; composer.passes[0].camera = olho; r.placaComposer = nivel(() => composer.render(0));
  composer.passes[0].scene = scene; composer.passes[0].camera = camera;
  placa.material = new THREE.MeshBasicMaterial({ color: 0xc8c8c8 }); r.placaCurva = nivel(direta);
  renderer.toneMapping = THREE.NoToneMapping; r.placaSemCurva = nivel(direta); renderer.toneMapping = THREE.ACESFilmicToneMapping; // a exposição continua em 0,43
  composer.addPass(new OutputPass()); r.doisOutputMudou = mudou(direto, comComposer());
  [renderer.toneMapping, renderer.toneMappingExposure] = antes; renderer.render(scene, camera);
  return r;
}

export function check({ antes, depois }) {
  const CURVAS = ['Corte', 'ACES', 'AgX', 'Neutral'], linha = (n) => `${n} ${depois[`exposicao${n}`]}: ${depois[`canalEstourado${n}`]}% / ${depois[`saturacao${n}`]}`;
  return [
    { nome: 'a imagem final perdeu o branco chapado', ok: depois.fracEstourada < antes.fracEstourada * 0.6, detalhe: `${(antes.fracEstourada * 100).toFixed(1)}% → ${(depois.fracEstourada * 100).toFixed(1)}% dos pixels` },
    { nome: 'cada curva foi medida com a exposição dela', ok: new Set(CURVAS.map((n) => depois[`exposicao${n}`])).size === 4, detalhe: `exposição: canal no máximo / saturação. ${CURVAS.map(linha).join('; ')}` },
    { nome: 'o cartão cinza sai com 46% em cada curva', ok: CURVAS.every((n) => Math.abs(depois[`cartao${n}`] - 118) <= 3), detalhe: `${CURVAS.map((n) => `${n} ${depois[`cartao${n}`]}`).join(', ')} de 255; o pedido é 118` },
    { nome: 'sobra detalhe onde antes era branco', ok: depois.canalEstouradoACES < depois.canalEstouradoCorte * 0.5, detalhe: `corte ${depois.canalEstouradoCorte}%, ACES ${depois.canalEstouradoACES}%` },
    { nome: 'com composer e OutputPass, a curva entra uma vez só', ok: depois.composerMudou < 0.03 && depois.doisOutputMudou > 0.5, detalhe: `diferem do render direto: ${(depois.composerMudou * 100).toFixed(1)}% dos pixels; com um segundo OutputPass, ${(depois.doisOutputMudou * 100).toFixed(0)}%` },
    { nome: 'com composer, o fundo de cor única muda e os objetos não', ok: depois.fundoMudou > 0.95 && depois.objetosMudaram < 0.05, detalhe: `diferem do render direto: ${(depois.fundoMudou * 100).toFixed(0)}% do fundo e ${(depois.objetosMudaram * 100).toFixed(1)}% dos objetos` },
    { nome: 'toneMapped = false tira o material da curva, mas só no render direto', ok: depois.placaFora === 200 && depois.placaCurva < 170 && depois.placaComposer < 170, detalhe: `placa de 200: ${depois.placaFora} fora da curva, ${depois.placaCurva} dentro dela, ${depois.placaComposer} com composer` },
    { nome: 'NoToneMapping ignora a exposição', ok: depois.placaSemCurva === 200 && depois.exposicaoACES < 0.8, detalhe: `placa de 200 sai com ${depois.placaSemCurva}, com exposição ${depois.exposicaoACES}` },
  ];
}
