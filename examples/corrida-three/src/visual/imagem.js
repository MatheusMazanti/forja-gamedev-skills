// O que acontece com a imagem depois de pronta: borrão de velocidade, brilho, curva de luz e cor; e as três qualidades, que automatica.js escolhe.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js';

export const QUALIDADES = [ // pixels: teto de densidade; milhoes: teto de pixels na tela toda, que em monitor 4K chega antes; espelho: fração da tela; sombra: mapa e metros cobertos
  { nome: 'baixa', pixels: 1, milhoes: 2.1, pos: false, espelho: 0, sombra: [1024, 44], mato: 0.4 },
  { nome: 'media', pixels: 1.25, milhoes: 3.7, pos: true, amostras: 0, espelho: 0.4, sombra: [1024, 44], mato: 0.7 },
  { nome: 'alta', pixels: 1.75, milhoes: 6.4, pos: true, amostras: 4, borrao: true, espelho: 0.6, sombra: [2048, 56], mato: 1 },
];

/** Borrão por reprojeção (skill motion-blur): cada pixel descobre onde estava no quadro anterior. O carro anda com a câmera, então quem cai na caixa dele fica nítido. */
class Borrao extends Pass {
  constructor(camera) {
    super(); Object.assign(this, { camera, vp: new THREE.Matrix4(), cortou: true, dt: 1 / 60, forca: 1 }); const matriz = () => ({ value: new THREE.Matrix4() });
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { cor: { value: null }, prof: { value: null }, invVP: matriz(), antes: matriz(), carro: matriz(), obturador: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D cor, prof; uniform mat4 invVP, antes, carro; uniform float obturador;
        vec4 mundo(vec2 uv) { vec4 m = invVP * vec4(vec3(uv, texture2D(prof, uv).r) * 2. - 1., 1.); return m / m.w; }
        float solto(vec4 m) { vec3 q = abs((carro * m).xyz - vec3(0., .62, 0.)); return step(1., max(q.x / 2.25, max(q.y / .72, q.z / 1.02))); } // 0 dentro da caixa do carro
        void main() {
          vec4 m = mundo(vUv), a = antes * m, aqui = texture2D(cor, vUv); vec3 soma = vec3(0.); float peso = 0.;
          vec2 vel = (vUv - (a.xy / a.w * .5 + .5)) * obturador * pow(min(1., aqui.a), 8.); // o alfa cai onde há espelho: o reflexo da poça está longe, e não corre com o asfalto
          vel *= min(1., .05 / max(1e-5, length(vel))); // teto de 5% da tela
          float sorte = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
          if (solto(m) > .5 && dot(vel, vel) > 1e-7) for (int i = 0; i < 9; i++) {
            vec2 uv = vUv + vel * ((float(i) + .5 + sorte) / 9. - .5); float w = solto(mundo(uv)); soma += texture2D(cor, uv).rgb * w; peso += w; // o carro não vaza para o asfalto
          }
          gl_FragColor = vec4(peso > 0. ? soma / peso : aqui.rgb, 1.);
        }`,
    });
    this.tela = new FullScreenQuad(this.material);
  }
  dispose() { this.material.dispose(); this.tela.dispose(); }
  render(renderer, destino, origem) {
    const { cor, prof, invVP, antes, obturador } = this.material.uniforms, { camera, vp } = this;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (this.cortou) { antes.value.copy(vp); this.cortou = false; }
    cor.value = origem.texture; prof.value = origem.depthTexture; invVP.value.copy(vp).invert();
    obturador.value = this.dt > 0 ? this.forca / 80 / this.dt : 0; // exposição fixa de 1/80 s: o borrão não muda com o FPS
    renderer.setRenderTarget(this.renderToScreen ? null : destino); this.tela.render(renderer); antes.value.copy(vp);
  }
}

/** Cor do fim de tarde: sombra puxa para o violeta, luz para o âmbar (skill color-grading). */
function tabelaDeCor(n = 32) {
  const d = new Uint8Array(n ** 3 * 4), mix = (a, b, t) => a + (b - a) * t, sombra = [0.93, 0.93, 1.13], luz = [1.06, 1.0, 0.90];
  for (let b = 0, i = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 4) {
    let c = [r, g, b].map((v) => { const x = v / (n - 1); return mix(x, x * x * (3 - 2 * x), 0.42); });
    const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], claro = Math.min(1, Math.max(0, 0.5 + (l - 0.5) / 0.6));
    c = c.map((x, k) => mix(l, x * mix(sombra[k], luz[k], claro), 1.1)); d.set([...c.map((x) => Math.round(255 * Math.min(1, Math.max(0, 0.012 + 0.988 * x)))), 255], i);
  }
  const t = new THREE.Data3DTexture(d, n, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Imagem {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, lut: tabelaDeCor(), composer: null, borrao: null });
    Object.assign(renderer, { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.92 }); renderer.info.autoReset = false; // a conta de um quadro soma sombra, espelho e passes
  }
  usar(q, w, h) {
    const { renderer } = this; renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixels, Math.sqrt(q.milhoes * 1e6 / (w * h)))); renderer.setSize(w, h, false);
    for (const p of this.composer?.passes ?? []) p.dispose?.(); // composer.dispose() solta os alvos dele, e não os dos passes
    this.composer?.dispose(); this.composer = this.borrao = null;
    if (!q.pos) return; // na leve, o three.js aplica a curva de luz direto na tela
    const { x, y } = renderer.getDrawingBufferSize(new THREE.Vector2()), alvo = new THREE.WebGLRenderTarget(x, y, { type: THREE.HalfFloatType, samples: q.amostras });
    if (q.borrao) alvo.depthTexture = new THREE.DepthTexture(x, y);
    const c = this.composer = new EffectComposer(renderer, alvo); c.addPass(new RenderPass(this.scene, this.camera));
    if (q.borrao) c.addPass(this.borrao = new Borrao(this.camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(x / 2, y / 2), 0.26, 0.25, 2.6)); // força, raio e limite: só passa o que é luz
    c.addPass(new OutputPass()); c.addPass(new LUTPass({ lut: this.lut, intensity: 0.9 }));
    if (q.borrao) { c.passes.at(-1).needsSwap = false; c.renderTarget1.samples = 0; } // assim a cena cai sempre no alvo 2, e só ele precisa das 4 amostras
    c.setSize(w, h); // com alvo próprio, o composer multiplica o tamanho pela densidade outra vez: o brilho trabalharia com 4 vezes mais pixels em tela de 2 pixels por ponto
  }
  /** carro: o grupo que fica nítido no borrão. forca: 0 desliga. */
  desenhar(dt, carro, forca) {
    this.renderer.info.reset();
    if (this.borrao) { Object.assign(this.borrao, { dt, forca }); this.borrao.material.uniforms.carro.value.copy(carro.matrixWorld).invert(); }
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
}
