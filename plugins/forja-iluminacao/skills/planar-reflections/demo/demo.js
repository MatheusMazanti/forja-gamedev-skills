// Pista molhada: o reflexo planar só aparece onde há poça, mais forte em ângulo raso.
export const meta = { titulo: 'Planar reflections', legendaAntes: 'poça sem reflexo', legendaDepois: 'reflexo com máscara' };

// trecho: shader
export const SHADER_POCA = {
  name: 'PocaRefletora',
  // color, tDiffuse e textureMatrix são preenchidos pelo Reflector e precisam existir
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, mascara: { value: null }, ondas: { value: null } },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; varying vec4 vProj; varying vec2 vUv2; varying vec3 vMundo;
    void main(){ vProj = textureMatrix * vec4(position, 1.); vUv2 = uv; vMundo = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, mascara, ondas; varying vec4 vProj; varying vec2 vUv2; varying vec3 vMundo;
    void main(){
      float poca = texture2D(mascara, vUv2 * vec2(2., 4.)).r;
      vec2 onda = (texture2D(ondas, vUv2 * vec2(5., 10.)).rg - .5) * .02;       // a água nunca é um espelho perfeito
      vec3 refl = texture2D(tDiffuse, vProj.xy / vProj.w + onda).rgb;
      float cosV = max(0., normalize(cameraPosition - vMundo).y);
      float fresnel = .02 + .98 * pow(1. - cosV, 5.);                            // água: 2% de frente, quase 100% de raspão
      gl_FragColor = vec4(refl, poca * clamp(fresnel * 1.6 + .12, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
// fim: shader

/** No lugar da linha da poca, para usar o mapa de roughness-maps como máscara: água é onde a roughness, no verde, é baixa. */
export const POCA_PELO_ROUGHNESS = /* glsl */`
// trecho: mascara
float poca = 1. - smoothstep(.1, .5, texture2D(mascara, vUv2 * vec2(2., 4.)).g); // água perto de 0,06; seco de 0,78 para cima
// fim: mascara
`;

/** 0 na poça e 1 no asfalto seco. */
const seco = (util, u, v) => Math.min(1, Math.max(0, (util.fbm(u, v, 4, 5, 11) - 0.5) / 0.05));

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0xe8a27c);
  scene.add(new THREE.HemisphereLight(0xffcfae, 0x4c4550, 1.5));
  const sol = new THREE.DirectionalLight(0xffc48a, 2.4); sol.position.set(5, 5, 6); scene.add(sol);
  const mascara = util.textura(256, (u, v) => 1 - seco(util, u, v));
  const cor = util.textura(256, (u, v) => { const g = 0.24 + 0.1 * util.fbm(u, v, 8); return [g, g, g]; }, { cor: true }); cor.repeat.set(4, 8);
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(12, 24), new THREE.MeshStandardMaterial({ map: cor, roughness: 0.9 }));
  pista.rotation.x = -Math.PI / 2; pista.position.z = -6; scene.add(pista);
  scene.add(util.floresta(60, rng, { largura: 7, espalha: 14, cor: 0x3a3a34 }));
  const a = util.carro(0x1f55d0); a.position.set(0, 0, 0.8); const b = util.carro(0xe0b020); b.position.set(-2, 0, -7); scene.add(a, b);
  camera.position.set(0.6, 1.7, 7.2); camera.lookAt(0, 0.6, -2);
  return { mascara, pista };
}

export async function apply({ THREE, scene, width, height, addon, util }, estado) {
  const { Reflector } = await addon('objects/Reflector.js'), { mascara } = estado;
  const ondas = util.textura(128, (u, v) => [util.ruido(u, v, 8, 3), util.ruido(u, v, 8, 4), 0]);
  for (const t of [mascara, ondas]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; // como saem do TextureLoader: sem repetir
  // trecho: uso
  const poca = new Reflector(new THREE.PlaneGeometry(12, 24), { textureWidth: width, textureHeight: height, shader: SHADER_POCA });
  poca.material.transparent = true;                // o Reflector cria o material opaco
  poca.material.uniforms.mascara.value = mascara;  // atribua depois: o construtor clona os uniforms
  poca.material.uniforms.ondas.value = ondas;
  for (const t of [mascara, ondas]) t.wrapS = t.wrapT = THREE.RepeatWrapping; // o shader passa da borda delas: sem repetir, viram listras
  poca.rotation.x = -Math.PI / 2;                  // a normal local precisa ser +Z
  poca.position.set(0, 0.012, -6);                 // 1 cm acima da pista: na mesma altura, as duas brigam e o reflexo some
  scene.add(poca);
  // fim: uso
  estado.poca = poca;
}

// Mede a troca de máscara e depois o reflexo com a poça cobrindo a pista toda e sem ondas, para sobrar só a geometria e o Fresnel.
export function measure({ THREE, scene, camera, renderer, width: w, height: h, util }, { poca, pista }) {
  if (!poca) return {};
  const u = poca.material.uniforms, guardado = [u.mascara.value, u.ondas.value, scene.background, camera.position.clone(), camera.quaternion.clone()];
  const alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), ler = () => {
    const px = new Float32Array(w * h * 4); renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null);
    renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); return px;
  };
  const pixel = (p) => { const q = p.clone().project(camera); return [(q.x + 1) / 2 * w, (q.y + 1) / 2 * h]; }, r = {};
  // As mesmas poças gravadas como em roughness-maps: roughness no verde e nada no vermelho. O reflexo precisa cair nos mesmos pixels.
  const refletem = (px, base) => { const s = new Uint8Array(w * h); for (let i = 0; i < s.length; i++) s[i] = Math.abs(px[i * 4] - base[i * 4]) > 0.02; return s; };
  poca.visible = false; const seca = ler(); poca.visible = true; const certa = refletem(ler(), seca), shader = poca.material.fragmentShader;
  u.mascara.value = util.textura(256, (x, y) => [0, 0.06 + 0.8 * seco(util, x, y), 0]);
  poca.material.fragmentShader = shader.replace(/^.*float poca =.*$/m, POCA_PELO_ROUGHNESS); poca.material.needsUpdate = true;
  const obtida = refletem(ler(), seca); let iguais = 0, uniao = 0; for (let i = 0; i < certa.length; i++) { iguais += certa[i] & obtida[i]; uniao += certa[i] | obtida[i]; }
  r.mascaraDoRoughness = iguais / uniao; poca.material.fragmentShader = shader; poca.material.needsUpdate = true;
  u.mascara.value = util.textura(4, () => 1); u.ondas.value = util.textura(4, () => 0.5); // daqui em diante, poça na pista toda e sem ondas
  // Uma bola a 50 cm do chão. O reflexo certo aparece onde estaria uma bola 50 cm abaixo dele.
  const bola = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(20, 0, 20) })); bola.position.set(1.6, 0.5, 2);
  const sem = ler(); scene.add(bola); const com = ler(); scene.remove(bola);
  const [bx, chao] = pixel(new THREE.Vector3(1.6, 0, 2)), [certoX, certoY] = pixel(new THREE.Vector3(1.6, -0.5, 2));
  let somaX = 0, somaY = 0, peso = 0;
  for (let y = 0; y < Math.floor(chao); y++) for (let x = Math.floor(bx - 40); x < bx + 40; x++) { const i = (y * w + x) * 4, d = Math.abs(com[i] - sem[i]); if (d > 0.05) { somaX += (x + 0.5) * d; somaY += (y + 0.5) * d; peso += d; } }
  r.erroDoReflexo = peso ? Math.hypot(somaX / peso - certoX, somaY / peso - certoY) : null;
  // A mesma bola, agora 30 cm abaixo do chão: não pode aparecer.
  bola.position.y = -0.3; scene.add(bola); const embaixo = ler(); scene.remove(bola);
  r.deBaixo = embaixo.reduce((m, v, i) => i % 4 ? m : Math.max(m, Math.abs(v - sem[i])), 0);
  // Sozinha sob um céu branco, a poça mostra direto quanto reflete em cada ângulo.
  scene.background = new THREE.Color(1, 1, 1);
  const outros = scene.children.filter((o) => o !== poca && o !== pista && !o.isLight && o.visible); outros.forEach((o) => { o.visible = false; });
  for (const [nome, graus] of [['reflexoDeCima', 70], ['reflexoDeRaspao', 8]]) {
    const g = graus * Math.PI / 180, centro = new THREE.Vector3(0, 0, -6), i = (Math.floor(h / 2) * w + Math.floor(w / 2)) * 4;
    camera.position.set(0, Math.sin(g) * 5, -6 + Math.cos(g) * 5); camera.lookAt(centro);
    const c = ler()[i]; poca.visible = false; const s = ler()[i]; poca.visible = true;
    r[nome] = (c - s) / (1 - s);
  }
  // Direto na tela, com a câmera ainda rente ao chão: a poça precisa sair com quase o mesmo brilho do céu cinza que ela reflete.
  scene.background.setScalar(0.25); renderer.render(scene, camera); const gl = renderer.getContext(), tela = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, tela);
  r.brilhoNaTela = tela[(Math.floor(h / 2) * w + Math.floor(w / 2)) * 4] / tela[((h - 5) * w + 5) * 4];
  // A ondulação: no lugar da cena refletida, uma imagem em que o vermelho é o X da tela e o verde é o Y. O que mudar com as ondas é o desvio, em fração da tela.
  camera.position.copy(guardado[3]); camera.quaternion.copy(guardado[4]); camera.updateMatrixWorld(); scene.background = null; pista.visible = false;
  const n = 64, regua = (cor) => { const t = new THREE.DataTexture(new Float32Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.FloatType); for (let k = 0; k < n * n; k++) t.image.data.set(cor((k % n + 0.5) / n, (Math.floor(k / n) + 0.5) / n), k * 4); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const posicao = regua((x, y) => [x, y, 0, 1]), branca = regua(() => [1, 1, 1, 1]), refletida = u.tDiffuse.value, trocar = (imagem, ondas) => { u.tDiffuse.value = imagem; u.ondas.value = ondas; return ler(); };
  const forca = trocar(branca, u.ondas.value), parada = trocar(posicao, u.ondas.value), ondulada = trocar(posicao, guardado[1]), desvios = []; u.tDiffuse.value = refletida;
  for (let y = Math.floor(h * 0.1); y < h * 0.4; y++) for (let x = Math.floor(w * 0.35); x < w * 0.65; x++) { const i = (y * w + x) * 4; desvios.push((ondulada[i] - parada[i]) / forca[i]); } // só o meio da pista, onde as ondas já passaram da primeira repetição
  const media = desvios.reduce((a, b) => a + b) / desvios.length;
  r.ondulacao = 2 * Math.sqrt(desvios.reduce((a, d) => a + (d - media) ** 2, 0) / desvios.length); r.maiorOnda = Math.max(...desvios.map(Math.abs));
  pista.visible = true; posicao.dispose(); branca.dispose();
  outros.forEach((o) => { o.visible = true; }); alvo.dispose();
  [u.mascara.value, u.ondas.value, scene.background] = guardado; camera.position.copy(guardado[3]); camera.quaternion.copy(guardado[4]); camera.updateMatrixWorld();
  return r;
}

