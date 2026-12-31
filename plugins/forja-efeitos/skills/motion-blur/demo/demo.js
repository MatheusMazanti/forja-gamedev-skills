// Câmera a 160 km/h seguindo o carro. O cenário borra na direção do movimento; o carro, parado em relação à câmera, fica nítido.
import * as composer from './composer.js'; // a versão para a cadeia do EffectComposer

export const meta = { titulo: 'Motion blur', legendaAntes: 'sem motion blur', legendaDepois: 'motion blur por velocidade', frames: 3 };
const VEL = 160 / 3.6;
// trecho: shader
const EXPOSICAO = 1 / 60; // tempo de obturador aberto, em segundos: é ele que define o tamanho do borrão, e não o FPS

export const BLUR = /* glsl */`
varying vec2 vUv; uniform sampler2D cor, prof, mascara; uniform mat4 invVP, vpAnterior; uniform float obturador;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  float fixo = texture2D(mascara, vUv).r, peso = 0., j = ign(gl_FragCoord.xy) - .5; vec3 soma = vec3(0.);
  vec4 mundo = invVP * vec4(vec3(vUv, texture2D(prof, vUv).r) * 2. - 1., 1.); mundo /= mundo.w;
  vec4 ant = vpAnterior * mundo;                                   // onde este ponto estava no quadro anterior
  vec2 vel = (vUv - (ant.xy / ant.w * .5 + .5)) * obturador;       // obturador = exposição / dt
  vel *= min(1., .06 / max(1e-5, length(vel)));                    // teto de 6% da tela
  for (int i = 0; i < 12; i++) {
    vec2 uv = vUv + vel * ((float(i) + .5 + j) / 12. - .5);
    float w = 1. - texture2D(mascara, uv).r;                       // o carro não vaza para o asfalto
    soma += texture2D(cor, uv).rgb * w; peso += w;
  }
  vec3 nitido = texture2D(cor, vUv).rgb;
  gl_FragColor = vec4(mix(peso > 0. ? soma / peso : nitido, nitido, fixo), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// fim: shader

// trecho: passe
/** Devolve desenhar(dt), para usar no lugar de renderer.render. fixo: o objeto que anda junto com a câmera e fica nítido; pode ser filho de qualquer nó. */
export function criarMotionBlur({ THREE, renderer, scene, camera }, fixo) {
  const alvo = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const cena = alvo(), mascara = alvo(), tam = new THREE.Vector2(), vp = new THREE.Matrix4(), so = new THREE.Scene();
  cena.depthTexture = new THREE.DepthTexture(1, 1);
  const material = new THREE.ShaderMaterial({ fragmentShader: BLUR, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    uniforms: { cor: { value: cena.texture }, prof: { value: cena.depthTexture }, mascara: { value: mascara.texture }, invVP: { value: new THREE.Matrix4() }, vpAnterior: { value: new THREE.Matrix4() }, obturador: { value: 0 } } });
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), u = material.uniforms;
  tela.frustumCulled = false;
  so.background = new THREE.Color(0x000000); so.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }); // máscara: só o objeto fixo, em branco
  so.children.push(fixo); // e não so.add(fixo), que tiraria o objeto do pai dele e da posição certa
  let cortou = true;
  const desenhar = (dt) => {
    u.obturador.value = dt > 0 ? EXPOSICAO / dt : 0; // sem isto, a 30 FPS o borrão dobra; jogo pausado tem dt 0
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (cortou) { u.vpAnterior.value.copy(vp); cortou = false; } // primeiro quadro: não há de onde vir
    u.invVP.value.copy(vp).invert();
    renderer.getDrawingBufferSize(tam); for (const a of [cena, mascara]) a.setSize(tam.x, tam.y); // acompanha a janela; no mesmo tamanho, não faz nada
    renderer.setRenderTarget(cena); renderer.render(scene, camera);
    renderer.setRenderTarget(mascara); renderer.render(so, camera);
    renderer.setRenderTarget(null); renderer.render(tela, camera);
    u.vpAnterior.value.copy(vp);
  };
  desenhar.corte = () => { cortou = true; }; // chame em teleporte e em troca de câmera
  return desenhar;
}
// fim: passe

export function setup({ THREE, scene, camera, rng, util }) {
  scene.background = new THREE.Color(0xf0c39a);
  scene.fog = new THREE.Fog(0xf0c39a, 30, 110);
  scene.add(new THREE.HemisphereLight(0xffe4c8, 0x6d6258, 1.8));
  const sol = new THREE.DirectionalLight(0xffd0a0, 2); sol.position.set(-4, 5, 3); scene.add(sol);
  const tex = util.textura(256, (u, v) => { const g = 0.22 + 0.22 * util.ruido(u, v, 64) + 0.1 * util.fbm(u, v, 8); return [g, g, g]; }, { cor: true }); tex.repeat.set(4, 60);
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(10, 200), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  pista.rotation.x = -Math.PI / 2; pista.position.z = -80; scene.add(pista);
  for (let i = 0; i < 24; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.4), new THREE.MeshStandardMaterial({ color: 0xffffff })); f.rotation.x = -Math.PI / 2; f.position.set(1.6, 0.01, 8 - i * 6); scene.add(f); }
  scene.add(util.floresta(140, rng, { largura: 6, espalha: 16, fundo: 110 }));
  const carro = util.carro(0x1f55d0), corpo = new THREE.Group(); // o carro fica dentro de um nó com posição própria, como em um jogo com física
  corpo.position.x = 1; carro.position.x = -1; corpo.add(carro); scene.add(corpo);
  return { carro };
}

export function update({ camera }, { carro }, t) {
  carro.position.z = -VEL * t;
  camera.position.set(0.5, 1.9, 6.2 - VEL * t); camera.lookAt(0, 0.8, -6 - VEL * t);
  camera.updateMatrixWorld();
}

export function apply(ctx, estado) {
  const { carro } = estado;
  // trecho: uso
  const desenhar = criarMotionBlur(ctx, carro); // ctx reúne THREE, renderer, scene e camera
  ctx.render = (dt) => desenhar(dt);            // dt real do quadro, em segundos
  // fim: uso
  estado.desenhar = desenhar;
}

const nitidez = (px, w, x0, x1, y0, y1) => { let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) s += Math.abs(px[(y * w + x) * 4] - px[(y * w + x + 1) * 4]) + Math.abs(px[(y * w + x) * 4] - px[((y + 1) * w + x) * 4]); return s / n; };
const faixaDoChao = (p, w, h) => nitidez(p, w, 10, (w * 0.25) | 0, (h * 0.8) | 0, h - 2);

// Chega ao mesmo lugar a 30, 60 e 120 FPS, e depois com o carro parado, e compara o borrão do chão.
// A 40 km/h, porque a 160 o chão perto da câmera bate no teto de 6% e esconde a diferença.
export function measure(ctx, estado) {
  if (!estado.desenhar) return {};
  const { renderer, width: w, height: h } = ctx, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), lento = 40 / 160, r = {};
  const chegar = (fps, passo, ritmo = lento) => {
    for (let q = 2; q >= 0; q--) { update(ctx, estado, (1 - q * passo) * ritmo); ctx.render(1 / fps); }
    g.drawImage(renderer.domElement, 0, 0); return faixaDoChao(g.getImageData(0, 0, w, h).data, w, h);
  };
  for (const fps of [30, 60, 120]) r[`chao${fps}`] = chegar(fps, 1 / fps);
  r.chaoParado = chegar(60, 0);
  r.chaoPausado = (chegar(60, 1 / 60), ctx.render(0), g.drawImage(renderer.domElement, 0, 0), faixaDoChao(g.getImageData(0, 0, w, h).data, w, h));
  r.chaoTeto = [1, 4].map((ritmo) => chegar(60, 1 / 60, ritmo)); // 160 e 640 km/h: os dois batem no teto de 6%
  // Corte de câmera: 11 m de salto entre dois quadros. O primeiro quadro depois dele precisa sair nítido.
  const saltar = (avisar) => { update(ctx, estado, 0); ctx.render(1 / 60); if (avisar) estado.desenhar.corte(); update(ctx, estado, lento); ctx.render(1 / 60); g.drawImage(renderer.domElement, 0, 0); return faixaDoChao(g.getImageData(0, 0, w, h).data, w, h); };
  r.chaoCorte = saltar(true); r.chaoSemAviso = saltar(false);
  // A tela muda de tamanho no meio do jogo, aqui para o dobro: o detalhe do chão, com o passe e no render direto, e as texturas que sobram.
  const { memory } = renderer.info, grande = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 }).getContext('2d', { willReadFrequently: true }), antes = memory.textures;
  const detalhe = () => { grande.drawImage(renderer.domElement, 0, 0); return faixaDoChao(grande.getImageData(0, 0, w * 2, h * 2).data, w * 2, h * 2); };
  renderer.setPixelRatio(2); ctx.render(0); r.dobro = [detalhe()]; renderer.render(ctx.scene, ctx.camera); r.dobro.push(detalhe());
  renderer.setPixelRatio(1); ctx.render(0); r.sobra = memory.textures - antes;
  r.composer = composer.medir(ctx, estado, { andar: (t) => update(ctx, estado, t), nitidez });
  return r;
}

export function check({ pxAntes, pxDepois, width: w, height: h, depois }) {
  const chao = (p) => faixaDoChao(p, w, h), carro = (p) => nitidez(p, w, (w * 0.42) | 0, (w * 0.54) | 0, (h * 0.5) | 0, (h * 0.62) | 0), { chao30, chao60, chao120, chaoParado, chaoPausado, chaoCorte, chaoSemAviso, chaoTeto = [1, 0] } = depois;
  const azul = (p, i) => p[i + 2] - p[i];
  let fantasma = 0; // asfalto em volta da traseira do carro que ficou mais azul do que era
  for (let y = (h * 0.64) | 0; y < h * 0.86; y++) for (let x = (w * 0.31) | 0; x < w * 0.62; x++) { const i = (y * w + x) * 4; if (azul(pxAntes, i) < -8 && azul(pxDepois, i) > 0) fantasma++; }
  let doCarro = 0, mexeu = 0; // pixels azuis do carro, e quantos deles mudaram de cor
  for (let i = 0; i < pxAntes.length; i += 4) if (azul(pxAntes, i) > 25) { doCarro++; if (Math.abs(pxAntes[i] - pxDepois[i]) > 15) mexeu++; }
  return [
    { nome: 'o chão perto da câmera borrou', ok: chao(pxDepois) < chao(pxAntes) * 0.75, detalhe: `nitidez ${chao(pxAntes).toFixed(1)} → ${chao(pxDepois).toFixed(1)}` },
    { nome: 'o carro continua nítido', ok: carro(pxDepois) > carro(pxAntes) * 0.85 && mexeu < doCarro * 0.01, detalhe: `nitidez ${carro(pxAntes).toFixed(1)} → ${carro(pxDepois).toFixed(1)}; ${mexeu} dos ${doCarro} pixels azuis mudaram` },
    { nome: 'o borrão para de crescer no teto de 6%', ok: Math.abs(chaoTeto[1] / chaoTeto[0] - 1) < 0.1, detalhe: `nitidez do chão ${chaoTeto[0].toFixed(2)} a 160 km/h e ${chaoTeto[1].toFixed(2)} a 640` },
    { nome: 'o borrão é igual a 30, 60 e 120 FPS', ok: Math.abs(chao30 / chao60 - 1) < 0.1 && Math.abs(chao120 / chao60 - 1) < 0.1, detalhe: `nitidez do chão ${chao30?.toFixed(2)}, ${chao60?.toFixed(2)} e ${chao120?.toFixed(2)}` },
    { nome: 'parado, o borrão é zero', ok: chaoParado > chao(pxAntes) * 0.9, detalhe: `nitidez ${chaoParado?.toFixed(1)}` },
    { nome: 'pausado, a imagem fica nítida', ok: chaoPausado > chao(pxAntes) * 0.9, detalhe: `nitidez ${chaoPausado?.toFixed(1)}` },
    { nome: 'depois de um corte de câmera, o primeiro quadro sai nítido', ok: chaoCorte > chao(pxAntes) * 0.9 && chaoSemAviso < chaoCorte * 0.6, detalhe: `nitidez ${chaoCorte?.toFixed(1)}; sem avisar o corte, ${chaoSemAviso?.toFixed(1)}` },
    { nome: 'quando a janela muda de tamanho, a imagem acompanha', ok: depois.dobro?.[0] > depois.dobro?.[1] * 0.9 && depois.sobra === 0, detalhe: `no dobro do tamanho, nitidez ${depois.dobro?.[0].toFixed(1)} com o passe e ${depois.dobro?.[1].toFixed(1)} no render direto; ${depois.sobra} texturas de sobra` },
    { nome: 'o carro não deixa fantasma no asfalto', ok: fantasma < 60, detalhe: `${fantasma} pixels do asfalto ficaram azulados` },
    ...composer.conferir(depois, w),
  ];
}
