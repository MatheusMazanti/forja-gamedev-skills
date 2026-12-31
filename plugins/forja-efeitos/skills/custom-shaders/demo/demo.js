// Três shaders de jogo na mesma cena: dissolver, contorno por casca invertida e água com espuma na margem.
export const meta = { titulo: 'Custom shaders', legendaAntes: 'materiais padrão', legendaDepois: 'dissolver, contorno e água' };

// trecho: dissolver
const RUIDO = /* glsl */`
  float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

/** Dissolve com borda em brasa, sem perder a luz do material. quanto: 0 inteiro, 1 sumiu. Serve também no material de profundidade, que faz a sombra. */
export function dissolver(material, uniforms) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} dissolver`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // outra técnica pode usar o mesmo material
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocal; uniform float quanto; uniform vec3 brasa;\n${RUIDO}`)
      .replace('#include <alphatest_fragment>', /* glsl */`#include <alphatest_fragment>
        float d = n3(vLocal * 5.) * .7 + n3(vLocal * 13.) * .3 - mix(-.07, 1., quanto); // começa em -0,07 para o objeto inteiro não ter brasa
        if (d < 0.) discard; // neste ponto porque o material de profundidade também passa por ele
        `)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        totalEmissiveRadiance += brasa * (1. - smoothstep(0., .07, d)); // borda acesa; só existe no material com luz
        `);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais com técnicas anteriores diferentes dividem o mesmo programa
  material.needsUpdate = true;
  return material;
}
// fim: dissolver

// trecho: contorno
/** Contorno: a mesma malha, inflada pela normal e vista por dentro. px é a espessura em pixels, igual em toda direção. */
export function contorno(THREE, malha, px, altura, cor = 0x10131a) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { cor: { value: new THREE.Color(cor) }, px: { value: px / altura } },
    vertexShader: /* glsl */`
      uniform float px;
      void main(){
        vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        vec2 aspecto = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);              // largura da tela dividida pela altura
        vec2 n = normalize((projectionMatrix * vec4(normalMatrix * normal, 0.)).xy * aspecto); // direção da normal em pixels
        c.xy += n / aspecto * px * 2. * c.w;                                                   // sem a divisão, o contorno engorda nas laterais
        gl_Position = c;
      }`,
    fragmentShader: 'uniform vec3 cor; void main(){ gl_FragColor = vec4(cor, 1.);\n#include <colorspace_fragment>\n}' });
  const casca = new THREE.Mesh(malha.geometry, m); malha.add(casca); return casca;
}
// fim: contorno

