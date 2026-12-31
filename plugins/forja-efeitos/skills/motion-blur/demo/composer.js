// O mesmo borrão como passe do EffectComposer. A máscara é uma caixa conferida no shader: o carro não é desenhado outra vez.
// trecho: composer
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Vai logo depois do RenderPass, que grava a profundidade. fixo: o objeto que anda com a câmera e fica nítido. */
export class PasseDeBorrao extends Pass {
  constructor(camera, fixo) {
    super();
    const m4 = () => ({ value: new THREE.Matrix4() }), local = new THREE.Box3(), volta = new THREE.Matrix4();
    fixo.updateWorldMatrix(true, true); volta.copy(fixo.matrixWorld).invert();
    fixo.traverse((o) => { // caixa de todas as peças, no espaço do objeto: vale com ele girado e dentro de outro nó
      if (!o.isMesh || [o.material].flat().every((m) => !m.depthWrite)) return; // facho e fumaça não gravam profundidade: na caixa, só deixariam nítido o chão embaixo deles
      const forma = o.computeBoundingBox ? o : o.geometry; forma.computeBoundingBox(); // lote de rodas e malha com ossos têm caixa própria
      local.union(forma.boundingBox.clone().applyMatrix4(volta.clone().multiply(o.matrixWorld)));
    });
    local.min.y += 0.02; // 2 cm acima do chão, senão o asfalto debaixo dele também fica nítido
    this.caixa = new THREE.Matrix4().compose(local.getCenter(new THREE.Vector3()), new THREE.Quaternion(), local.getSize(new THREE.Vector3()).multiplyScalar(0.5));
    Object.assign(this, { camera, fixo, vp: new THREE.Matrix4(), cortou: true, exposicao: 1 / 60 }); // exposicao: tempo de obturador aberto, em s
    this.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { cor: { value: null }, prof: { value: null }, invVP: m4(), vpAnterior: m4(), paraCaixa: m4(), obturador: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D cor, prof; uniform mat4 invVP, vpAnterior, paraCaixa; uniform float obturador;
        vec4 mundo(vec2 uv) { vec4 m = invVP * vec4(vec3(uv, texture2D(prof, uv).r) * 2. - 1., 1.); return m / m.w; }
        float solto(vec4 m) { vec3 q = abs((paraCaixa * m).xyz); return step(1., max(q.x, max(q.y, q.z))); } // 0 dentro da caixa do carro
        void main() {
          vec4 m = mundo(vUv), ant = vpAnterior * m; vec3 nitido = texture2D(cor, vUv).rgb, soma = vec3(0.); float peso = 0.;
          vec2 vel = (vUv - (ant.xy / ant.w * .5 + .5)) * obturador;       // obturador = exposição / dt
          vel *= min(1., .06 / max(1e-5, length(vel)));                    // teto de 6% da tela
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
          if (solto(m) > .5) for (int i = 0; i < 12; i++) {
            vec2 uv = vUv + vel * ((float(i) + .5 + j) / 12. - .5);
            float w = solto(mundo(uv)); soma += texture2D(cor, uv).rgb * w; peso += w; // o carro não vaza para o asfalto
          }
          gl_FragColor = vec4(peso > 0. ? soma / peso : nitido, 1.);
        }` });
    this.tela = new FullScreenQuad(this.material);
  }
  render(renderer, destino, origem, dt) {
    if (!origem.depthTexture) throw new Error('Falta depthTexture no alvo entregue ao EffectComposer.'); // sem isto, a posição sai errada e nada avisa
    const u = this.material.uniforms, { camera, vp } = this;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.cortou) { u.vpAnterior.value.copy(vp); this.cortou = false; } // ponha cortou = true em teleporte e em troca de câmera
    u.cor.value = origem.texture; u.prof.value = origem.depthTexture; // leia a cada quadro: o composer troca de alvo
    u.invVP.value.copy(vp).invert();
    u.paraCaixa.value.multiplyMatrices(this.fixo.matrixWorld, this.caixa).invert();
    u.obturador.value = dt > 0 ? this.exposicao / dt : 0;
    renderer.setRenderTarget(destino); this.tela.render(renderer); // quem escreve na tela é o OutputPass, no fim da cadeia
    u.vpAnterior.value.copy(vp);
  }
  dispose() { this.material.dispose(); this.tela.dispose(); }
}
// fim: composer
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function montar({ renderer, scene, camera, width: w, height: h }, carro, bloom) {
  // trecho: cadeia
  const alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h) });
  const composer = new EffectComposer(renderer, alvo); // ele clona o alvo, e a profundidade vai junto
  composer.addPass(new RenderPass(scene, camera));
  const borrao = new PasseDeBorrao(camera, carro);
  composer.addPass(borrao);
  composer.addPass(bloom);              // o bloom e os outros passes vêm depois
  composer.addPass(new OutputPass());   // tone mapping e sRGB, por último
  composer.setSize(w, h);               // em pixels de CSS, aqui e a cada resize: sem isto, em tela de densidade 2 a imagem sai pela metade
  // fim: cadeia
  return { composer, borrao };
}

/** Repete com o composer as medidas da versão sem ele. nitidez: função da demo. andar: põe carro e câmera no instante t. */
export function medir(ctx, { carro }, { andar, nitidez }) {
  const { renderer, scene, width: w, height: h } = ctx, tela = document.createElement('canvas'); tela.width = w; tela.height = h;
  const g = tela.getContext('2d', { willReadFrequently: true }), sonda = Object.assign(new Pass(), { needsSwap: false, render() {}, setSize(x) { this.largura = x; } }); // no lugar do bloom
  const { composer, borrao } = montar(ctx, carro, sonda);
  const foto = () => { g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const chegar = ({ fps = 60, exposicao = 1 / 60, ritmo = 1 } = {}) => { borrao.exposicao = exposicao; for (const q of [2, 1, 0]) { andar((0.1 - q / fps) * ritmo); renderer.info.reset(); composer.render(1 / fps); } return foto(); };
  const sem = chegar({ exposicao: 0 }), com = chegar(), chamadas = renderer.info.render.calls, chao = (p) => nitidez(p, w, 10, (w * 0.25) | 0, (h * 0.8) | 0, h - 2), r = { chao: [chao(sem), chao(com)], chamadas };
  renderer.info.reset(); renderer.render(scene, ctx.camera); r.chamadasDaCena = renderer.info.render.calls;
  let azuis = 0, mexeu = 0, fantasma = 0; // os mesmos critérios da versão sem composer
  for (let i = 0; i < sem.length; i += 4) {
    const azul = (p) => p[i + 2] - p[i], x = (i / 4) % w, y = Math.floor(i / 4 / w);
    if (azul(sem) > 25) { azuis++; if (Math.abs(sem[i] - com[i]) > 15) mexeu++; }
    if (y > h * 0.64 && y < h * 0.86 && x > w * 0.31 && x < w * 0.62 && azul(sem) < -8 && azul(com) > 0) fantasma++;
  }
  Object.assign(r, { azuis, mexeu, fantasma });
  borrao.cortou = true; andar(0.2); composer.render(1 / 60); r.corte = chao(foto());
  r.porFps = [30, 60, 120].map((fps) => chao(chegar({ fps, ritmo: 0.25 }))); // a 40 km/h, longe do teto de 6%
  composer.render(0); r.pausado = chao(foto());
  try { const c = new EffectComposer(renderer); c.addPass(new RenderPass(scene, ctx.camera)); c.addPass(borrao); c.render(0); r.aviso = ''; } catch (e) { r.aviso = e.message; }
  renderer.setPixelRatio(2); const dois = montar(ctx, carro, sonda); r.densidade2 = [dois.composer.readBuffer.width, sonda.largura]; renderer.setPixelRatio(1);
  const M = (o) => new THREE.MeshBasicMaterial(o), grupo = new THREE.Group(), rodas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), M(), 2), m = new THREE.Matrix4(); // lataria de 1 m, duas rodas em um lote a 2 m de cada lado, e um facho de 14 m
  for (const i of [0, 1]) rodas.setMatrixAt(i, m.makeTranslation(i * 4 - 2, 0, 0));
  grupo.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), M()), rodas, new THREE.Mesh(new THREE.BoxGeometry(6, 6, 28), M({ transparent: true, depthWrite: false }))); grupo.position.set(3, 1, 0); grupo.rotation.y = 1;
  const { elements } = new PasseDeBorrao(ctx.camera, grupo).caixa; r.meiaCaixa = [elements[0], elements[10]];
  for (const c of [composer, dois.composer]) { for (const p of c.passes) p.dispose?.(); c.dispose(); }
  return r;
}

export const conferir = ({ composer: c }, w) => c ? [
  { nome: 'com EffectComposer, o chão borra e o carro fica nítido', ok: c.chao[1] < c.chao[0] * 0.5 && c.mexeu < c.azuis * 0.01, detalhe: `nitidez do chão ${c.chao.map((x) => x.toFixed(1)).join(' → ')}; ${c.mexeu} dos ${c.azuis} pixels azuis mudaram` },
  { nome: 'com EffectComposer, o carro não deixa fantasma no asfalto', ok: c.fantasma < 60, detalhe: `${c.fantasma} pixels do asfalto ficaram azulados` },
  { nome: 'com EffectComposer, o corte de câmera sai nítido', ok: c.corte > c.chao[0] * 0.9, detalhe: `nitidez ${c.corte.toFixed(1)}` },
  { nome: 'com EffectComposer, o borrão não muda com o FPS e some na pausa', ok: c.porFps.every((x) => Math.abs(x / c.porFps[1] - 1) < 0.1) && c.pausado > c.chao[0] * 0.9, detalhe: `nitidez a 30, 60 e 120 FPS: ${c.porFps.map((x) => x.toFixed(2)).join(', ')}; pausado, ${c.pausado.toFixed(1)}` },
  { nome: 'com EffectComposer, a máscara não redesenha o carro', ok: c.chamadas - c.chamadasDaCena === 2, detalhe: `${c.chamadas - c.chamadasDaCena} chamadas a mais que a cena: o borrão e o OutputPass` },
  { nome: 'com EffectComposer, a falta de depthTexture avisa', ok: /depthTexture/.test(c.aviso), detalhe: c.aviso },
  { nome: 'com EffectComposer, a caixa do carro conta as rodas em lote e ignora o facho', ok: Math.abs(c.meiaCaixa[0] - 2.1) < 0.01 && Math.abs(c.meiaCaixa[1] - 0.5) < 0.01, detalhe: `metade da largura ${c.meiaCaixa[0].toFixed(2)} m e do comprimento ${c.meiaCaixa[1].toFixed(2)} m` },
  { nome: 'com EffectComposer, em densidade 2 o alvo e os passes têm o tamanho da tela', ok: c.densidade2.every((x) => x === 2 * w), detalhe: `larguras ${c.densidade2.join(' e ')}` },
] : [{ nome: 'com EffectComposer, o chão borra e o carro fica nítido', ok: false }];
