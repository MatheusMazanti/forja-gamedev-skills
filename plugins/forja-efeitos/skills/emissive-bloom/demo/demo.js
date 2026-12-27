// Rua à noite. Os letreiros já são emissivos; falta a luz vazar em volta do que passa de 1,0.
export const meta = { titulo: 'Emissive bloom', legendaAntes: 'emissivo sem bloom', legendaDepois: 'emissivo HDR + bloom' };

export function setup({ THREE, scene, camera, renderer, rng }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x0a0d16);
  scene.fog = new THREE.Fog(0x0a0d16, 12, 60);
  scene.add(new THREE.HemisphereLight(0x51658f, 0x3a3028, 5));
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(14, 80), new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.35 }));
  chao.rotation.x = -Math.PI / 2; chao.position.z = -25; scene.add(chao);
  const cores = [0xff2d55, 0x18e0ff, 0xffb020, 0x7dff5a, 0xb050ff], letreiros = [];
  for (let i = 0; i < 26; i++) {
    const lado = i % 2 ? 1 : -1, z = 2 - Math.floor(i / 2) * 4, h = 5 + rng() * 7;
    const pr = new THREE.Mesh(new THREE.BoxGeometry(3, h, 3.6), new THREE.MeshStandardMaterial({ color: 0x3a3d47, roughness: 0.9 }));
    pr.position.set(lado * 6.2, h / 2, z); scene.add(pr);
    for (let k = 0; k < (i < 4 ? 0 : 2); k++) {
      const cor = cores[Math.floor(rng() * 5)];
      const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: cor, emissiveIntensity: 1 });
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5 + rng() * 1.6, 0.35 + rng() * 0.5), m);
      s.position.set(lado * 4.6, 1.8 + rng() * 2.8, z - 1 + rng() * 2); scene.add(s); letreiros.push(m);
    }
  }
  camera.position.set(0.4, 1.7, 7); camera.lookAt(0, 2.2, -10);
  return { letreiros };
}

export async function apply(ctx, { letreiros }) {
  const { THREE, scene, camera, renderer, width, height, addon } = ctx;
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(
    ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));
  for (const m of letreiros) m.emissiveIntensity = 4;      // acima de 1,0: só isto passa do threshold
  const composer = new EffectComposer(renderer);            // alvos em HalfFloat, preservam valores > 1
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.35, 0.15, 1.0)); // força, raio, threshold
  composer.addPass(new OutputPass());                       // tone mapping e sRGB, sempre por último
  ctx.render = (dt) => composer.render(dt);
}

// Luz média de uma faixa horizontal da imagem.
const faixa = (px, w, y0, y1) => { let s = 0, n = 0; for (let i = y0 * w * 4; i < y1 * w * 4; i += 4, n++) s += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; return s / n; };
export function check({ pxAntes, pxDepois, width: w, height: h, depois }) {
  const letreiros = (p) => faixa(p, w, (h * 0.25) | 0, (h * 0.55) | 0), chao = (p) => faixa(p, w, (h * 0.85) | 0, h);
  const dl = letreiros(pxDepois) - letreiros(pxAntes), dc = chao(pxDepois) - chao(pxAntes);
  return [
    { nome: 'há halo em volta dos letreiros', ok: dl > 0.05, detalhe: `+${dl.toFixed(3)} de luz na faixa dos letreiros` },
    { nome: 'o chão distante deles não virou névoa', ok: dc < dl * 0.4 && depois.fracEstourada < 0.06, detalhe: `+${dc.toFixed(3)} de luz no chão` },
  ];
}
