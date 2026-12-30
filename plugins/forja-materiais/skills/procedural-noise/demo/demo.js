// Mesma estrada e mesmo morro: de cor chapada para ruído em várias escalas, calculado no shader em coordenadas de mundo.
export const meta = { titulo: 'Procedural noise', legendaAntes: 'cor chapada', legendaDepois: 'ruído em 3 escalas' };

// trecho: ruido
export const GLSL_RUIDO = /* glsl */`
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 r = mat2(.8,.6,-.6,.8);
  for (int i = 0; i < 5; i++) { s += a * ruido(p); p = r * p * 2.03 + 17.; a *= .5; } return s; }
// Versões que se repetem a cada n células, com n inteiro, para mundo grande. Sem giro e com a frequência em dobro exato, senão o período se perde.
float ruidoP(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec4 c = mod(vec4(i, i + 1.), n);
  return mix(mix(hash12(c.xy), hash12(c.zy), f.x), mix(hash12(c.xw), hash12(c.zw), f.x), f.y); }
float fbmP(vec2 p, float n){ float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * ruidoP(p, n); p = p * 2. + 17.; n *= 2.; a *= .5; } return s; }`;

// Injeta a variação no MeshStandardMaterial sem perder luz, sombra e névoa. Chame uma vez por material.
export function comRuido(material, corpoGLSL) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} ruído: ${corpoGLSL}`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${GLSL_RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${corpoGLSL}`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais diferentes dividem o mesmo shader
  material.needsUpdate = true;
}
// fim: ruido

export function setup({ THREE, scene, camera }) {
  scene.background = new THREE.Color(0xa9cbe6);
  scene.fog = new THREE.Fog(0xa9cbe6, 20, 70);
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x6b6353, 1.6));
  const sol = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sol.position.set(6, 9, 4);
  scene.add(sol);
  const estrada = new THREE.Mesh(new THREE.PlaneGeometry(9, 90), new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 0.9 }));
  estrada.rotation.x = -Math.PI / 2; estrada.position.z = -30;
  const geo = new THREE.PlaneGeometry(70, 90, 70, 45);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), d = Math.max(0, Math.abs(x) - 4.6);
    p.setZ(i, -0.05 + d * d * 0.035 + Math.sin(p.getY(i) * 0.35 + x) * Math.min(1, d) * 0.35);
  }
  geo.computeVertexNormals();
  const morro = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6d8f4a, roughness: 1 }));
  morro.rotation.x = -Math.PI / 2; morro.position.z = -30;
  scene.add(estrada, morro);
  camera.position.set(0.8, 1.9, 7);
  camera.lookAt(0, 0.9, -8);
  return { estrada, morro };
}

export function apply(ctx, { estrada, morro }) {
  // trecho: estrada
  comRuido(estrada.material, /* glsl */`
    vec2 p = vMundo.xz;
    float macro = fbm(p * .18);                                  // manchas de 5 m
    float medio = fbm(p * 1.3 + 40.);                            // remendos de 70 cm
    float grao  = ruido(p * 70.) * .6 + ruido(p * 31.) * .4;     // brita
    float trilha = smoothstep(.9, .2, abs(abs(p.x) - 1.7));      // desgaste onde o pneu passa
    diffuseColor.rgb *= .1 + .85 * macro + .55 * medio + .5 * (grao - .5) - .2 * trilha;`);
  // fim: estrada
  comRuido(morro.material, /* glsl */`
    vec2 p = vMundo.xz;
    vec2 torcido = p + 3. * vec2(fbm(p * .15), fbm(p * .15 + 9.)); // domain warping quebra o ar de "bolha"
    float terra = smoothstep(.42, .62, fbm(torcido * .22));
    vec3 grama = mix(vec3(.05,.11,.02), vec3(.24,.30,.08), fbm(p * 1.7));
    diffuseColor.rgb = mix(grama, vec3(.26,.17,.10), terra) * (.75 + .5 * ruido(p * 24.));`);
}

