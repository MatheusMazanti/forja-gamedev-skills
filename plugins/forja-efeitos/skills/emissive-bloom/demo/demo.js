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
    const { lightMap = null, lightMapIntensity = 1, emissive, emissiveMap } = [o.material].flat()[0];
    pintados.push([o, o.material]); o.material = new THREE.MeshStandardMaterial({ roughness: 1, lightMap, lightMapIntensity });
    if (!emissiveMap && Math.max(0, ...(emissive ?? [])) > 0.5) o.material = new THREE.MeshBasicMaterial({ color: 0 }); // o letreiro fica preto: a lâmpada que pinta a parede está colada nele, e ele contaria como o ponto mais claro
    o.material.fog = false; // a névoa tem a cor do céu, que também não conta
    o.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(outgoingLight, 1.);'); }; // mede sem o teto de limitarBrilho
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

// trecho: teto
/** Teto de brilho em todo material do three.js, 4 vezes o threshold: acima de qualquer letreiro de acender(), abaixo do sol refletido em verniz, metal ou água, que passa de 10 mil. */
export function limitarBrilho({ THREE, scene }, limite) {
  const { ShaderChunk } = THREE, linha = `gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(${(4 * limite).toFixed(2)}));`;
  ShaderChunk.opaque_fragment = `${ShaderChunk.opaque_fragment.split('// teto')[0]}// teto\n${linha}\n`; // entra antes de gravar no buffer; chamar de novo só troca o número
  scene.traverse((o) => { for (const m of [o.material].flat()) m?.dispose(); }); // quem já foi desenhado guarda o shader antigo: assim ele compila de novo
}
// fim: teto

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
  limitarBrilho(ctx, limite); // depois de medir, e outra vez se a força do sol mudar

  const composer = new EffectComposer(renderer); // alvos internos já são half float e guardam valores acima de 1
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.15, limite); // força, raio, threshold
  composer.addPass(bloom);
  composer.addPass(new OutputPass());            // tone mapping e sRGB, por último
  ctx.render = (dt) => composer.render(dt);      // no lugar de renderer.render(...)
  // fim: uso
  Object.assign(estado, { bloom, limite });
}
/** Um capô envernizado com o sol baixo na frente, com e sem o teto, de letreiros apagados. alto: maior valor no buffer; cobertos: pixels que o bloom clareia mais de 40 níveis. Devolve também as duas fotos, lado a lado. */
function solNoVerniz(ctx, { bloom, limite, sol, letreiros }) {
  const { THREE, scene, camera, renderer, width: w, height: h } = ctx, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), r = {}, painel = document.createElement('canvas'), p = painel.getContext('2d'); c.width = w; c.height = painel.height = h; painel.width = w * 2 + 4; p.fillStyle = '#fff'; p.fillRect(0, 0, w * 2 + 4, h); p.font = '600 18px sans-serif';
  const capo = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshPhysicalMaterial({ color: 0x0b3fc4, metalness: 0.55, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 }));
  capo.scale.set(1.5, 0.5, 2); capo.position.set(0.3, 0.7, 2.6); scene.add(capo);
  const lugar = sol.position.clone(), acesos = letreiros.map((m) => m.emissiveIntensity); sol.position.set(0.3, 1.6, -8); letreiros.forEach((m) => { m.emissiveIntensity = 0; });
  const foto = (ligado) => { bloom.enabled = ligado; ctx.render(0); g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4);
  for (const nome of ['sem', 'com']) {
    limitarBrilho(ctx, nome === 'com' ? limite : 1e6);
    const a = foto(false), b = foto(true); renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px);
    let alto = 0, cobertos = 0; for (let i = 0; i < a.length; i += 4) { alto = Math.max(alto, px[i], px[i + 1], px[i + 2]); if (b[i] - a[i] > 40) cobertos++; }
    r[nome] = { alto, cobertos: cobertos / (w * h) };
    const x = nome === 'com' ? w + 4 : 0, texto = nome === 'com' ? 'com limitarBrilho' : 'sol no verniz, sem teto'; p.drawImage(c, x, 0); p.fillStyle = 'rgba(0,0,0,.65)'; p.fillRect(x + 10, 10, p.measureText(texto).width + 20, 30); p.fillStyle = '#fff'; p.fillText(texto, x + 20, 31);
  }
  scene.remove(capo); alvo.dispose(); sol.position.copy(lugar); letreiros.forEach((m, i) => { m.emissiveIntensity = acesos[i]; }); return { ...r, foto: painel.toDataURL('image/jpeg', 0.82) };
}

/** Uma parede ao sol, a 3 m de uma lâmpada, sem e com o letreiro da lâmpada 30 cm na frente dela, e depois com névoa clara. O branco mais claro é o da parede nos três casos. */
function letreiroComLampada({ THREE, renderer }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 20), sol = new THREE.DirectionalLight(0xffffff, 4), lampada = new THREE.PointLight(0x66ddff, 3);
  const parede = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshStandardMaterial()), letreiro = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 0.1), new THREE.MeshStandardMaterial({ emissive: 0x66ddff }));
  sol.position.z = 5; parede.position.z = -3; letreiro.position.z = -0.35; camera.position.z = 4; scene.add(sol, lampada, parede);
  const medir = () => brancoMaisClaro({ THREE, renderer, scene, camera }), r = [medir()]; scene.add(letreiro); r.push(medir()); scene.fog = new THREE.FogExp2(new THREE.Color(8, 8, 8), 0.1); r.push(medir());
  return r;
}

