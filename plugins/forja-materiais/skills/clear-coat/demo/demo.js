// Carroceria simplificada: a base continua fosca e metálica; o verniz é uma segunda camada, lisa, por cima.
export const meta = { titulo: 'Clear coat', legendaAntes: 'tinta sem verniz', legendaDepois: 'clearcoat 1.0' };

export async function setup({ THREE, scene, camera, renderer, util, addon }) {
  // Estúdio com painéis de luz: verniz só aparece se houver algo nítido para refletir.
  const { RoomEnvironment } = await addon('environments/RoomEnvironment.js');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.01).texture;
  scene.background = new THREE.Color(0x30343a);
  const flocos = util.normalDe(256, (u, v) => util.ruido(u, v, 128, 5), 0.6); flocos.repeat.set(6, 6);
  // trecho: tinta
  const tinta = new THREE.MeshPhysicalMaterial({ // MeshStandardMaterial não tem clearcoat
    color: 0x0b3fc4, metalness: 0.55, roughness: 0.5,
    normalMap: flocos, // só na base; o verniz teria o clearcoatNormalMap dele
  });
  // fim: tinta
  const s = new THREE.Shape();
  s.moveTo(-2.1, 0.35); s.bezierCurveTo(-2.25, 0.8, -1.9, 0.98, -1.3, 1.02); s.bezierCurveTo(-0.8, 1.08, -0.6, 1.5, 0.1, 1.52);
  s.bezierCurveTo(0.9, 1.52, 1.2, 1.12, 1.6, 1.02); s.bezierCurveTo(2.1, 0.92, 2.2, 0.7, 2.1, 0.35); s.lineTo(-2.1, 0.35);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.28, bevelSize: 0.22, bevelSegments: 10, curveSegments: 40 });
  geo.translate(0, 0, -0.65);
  const corpo = new THREE.Mesh(geo, tinta);
  const chao = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x3a3a3d, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2;
  scene.add(corpo, chao);
  for (const x of [-1.25, 1.25]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 32), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }));
    r.rotation.x = Math.PI / 2; r.position.set(x, 0.42, 0.9); scene.add(r);
  }
  camera.position.set(-2.6, 1.9, 4.4); camera.lookAt(0, 0.8, 0);
  return { tinta, corpo };
}

export function apply(ctx, { tinta }) {
  // trecho: verniz
  tinta.clearcoat = 1;
  tinta.clearcoatRoughness = 0.05;
  // fim: verniz
}

// trecho: teto
/** Para jogo com bloom: corta o brilho da peça em 4 vezes o threshold dele, antes de gravar no buffer. Chamar de novo troca o número. */
export function limitarBrilho(material, threshold) {
  const antes = material.onBeforeCompile.semTeto ?? { compilar: material.onBeforeCompile, chave: material.customProgramCacheKey() };
  material.onBeforeCompile = (sh, renderer) => {
    antes.compilar.call(material, sh, renderer); // mantém o que outra técnica já injetou nesta tinta
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(${(4 * threshold).toFixed(2)}));`);
  };
  material.onBeforeCompile.semTeto = antes;
  material.customProgramCacheKey = () => `${antes.chave} teto ${threshold}`; // sem isto, dois tetos diferentes dividiriam o mesmo shader
  material.needsUpdate = true;
}
// fim: teto

/** O carro contra o sol baixo, com bloom de threshold 2,6, sem e com o teto. branco: % da tela estourada; furos: pixels pretos no meio do reflexo. */
async function solBaixo({ THREE, renderer, scene, camera, addon, width: w, height: h }, { tinta }) {
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map((n) => addon(`postprocessing/${n}.js`)));
  const sol = new THREE.DirectionalLight(0xffd9a8, 6), antes = [camera.position.clone(), camera.quaternion.clone(), renderer.toneMapping, scene.environmentIntensity], painel = document.createElement('canvas'), g = painel.getContext('2d', { willReadFrequently: true }), r = {};
  painel.width = w * 2 + 4; painel.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, painel.width, h); g.font = '600 18px sans-serif';
  sol.position.set(2.6, 1.1, -4.4); scene.add(sol); camera.position.set(-2.6, 2.4, 4.4); camera.lookAt(0, 0.8, 0); renderer.toneMapping = THREE.AgXToneMapping; scene.environmentIntensity = 0.5;
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
  for (const p of [new RenderPass(scene, camera), new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.15, 2.6), new OutputPass()]) composer.addPass(p);
  for (const [nome, threshold, x, texto] of [['sem', 1e6, 0, 'sol baixo e bloom, sem teto'], ['com', 2.6, w + 4, 'com limitarBrilho']]) {
    limitarBrilho(tinta, threshold); composer.render(0); g.drawImage(renderer.domElement, x, 0);
    const px = g.getImageData(x, 0, w, h).data, claro = (i) => Math.min(px[i], px[i + 1], px[i + 2]) > 235; let branco = 0, furos = 0;
    for (let i = 16; i < px.length; i += 4) { if (claro(i)) branco++; else if (px[i + 1] < 40 && claro(i - 16)) furos++; }
    r[nome] = { branco: branco / (w * h), furos };
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 10, 10, g.measureText(texto).width + 20, 30); g.fillStyle = '#fff'; g.fillText(texto, x + 20, 31);
  }
  for (const p of composer.passes) p.dispose?.(); composer.dispose(); scene.remove(sol); delete tinta.onBeforeCompile; delete tinta.customProgramCacheKey; tinta.needsUpdate = true;
  camera.position.copy(antes[0]); camera.quaternion.copy(antes[1]); renderer.toneMapping = antes[2]; scene.environmentIntensity = antes[3];
  return { ...r, foto: painel.toDataURL('image/jpeg', 0.82) };
}

/** Três placas de luz 1 em um alvo HDR, cada uma com o código de outra técnica no material: pinta de vermelho, de verde e de vermelho. Teto de 0,5 nas duas primeiras; na terceira, posto em 0,125 e depois trocado para 0,75. */
function tetoComOutraTecnica({ THREE, renderer }) {
  const cena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1.5, 1.5, 0.5, -0.5, 0, 2), alvo = new THREE.WebGLRenderTarget(3, 1, { type: THREE.FloatType }), px = new Float32Array(12);
  ['vec3(1., 0., 0.)', 'vec3(0., 1., 0.)', 'vec3(1., 0., 0.)'].forEach((cor, i) => {
    const m = new THREE.MeshBasicMaterial(), placa = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); placa.position.set(i - 1, 0, -1); cena.add(placa);
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb = ${cor};`); }; m.customProgramCacheKey = () => cor;
    if (i === 2) limitarBrilho(m, 0.03125); limitarBrilho(m, i === 2 ? 0.1875 : 0.125);
  });
  renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, 3, 1, px); alvo.dispose();
  return [0, 4, 8].map((i) => [...px.subarray(i, i + 3)].join(' ')).join(', ');
}

