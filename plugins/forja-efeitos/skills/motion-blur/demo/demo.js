// Câmera a 160 km/h seguindo o carro. O cenário borra na direção do movimento; o carro, parado em relação à câmera, fica nítido.
export const meta = { titulo: 'Motion blur', legendaAntes: 'sem motion blur', legendaDepois: 'motion blur por velocidade', frames: 3 };
const VEL = 160 / 3.6;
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
  const carro = util.carro(0x1f55d0); scene.add(carro);
  return { carro };
}

export function update({ camera }, { carro }, t) {
  carro.position.z = -VEL * t;
  camera.position.set(0.5, 1.9, 6.2 - VEL * t); camera.lookAt(0, 0.8, -6 - VEL * t);
  camera.updateMatrixWorld();
}

export function apply(ctx, estado) {
  const { carro } = estado;
  const { THREE, scene, camera, renderer, width: w, height: h, util } = ctx;
  const cena = util.alvo(w, h, { profundidade: true }), masc = util.alvo(w, h);
  const vp = new THREE.Matrix4(), branco = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const p = util.passe(renderer, BLUR, { cor: { value: cena.texture }, prof: { value: cena.depthTexture }, mascara: { value: masc.texture }, invVP: { value: new THREE.Matrix4() }, vpAnterior: { value: new THREE.Matrix4() }, obturador: { value: 0 } });
  let primeiro = true;
  ctx.render = (dt) => {
    p.uniforms.obturador.value = dt > 0 ? EXPOSICAO / dt : 0; // sem isto, a 30 FPS o borrão dobra; jogo pausado tem dt 0
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (primeiro) { p.uniforms.vpAnterior.value.copy(vp); primeiro = false; }
    p.uniforms.invVP.value.copy(vp).invert();
    renderer.setRenderTarget(cena); renderer.render(scene, camera);
    // Máscara do que anda junto com a câmera.
    const fundo = scene.background, pai = carro.parent, s = new THREE.Scene(); s.overrideMaterial = branco; s.add(carro);
    renderer.setRenderTarget(masc); renderer.setClearColor(0x000000, 1); renderer.render(s, camera); pai.add(carro); scene.background = fundo;
    p.desenhar();
    p.uniforms.vpAnterior.value.copy(vp);
  };
  estado.pronto = true;
}

const nitidez = (px, w, x0, x1, y0, y1) => { let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) s += Math.abs(px[(y * w + x) * 4] - px[(y * w + x + 1) * 4]) + Math.abs(px[(y * w + x) * 4] - px[((y + 1) * w + x) * 4]); return s / n; };
const faixaDoChao = (p, w, h) => nitidez(p, w, 10, (w * 0.25) | 0, (h * 0.8) | 0, h - 2);

// Chega ao mesmo lugar a 30, 60 e 120 FPS, e depois com o carro parado, e compara o borrão do chão.
// A 40 km/h, porque a 160 o chão perto da câmera bate no teto de 6% e esconde a diferença.
export function measure(ctx, estado) {
  if (!estado.pronto) return {};
  const { renderer, width: w, height: h } = ctx, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), lento = 40 / 160, r = {};
  const chegar = (fps, passo) => {
    for (let q = 2; q >= 0; q--) { update(ctx, estado, (1 - q * passo) * lento); ctx.render(1 / fps); }
    g.drawImage(renderer.domElement, 0, 0); return faixaDoChao(g.getImageData(0, 0, w, h).data, w, h);
  };
  for (const fps of [30, 60, 120]) r[`chao${fps}`] = chegar(fps, 1 / fps);
  r.chaoParado = chegar(60, 0);
  return r;
}

export function check({ pxAntes, pxDepois, width: w, height: h, depois }) {
  const chao = (p) => faixaDoChao(p, w, h), carro = (p) => nitidez(p, w, (w * 0.42) | 0, (w * 0.54) | 0, (h * 0.5) | 0, (h * 0.62) | 0), { chao30, chao60, chao120, chaoParado } = depois;
  return [
    { nome: 'o chão perto da câmera borrou', ok: chao(pxDepois) < chao(pxAntes) * 0.75, detalhe: `nitidez ${chao(pxAntes).toFixed(1)} → ${chao(pxDepois).toFixed(1)}` },
    { nome: 'o carro continua nítido', ok: carro(pxDepois) > carro(pxAntes) * 0.85, detalhe: `nitidez ${carro(pxAntes).toFixed(1)} → ${carro(pxDepois).toFixed(1)}` },
    { nome: 'o borrão é igual a 30, 60 e 120 FPS', ok: Math.abs(chao30 / chao60 - 1) < 0.1 && Math.abs(chao120 / chao60 - 1) < 0.1, detalhe: `nitidez do chão ${chao30?.toFixed(2)}, ${chao60?.toFixed(2)} e ${chao120?.toFixed(2)}` },
    { nome: 'parado, o borrão é zero', ok: chaoParado > chao(pxAntes) * 0.9, detalhe: `nitidez ${chaoParado?.toFixed(1)}` },
  ];
}