// trecho: agua
/** Água com cor e espuma pela profundidade. fundo: alvo com depthTexture, onde a cena foi desenhada sem a água. */
export function materialDeAgua(THREE, camera, fundo) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { prof: { value: fundo.depthTexture }, tela: { value: new THREE.Vector2(fundo.width, fundo.height) }, near: { value: camera.near }, far: { value: camera.far }, t: { value: 0 } },
    vertexShader: 'varying vec3 vM; varying float vZ; void main(){ vec4 m = modelMatrix * vec4(position, 1.); vM = m.xyz; vec4 v = viewMatrix * m; vZ = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */`#include <packing>
      uniform sampler2D prof; uniform vec2 tela; uniform float near, far, t; varying vec3 vM; varying float vZ; ${RUIDO}
      void main(){
        float onda = n3(vec3(vM.xz * 3., t * .6));
        float fundo = -perspectiveDepthToViewZ(texture2D(prof, gl_FragCoord.xy / tela).r, near, far);
        float agua = max(0., fundo - vZ);                                                // metros de água na linha de visão
        float espuma = step(agua, .16 + .34 * onda);                                     // só onde a água é rasa, com borda irregular
        vec3 c = mix(vec3(.36, .78, .76), vec3(.03, .22, .38), 1. - exp(-agua * 1.1));   // rasa clara, funda escura
        espuma *= step(.07, n3(vec3(vM.xz * 7., t))); c = mix(c + .10 * smoothstep(.62, .7, onda), vec3(1.), espuma);
        gl_FragColor = vec4(c, mix(clamp(.25 + agua * .7, 0., .94), 1., espuma));
        #include <colorspace_fragment>
      }` });
}
// fim: agua

export function setup({ THREE, scene, camera, util }) {
  scene.background = new THREE.Color(0xb7d3e4); scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x7a6f60, 2)); const sol = new THREE.DirectionalLight(0xfff0d8, 2.6); sol.position.set(-4, 7, 5); scene.add(sol);
  const g = new THREE.PlaneGeometry(16, 12, 120, 90), p = g.attributes.position; // praia que desce para a água
  for (let i = 0; i < p.count; i++) p.setZ(i, -0.28 * p.getY(i) * -1 - 0.35 + 0.5 * (util.fbm(p.getX(i) / 16 + 0.5, p.getY(i) / 12 + 0.5, 5) - 0.5)); g.computeVertexNormals();
  const areia = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd9c08e, roughness: 1 })); areia.rotation.x = Math.PI / -2; areia.rotation.z = Math.PI; scene.add(areia);
  const agua = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.MeshStandardMaterial({ color: 0x2f86ad, transparent: true, opacity: 0.8 })); agua.rotation.x = -Math.PI / 2; agua.position.y = -0.25; scene.add(agua);
  const a = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.23, 160, 24), new THREE.MeshStandardMaterial({ color: 0x7c5cc4, roughness: 0.5 })); a.position.set(-1.7, 1.35, 0);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 32), new THREE.MeshStandardMaterial({ color: 0xe0683a, roughness: 0.7 })); b.position.set(1.7, 1.2, 0); scene.add(a, b);
  camera.position.set(0, 2.6, 6.2); camera.lookAt(0, 0.6, 0);
  return { a, b, agua, areia };
}

export function apply(ctx, estado) {
  const { a, b, agua } = estado, { THREE, renderer, scene, camera, height: h } = ctx;
  // trecho: uso-dissolver
  const quanto = { value: 0.46 }, brasa = { value: new THREE.Color(6, 2, 0.4) }; // mude quanto.value a cada quadro
  dissolver(a.material, { quanto, brasa }).side = THREE.DoubleSide;               // para ver o lado de dentro pelos furos
  a.customDepthMaterial = dissolver(new THREE.MeshDepthMaterial(), { quanto, brasa }); // sem isto, a sombra continua inteira
  // fim: uso-dissolver
  contorno(THREE, b, 3, h);
  // trecho: uso-agua
  const fundo = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
  agua.material = materialDeAgua(THREE, camera, fundo);
  const { t, tela } = agua.material.uniforms;
  const desenhar = (segundos) => {
    t.value = segundos; // tempo do jogo: sem ele, a água fica parada
    renderer.getDrawingBufferSize(tela.value); fundo.setSize(tela.value.x, tela.value.y); // pixels reais, que mudam com a janela e com setPixelRatio
    agua.visible = false; renderer.setRenderTarget(fundo); renderer.render(scene, camera); // sem a água: ela não pode ler a profundidade em que é desenhada
    agua.visible = true; renderer.setRenderTarget(null); renderer.render(scene, camera);
  };
  // fim: uso-agua
  ctx.render = () => desenhar(ctx.tempo);
  Object.assign(estado, { quanto, desenhar });
}

// Onde cada objeto aparece na tela, para o check olhar um shader por vez.
export function measure(ctx, { a, b, quanto, desenhar }) {
  const { THREE, renderer, scene, camera, width: w, height: h } = ctx;
  const lugar = (o, raio) => { const c = o.position.clone().project(camera), r = o.position.clone().add(new THREE.Vector3(0, raio, 0)).project(camera); return [Math.round((c.x + 1) / 2 * w), Math.round((1 - c.y) / 2 * h), Math.ceil((r.y - c.y) / 2 * h)]; };
  const r = { no: lugar(a, 1.1), esfera: lugar(b, 0.9) };
  if (!quanto) return r;
  const gl = renderer.getContext(); while (gl.getError()); ctx.render(0); r.erroDeGl = gl.getError();
  const [nx, ny, nr] = r.no, noNo = (cor) => { // pixels do retângulo do nó em que cor(r, g, b) é verdade
    const lado = 2 * nr, px = new Uint8Array(lado * lado * 4); ctx.render(0); gl.readPixels(nx - nr, h - ny - nr, lado, lado, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let n = 0; for (let i = 0; i < px.length; i += 4) if (cor(px[i], px[i + 1], px[i + 2])) n++; return n;
  }, ehBrasa = (x, y, z) => x > 230 && y > 90 && z < 200, ehRoxo = (x, y, z) => z - y > 30 && x > y, usado = quanto.value;
  quanto.value = 0; r.brasaInteiro = noNo(ehBrasa); r.roxoInteiro = noNo(ehRoxo);
  quanto.value = 1; r.roxoSumiu = noNo(ehRoxo); quanto.value = usado;
  // Dois materiais com o dissolver; no segundo, outra técnica pinta de vermelho antes. O vermelho precisa sobreviver.
  const cena = new THREE.Scene(), alvo = new THREE.WebGLRenderTarget(1, 1), olho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2); olho.position.z = 1; cena.add(new THREE.AmbientLight(0xffffff, 3));
  r.duasTecnicas = [false, true].map((pintar) => {
    const m = new THREE.MeshStandardMaterial(), px = new Uint8Array(4), placa = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    if (pintar) m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vec3(1., 0., 0.);'); };
    dissolver(m, { quanto: { value: 0 }, brasa: { value: new THREE.Color(0) } }); cena.add(placa);
    renderer.setRenderTarget(alvo); renderer.render(cena, olho); renderer.setRenderTarget(null); cena.remove(placa);
    renderer.readRenderTargetPixels(alvo, 0, 0, 1, 1, px); return [...px.subarray(0, 3)];
  });
  // Parede preta de 40 m com o dissolver em 0, sem luz: qualquer pixel aceso é brasa fora de hora.
  const parede = new THREE.MeshStandardMaterial({ color: 0 }), n = 256, larga = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4), longe = new THREE.OrthographicCamera(-20, 20, 20, -20, 0, 2), escura = new THREE.Scene();
  dissolver(parede, { quanto: { value: 0 }, brasa: { value: new THREE.Color(6, 2, 0.4) } }); escura.add(new THREE.Mesh(new THREE.PlaneGeometry(40, 40), parede)); longe.position.z = 1;
  renderer.setRenderTarget(larga); renderer.render(escura, longe); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(larga, 0, 0, n, n, px);
  r.brasaNaParede = px.filter((x, i) => i % 4 === 0 && x > 10).length;
  // A água de novo com o dobro de pixels por ponto, como em um celular, e um segundo depois.
  const lerAgua = (pr) => { // pixels da água entre o nó e a esfera, mais a margem
    const larg = 50 * pr, alt = 100 * pr, px = new Uint8Array(larg * alt * 4); gl.readPixels(300 * pr, (h - 250) * pr, larg, alt, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const verde = (y) => { let s = 0; const l = (h - 1 - y - (h - 250)) * pr; for (let x = 0; x < larg; x++) s += px[(l * larg + x) * 4 + 1] / larg; return s; };
    return { px, raso: verde(220) - verde(165), espuma: px.filter((v, i) => i % 4 === 1 && v > 245).length / pr / pr };
  };
  desenhar(0); const parada = lerAgua(1); desenhar(1); const depois1s = lerAgua(1);
  r.aguaMexeu = parada.px.filter((v, i) => i % 4 === 1 && Math.abs(v - depois1s.px[i]) > 8).length / 5000;
  renderer.setPixelRatio(2); desenhar(0); const dobro = lerAgua(2); renderer.setPixelRatio(1);
  r.dpr = [parada, dobro].map((x) => ({ raso: x.raso, espuma: x.espuma }));
  // Sombra do nó em um chão branco, com o sol a pino. A câmera começa abaixo do nó, então só vê o chão.
  const palco = new THREE.Scene(), sol = new THREE.DirectionalLight(0xffffff, 3), lampada = new THREE.PointLight(0xffffff, 80), chao = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ roughness: 1 })), alto = new THREE.OrthographicCamera(-2, 2, 2, -2, 0, 2), lugarDoNo = a.position.clone();
  sol.position.y = 5; sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
  lampada.position.y = 5; lampada.castShadow = true; a.customDistanceMaterial = dissolver(new THREE.MeshDistanceMaterial(), { quanto });
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; alto.position.y = 0.5; alto.lookAt(0, 0, 0); a.position.set(0, 2, 0); a.castShadow = true; palco.add(sol, lampada, chao, a);
  renderer.shadowMap.enabled = true;
  [r.sombra, r.sombraDaLampada] = [sol, lampada].map((luz) => [0, usado, 1].map((v) => {
    sol.visible = luz === sol; lampada.visible = luz === lampada; quanto.value = v; renderer.setRenderTarget(larga); renderer.render(palco, alto); renderer.setRenderTarget(null);
    renderer.readRenderTargetPixels(larga, 0, 0, n, n, px); return px.filter((x, i) => i % 4 === 0 && x < 60).length;
  }));
  renderer.shadowMap.enabled = false; quanto.value = usado; a.castShadow = false; a.position.copy(lugarDoNo); scene.add(a);
  ctx.render(0);
  return r;
}

// Pixels de contorno do centro da esfera para fora. O pixel misturado da borda conta pela parte coberta.
function espessura(px, w, [cx, cy, raio], dx, dy) {
  const v = (k) => { const i = ((cy + dy * k) * w + cx + dx * k) * 4; return px[i] + px[i + 1] + px[i + 2]; }, tinta = 0x10 + 0x13 + 0x1a;
  let k = raio - 8, n = 0; while (k < raio + 14 && v(k) > tinta + 9) k++;
  if (k === raio + 14) return 0;
  const parte = (borda, vizinho) => Math.min(1, Math.max(0, (v(vizinho) - v(borda)) / (v(vizinho) - tinta)));
  n += parte(k - 1, k - 2); while (v(k) <= tinta + 9) { n++; k++; }
  return n + parte(k, k + 1);
}

export function check({ dif, pxAntes, pxDepois, width: w, height: h, depois }) {
  const { no: [nx, ny, nr], esfera } = depois; let espuma = 0, roxo = 0, furos = 0, brasa = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, [r, g, b] = pxDepois.subarray(i, i + 3), eraNo = pxAntes[i + 2] - pxAntes[i + 1] > 30 && pxAntes[i] > pxAntes[i + 1];
    if (r > 245 && g > 245 && b > 245 && y > ny + nr) espuma++;
    if (Math.abs(x - nx) > nr * 1.2 || Math.abs(y - ny) > nr || !eraNo) continue;
    roxo++; if (r > 230 && g > 90 && b < 200) brasa++; else if (b > r + 10 && !(b - g > 30 && r > g)) furos++; // furo de verdade mostra o céu ou a água de trás
  }
  const lados = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dy]) => espessura(pxDepois, w, esfera, dx, dy)), maior = Math.max(...lados), menor = Math.min(...lados);
  const verde = (px, y) => { let s = 0; for (let x = 300; x < 350; x++) s += px[(y * w + x) * 4 + 1] / 50; return s; }; // entre o nó e a esfera só há água
  const raso = [pxAntes, pxDepois].map((px) => verde(px, 220) - verde(px, 165)); // perto da margem menos longe dela
  return [
    { nome: 'a imagem mudou', ok: dif.fracMudou > 0.15, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'o dissolver fura o nó', ok: furos > roxo * 0.1, detalhe: `por ${(furos / roxo * 100).toFixed(0)}% do nó se vê o céu ou a água` },
    { nome: 'há brasa na borda do furo', ok: brasa > 100, detalhe: `${brasa} pixels, só dentro do nó` },
    { nome: 'a esfera ganhou contorno', ok: menor > 2, detalhe: `pelo menos ${menor.toFixed(1)} px em volta` },
    { nome: 'o contorno tem a mesma espessura em X e em Y', ok: maior - menor < 0.7, detalhe: `esquerda, direita, cima e baixo: ${lados.map((n) => n.toFixed(1)).join(', ')} px` },
    { nome: 'há espuma na margem', ok: espuma > 300, detalhe: `${espuma} pixels brancos abaixo dos objetos` },
    { nome: 'a água não lê a profundidade em que está sendo desenhada', ok: depois.erroDeGl === 0, detalhe: `erro do WebGL: ${depois.erroDeGl}` },
    { nome: 'a água é clara no raso e escura no fundo', ok: raso[1] > raso[0] + 30 && verde(pxDepois, 165) < 200, detalhe: `verde perto da margem menos verde no fundo: ${raso[0].toFixed(0)} com material comum, ${raso[1].toFixed(0)} com o shader` },
    { nome: 'em 0 o nó está inteiro e sem brasa, em 1 ele sumiu', ok: depois.brasaInteiro === 0 && depois.brasaNaParede === 0 && depois.roxoInteiro > 5000 && depois.roxoSumiu === 0, detalhe: `em 0, ${depois.roxoInteiro} pixels do nó e ${depois.brasaInteiro} de brasa (${depois.brasaNaParede} em uma parede de 40 m); em 1, ${depois.roxoSumiu}` },
    { nome: 'a sombra fura e some junto com o nó', ok: [depois.sombra, depois.sombraDaLampada].every((s) => s?.[0] > 5000 && s[1] < s[0] * 0.95 && s[1] > 0 && s[2] === 0), detalhe: `pixels escuros no chão com o nó inteiro, furado e sumido: ${depois.sombra?.join(', ')} com DirectionalLight e ${depois.sombraDaLampada?.join(', ')} com PointLight` },
    { nome: 'a água é a mesma com dois pixels por ponto', ok: Math.abs(depois.dpr?.[0].raso - depois.dpr?.[1].raso) < 5 && depois.dpr[1].espuma > depois.dpr[0].espuma * 0.8, detalhe: `verde do raso menos o do fundo e pontos de espuma, com 1 e com 2: ${depois.dpr?.map((x) => `${x.raso.toFixed(0)} e ${x.espuma.toFixed(0)}`).join('; ')}` },
    { nome: 'a água se mexe com o tempo', ok: depois.aguaMexeu > 0.05, detalhe: `${(depois.aguaMexeu * 100).toFixed(0)}% dos pixels mudaram em 1 s` },
    { nome: 'duas técnicas no mesmo material convivem', ok: depois.duasTecnicas?.[0][1] > 150 && depois.duasTecnicas[1][0] > 150 && depois.duasTecnicas[1][1] < 20, detalhe: `sem a outra técnica ${depois.duasTecnicas?.[0]}, com ela ${depois.duasTecnicas?.[1]}` },
  ];
}