export const ROUGHNESS_DO_VERNIZ = [0.05, 0.1, 0.2]; // os valores da tabela da skill

// Mede só os pixels da lataria: o ponto mais branco, a borda mais dura do brilho e o azul da tinta por baixo.
export async function measure(ctx, { tinta, corpo }) {
  const { THREE, renderer, scene, camera, width, height, render } = ctx;
  const gl = renderer.getContext(), ler = () => { const p = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const silhueta = new THREE.Scene(), pintar = (c) => new THREE.MeshBasicMaterial({ color: c });
  scene.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, pintar(o === corpo ? 0xffffff : 0)); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); silhueta.add(m); });
  renderer.render(silhueta, camera);
  const mascara = ler(), lataria = [];
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) { const i = y * width + x; if ([i, i - 1, i + 1, i - width, i + width].every((k) => mascara[k * 4] === 255)) lataria.push(i * 4); }
  const brilho = () => {
    render();
    const px = ler(), azul = [];
    let branco = 0, borda = 0;
    for (const i of lataria) {
      branco = Math.max(branco, Math.min(px[i], px[i + 1], px[i + 2]));
      borda = Math.max(borda, Math.abs(px[i + 4] - px[i]), Math.abs(px[i + width * 4] - px[i]));
      azul.push(px[i + 2]);
    }
    return { branco, borda, azul: azul.sort((a, b) => a - b)[azul.length >> 1] };
  };
  const m = brilho();
  // Duas condições em que o verniz não ajuda: ambiente sem contraste e base já lisa. Na captura sem verniz, também o ambiente 60% mais forte.
  const { environment } = scene, liso = new THREE.Scene(), gerador = new THREE.PMREMGenerator(renderer);
  liso.background = new THREE.Color(0.6, 0.6, 0.6);
  const ceuLiso = gerador.fromScene(liso);
  scene.environment = ceuLiso.texture; m.noCeuLiso = brilho(); scene.environment = environment;
  tinta.roughness = 0.1; m.baseLisa = brilho(); tinta.roughness = 0.5;
  ceuLiso.dispose(); gerador.dispose();
  if (!tinta.clearcoat) { scene.environmentIntensity = 1.6; m.ambienteForte = brilho(); scene.environmentIntensity = 1; render(); return m; }
  // Mesma cena com cada roughness de verniz: quantos pixels da lataria mudam de um valor para o outro.
  const original = tinta.clearcoatRoughness, foto = (r) => { tinta.clearcoatRoughness = r; render(); return ler(); };
  const mudou = (a, b) => lataria.filter((i) => [0, 1, 2].some((k) => Math.abs(a[i + k] - b[i + k]) > 1)).length / lataria.length;
  const fotos = ROUGHNESS_DO_VERNIZ.map(foto);
  m.passosDaTabela = fotos.slice(1).map((f, k) => mudou(fotos[k], f));
  m.abaixoDoMinimo = mudou(foto(0), foto(0.045));
  tinta.clearcoatRoughness = original;
  // A pintura com e sem flocos. Depois, o mesmo só com o verniz: base preta e sem brilho próprio.
  const { normalMap, clearcoatNormalMap, metalness, specularIntensity } = tinta, cor = tinta.color.clone();
  const semFlocos = (medir) => { Object.assign(tinta, { normalMap: null, clearcoatNormalMap: null, needsUpdate: true }); const r = medir(); Object.assign(tinta, { normalMap, clearcoatNormalMap, needsUpdate: true }); return r; };
  const ver = () => foto(original);
  m.flocosNaTinta = mudou(ver(), semFlocos(ver));
  tinta.color.set(0); Object.assign(tinta, { metalness: 0, specularIntensity: 0 }); m.flocosNoVerniz = mudou(ver(), semFlocos(ver)); m.soVerniz = brilho().branco;
  tinta.color.copy(cor); Object.assign(tinta, { metalness, specularIntensity }); render();
  const { foto: painel, ...sol } = await solBaixo(ctx, { tinta }); render();
  m.comOutraTecnica = tetoComOutraTecnica(ctx);
  return { ...m, sol, paineis: { 'sol-no-verniz': painel } };
}

