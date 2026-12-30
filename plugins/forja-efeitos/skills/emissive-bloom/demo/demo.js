// Fim de tarde. O sol bate em uma parede branca ao lado dos letreiros: o bloom precisa pegar o neon e deixar a parede em paz.
export const meta = { titulo: 'Emissive bloom', legendaAntes: 'emissivo sem bloom', legendaDepois: 'emissivo HDR + bloom' };

// trecho: medida
const luminancia = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Luminância de um branco fosco no ponto mais iluminado que a câmera vê. É acima dela que o threshold do bloom precisa ficar. */
export function brancoMaisClaro({ THREE, renderer, scene, camera }) {
  const w = 160, h = 90, alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4);
  const fundo = scene.background, pintados = [];
  scene.background = null; // sobra só o que o sol e o céu iluminam
  scene.traverse((o) => { // tudo branco, fosco e apagado: letreiro e reflexo do sol em metal não entram na conta, luz assada entra
    if (!o.material) return;
    const { lightMap = null, lightMapIntensity = 1 } = [o.material].flat()[0];
    pintados.push([o, o.material]); o.material = new THREE.MeshStandardMaterial({ roughness: 1, lightMap, lightMapIntensity });
  });
  renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null);
  renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); alvo.dispose();
  scene.background = fundo; for (const [o, material] of pintados) { o.material.dispose(); o.material = material; }
  let max = 0;
  for (let i = 0; i < px.length; i += 4) { const l = luminancia(px[i], px[i + 1], px[i + 2]); if (l > max) max = l; } // ponto e linha não têm normal e dão NaN, que não passa no if
  return max;
}

/** Threshold do bloom: 20% acima da parede branca ao sol, e nunca abaixo de 1, nem de noite. */
export const limiteDoBloom = (ctx) => Math.max(1, 1.2 * brancoMaisClaro(ctx));

/** Acende um letreiro 20% acima do threshold. Cor quase pura ganha branco antes: azul puro pediria tanta força que o halo pintaria a rua. */
export function acender(m, limite) {
  const l = luminancia(m.emissive.r, m.emissive.g, m.emissive.b), minimo = 0.35;
  if (l < minimo) m.emissive.lerp({ r: 1, g: 1, b: 1 }, (minimo - l) / (1 - l)); // só o branco que falta para chegar ao mínimo
  m.emissiveIntensity = 1.2 * limite / Math.max(l, minimo);
}
// fim: medida

export function setup({ THREE, scene, camera, renderer, rng }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x141a2c);
  scene.fog = new THREE.Fog(0x141a2c, 14, 70);
  scene.add(new THREE.HemisphereLight(0x51658f, 0x3a3028, 3));
  const sol = new THREE.DirectionalLight(0xffe2c4, 10); sol.position.set(-6, 4, 4); scene.add(sol); // sol baixo, de frente para o lado direito da rua
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(14, 80), new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.9 }));
  chao.rotation.x = -Math.PI / 2; chao.position.z = -25; scene.add(chao);
  const cores = [0xff2d55, 0x18e0ff, 0xffb020, 0x7dff5a, 0xb050ff], letreiros = [];
  for (let i = 0; i < 26; i++) {
    const lado = i % 2 ? 1 : -1, z = 2 - Math.floor(i / 2) * 4, h = 5 + rng() * 7, branca = i === 5;
    const pr = new THREE.Mesh(new THREE.BoxGeometry(3, branca ? 5 : h, 3.6), new THREE.MeshStandardMaterial({ color: branca ? 0xf4f1ea : 0x2a2c34, roughness: 0.9 }));
    pr.position.set(lado * 6.2, (branca ? 5 : h) / 2, z); scene.add(pr);
    for (let k = 0; k < (i < 4 ? 0 : 2); k++) {
      const cor = cores[Math.floor(rng() * 5)];
      const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: cor, emissiveIntensity: 1 });
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5 + rng() * 1.6, 0.35 + rng() * 0.5), m);
      s.position.set(lado * 4.6, 1.8 + rng() * 2.8, z - 1 + rng() * 2); scene.add(s); letreiros.push(m);
    }
  }
  camera.position.set(0.4, 1.7, 7); camera.lookAt(0, 2.2, -10);
  return { letreiros, sol };
}

