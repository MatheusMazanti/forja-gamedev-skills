// Palco e medidas do caminho barato: uma estrada ao entardecer, com a névoa do three.js e com a da skill, mais os fachos de malha.
import { nevoaPorAltura } from './nevoa.js';
import { criarFacho } from './facho.js';

const SOL = [0.55, 0.16, -0.8], CEU = { topo: [0.05, 0.07, 0.2], horizonte: [0.42, 0.22, 0.16], corSol: [0.7, 0.36, 0.16] }, ALTURA = 12, DENSIDADE = 0.012, GERAL = 0.15;

/** Cena própria, em um renderer próprio: os materiais já compilados não veem a troca do ShaderChunk. */
function palco({ THREE, util, criarRng, width: w, height: h }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), rng = criarRng(5);
  renderer.setSize(w, h, false); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene.background = util.ceuHDR({ direcao: SOL, sol: 6, chao: [0.1, 0.08, 0.09], w: 512, h: 256, ...CEU });
  const sol = new THREE.DirectionalLight(0xffb27a, 1.6); sol.position.set(...SOL).multiplyScalar(50); scene.add(sol, new THREE.HemisphereLight(0x6a5a78, 0x2a2420, 1.4));
  const M = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...o }), por = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  const chao = por(new THREE.PlaneGeometry(3000, 3000), M(0x4a4f45), 0, 0, 0); chao.rotation.x = -Math.PI / 2;
  const pista = por(new THREE.PlaneGeometry(8, 600), M(0x3a3c42), 0, 0.02, -280); pista.rotation.x = -Math.PI / 2;
  for (const [x, z, r, alto] of [[-260, -620, 260, 95], [60, -760, 300, 130], [420, -700, 300, 80], [-620, -500, 280, 110]]) por(new THREE.ConeGeometry(r, alto, 7), M(0x3b4038, { flatShading: true }), x, alto / 2 - 2, z);
  const mato = util.floresta(150, rng, { largura: 9, espalha: 60, fundo: 220, cor: 0x2c3a2c }); scene.add(mato);
  const carro = util.carro(0xb8461a); carro.position.set(2.2, 0, -9); carro.rotation.y = 1.15; scene.add(carro);
  const postes = Array.from({ length: 9 }, (_, i) => [i % 2 ? 4.8 : -4.8, 6, -8 - i * 13]);
  for (const [x, y, z] of postes) por(new THREE.BoxGeometry(0.12, y, 0.12), M(0x24262a), x + Math.sign(x) * 0.6, y / 2, z);
  const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 2000); camera.position.set(-1.2, 2.2, 5); camera.lookAt(0.2, 2.2, -10);
  return { renderer, scene, camera, chao, carro, postes };
}

/** Farol do carro e luminárias da rua. Uma chamada de desenho para os dois faróis e outra para todos os postes. */
function acender(THREE, scene, carro, postes) {
  // trecho: uso-facho
  const farol = criarFacho(THREE, { comprimento: 14, angulo: 0.2, cor: 0xffe0b0, forca: 0.6 });
  const farois = new THREE.InstancedMesh(farol.geometry, farol.material, 2), o = new THREE.Object3D();
  [-0.6, 0.6].forEach((x, i) => {
    o.position.set(x, 0.7, -2.1); o.lookAt(x, 0.3, -14); // nos eixos do carro, que olha para -Z
    o.updateMatrix(); farois.setMatrixAt(i, o.matrix);
  });
  carro.add(farois);
  // fim: uso-facho
  const luminaria = criarFacho(THREE, { comprimento: 6, angulo: 0.5, boca: 0.15, cor: 0xffb060, forca: 0.5 }), rua = new THREE.InstancedMesh(luminaria.geometry, luminaria.material, postes.length);
  postes.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.lookAt(x, 0, z); o.updateMatrix(); rua.setMatrixAt(i, o.matrix); }); scene.add(rua);
  return { farois, rua };
}