export function check({ antes, depois, dif }) {
  const pct = (x) => `${(x * 100).toFixed(1)}%`, { passosDaTabela = [0], abaixoDoMinimo = 1 } = depois;
  return [
    { nome: 'reflexo nítido apareceu sobre a tinta', ok: dif.fracMudou > 0.1 && depois.luzMax > antes.luzMax, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'há um brilho estreito e branco sobre um largo e azul', ok: depois.branco > 230 && depois.borda > 2 * antes.borda && Math.abs(depois.azul / antes.azul - 1) < 0.08,
      detalhe: `ponto mais branco ${antes.branco} → ${depois.branco}, borda mais dura ${antes.borda} → ${depois.borda}, azul da tinta ${antes.azul} → ${depois.azul}` },
    { nome: 'clarear o ambiente não imita o verniz', ok: antes.ambienteForte.branco < 180, detalhe: `ponto mais branco com o ambiente 60% mais forte: ${antes.ambienteForte.branco}` },
    { nome: 'num céu liso o verniz perde as linhas nítidas', ok: depois.noCeuLiso.borda < 0.4 * depois.borda, detalhe: `borda mais dura ${depois.borda} no estúdio, ${depois.noCeuLiso.borda} no céu liso` },
    { nome: 'sobre base já lisa o verniz quase não acrescenta', ok: depois.baseLisa.borda < 1.1 * antes.baseLisa.borda, detalhe: `borda mais dura ${antes.baseLisa.borda} → ${depois.baseLisa.borda}` },
    { nome: 'cada roughness de verniz da tabela muda a imagem', ok: passosDaTabela.every((x) => x > 0.01) && abaixoDoMinimo === 0,
      detalhe: `${ROUGHNESS_DO_VERNIZ.join(' → ')} muda ${passosDaTabela.map(pct).join(' e ')} da lataria; de 0 a 0.045, ${pct(abaixoDoMinimo)}` },
    { nome: 'os flocos mexem na tinta e não no verniz', ok: depois.flocosNaTinta > 0.05 && depois.flocosNoVerniz < 0.01 && depois.soVerniz > 100, detalhe: `mudam ${pct(depois.flocosNaTinta)} da lataria; só com o verniz, ${pct(depois.flocosNoVerniz)}` },
    { nome: 'com bloom e sol baixo, o teto segura a mancha branca', ok: depois.sol?.sem.branco > 3 * depois.sol?.com.branco && depois.sol.com.branco > 0.0005 && depois.sol.com.branco < 0.0025, detalhe: `${(100 * depois.sol?.sem.branco).toFixed(2)}% da tela estourada sem teto, ${(100 * depois.sol?.com.branco).toFixed(2)}% com ele` },
    { nome: 'com o teto, o reflexo não tem furo preto', ok: depois.sol?.sem.furos > 0 && depois.sol?.com.furos === 0, detalhe: `${depois.sol?.sem.furos} pixels pretos sem teto, ${depois.sol?.com.furos} com ele` },
    { nome: 'o teto mantém o código que outra técnica já pôs no material', ok: depois.comOutraTecnica === '0.5 0 0, 0 0.5 0, 0.75 0 0', detalhe: `vermelho, verde e vermelho de teto trocado: ${depois.comOutraTecnica}` },
    { nome: 'nenhuma textura ou malha nova', ok: antes.texturas === depois.texturas && antes.triangulos === depois.triangulos },
  ];
}
