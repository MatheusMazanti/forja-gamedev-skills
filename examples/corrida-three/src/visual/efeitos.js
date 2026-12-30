// Vida em volta do carro: água, fumaça, terra e faísca em uma chamada de desenho só, e o risco de luz que as lanternas deixam no impulso.
import * as THREE from 'three';

const TIPOS = { // vida em s, tamanho em m, quanto cresce, gravidade, cor e força; brilho acima de 1 vira faísca
  agua: [0.7, 0.15, 3, 8, [0.86, 0.76, 0.80], 0.42], fumaca: [0.9, 0.26, 4.5, -0.6, [0.60, 0.52, 0.60], 0.20], terra: [0.8, 0.2, 3, 5, [0.30, 0.15, 0.08], 0.5], faisca: [0.45, 0.05, 0.4, 9, [9, 4.6, 1.4], 1], luz: [0.6, 0.09, 0.2, -1.5, [7, 4.2, 1.5], 1],
};
/** Buffer circular: a partícula nasce onde o pneu está e a conta do movimento fica no shader. Só o que nasceu neste quadro vai para a placa. */
export class Particulas {
  constructor(scene, max = 1100) {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    this.max = max; this.i = 0; this.novas = 0; this.atributos = ['onde', 'vai', 'jeito', 'tinta'].map((nome, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nome, a); if (!k) a.array.fill(-99); return a; });
    this.tempo = { value: 0 };
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tempo: this.tempo },
      vertexShader: /* glsl */`attribute vec4 onde, vai, jeito, tinta; uniform float tempo; varying vec2 vUv; varying vec4 vCor;
        void main() { // onde: origem e nascimento; vai: velocidade e vida; jeito: tamanho, crescimento, gravidade, giro
          float t = tempo - onde.w, k = t / vai.w; if (k < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec3 p = onde.xyz + vai.xyz * t * (1. - .45 * k) - vec3(0., jeito.z * t * t * .5, 0.); p.y = max(p.y, .03);
          float s = jeito.x * (1. + jeito.y * k), a = jeito.w + t * 2., c = cos(a), n = sin(a); vec4 v = viewMatrix * vec4(p, 1.); v.xy += mat2(c, n, -n, c) * position.xy * s;
          vCor = vec4(tinta.rgb, tinta.a * smoothstep(0., .08, k) * pow(1. - k, 1.4) * smoothstep(1.2, 4., -v.z)); vUv = uv; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec4 vCor;
        void main() { float d = 1. - smoothstep(.05, .5, length(vUv - .5)), a = d * vCor.a; if (a < .004) discard; float brilha = step(1.5, vCor.r); gl_FragColor = vec4(vCor.rgb * a, a * (1. - brilha)); // faísca soma, fumaça cobre
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.malha.frustumCulled = false; this.malha.renderOrder = 3; scene.add(this.malha);
  }
  nascer(tipo, x, y, z, vx, vy, vz, espalha = 1, forca = 1) {
    const [vida, tamanho, cresce, g, cor, a] = TIPOS[tipo], i = this.i, r = () => (Math.random() - 0.5) * 2 * espalha, [onde, vai, jeito, tinta] = this.atributos, miudo = 0.5 + Math.random() ** 3 * 1.6; // muitas pequenas, poucas grandes
    onde.setXYZW(i, x + r() * 0.12, y, z + r() * 0.12, this.tempo.value); vai.setXYZW(i, vx + r(), vy + Math.random() * espalha, vz + r(), vida * (0.7 + Math.random() * 0.6)); jeito.setXYZW(i, tamanho * miudo, cresce, g, Math.random() * 6.28); tinta.setXYZW(i, ...cor, a * forca);
    this.i = (i + 1) % this.max; this.novas++;
  }
  enviar() {
    if (!this.novas) return;
    const n = Math.min(this.novas, this.max), de = (this.i - n + this.max) % this.max;
    for (const a of this.atributos) { a.clearUpdateRanges(); a.addUpdateRange(de * 4, Math.min(n, this.max - de) * 4); if (de + n > this.max) a.addUpdateRange(0, (de + n - this.max) * 4); a.needsUpdate = true; }
    this.novas = 0;
  }
}

/** Fita deixada pelas lanternas, como em foto de longa exposição. */
export class Risco {
  constructor(scene, n = 46) {
    this.n = n; this.pontos = []; const g = new THREE.BufferGeometry(), idx = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3); this.forca = new THREE.BufferAttribute(new Float32Array(n * 4), 1);
    for (const f of [0, 2]) for (let i = 0; i < n - 1; i++) { const a = i * 4 + f; idx.push(a, a + 1, a + 4, a + 4, a + 1, a + 5); }
    g.setAttribute('position', this.pos); g.setAttribute('forca', this.forca); g.setIndex(idx);
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float forca; varying float f; void main(){ f = forca; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float f; void main(){ gl_FragColor = vec4(mix(vec3(2.4, .22, .05), vec3(4.6, 2.3, .7), f * f) * f * f, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.malha.frustumCulled = false; this.malha.renderOrder = 2; scene.add(this.malha);
  }
  /** forca 0 apaga a fita aos poucos; a cada quadro entra um ponto novo. */
  andar(x, z, ang, forca, dt) {
    for (const p of this.pontos) p[3] *= Math.exp(-dt * 2.6);
    this.pontos.unshift([x - Math.cos(ang) * 2, z - Math.sin(ang) * 2, ang, forca]); if (this.pontos.length > this.n) this.pontos.pop();
    this.malha.visible = this.pontos.some((p) => p[3] > 0.02);
    for (let i = 0; i < this.n; i++) { const p = this.pontos[Math.min(i, this.pontos.length - 1)]; [-0.5, 0.5].forEach((l, k) => [0.58, 0.69].forEach((y, j) => { const v = i * 4 + k * 2 + j; this.pos.setXYZ(v, p[0] - Math.sin(p[2]) * l, y, p[1] + Math.cos(p[2]) * l); this.forca.setX(v, i < this.pontos.length ? p[3] * (1 - i / this.n) : 0); })); }
    this.pos.needsUpdate = this.forca.needsUpdate = true;
  }
  zerar() { this.pontos.length = 0; this.malha.visible = false; }
}