export async function apply(ctx, estado) {
  const { THREE, scene, camera, renderer, width: w, height: h, addon } = ctx, { letreiros } = estado;
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(
    ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));

  // trecho: uso
  const limite = limiteDoBloom(ctx);
  for (const m of letreiros) acender(m, limite);

  const composer = new EffectComposer(renderer); // alvos internos já são half float e guardam valores acima de 1
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.15, limite); // força, raio, threshold
  composer.addPass(bloom);
  composer.addPass(new OutputPass());            // tone mapping e sRGB, por último
  ctx.render = (dt) => composer.render(dt);      // no lugar de renderer.render(...)
  // fim: uso
  Object.assign(estado, { bloom, limite });
}
// Quanto o bloom soma à imagem, com e sem os letreiros acesos.
export function measure(ctx, { letreiros, sol, bloom, limite }) {
  if (!bloom) return {};
  const { renderer, width: w, height: h } = ctx, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), foto = (ligado) => { bloom.enabled = ligado; ctx.render(0); g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const acesos = letreiros.map((m) => m.emissiveIntensity);
  for (const m of letreiros) m.emissiveIntensity = 0;
  const sem = foto(false), com = foto(true); let haloDaParede = 0;
  for (let i = 0; i < sem.length; i += 4) haloDaParede = Math.max(haloDaParede, com[i] - sem[i], com[i + 1] - sem[i + 1], com[i + 2] - sem[i + 2]);
  // A mesma esfera ao sol em metal polido e em branco fosco. O reflexo do metal é dezenas de vezes mais claro, e o threshold precisa ser o mesmo. A poeira não pode dar NaN.
  const { THREE, scene } = ctx, bola = new THREE.Mesh(new THREE.SphereGeometry(0.4, 48, 32)), poeira = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(1, 1, 0)]));
  bola.position.set(0, 0.4, 2); bola.add(poeira); scene.add(bola);
  const comBola = (opcoes) => { bola.material = new THREE.MeshStandardMaterial(opcoes); return 1.2 * brancoMaisClaro(ctx); };
  const metal = comBola({ metalness: 1, roughness: 0.2 }), fosca = comBola({ roughness: 1 });
  const luz = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); luz.needsUpdate = true;
  const assada = comBola({ roughness: 1, lightMap: luz, lightMapIntensity: 30 }); scene.remove(bola);
  // O pior caso para a rua: todos os letreiros em azul puro e depois em vermelho puro. Mede o canal que mais sobe no alto da imagem, longe deles.
  const cores = letreiros.map((m) => m.emissive.clone()), r = { haloDaParede, limite, metal, fosca, assada, tinta: 0, letreiroMaisFraco: Infinity };
  // Céu claro não é parede: o threshold precisa sair igual. Com o sol quase apagado, ele para em 1.
  const ceu = scene.background, forca = sol.intensity;
  scene.background = new THREE.Color(8, 8, 8); r.comCeuClaro = limiteDoBloom(ctx); scene.background = ceu;
  sol.intensity = 1; r.brancoFraco = brancoMaisClaro(ctx); r.comSolFraco = limiteDoBloom(ctx); sol.intensity = forca;
  for (const cor of [0x0000ff, 0xff0000, null]) { // null: volta às cores da cena
    letreiros.forEach((m, i) => { if (cor === null) { m.emissive.copy(cores[i]); m.emissiveIntensity = acesos[i]; } else { m.emissive.set(cor); acender(m, limite); } });
    r.letreiroMaisFraco = Math.min(r.letreiroMaisFraco, ...letreiros.map((m) => m.emissiveIntensity * luminancia(m.emissive.r, m.emissive.g, m.emissive.b)));
    const sem = foto(false), com = foto(true), n = w * Math.floor(h * 0.15), soma = [0, 0, 0];
    for (let i = 0; i < n * 4; i++) if (i % 4 < 3) soma[i % 4] += com[i] - sem[i];
    r.tinta = Math.max(r.tinta, ...soma.map((s) => s / n));
  }
  return r;
}

// Luz média de uma faixa horizontal da imagem.
const faixa = (px, w, y0, y1) => { let s = 0, n = 0; for (let i = y0 * w * 4; i < y1 * w * 4; i += 4, n++) s += luminancia(px[i], px[i + 1], px[i + 2]) / 255; return s / n; };
export function check({ pxAntes, pxDepois, width: w, height: h, depois }) {
  const letreiros = (p) => faixa(p, w, (h * 0.25) | 0, (h * 0.55) | 0), chao = (p) => faixa(p, w, (h * 0.85) | 0, h), { haloDaParede, limite, metal, fosca, assada, letreiroMaisFraco, tinta } = depois;
  const dl = letreiros(pxDepois) - letreiros(pxAntes), dc = chao(pxDepois) - chao(pxAntes);
  return [
    { nome: 'há halo em volta dos letreiros', ok: dl > 0.05, detalhe: `+${dl.toFixed(3)} de luz na faixa dos letreiros` },
    { nome: 'a parede branca ao sol não ganha halo', ok: haloDaParede <= 1, detalhe: `threshold ${limite?.toFixed(2)}; com os letreiros apagados, o bloom soma ${haloDaParede} de 255` },
    { nome: 'o reflexo do sol em metal polido não sobe o threshold', ok: Math.abs(metal / fosca - 1) < 0.02, detalhe: `${metal?.toFixed(2)} com uma esfera de metal, ${fosca?.toFixed(2)} com ela branca e fosca` },
    { nome: 'a luz assada em lightMap conta no threshold', ok: assada > fosca + 8, detalhe: `${assada?.toFixed(2)} com a esfera clareada só pelo lightMap` },
    { nome: 'o céu claro não sobe o threshold', ok: Math.abs(depois.comCeuClaro / limite - 1) < 0.02, detalhe: `${depois.comCeuClaro?.toFixed(2)} com um céu de valor 8` },
    { nome: 'com sol fraco, o threshold para em 1', ok: depois.brancoFraco < 0.5 && depois.comSolFraco === 1, detalhe: `${depois.comSolFraco} com o branco em ${depois.brancoFraco?.toFixed(2)}` },
    { nome: 'todo letreiro passa do threshold, até o azul e o vermelho', ok: letreiroMaisFraco > limite, detalhe: `o mais fraco tem ${letreiroMaisFraco?.toFixed(2)} de luminância` },
    { nome: 'azul puro ou vermelho puro não tinge a rua', ok: tinta < 60, detalhe: `no alto da imagem, o canal que mais sobe ganha ${tinta?.toFixed(0)} de 255` },
    { nome: 'o chão distante deles não virou névoa', ok: dc < dl * 0.4 && depois.fracEstourada < 0.06, detalhe: `+${dc.toFixed(3)} de luz no chão` },
  ];
}