export function check({ antes, depois, dif }) {
  const { erroDoReflexo: erro, reflexoDeCima: cima, reflexoDeRaspao: raspao, mascaraDoRoughness: mesma, brilhoNaTela: brilho, deBaixo } = depois;
  return [
    { nome: 'o cenário aparece refletido', ok: dif.fracMudou > 0.1 && dif.fracMudou < 0.3, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels, só nas poças` },
    { nome: 'o roughness map serve de máscara', ok: mesma > 0.8, detalhe: `${(mesma * 100).toFixed(0)}% dos pixels refletidos são os mesmos da máscara pronta` },
    { nome: 'o reflexo encosta no objeto', ok: erro != null && erro < 4, detalhe: erro == null ? 'nenhum reflexo abaixo do objeto' : `reflexo a ${erro.toFixed(1)} px do lugar certo` },
    { nome: 'o que está abaixo do chão não aparece no reflexo', ok: deBaixo < 0.05, detalhe: `diferença de ${deBaixo?.toFixed(2)} com uma bola 30 cm abaixo` },
    { nome: 'reflete pouco de cima e muito de raspão', ok: cima < 0.25 && raspao > 0.7, detalhe: `${(cima * 100).toFixed(0)}% a 70° do chão, ${(raspao * 100).toFixed(0)}% a 8°` },
    { nome: 'o reflexo sai com o brilho do resto da cena', ok: brilho > 0.85 && brilho < 1.1, detalhe: `na tela, de raspão, ${(brilho * 100).toFixed(0)}% do brilho do céu refletido` },
    { nome: 'a água distorce um pouco o reflexo, na pista toda', ok: depois.ondulacao > 0.005 && depois.maiorOnda < 0.02, detalhe: `desvio típico de ${(depois.ondulacao * 100).toFixed(1)}% da tela, no máximo ${(depois.maiorOnda * 100).toFixed(1)}%` },
    { nome: 'custo: a cena é desenhada duas vezes', ok: depois.chamadas >= antes.chamadas * 1.8, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