// A estrada sozinha, vista de cima e com luz igual em toda parte: mede cada escala do desenho, a trilha e se o desenho fica preso ao mundo.
function deCima({ THREE, renderer }, material) {
  const w = 128, h = 64, alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4);
  const cena = new THREE.Scene(), peca = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  peca.rotation.x = camera.rotation.x = -Math.PI / 2; cena.add(peca, new THREE.AmbientLight(0xffffff, 1));
  // Por quanto o ruído multiplica a cor em cada pixel, em uma área do mundo com centro em x, z. folga aumenta a peça, sem mexer na câmera.
  const foto = (x, z, largura, altura, folga = 1) => {
    peca.position.set(x + (folga - 1) * largura * 0.3, 0, z); peca.scale.set(largura * folga, altura * folga, 1); camera.position.set(x, 1, z);
    Object.assign(camera, { left: -largura / 2, right: largura / 2, top: altura / 2, bottom: -altura / 2 }).updateProjectionMatrix();
    renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px);
    return Array.from({ length: w * h }, (_, i) => px[i * 4 + 1] * Math.PI / material.color.g);
  };
  const media = (v, x0, y0, lx, ly) => { let s = 0; for (let y = 0; y < ly; y++) for (let x = 0; x < lx; x++) s += v[(y0 + y) * w + x0 + x]; return s / (lx * ly); };
  // Quanto o brilho muda entre blocos vizinhos de n pixels: a força da escala desse tamanho.
  const variacao = (v, n) => { let s = 0, q = 0; for (let y = 0; y + n <= h; y += n) for (let x = 0; x + 2 * n <= w; x += n, q++) s += Math.abs(media(v, x, y, n, n) - media(v, x + n, y, n, n)); return s / q; };
  const longe = foto(200, 0, 128, 64), meio = foto(200, 0, 16, 8), perto = foto(200, 0, 0.256, 0.128), pista = foto(0, 0, 6.4, 400), outra = foto(200, 0, 16, 8, 3);
  const faixa = (x) => media(pista, Math.round((x / 6.4 + 0.5) * w) - 4, 0, 8, h); // 40 cm de largura por 400 m de comprimento
  const r = { macro: variacao(longe, 4), medio: variacao(meio, 4), grao: variacao(perto, 6), trilha: (faixa(-0.4) + faixa(0.4) - faixa(-1.7) - faixa(1.7)) / 2, outraPeca: meio.reduce((s, k, i) => s + Math.abs(k - outra[i]), 0) / meio.length };
  alvo.dispose(); peca.geometry.dispose(); return r;
}

export const PERIODO = 1024; // metros que o mundo anda de cada vez quando a origem é deslocada
export const MANCHA_PERIODICA = 'fbmP(vMundo.xz * .1875, 192.)'; // 1024 m × 0,1875 células por metro = 192 células
export const GRAO_PERIODICO = 'ruidoP(vMundo.xz * 70., 71680.)'; // o mesmo grão da estrada: 1024 × 70

