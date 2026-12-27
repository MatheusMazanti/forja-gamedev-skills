// A mesma imagem, já com tone mapping, passando por uma LUT 3D: sombra azulada, luz quente, preto levemente erguido.
export const meta = { titulo: 'Color grading', legendaAntes: 'imagem neutra', legendaDepois: 'LUT sombra fria, luz quente' };

const mistura = (a, b, t) => a + (b - a) * t, limite = (x) => Math.min(1, Math.max(0, x));
/** Mesma conta de scripts/gerar_lut.py com o preset "entardecer". */
export function grade(r, g, b) {
  const curva = (x) => mistura(x, x * x * (3 - 2 * x), 0.35);
  let c = [r, g, b].map(curva);
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sombra = [0.80, 0.98, 1.22], luz = [1.14, 1.0, 0.80];
  c = c.map((x, i) => x * mistura(sombra[i], luz[i], limite(l * 1.25)));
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
}

export async function apply(ctx) {
  const { THREE, scene, camera, renderer, addon } = ctx;
  const [{ EffectComposer }, { RenderPass }, { OutputPass }, { LUTPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'OutputPass', 'LUTPass'].map((n) => addon(`postprocessing/${n}.js`)));
  const n = 32, d = new Uint8Array(n ** 3 * 4);
  for (let b = 0, i = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 4) d.set([...grade(r / (n - 1), g / (n - 1), b / (n - 1)).map((x) => Math.round(x * 255)), 255], i);
  const lut = new THREE.Data3DTexture(d, n, n, n); lut.minFilter = lut.magFilter = THREE.LinearFilter; lut.needsUpdate = true;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());                    // primeiro tone mapping e sRGB
  composer.addPass(new LUTPass({ lut, intensity: 1 }));  // a LUT espera valores de 0 a 1 em sRGB
  ctx.render = (dt) => composer.render(dt);
}

const tom = (px, claro) => { let r = 0, b = 0, n = 0; for (let i = 0; i < px.length; i += 4) { const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; if (claro ? l > 0.6 : l < 0.3) { r += px[i]; b += px[i + 2]; n++; } } return n ? (r - b) / n : 0; };
export function check({ pxAntes, pxDepois, depois }) {
  return [
    { nome: 'a sombra esfriou', ok: tom(pxDepois, false) < tom(pxAntes, false) - 3, detalhe: `R−B nas sombras ${tom(pxAntes, false).toFixed(0)} → ${tom(pxDepois, false).toFixed(0)}` },
    { nome: 'a luz esquentou', ok: tom(pxDepois, true) > tom(pxAntes, true) + 5, detalhe: `R−B nas luzes ${tom(pxAntes, true).toFixed(0)} → ${tom(pxDepois, true).toFixed(0)}` },
    { nome: 'sem preto esmagado', ok: depois.fracPreta < 0.02, detalhe: `${(depois.fracPreta * 100).toFixed(1)}%` },
  ];
}
