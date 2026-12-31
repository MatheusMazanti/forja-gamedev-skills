// O que acontece com a imagem depois de pronta: os passes, na ordem, e os níveis de qualidade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALIDADES = [ // pixels: teto de densidade. milhoes: teto de pixels na tela toda, que em monitor 4K chega antes. sombra: mapa em pixels e metros cobertos. enfeite: quanto do capim aparece
  { nome: 'baixa', pixels: 1, milhoes: 2.1, passes: false, sombra: [1024, 26], enfeite: 0.3 },
  { nome: 'média', pixels: 1.5, milhoes: 3.7, passes: true, amostras: 0, sombra: [1024, 26], enfeite: 0.6 },
  { nome: 'alta', pixels: 2, milhoes: 8.3, passes: true, amostras: 4, sombra: [2048, 30], enfeite: 1 },
];

// trecho: cadeia
export class Imagem {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, composer: null });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; // com passes, quem aplica é o OutputPass, que lê estes mesmos campos
  }
  /** Troca de nível: solta tudo do anterior e monta a cadeia do novo. */
  usar(q) {
    this.soltar(); this.pixels = q.pixels; this.milhoes = q.milhoes;
    if (!q.passes) return;                                       // no leve, o three.js desenha direto na tela e aplica a curva sozinho
    const { renderer, scene, camera } = this, alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.amostras }); // half float: o bloom precisa do que passa de 1
    const c = this.composer = new EffectComposer(renderer, alvo);
    c.addPass(new RenderPass(scene, camera));
    // 1. Aqui entra o que lê a cena ainda em HDR: borrão de movimento, oclusão, névoa volumétrica. Quem lê a profundidade pede mais um campo no alvo acima: depthTexture: new THREE.DepthTexture(1, 1)
    c.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.25, 1.7)); // força, raio e limite: só passa o que brilha mais que o branco ao sol, que aqui chega a 1,13
    c.addPass(new OutputPass());                                 // curva de luz e sRGB
    // 2. Aqui entra o que lê a cor já pronta: LUT, grão, vinheta.
    c.passes.at(-1).needsSwap = false;                           // o último vai para a tela. Trocar os alvos depois dele criaria um segundo alvo do tamanho da tela, à toa
  }
  soltar() {
    for (const p of this.composer?.passes ?? []) p.dispose();    // composer.dispose() solta só os alvos dele: os do bloom ficariam na placa
    this.composer?.dispose(); this.composer = null;
  }
  /** Depois de usar(), e quando a tela muda. l e a em pixels de CSS. */
  medir(l, a) {
    const densidade = Math.min(devicePixelRatio, this.pixels, Math.sqrt(this.milhoes * 1e6 / (l * a))); // sem o terceiro, o nível mais leve ainda desenharia 8,3 milhões em um monitor 4K
    this.renderer.setPixelRatio(densidade); this.renderer.setSize(l, a, false);
    this.composer?.setPixelRatio(densidade); this.composer?.setSize(l, a); // o alvo próprio acima só ganha o tamanho certo aqui
  }
  desenhar(dt) { if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera); }
}
// fim: cadeia
