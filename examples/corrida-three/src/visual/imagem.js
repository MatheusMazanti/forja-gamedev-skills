// O que acontece com a imagem depois de pronta: borrão de velocidade, brilho, curva de luz e cor; e as três qualidades, com a escolha pelo tempo de quadro.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js';

export const QUALIDADES = [ // pixels: teto de densidade; espelho: fração da tela; sombra: mapa e metros cobertos
  { nome: 'baixa', pixels: 1, pos: false, espelho: 0, sombra: [1024, 44], mato: 0.4 },
  { nome: 'media', pixels: 1.25, pos: true, amostras: 0, espelho: 0.4, sombra: [1024, 44], mato: 0.7 },
  { nome: 'alta', pixels: 1.75, pos: true, amostras: 4, borrao: true, espelho: 0.6, sombra: [2048, 56], mato: 1 },
];

/** Borrão por reprojeção (skill motion-blur): cada pixel descobre onde estava no quadro anterior. O carro anda com a câmera, então quem cai na caixa dele fica nítido. */
class Borrao extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.vp = new THREE.Matrix4(); this.cortou = true; this.dt = 1 / 60; this.forca = 1;
    this.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { cor: { value: null }, prof: { value: null }, invVP: { value: new THREE.Matrix4() }, antes: { value: new THREE.Matrix4() }, carro: { value: new THREE.Matrix4() }, obturador: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D cor, prof; uniform mat4 invVP, antes, carro; uniform float obturador;
        vec4 mundo(vec2 uv) { vec4 m = invVP * vec4(vec3(uv, texture2D(prof, uv).r) * 2. - 1., 1.); return m / m.w; }
        float solto(vec4 m) { vec3 q = abs((carro * m).xyz - vec3(0., .62, 0.)); return step(1., max(q.x / 2.25, max(q.y / .72, q.z / 1.02))); } // 0 dentro da caixa do carro
        void main() {
          vec4 m = mundo(vUv), a = antes * m; vec3 nitido = texture2D(cor, vUv).rgb; float livre = solto(m);
          vec2 vel = (vUv - (a.xy / a.w * .5 + .5)) * obturador; vel *= min(1., .05 / max(1e-5, length(vel)));
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5, peso = 0.; vec3 soma = vec3(0.);
          if (livre > .5 && dot(vel, vel) > 1e-7) for (int i = 0; i < 9; i++) { vec2 uv = vUv + vel * ((float(i) + .5 + j) / 9. - .5); float w = solto(mundo(uv)); soma += min(texture2D(cor, uv).rgb, vec3(12.)) * w; peso += w; }
          gl_FragColor = vec4(peso > 0. ? soma / peso : nitido, 1.);
        }` });
    this.tela = new FullScreenQuad(this.material);
  }
  render(renderer, destino, origem) {
    const u = this.material.uniforms, { camera, vp } = this;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (this.cortou) { u.antes.value.copy(vp); this.cortou = false; }
    u.cor.value = origem.texture; u.prof.value = origem.depthTexture; u.invVP.value.copy(vp).invert(); u.obturador.value = this.dt > 0 ? this.forca / 60 / this.dt : 0; // exposição fixa: o borrão não muda com o FPS
    renderer.setRenderTarget(this.renderToScreen ? null : destino); this.tela.render(renderer); u.antes.value.copy(vp);
  }
}

/** Cor do fim de tarde: sombra puxa para o violeta, luz para o âmbar (skill color-grading). */
function tabelaDeCor(n = 32) {
  const d = new Uint8Array(n ** 3 * 4), mix = (a, b, t) => a + (b - a) * t, sombra = [0.93, 0.93, 1.13], luz = [1.06, 1.0, 0.90];
  for (let b = 0, i = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++, i += 4) {
    let c = [r, g, b].map((v) => { const x = v / (n - 1); return mix(x, x * x * (3 - 2 * x), 0.42); }); const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], claro = Math.min(1, Math.max(0, 0.5 + (l - 0.5) / 0.6));
    c = c.map((x, k) => mix(l, x * mix(sombra[k], luz[k], claro), 1.1)); d.set([...c.map((x) => Math.round(255 * Math.min(1, Math.max(0, 0.012 + 0.988 * x)))), 255], i);
  }
  const t = new THREE.Data3DTexture(d, n, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Imagem {
  constructor(renderer, scene, camera) { Object.assign(this, { renderer, scene, camera, lut: tabelaDeCor() }); renderer.info.autoReset = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; }
  usar(q, w, h) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixels)); this.renderer.setSize(w, h, false);
    this.composer?.dispose(); this.composer = this.borrao = null; if (!q.pos) return;
    const t = this.renderer.getDrawingBufferSize(new THREE.Vector2()), alvo = new THREE.WebGLRenderTarget(t.x, t.y, { type: THREE.HalfFloatType, samples: q.amostras });
    if (q.borrao) alvo.depthTexture = new THREE.DepthTexture(t.x, t.y);
    const c = this.composer = new EffectComposer(this.renderer, alvo); c.addPass(new RenderPass(this.scene, this.camera));
    if (q.borrao) c.addPass(this.borrao = new Borrao(this.camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(t.x / 2, t.y / 2), 0.26, 0.25, 2.6)); c.addPass(new OutputPass()); c.addPass(new LUTPass({ lut: this.lut, intensity: 0.9 }));
  }
  desenhar(dt, carro, forca) {
    this.renderer.info.reset();
    if (this.borrao) { this.borrao.dt = dt; this.borrao.forca = forca; this.borrao.material.uniforms.carro.value.copy(carro.matrixWorld).invert(); }
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }
}

/** Escolhe a qualidade pelo tempo de quadro: desce quando a mediana de 1,5 s passa do limite, e tenta subir uma vez só por degrau. */
export class Automatica {
  constructor(nivel, mudar) { Object.assign(this, { nivel, mudar, tempos: [], teto: QUALIDADES.length - 1, bons: 0, espera: 40 }); }
  quadro(ms) {
    if (this.espera-- > 0 || ms > 400) return; // depois de trocar, os primeiros quadros compilam shader e não contam
    this.tempos.push(ms); if (this.tempos.reduce((a, b) => a + b, 0) < 1500 || this.tempos.length < 20) return;
    const t = this.tempos.sort((a, b) => a - b), meio = t[t.length >> 1], quase = t[Math.floor(t.length * 0.9)]; this.tempos = [];
    if (meio > 21) { this.bons = 0; if (this.nivel > 0) { this.teto = this.nivel - 1; this.ir(this.nivel - 1); } } // 21 ms: menos de 48 quadros por segundo
    else if (quase < 18.5 && ++this.bons >= 3 && this.nivel < this.teto) { this.bons = 0; this.ir(this.nivel + 1); } else if (quase >= 18.5) this.bons = 0;
  }
  ir(n) { this.nivel = n; this.espera = 40; this.tempos = []; this.mudar(n); }
}
