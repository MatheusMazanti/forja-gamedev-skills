// Entardecer na floresta: névoa baixa e o facho dos faróis visto no ar.
export const meta = { titulo: 'Volumetric light', legendaAntes: 'ar vazio', legendaDepois: 'névoa + facho dos faróis' };

export const NEVOA = /* glsl */`
varying vec2 vUv; uniform sampler2D cor, prof; uniform mat4 projInv, camMundo; uniform vec3 camPos, corNevoa, corLuz;
uniform vec3 farol[2]; uniform vec3 dirFarol; uniform float densidade, altura, cosCone;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec4 c = projInv * vec4(vec3(vUv, texture2D(prof, vUv).r) * 2. - 1., 1.);
  vec3 alvo = (camMundo * vec4(c.xyz / c.w, 1.)).xyz, raio = alvo - camPos;
  float dist = min(length(raio), 60.); vec3 d = normalize(raio);
  const int N = 32; float passo = dist / float(N), transm = 1.; vec3 luz = vec3(0.);
  float t = passo * ign(gl_FragCoord.xy);                      // início sorteado troca faixas por grão fino
  for (int i = 0; i < N; i++, t += passo) {
    vec3 p = camPos + d * t;
    float dens = densidade * exp(-max(0., p.y) / altura);      // mais densa perto do chão
    vec3 l = corNevoa;
    for (int k = 0; k < 2; k++) {
      vec3 v = p - farol[k]; float r = length(v);
      float cone = smoothstep(cosCone, mix(cosCone, 1., .5), dot(v / r, dirFarol));
      l += corLuz * cone / (1. + r * r * .12);
    }
    float a = 1. - exp(-dens * passo);
    luz += transm * a * l; transm *= 1. - a;                   // Beer-Lambert: o que está longe chega atenuado
  }
  gl_FragColor = vec4(texture2D(cor, vUv).rgb * transm + luz, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x5b6d92);
  scene.add(new THREE.HemisphereLight(0x8fa6d6, 0x39404e, 1.6));
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xaab3c4, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(110, rng, { largura: 4.2, espalha: 16, cor: 0x24332f }));
  const c = util.carro(0xb8461a); scene.add(c);
  for (const x of [-0.6, 0.6]) { // a luz sólida dos faróis já existe; falta a luz no ar
    const s = new THREE.SpotLight(0xffe0b0, 90, 40, 0.32, 0.6); s.position.set(x, 0.7, -2.1); s.target.position.set(x, 0.2, -14); scene.add(s, s.target);
  }
  camera.position.set(2.4, 2.5, 7); camera.lookAt(-0.3, 0.8, -5);
}

export function apply(ctx) {
  const { THREE, scene, camera, renderer, width: w, height: h, util } = ctx;
  const cena = util.alvo(w, h, { profundidade: true });
  const n = util.passe(renderer, NEVOA, {
    cor: { value: cena.texture }, prof: { value: cena.depthTexture }, projInv: { value: camera.projectionMatrixInverse }, camMundo: { value: camera.matrixWorld }, camPos: { value: camera.position },
    corNevoa: { value: new THREE.Color(0x6f83b0) }, corLuz: { value: new THREE.Color(14, 10, 6) },
    farol: { value: [new THREE.Vector3(-0.6, 0.7, -2.1), new THREE.Vector3(0.6, 0.7, -2.1)] }, dirFarol: { value: new THREE.Vector3(0, -0.03, -1).normalize() },
    densidade: { value: 0.028 }, altura: { value: 2.5 }, cosCone: { value: Math.cos(0.2) } });
  ctx.render = () => { renderer.setRenderTarget(cena); renderer.render(scene, camera); n.desenhar(); };
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'há luz visível no ar', ok: dif.fracMudou > 0.4 && depois.luzMedia > antes.luzMedia, detalhe: `luz média ${antes.luzMedia.toFixed(3)} → ${depois.luzMedia.toFixed(3)}` },
    { nome: 'não lavou a imagem', ok: depois.fracEstourada < 0.02 && depois.luzDesvio > antes.luzDesvio * 0.6, detalhe: `${(depois.fracEstourada * 100).toFixed(1)}% estourado` },
    { nome: 'um passe de tela a mais', ok: depois.chamadas === antes.chamadas + 1, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