export async function medirBarata(ctx) {
  const { THREE, addon, width: w, height: h } = ctx, r = {}, v = (x, y, z) => new THREE.Vector3(x, y, z);
  const [{ EffectComposer }, { RenderPass }, { OutputPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));
  const lerTela = ({ renderer }) => { const gl = renderer.getContext(), px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const direto = (p) => { p.renderer.setRenderTarget(null); p.renderer.render(p.scene, p.camera); return lerTela(p); };
  const comComposer = (p) => { const c = new EffectComposer(p.renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })); c.addPass(new RenderPass(p.scene, p.camera)); c.addPass(new OutputPass()); c.render(); const px = lerTela(p); c.dispose(); return px; };
  const copiar = ({ renderer }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0); return c; };
  const cor = (px, x, y) => [0, 1, 2].map((k) => px[(Math.round(y) * w + Math.round(x)) * 4 + k]), longe = (a, b) => Math.max(...a.map((x, k) => Math.abs(x - b[k])));
  // Duas perguntas sobre a mesma cena: o chão ao longe tem a cor do céu logo acima dele? E a imagem é a mesma com e sem composer? Em níveis de 0 a 255.
  const conferir = (p) => {
    const lugar = p.camera.clone(), fov = p.camera.fov, saida = {};
    const outros = p.scene.children.filter((o) => o !== p.chao && !o.isLight); outros.forEach((o) => { o.visible = false; });
    p.camera.fov = 8; p.camera.position.set(0, 2.2, 5); p.camera.updateProjectionMatrix();
    for (const [nome, lado] of [['aoSol', 1], ['contraOSol', -1]]) {
      p.camera.lookAt(SOL[0] * lado, 2.2, 5 + SOL[2] * lado); const px = direto(p), y = (graus) => h / 2 + h * graus / 8;
      saida[nome] = longe(cor(px, w * 0.2, y(-0.1)), cor(px, w * 0.2, y(0.7))); // 0,7° acima da linha: mais perto dela, o texel do céu já mistura o chão dele
    }
    outros.forEach((o) => { o.visible = true; }); p.camera.copy(lugar); p.camera.fov = fov; p.camera.updateProjectionMatrix();
    const a = comComposer(p), b = direto(p), blocos = new Float32Array((w >> 3) * (h >> 3)); // em blocos de 8 × 8, para o serrilhado das bordas não contar
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) blocos[(y >> 3) * (w >> 3) + (x >> 3)] += (a[(y * w + x) * 4 + k] - b[(y * w + x) * 4 + k]) / 192;
    saida.composer = Math.max(...blocos.map(Math.abs));
    return saida;
  };

  const a = palco(ctx); a.scene.fog = new THREE.FogExp2(new THREE.Color(...CEU.horizonte), 0.004);
  r.nativa = conferir(a); const fotoNativa = copiar(a), antesDaTroca = lerTela(a);

  nevoaPorAltura(THREE, { altura: 3, geral: 1, cor: [9, 0, 9] }); // chamar de novo, logo abaixo, precisa trocar esta névoa, e não somar as duas
  const b = palco(ctx), { scene, camera, renderer } = b;
  // trecho: uso-nevoa
  const ar = nevoaPorAltura(THREE, { altura: 12, cor: CEU.horizonte, corSol: CEU.corSol, direcao: SOL }); // antes do primeiro render
  scene.fog = new THREE.FogExp2(0xffffff, 0.012); // a cor daqui não é usada; a densidade, por metro, pode mudar a cada quadro
  // fim: uso-nevoa
  a.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); const depoisDaTroca = direto(a); a.renderer.dispose(); // material já compilado não vê a troca, nem assim
  r.mudouTarde = depoisDaTroca.reduce((m, x, i) => Math.max(m, Math.abs(x - antesDaTroca[i])), 0);
  const mudarAHora = () => {
    // trecho: hora
    ar.nevoaCor.value.set([0.05, 0.07, 0.16]); // de noite: vale já no próximo quadro, em todos os materiais
    ar.nevoaCorSol.value.fill(0);
    // fim: hora
  };
  r.porAltura = conferir(b); Object.assign(r, medirTransmissao(THREE, renderer, ar, mudarAHora)); ar.nevoaCor.value.set(CEU.horizonte); ar.nevoaCorSol.value.set(CEU.corSol);
  Object.assign(r, medirFacho(THREE, renderer, w, h));
  const semFacho = [direto(b), comComposer(b)], antes = (direto(b), renderer.info.render.calls); acender(THREE, scene, b.carro, b.postes); direto(b); r.chamadasDoFacho = renderer.info.render.calls - antes;
  r.luzNosPostes = Math.min(...b.postes.slice(0, 4).map(([x, y, z]) => { const q = v(x, y - 1, z).project(camera), i = [(q.x + 1) / 2 * w, (q.y + 1) / 2 * h]; return cor(lerTela(b), ...i)[0] - cor(semFacho[0], ...i)[0]; }));
  const somou = (px, base) => px.reduce((m, x, i) => i % 4 === 3 ? m : m + x - base[i], 0); r.forcaSemComposer = somou(direto(b), semFacho[0]) / somou(comComposer(b), semFacho[1]); direto(b);
  const p = document.createElement('canvas'); p.width = w * 2 + 4; p.height = h; const g = p.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, p.width, h); g.drawImage(fotoNativa, 0, 0); g.drawImage(renderer.domElement, w + 4, 0);
  r.paineis = { barata: p.toDataURL('image/jpeg', 0.85) };
  renderer.dispose();
  return r;
}