// Fotografa de cima uma faixa de 16×8 m centrada em x, com a mancha no vermelho e o grão no verde, para achar emenda e salto.
export function measure({ THREE, renderer }, { estrada }) {
  const w = 128, h = 64, alvo = new THREE.WebGLRenderTarget(w, h), material = new THREE.MeshBasicMaterial();
  comRuido(material, `diffuseColor.rgb = vec3(${MANCHA_PERIODICA}, ${GRAO_PERIODICO}, 0.);`);
  const cena = new THREE.Scene(), chao = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), material), camera = new THREE.OrthographicCamera(-8, 8, 4, -4, 0, 2);
  chao.rotation.x = camera.rotation.x = -Math.PI / 2; cena.add(chao);
  const foto = (x) => {
    chao.position.set(x, 0, 3); camera.position.set(x, 1, 3);
    renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null);
    const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); return px;
  };
  const degrau = (px, x, c) => { let s = 0; for (let y = 0; y < h; y++) s += Math.abs(px[(y * w + x) * 4 + c] - px[(y * w + x - 1) * 4 + c]); return s / h; };
  const borda = foto(PERIODO), a = foto(5), b = foto(5 + PERIODO);
  const [mancha, grao] = [0, 1].map((c) => {
    let vizinhos = 0, salto = 0;
    for (let x = 1; x < w; x++) if (x !== w / 2) vizinhos += degrau(borda, x, c) / (w - 2);
    for (let i = c; i < a.length; i += 4) salto += Math.abs(a[i] - b[i]) / (w * h);
    return { emenda: degrau(borda, w / 2, c) / vizinhos, salto }; // emenda: 1 é igual ao resto; salto em níveis de 0 a 255
  });
  // Dois materiais iguais, cada um com o seu ruído: um pinta de vermelho, o outro de verde.
  const cores = ['1., 0.', '0., 1.'].map((c) => { const m = new THREE.MeshBasicMaterial(); comRuido(m, `diffuseColor.rgb = vec3(${c}, 0.);`); chao.material = m; const px = foto(5); m.dispose(); return px[0] > px[1] ? 'vermelho' : 'verde'; });
  for (const x of [alvo, material, chao.geometry]) x.dispose();
  return { mancha, grao, cores, estrada: deCima({ THREE, renderer }, estrada.material) };
}

export function check({ antes, depois, dif }) {
  const { mancha, grao, estrada: e } = depois, pct = (x) => `${(x * 100).toFixed(1)}%`, semDivisa = (r) => r.emenda < 2 && r.salto < 1, conta = (r) => `na divisa, ${r.emenda.toFixed(1)} vez o degrau dos vizinhos; salto médio de ${r.salto.toFixed(2)} níveis`;
  return [
    { nome: 'a superfície deixou de ser chapada', ok: depois.luzDesvio > antes.luzDesvio * 1.08 && dif.fracMudou > 0.35, detalhe: `desvio de luz ${antes.luzDesvio.toFixed(3)} → ${depois.luzDesvio.toFixed(3)}` },
    { nome: 'a estrada tem manchas de 5 m', ok: e.macro > 0.05, detalhe: `blocos vizinhos de 4 m variam ${pct(e.macro)}` },
    { nome: 'a estrada tem remendos de 70 cm', ok: e.medio > 0.042, detalhe: `blocos vizinhos de 50 cm variam ${pct(e.medio)}` },
    { nome: 'a estrada tem brita', ok: e.grao > 0.033, detalhe: `blocos vizinhos de 1,2 cm variam ${pct(e.grao)}` },
    { nome: 'a trilha do pneu é mais escura que o meio da pista', ok: e.trilha > 0.14 && e.trilha < 0.26, detalhe: `${pct(e.trilha)} da cor da pista a menos` },
    { nome: 'o desenho fica preso ao mundo, e não à peça', ok: e.outraPeca < 0.03, detalhe: `outra peça no mesmo lugar muda ${pct(e.outraPeca)}` },
    { nome: 'deslocar a origem do mundo não cria emenda nem salto', ok: semDivisa(mancha), detalhe: `mancha: ${conta(mancha)}` },
    { nome: 'o grão também não pula quando a origem se desloca', ok: semDivisa(grao), detalhe: `grão: ${conta(grao)}` },
    { nome: 'dois materiais com ruídos diferentes não dividem o shader', ok: depois.cores.join() === 'vermelho,verde', detalhe: depois.cores.join(' e ') },
    { nome: 'nenhuma textura foi carregada', ok: depois.texturas === antes.texturas, detalhe: `${depois.texturas} texturas` },
    { nome: 'malha e chamadas iguais', ok: antes.triangulos === depois.triangulos && antes.chamadas === depois.chamadas, detalhe: `${depois.chamadas} chamadas` },
  ];
}
