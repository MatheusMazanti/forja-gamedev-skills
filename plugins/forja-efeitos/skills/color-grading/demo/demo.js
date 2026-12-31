// A mesma imagem, já com tone mapping, passando por uma LUT 3D: sombra azulada, luz quente, preto levemente erguido.
export const meta = { titulo: 'Color grading', legendaAntes: 'imagem neutra', legendaDepois: 'LUT sombra fria, luz quente' };

const mistura = (a, b, t) => a + (b - a) * t, limite = (x) => Math.min(1, Math.max(0, x));
/** Mesma conta de scripts/gerar_lut.py com o preset "entardecer". */
export function grade(r, g, b) {
  const curva = (x) => mistura(x, x * x * (3 - 2 * x), 0.35);
  let c = [r, g, b].map(curva);
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sombra = [0.80, 0.98, 1.22], luz = [1.14, 1.0, 0.80], pivo = 0.64;
  const claro = limite(0.5 + (l - pivo) / 0.6); // 0 = tom de sombra, 1 = tom de luz, com passagem gradual em torno do pivô
  c = c.map((x, i) => x * mistura(sombra[i], luz[i], claro));
  c = c.map((x) => mistura(l, x, 1.12));
  return c.map((x) => limite(0.02 + x * 0.98));
}

export function setup(ctx) {
  const { THREE, scene, camera, renderer, rng, util } = ctx;
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = scene.environment = util.ceuHDR({ direcao: [0.5, 0.2, -1], sol: 40, topo: [0.4, 0.5, 0.7], horizonte: [1.1, 0.95, 0.8], w: 512, h: 256 });
  const sol = new THREE.DirectionalLight(0xffe6c8, 4); sol.position.set(8, 5, -8); sol.castShadow = true; scene.add(sol);
  renderer.shadowMap.enabled = true; sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 40 }); sol.shadow.normalBias = 0.04;
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.9 })); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true;
  scene.add(chao, util.floresta(90, rng, { largura: 5.5, espalha: 14 }));
  scene.add(util.carro(0xb8461a));
  camera.position.set(1.4, 2.4, 7); camera.lookAt(0, 0.9, -3);
  return { sol };
}

export async function apply(ctx) {
  const { scene, camera, renderer, addon } = ctx;
  const [{ EffectComposer }, { RenderPass }, { OutputPass }, { LUTPass }, { LUTCubeLoader }] = await Promise.all(['postprocessing/EffectComposer', 'postprocessing/RenderPass', 'postprocessing/OutputPass', 'postprocessing/LUTPass', 'loaders/LUTCubeLoader'].map((n) => addon(`${n}.js`)));
  const n = 33, linhas = [`LUT_3D_SIZE ${n}`]; // o mesmo texto que o script grava no arquivo .cube
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) linhas.push(grade(r / (n - 1), g / (n - 1), b / (n - 1)).map((x) => x.toFixed(6)).join(' '));
  const textoCube = linhas.join('\n');

  // trecho: uso
  const { texture3D } = new LUTCubeLoader().parse(textoCube);      // de um arquivo: await new LUTCubeLoader().loadAsync('entardecer.cube')
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());                              // tone mapping e sRGB primeiro
  composer.addPass(new LUTPass({ lut: texture3D, intensity: 1 })); // depois a LUT, que espera valores de 0 a 1 em sRGB
  // fim: uso
  ctx.render = (dt) => composer.render(dt);
}

// Quanto a sombra do carro no chão claro puxa para o quente (vermelho menos azul). A máscara vem de desenhar a cena com e sem sombra.
export function measure(ctx, { sol }) {
  const { renderer, scene, camera, width: w, height: h } = ctx, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), foto = (desenhar) => { desenhar(); g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const final = foto(() => ctx.render(0)), direto = () => renderer.render(scene, camera), com = foto(direto);
  sol.castShadow = false; const sem = foto(direto); sol.castShadow = true; ctx.render(0);
  let soma = 0, luz = 0, n = 0;
  for (let i = 0; i < com.length; i += 4) if (sem[i + 1] > 150 && sem[i + 1] - com[i + 1] > 15) { soma += final[i] - final[i + 2]; luz += com[i + 1] / 255; n++; }
  let erro = 0, vistos = 0; // a imagem final tem de ser a LUT aplicada na imagem que ia para a tela, já com tone mapping e sRGB
  for (let i = 0; i < com.length; i += 4 * 97) { const pedido = grade(com[i] / 255, com[i + 1] / 255, com[i + 2] / 255); erro += pedido.reduce((s, x, k) => s + Math.abs(255 * x - final[i + k]), 0) / 3; vistos++; }
  return { sombraProjetada: soma / n, luzDaSombra: luz / n, erroDaLut: erro / vistos };
}

const tom = (px, claro) => { let r = 0, b = 0, n = 0; for (let i = 0; i < px.length; i += 4) { const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; if (claro ? l > 0.6 : l < 0.3) { r += px[i]; b += px[i + 2]; n++; } } return n ? (r - b) / n : 0; };
export function check({ pxAntes, pxDepois, antes, depois }) {
  return [
    { nome: 'a LUT entra depois do tone mapping e do sRGB', ok: depois.erroDaLut < 2, detalhe: `cada pixel fica a ${depois.erroDaLut.toFixed(1)} de 255 da cor pedida pela LUT; sem ela, a ${antes.erroDaLut.toFixed(1)}` },
    { nome: 'a sombra projetada esfriou', ok: depois.sombraProjetada < antes.sombraProjetada - 5, detalhe: `R−B ${antes.sombraProjetada.toFixed(0)} → ${depois.sombraProjetada.toFixed(0)}, com luminância média de ${antes.luzDaSombra.toFixed(2)}` },
    { nome: 'a sombra esfriou', ok: tom(pxDepois, false) < tom(pxAntes, false) - 3, detalhe: `R−B nas sombras ${tom(pxAntes, false).toFixed(0)} → ${tom(pxDepois, false).toFixed(0)}` },
    { nome: 'a luz esquentou', ok: tom(pxDepois, true) > tom(pxAntes, true) + 5, detalhe: `R−B nas luzes ${tom(pxAntes, true).toFixed(0)} → ${tom(pxDepois, true).toFixed(0)}` },
    { nome: 'sem preto esmagado', ok: depois.fracPreta < 0.02, detalhe: `${(depois.fracPreta * 100).toFixed(1)}%` },
  ];
}