// Quanto o bloom soma à imagem, com e sem os letreiros acesos.
export function measure(ctx, estado) {
  const { letreiros, sol, bloom, limite } = estado; if (!bloom) return {};
  const { foto: painel, ...verniz } = solNoVerniz(ctx, estado);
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
  const cores = letreiros.map((m) => m.emissive.clone()), r = { haloDaParede, limite, metal, fosca, assada, verniz, lampada: letreiroComLampada(ctx), paineis: { 'sol-no-verniz': painel }, tinta: 0, letreiroMaisFraco: Infinity };
  // Céu claro não é parede: o threshold precisa sair igual. Com o sol quase apagado, ele para em 1.
  const ceu = scene.background, forca = sol.intensity;
  scene.background = new THREE.Color(8, 8, 8); r.comCeuClaro = limiteDoBloom(ctx); scene.background = ceu;
  sol.intensity = 100; r.comSolForte = limiteDoBloom(ctx); // dez vezes o sol da cena, já com o teto ligado
  sol.intensity = 1; r.brancoFraco = brancoMaisClaro(ctx); r.comSolFraco = limiteDoBloom(ctx); sol.intensity = forca;
  limitarBrilho(ctx, 1e6); // sem o teto, que esconderia uma cor pura forte demais
  for (const cor of [0x0000ff, 0xff0000, null]) { // null: volta às cores da cena
    letreiros.forEach((m, i) => { if (cor === null) { m.emissive.copy(cores[i]); m.emissiveIntensity = acesos[i]; } else { m.emissive.set(cor); acender(m, limite); } });
    r.letreiroMaisFraco = Math.min(r.letreiroMaisFraco, ...letreiros.map((m) => m.emissiveIntensity * luminancia(m.emissive.r, m.emissive.g, m.emissive.b)));
    const sem = foto(false), com = foto(true), n = w * Math.floor(h * 0.15), soma = [0, 0, 0];
    for (let i = 0; i < n * 4; i++) if (i % 4 < 3) soma[i % 4] += com[i] - sem[i];
    r.tinta = Math.max(r.tinta, ...soma.map((s) => s / n));
  }
  limitarBrilho(ctx, limite); ctx.render(0);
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
    { nome: 'a lâmpada colada no letreiro não sobe o threshold', ok: depois.lampada?.every((x) => Math.abs(x / depois.lampada[0] - 1) < 0.02), detalhe: `branco mais claro ${depois.lampada?.map((x) => x.toFixed(2)).join(', ')}: só a parede, com o letreiro, e com névoa clara` },
    { nome: 'com sol fraco, o threshold para em 1', ok: depois.brancoFraco < 0.5 && depois.comSolFraco === 1, detalhe: `${depois.comSolFraco} com o branco em ${depois.brancoFraco?.toFixed(2)}` },
    { nome: 'medir de novo com sol mais forte não para no teto', ok: depois.comSolForte > 8 * limite, detalhe: `threshold ${depois.comSolForte?.toFixed(1)} com dez vezes o sol, teto em ${(4 * limite).toFixed(1)}` },
    { nome: 'todo letreiro passa do threshold, até o azul e o vermelho', ok: letreiroMaisFraco > limite, detalhe: `o mais fraco tem ${letreiroMaisFraco?.toFixed(2)} de luminância` },
    { nome: 'azul puro ou vermelho puro não tinge a rua', ok: tinta < 60, detalhe: `no alto da imagem, o canal que mais sobe ganha ${tinta?.toFixed(0)} de 255` },
    { nome: 'o sol refletido no verniz não cobre a tela', ok: depois.verniz?.sem.cobertos > 0.4 && depois.verniz.com.cobertos < 0.4 * depois.verniz.sem.cobertos, detalhe: `o bloom clareia ${(100 * depois.verniz?.sem.cobertos).toFixed(0)}% da tela sem teto e ${(100 * depois.verniz?.com.cobertos).toFixed(0)}% com ele; maior valor no buffer: ${depois.verniz?.sem.alto.toFixed(0)} e ${depois.verniz?.com.alto.toFixed(1)}` },
    { nome: 'o teto fica acima de todo letreiro, até o azul puro', ok: depois.verniz?.com.alto > (1.2 * limite) / 0.35, detalhe: `teto ${depois.verniz?.com.alto.toFixed(1)}; o canal mais forte de um letreiro chega a ${(1.2 * limite / 0.35).toFixed(1)}` },
    { nome: 'o chão distante deles não virou névoa', ok: dc < dl * 0.4 && depois.fracEstourada < 0.06, detalhe: `+${dc.toFixed(3)} de luz no chão` },
  ];
}
