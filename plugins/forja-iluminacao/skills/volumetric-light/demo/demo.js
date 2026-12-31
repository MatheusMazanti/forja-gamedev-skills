// Entardecer na floresta: névoa baixa e o facho dos faróis visto no ar, cortado pelo poste que está na frente.
import { medirBarata } from './barata.js';
export const meta = { titulo: 'Volumetric light', legendaAntes: 'ar vazio', legendaDepois: 'névoa + facho dos faróis' };

export const NEVOA = /* glsl */`
varying vec2 vUv; uniform sampler2D cor, prof; uniform mat4 projInv, camMundo; uniform vec3 camPos, corNevoa, corLuz;
uniform vec3 farol[2]; uniform vec3 dirFarol; uniform float densidade, altura, cosCone;

// trecho: funcoes
// Interleaved gradient noise: um número de 0 a 1 por pixel, sem textura.
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// Henyey-Greenstein: a névoa desvia mais luz para a frente do que para os lados. g = 0 espalha igual em toda direção.
float fase(float cosAng) { const float g = .6; return (1. - g * g) / pow(1. + g * g - 2. * g * cosAng, 1.5); }
uniform sampler2DShadow sombra0, sombra1; uniform mat4 matSombra[2];
// Shadow map do farol k: 1 se a luz chega ao ponto p, 0 se algo está no caminho.
float livre(int k, vec3 p) { vec4 s = matSombra[k] * vec4(p, 1.); s.xyz /= s.w; return k == 0 ? texture(sombra0, s.xyz) : texture(sombra1, s.xyz); }
// fim: funcoes

void main(){
  vec4 c = projInv * vec4(vec3(vUv, texture2D(prof, vUv).r) * 2. - 1., 1.);
  vec3 alvo = (camMundo * vec4(c.xyz / c.w, 1.)).xyz, raio = alvo - camPos;
  float dist = min(length(raio), 60.); vec3 d = normalize(raio);
  const int N = 32; float passo = dist / float(N), transm = 1.; vec3 luz = vec3(0.);
  // trecho: laco
  float t = passo * ign(gl_FragCoord.xy);                    // início sorteado troca faixas por grão fino
  for (int i = 0; i < N; i++, t += passo) {
    vec3 p = camPos + d * t;
    float dens = densidade * exp(-max(0., p.y) / altura);    // mais densa perto do chão
    vec3 l = corNevoa;
    for (int k = 0; k < 2; k++) {                            // cada farol
      vec3 v = p - farol[k]; float r = length(v); v /= r;
      float cone = smoothstep(cosCone, mix(cosCone, 1., .5), dot(v, dirFarol));
      l += corLuz * cone * fase(dot(v, -d)) * livre(k, p) / (1. + r * r * .12);
    }
    float a = 1. - exp(-dens * passo);
    luz += transm * a * l;                                   // luz que chega à câmera
    transm *= 1. - a;                                        // o que sobra do fundo (Beer-Lambert)
  }
  gl_FragColor = vec4(texture2D(cor, vUv).rgb * transm + luz, 1.);
  // fim: laco
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.shadowMap.enabled = true;
  scene.background = new THREE.Color(0x5b6d92);
  scene.add(new THREE.HemisphereLight(0x8fa6d6, 0x39404e, 1.6));
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xaab3c4, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; scene.add(chao, util.floresta(110, rng, { largura: 4.2, espalha: 16, cor: 0x24332f }));
  scene.add(util.carro(0xb8461a));
  const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 16), new THREE.MeshStandardMaterial({ color: 0x2a2d33 }));
  poste.position.set(0.6, 0.75, -4.1); poste.castShadow = true; scene.add(poste);
  const farois = [-0.6, 0.6].map((x) => { // a luz sólida dos faróis já existe, com sombra; falta a luz no ar
    const s = new THREE.SpotLight(0xffe0b0, 90, 40, 0.32, 0.6); s.position.set(x, 0.7, -2.1); s.target.position.set(x, 0.2, -14); s.castShadow = true;
    scene.add(s, s.target); return s;
  });
  camera.position.set(6, 2.2, -9.5); camera.lookAt(-0.6, 0.6, -4);
  return { farois, poste };
}

// trecho: passe
/** Liga o raymarch. farois: dois SpotLight com castShadow, voltados para a mesma direção. Chame desenhar() no lugar de renderer.render(scene, camera). */
export function criarNevoaDeRaios(THREE, renderer, scene, camera, farois) {
  const cena = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) }), tam = new THREE.Vector2();
  const uniforms = {
    cor: { value: cena.texture }, prof: { value: cena.depthTexture }, projInv: { value: camera.projectionMatrixInverse }, camMundo: { value: camera.matrixWorld }, camPos: { value: camera.position },
    corNevoa: { value: new THREE.Color(0x6f83b0) }, corLuz: { value: new THREE.Color(14, 10, 6) }, // cor do céu no horizonte; cor do farol vezes a força
    farol: { value: farois.map((s) => s.getWorldPosition(new THREE.Vector3())) }, dirFarol: { value: farois[0].target.getWorldPosition(new THREE.Vector3()).sub(farois[0].getWorldPosition(new THREE.Vector3())).normalize() },
    sombra0: { value: null }, sombra1: { value: null }, matSombra: { value: farois.map((s) => s.shadow.matrix) },
    densidade: { value: 0.028 }, altura: { value: 2.5 }, cosCone: { value: Math.cos(0.2) } };
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ fragmentShader: NEVOA, uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' }));
  tela.frustumCulled = false;
  const desenhar = (alvo = null) => {
    renderer.getDrawingBufferSize(tam); cena.setSize(tam.x, tam.y); // acompanha a janela; no mesmo tamanho, não faz nada
    renderer.setRenderTarget(cena); renderer.render(scene, camera);
    farois.forEach((s, k) => { // a cada quadro: o farol anda, e o mapa de sombra só existe depois do primeiro render
      s.getWorldPosition(uniforms.farol.value[k]); uniforms[`sombra${k}`].value = s.shadow.map.depthTexture;
    });
    farois[0].target.getWorldPosition(uniforms.dirFarol.value).sub(uniforms.farol.value[0]).normalize();
    renderer.setRenderTarget(alvo); renderer.render(tela, camera);
  };
  return { uniforms, desenhar };
}
// fim: passe

export function apply(ctx, estado) {
  const { THREE, renderer, scene, camera } = ctx;
  Object.assign(estado, criarNevoaDeRaios(THREE, renderer, scene, camera, estado.farois));
  ctx.render = () => estado.desenhar();
}

// Quanto os faróis somam no ar, visto de uma câmera: a imagem com os faróis menos a imagem sem eles, em luz linear.
export async function measure(ctx, estado) {
  if (!estado.desenhar) return {};
  const { renderer } = ctx, { memory } = renderer.info, antes = memory.textures, tela = {}; // a janela muda de tamanho no meio do jogo
  renderer.setPixelRatio(2); estado.desenhar(); tela.largura = estado.uniforms.cor.value.image.width / renderer.domElement.width; renderer.setPixelRatio(1); estado.desenhar(); tela.sobra = memory.textures - antes;
  return { tela, ...medirRaios(ctx, estado), ...await medirBarata(ctx) };
}
function medirRaios({ THREE, scene, camera, renderer, util, width: w, height: h }, { desenhar, uniforms, poste }) {
  if (!desenhar) return {};
  const corLuz = uniforms.corLuz.value;
  const alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(7 * 7 * 4), cor = corLuz.clone(), lugar = camera.position.clone(), giro = camera.quaternion.clone(); alvo.scissorTest = true;
  const facho = (olho, ponto) => {
    if (olho) { camera.position.copy(olho); camera.lookAt(ponto); }
    camera.updateMatrixWorld();
    const p = ponto.clone().project(camera), x = Math.round((p.x + 1) / 2 * w), y = Math.round((p.y + 1) / 2 * h);
    alvo.scissor.set(x - 3, y - 3, 7, 7); // só os pixels lidos: o raymarch da tela inteira, por software, custa segundos
    const luz = () => { desenhar(alvo); renderer.readRenderTargetPixels(alvo, x - 3, y - 3, 7, 7, px); return px.reduce((s, v, i) => i % 4 === 3 ? s : s + v / 147, 0); };
    const com = luz(); corLuz.setRGB(0, 0, 0); const sem = luz(); corLuz.copy(cor);
    return com - sem;
  };
  const v = (x, y, z) => new THREE.Vector3(x, y, z), r = { facho: facho(null, v(-0.6, 0.65, -6)), foraDoFacho: facho(null, v(-0.6, 0.65, 1)) };
  // O mesmo trecho do facho, a 4 m, com a câmera de frente para o farol e de costas para ele.
  r.contraLuz = facho(v(-0.6, 2.6, -9.5), v(-0.6, 0.65, -6)); r.aFavorDaLuz = facho(v(-0.6, 2.6, -2.5), v(-0.6, 0.65, -6));
  // De cima, 1 m atrás do poste, com e sem ele.
  r.atrasDoPoste = facho(v(0.6, 5, -5.2), v(0.6, 0.65, -5.1)); poste.visible = false; r.semPoste = facho(v(0.6, 5, -5.2), v(0.6, 0.65, -5.1)); poste.visible = true;

  // Quanto do que está atrás atravessa a névoa: uma placa branca menos a mesma placa preta. Fica longe da floresta, onde só há névoa.
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ fog: false })), fundo = scene.background, meio = new Float32Array(4);
  const passa = (distancia, altura) => {
    camera.position.set(300, altura, 0); camera.lookAt(300, altura, -1); camera.updateMatrixWorld();
    if (distancia) { placa.position.set(300, altura, -distancia); placa.scale.setScalar(distancia); scene.add(placa); }
    alvo.scissor.set(w >> 1, h >> 1, 1, 1);
    const [claro, escuro] = [0xffffff, 0x000000].map((c) => { scene.background = placa.material.color.set(c); desenhar(alvo); renderer.readRenderTargetPixels(alvo, w >> 1, h >> 1, 1, 1, meio); return meio[1]; });
    scene.remove(placa); scene.background = fundo; return claro - escuro;
  };
  Object.assign(r, { passa10: passa(10, 1), passa50: passa(50, 1), passaNoAlto: passa(50, 10), passaCeu: passa(0, 1) });

  // Atravessando o facho de lado, com o horizonte no fundo: 32 passos contra 512, na média de blocos de 4 x 4 pixels. O sorteio erra para os dois lados e a média acerta; passos regulares erram sempre para o mesmo.
  camera.position.set(6, 0.6, -5); camera.lookAt(-0.6, 0.65, -5); camera.updateMatrixWorld(); desenhar(alvo);
  const [lw, lh] = [160, 88], pequeno = new THREE.WebGLRenderTarget(lw, lh, { type: THREE.FloatType });
  const [grosso, fino] = [NEVOA, NEVOA.replace('N = 32', 'N = 512')].map((shader) => {
    const p = new Float32Array(lw * lh * 4), blocos = new Float32Array(lw * lh / 16); util.passe(renderer, shader, uniforms).desenhar(pequeno); renderer.readRenderTargetPixels(pequeno, 0, 0, lw, lh, p);
    for (let i = 0; i < lw * lh; i++) blocos[(i / lw >> 2) * (lw >> 2) + (i % lw >> 2)] += p[i * 4] / 16;
    return blocos;
  });
  r.faixas = Math.sqrt(grosso.reduce((s, v, i) => s + (v / fino[i] - 1) ** 2, 0) / fino.length);
  camera.position.copy(lugar); camera.quaternion.copy(giro); camera.updateMatrixWorld(); alvo.dispose(); pequeno.dispose(); desenhar();
  return r;
}

export function check({ antes, depois, dif }) {
  const { nativa, porAltura } = depois;
  const { facho, foraDoFacho, contraLuz, aFavorDaLuz, atrasDoPoste, semPoste, passa10, passa50, passaNoAlto, passaCeu, faixas } = depois, certo = (metros) => Math.exp(-0.028 * Math.exp(-1 / 2.5) * metros);
  return [
    { nome: 'há névoa no ar', ok: dif.fracMudou > 0.4 && depois.luzMedia > antes.luzMedia, detalhe: `luz média ${antes.luzMedia.toFixed(3)} → ${depois.luzMedia.toFixed(3)}` },
    { nome: 'o facho do farol aparece no ar', ok: facho > 0.03 && facho > foraDoFacho * 5, detalhe: `luz somada: ${facho?.toFixed(3)} no facho, ${foraDoFacho?.toFixed(3)} fora dele` },
    { nome: 'o facho enfraquece de costas para o farol', ok: contraLuz > aFavorDaLuz * 3, detalhe: `${contraLuz?.toFixed(3)} de frente, ${aFavorDaLuz?.toFixed(3)} de costas` },
    { nome: 'o poste corta o facho', ok: atrasDoPoste < semPoste * 0.2, detalhe: `atrás do poste ${atrasDoPoste?.toFixed(3)}, sem o poste ${semPoste?.toFixed(3)}` },
    { nome: 'a névoa apaga o que está longe', ok: Math.abs(passa10 - certo(10)) < 0.03 && Math.abs(passa50 - certo(50)) < 0.03, detalhe: `passa ${passa10?.toFixed(2)} do que está a 10 m e ${passa50?.toFixed(2)} do que está a 50 m` },
    { nome: 'a névoa fica perto do chão', ok: passaNoAlto > 0.9, detalhe: `a 50 m, passa ${passaNoAlto?.toFixed(2)} a 10 m de altura e ${passa50?.toFixed(2)} a 1 m` },
    { nome: 'o céu não some', ok: passaCeu > 0.2, detalhe: `passa ${passaCeu?.toFixed(2)} do céu no horizonte` },
    { nome: 'não há faixas', ok: faixas < 0.022, detalhe: `${(faixas * 100).toFixed(1)}% de erro contra 512 passos` },
    { nome: 'não lavou a imagem', ok: depois.fracEstourada < 0.02 && depois.luzDesvio > antes.luzDesvio * 0.6, detalhe: `${(depois.fracEstourada * 100).toFixed(1)}% estourado` },
    { nome: 'a névoa no material tem a cor do céu dos dois lados', ok: Math.max(porAltura?.aoSol, porAltura?.contraOSol) < 12 && nativa.aoSol > 30, detalhe: `chão ao longe contra o céu acima dele, em níveis de 0 a 255: ${porAltura?.aoSol} para o lado do sol e ${porAltura?.contraOSol} para o outro; com FogExp2 de cor única, ${nativa?.aoSol} e ${nativa?.contraOSol}` },
    { nome: 'a névoa no material sai igual com e sem composer', ok: porAltura?.composer < 5 && nativa.composer > 15, detalhe: `pior bloco: ${porAltura?.composer.toFixed(1)} níveis; com a névoa do three.js, ${nativa?.composer.toFixed(0)}` },
    { nome: 'a névoa no material afina com a altura', ok: Math.max(depois.erroDaConta, depois.erroNoProprio) < 0.01 && depois.passaAlto > depois.passaBaixo + 0.1, detalhe: `a 60 m, passa ${depois.passaBaixo?.toFixed(2)} a 1 m de altura e ${depois.passaAlto?.toFixed(2)} a 25 m; topo de morro a 600 m, ${depois.passaMorro?.toFixed(2)}; erro de ${depois.erroDaConta?.toFixed(3)} contra 4 mil passos` },
    { nome: 'a cor da névoa muda com o jogo rodando', ok: Math.abs(depois.nevoaDeDia - 0.42) < 0.02 && Math.abs(depois.nevoaDeNoite - 0.05) < 0.01 && depois.mudouTarde === 0, detalhe: `material já compilado não muda (${depois.mudouTarde}); vermelho da névoa ao longe: ${depois.nevoaDeDia?.toFixed(2)} de dia, ${depois.nevoaDeNoite?.toFixed(2)} depois da troca` },
    { nome: 'o facho de malha não tem linha no contorno nem no piso', ok: Math.abs(depois.fachoNoMeio - 0.4) < 0.04 && depois.degrau < 0.1 && depois.comPiso < 0.12, detalhe: `no meio do facho, ${(depois.fachoNoMeio * 100).toFixed(0)}% da força pedida (a conta de uma parede só dá 40%); maior degrau entre pixels vizinhos: ${(depois.degrau * 100).toFixed(0)}% da luz no contorno e ${(depois.comPiso * 100).toFixed(0)}% no piso; sem o desvanecer do piso, ${(depois.riscado * 100).toFixed(0)}%` },
    { nome: 'a câmera atravessa o facho de malha sem pulo', ok: depois.pulo < 0.12 && depois.puloSem > 0.5, detalhe: `em passos de 5 cm, a luz muda no máximo ${(depois.pulo * 100).toFixed(0)}%; sem o desvanecer perto da câmera, ${(depois.puloSem * 100).toFixed(0)}%` },
    { nome: 'os fachos de malha custam duas chamadas', ok: depois.chamadasDoFacho === 2 && depois.luzNosPostes > 20, detalhe: `${depois.chamadasDoFacho} chamadas para 2 faróis e 9 postes, com ${depois.luzNosPostes} níveis ou mais em cada poste; sem composer, eles somam ${depois.forcaSemComposer?.toFixed(1)} vez a luz que somam com ele` },
    { nome: 'o raymarch acompanha o tamanho da janela', ok: depois.tela?.largura === 1 && depois.tela.sobra === 0, detalhe: `no dobro do tamanho, a cena tem ${depois.tela?.largura} vez a largura da tela; ${depois.tela?.sobra} texturas de sobra` },
    { nome: 'um passe de tela a mais', ok: depois.chamadas === antes.chamadas + 1, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
  ];
}