/** Quanto de uma placa atravessa a névoa, contra a conta feita passo a passo. Devolve o maior erro e três distâncias que interessam ao texto. */
function medirTransmissao(THREE, renderer, ar, mudarAHora) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(0.002, 1, 0.1, 5000), alvo = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType }), px = new Float32Array(64); scene.fog = new THREE.FogExp2(0xffffff, DENSIDADE);
  const comum = new THREE.MeshBasicMaterial(), placa = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), comum); scene.add(placa);
  // Um shader próprio que segue a receita do texto precisa receber a mesma névoa.
  const proprio = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { cor: { value: new THREE.Color() } }]),
    vertexShader: '#include <fog_pars_vertex>\nvoid main() { vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: 'uniform vec3 cor;\n#include <fog_pars_fragment>\nvoid main() { gl_FragColor = vec4(cor, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}' });
  const passa = (olho, ponto) => {
    cam.position.set(0, olho, 0); cam.lookAt(0, ponto[1], -ponto[0]); cam.updateMatrixWorld(); placa.position.set(0, ponto[1], -ponto[0]); placa.quaternion.copy(cam.quaternion); placa.scale.setScalar(Math.hypot(...ponto) + 50);
    const [claro, escuro] = [0xffffff, 0].map((c) => { comum.color.set(c); proprio.uniforms.cor.value.set(c); renderer.setRenderTarget(alvo); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, 4, 4, px); return px[0]; });
    r.escuro = escuro; return claro - escuro;
  };
  const r = {}, conta = (olho, [d, y]) => { const n = 4000, comprido = Math.hypot(d, y - olho); let soma = 0; for (let i = 0; i < n; i++) { const alto = olho + (y - olho) * (i + 0.5) / n - ar.nevoaForma.value[1]; soma += DENSIDADE * (GERAL + (1 - GERAL) * Math.exp(-Math.max(0, alto) / ALTURA)) * comprido / n; } return Math.exp(-soma); };
  const casos = [[2, [10, 1]], [2, [60, 1]], [2, [60, 25]], [2, [600, 100]], [90, [120, 0]], [400, [500, 0]], [20, [200, 20]]]; // o último é horizontal, 20 m acima do chão
  const erro = () => Math.max(...casos.map(([o, p]) => Math.abs(passa(o, p) - conta(o, p))));
  ar.nevoaForma.value[1] = 15; const noAlto = erro(); ar.nevoaForma.value[1] = 0; // um planalto a 15 m
  Object.assign(r, { erroDaConta: Math.max(noAlto, erro()), passaBaixo: passa(2, [60, 1]), passaAlto: passa(2, [60, 25]), passaMorro: passa(2, [600, 100]) });
  placa.material = proprio; r.erroNoProprio = erro(); placa.material = comum; const longe = () => { passa(2, [5000, 2]); return r.escuro; };
  r.nevoaDeDia = longe(); mudarAHora(); r.nevoaDeNoite = longe();
  return r;
}

/** Um farol sozinho no escuro. Procura linha no contorno e no piso, e pulo de brilho quando a câmera atravessa o facho. */
function medirFacho(THREE, renderer, w, h) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, w / h, 0.1, 100), alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4);
  const farol = criarFacho(THREE); farol.position.y = 0.7; farol.lookAt(0, 0.7, 10); scene.add(farol); const { chao, perto } = farol.material.uniforms; chao.value = -50;
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(100, 100).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0 })); piso.visible = false; scene.add(piso);
  const foto = (de, para) => { cam.position.set(...de); cam.lookAt(...para); renderer.setRenderTarget(alvo); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); };
  const coluna = () => { const c = Array.from({ length: h }, (_, y) => px[(y * w + (w >> 1)) * 4]), maior = Math.max(...c); return { maior, degrau: Math.max(...c.slice(1).map((x, i) => Math.abs(x - c[i]))) / maior }; };
  foto([-8, 0.7, 5], [0, 0.7, 5]); const { maior, degrau } = coluna();                                             // de lado, no meio do facho
  piso.visible = true; foto([-8, 2, 9], [0, 0, 9]); const riscado = coluna().degrau; chao.value = 0; foto([-8, 2, 9], [0, 0, 9]); const comPiso = coluna().degrau; piso.visible = false; chao.value = -50;
  // A câmera atravessa o facho de lado, em passos de 5 cm, olhando para o lado de onde ele vem. Pulo: a maior mudança de um passo para o outro, em fração da luz máxima.
  alvo.setSize(w = 64, h = 36);
  const atravessar = () => { const luz = []; for (let x = -3; x <= 3; x += 0.05) { foto([x, 0.7, 7], [x + 10, 0.7, 6]); let s = 0; for (let i = 0; i < w * h * 4; i += 4) s += px[i]; luz.push(s); } const m = Math.max(...luz); return Math.max(...luz.slice(1).map((l, i) => Math.abs(l - luz[i]))) / m; };
  const pulo = atravessar(); perto.value = 0.001; const puloSem = atravessar(); perto.value = 4;
  return { fachoNoMeio: maior / 0.6, degrau, riscado, comPiso, pulo, puloSem };
}
