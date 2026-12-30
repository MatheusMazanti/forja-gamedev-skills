// Três shaders de jogo na mesma cena: dissolver, contorno por casca invertida e água com espuma na margem.
export const meta = { titulo: 'Custom shaders', legendaAntes: 'materiais padrão', legendaDepois: 'dissolver, contorno e água' };

const RUIDO = 'float h(vec3 p){ p = fract(p*.3183+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }';

/** Dissolve com borda em brasa, sem perder luz e sombra do material. quanto: 0 inteiro, 1 sumiu. */
export function dissolver(material, uniforms) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} dissolver`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // outra técnica pode usar o mesmo material
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocal; uniform float quanto; uniform vec3 brasa;\n${RUIDO}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float d = n3(vLocal * 5.) * .7 + n3(vLocal * 13.) * .3 - quanto;
        if (d < 0.) discard;
        totalEmissiveRadiance += brasa * smoothstep(.07, 0., d); // borda acesa
        `);
  };
  material.customProgramCacheKey = () => chave; material.needsUpdate = true;
}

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

export function apply(ctx, { a, b, agua, areia }) {
  const { THREE, renderer, scene, camera, width: w, height: h, util } = ctx;
  dissolver(a.material, { quanto: { value: 0.42 }, brasa: { value: new THREE.Color(6, 2, 0.4) } }); a.material.side = THREE.DoubleSide;
  contorno(THREE, b, 3, h);
  const fundo = util.alvo(w, h, { profundidade: true, samples: 0 });
  agua.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { prof: { value: fundo.depthTexture }, tela: { value: new THREE.Vector2(w, h) }, near: { value: camera.near }, far: { value: camera.far }, t: { value: 0 } },
    vertexShader: 'varying vec3 vM; varying float vZ; void main(){ vec4 m = modelMatrix * vec4(position, 1.); vM = m.xyz; vec4 v = viewMatrix * m; vZ = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `#include <packing>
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
  ctx.render = () => { agua.visible = false; renderer.setRenderTarget(fundo); renderer.render(scene, camera); renderer.setRenderTarget(null); agua.visible = true; renderer.render(scene, camera); };
}

// Onde cada objeto aparece na tela, para o check olhar um shader por vez.
export function measure({ THREE, camera, width: w, height: h }, { a, b }) {
  const lugar = (o, raio) => { const c = o.position.clone().project(camera), r = o.position.clone().add(new THREE.Vector3(0, raio, 0)).project(camera); return [Math.round((c.x + 1) / 2 * w), Math.round((1 - c.y) / 2 * h), Math.ceil((r.y - c.y) / 2 * h)]; };
  return { no: lugar(a, 1.1), esfera: lugar(b, 0.9) };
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
  return [
    { nome: 'a imagem mudou', ok: dif.fracMudou > 0.15, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'o dissolver fura o nó', ok: furos > roxo * 0.1, detalhe: `por ${(furos / roxo * 100).toFixed(0)}% do nó se vê o céu ou a água` },
    { nome: 'há brasa na borda do furo', ok: brasa > 100, detalhe: `${brasa} pixels, só dentro do nó` },
    { nome: 'a esfera ganhou contorno', ok: menor > 2, detalhe: `pelo menos ${menor.toFixed(1)} px em volta` },
    { nome: 'o contorno tem a mesma espessura em X e em Y', ok: maior - menor < 0.7, detalhe: `esquerda, direita, cima e baixo: ${lados.map((n) => n.toFixed(1)).join(', ')} px` },
    { nome: 'há espuma na margem', ok: espuma > 300, detalhe: `${espuma} pixels brancos abaixo dos objetos` },
  ];
}
