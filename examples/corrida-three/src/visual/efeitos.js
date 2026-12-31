// Vida em volta do carro: água, fumaça, terra e faísca em uma chamada de desenho só, e o risco de luz que as lanternas deixam no impulso.
import * as THREE from 'three';

const TIPOS = { // vida em s, tamanho em m, quanto cresce, gravidade, cor e força; cor acima de 1 é faísca, e soma luz em vez de cobrir
  agua: [0.62, 0.1, 3.4, 9, [0.88, 0.78, 0.84], 0.46],
  fumaca: [0.9, 0.26, 4.5, -0.6, [0.6, 0.52, 0.6], 0.2],
  terra: [0.8, 0.2, 3, 5, [0.3, 0.15, 0.08], 0.5],
  faisca: [0.45, 0.05, 0.4, 9, [9, 4.6, 1.4], 1],
  luz: [0.6, 0.09, 0.2, -1.5, [7, 4.2, 1.5], 1],
};
const FIM = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Buffer circular: a partícula nasce onde o pneu está e a conta do movimento fica no shader. Só o que nasceu neste quadro vai para a placa. */
export class Particulas {
  constructor(scene, max = 1100) {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    this.atributos = ['onde', 'vai', 'jeito', 'tinta'].map((nome) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-99), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nome, a); return a;
    });
    Object.assign(this, { max, i: 0, novas: 0, tempo: { value: 0 } });
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { tempo: this.tempo }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute vec4 onde, vai, jeito, tinta; uniform float tempo; varying vec2 vUv; varying vec4 vCor; varying float vSorte;
        void main() { // onde: origem e nascimento; vai: velocidade e vida; jeito: tamanho, crescimento, gravidade, giro
          float t = tempo - onde.w, k = t / vai.w; if (k < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec3 p = onde.xyz + vai.xyz * t * (1. - .45 * k) - vec3(0., jeito.z * t * t * .5, 0.);
          float s = jeito.x * (1. + jeito.y * k), a = jeito.w + t * 2., c = cos(a), n = sin(a); p.y = max(p.y, s * .34); // a borda de baixo não corta reto no chão
          vec4 v = viewMatrix * vec4(p, 1.); v.xy += mat2(c, n, -n, c) * position.xy * s; gl_Position = projectionMatrix * v;
          vCor = vec4(tinta.rgb, tinta.a * smoothstep(0., .08, k) * pow(1. - k, 1.4) * smoothstep(1.2, 4., -v.z)); vUv = uv - .5; vSorte = jeito.w;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec4 vCor; varying float vSorte;
        void main() {
          float g = atan(vUv.y, vUv.x), rasgo = 1.05 + .09 * sin(g * 3. + vSorte * 3.) + .06 * sin(g * 5. - vSorte * 5.); // círculo perfeito parece bolinha
          float a = (1. - smoothstep(.02, .5, length(vUv) * rasgo)) * vCor.a; if (a < .004) discard;
          gl_FragColor = vec4(vCor.rgb * a, a * step(vCor.r, 1.5));
          ${FIM}
        }`,
    }));
    this.malha.frustumCulled = false; this.malha.renderOrder = 3; scene.add(this.malha);
  }
  nascer(tipo, x, y, z, vx, vy, vz, espalha = 1, forca = 1) {
    const [vida, tamanho, cresce, peso, cor, a] = TIPOS[tipo], { i } = this, r = () => (Math.random() - 0.5) * 2 * espalha, [onde, vai, jeito, tinta] = this.atributos;
    onde.setXYZW(i, x + r() * 0.12, y, z + r() * 0.12, this.tempo.value);
    vai.setXYZW(i, vx + r(), vy + Math.random() * espalha, vz + r(), vida * (0.7 + Math.random() * 0.6));
    jeito.setXYZW(i, tamanho * (0.5 + Math.random() ** 3 * 1.6), cresce, peso, Math.random() * 6.28); // muitas pequenas, poucas grandes
    tinta.setXYZW(i, ...cor, a * forca); this.i = (i + 1) % this.max; this.novas++;
  }
  enviar() {
    if (!this.novas) return;
    const n = Math.min(this.novas, this.max), de = (this.i - n + this.max) % this.max, passou = Math.max(0, de + n - this.max); this.novas = 0;
    for (const a of this.atributos) { a.clearUpdateRanges(); a.addUpdateRange(de * 4, (n - passou) * 4); if (passou) a.addUpdateRange(0, passou * 4); a.needsUpdate = true; }
  }
}

/** Fita deixada pelas lanternas, como em foto de longa exposição. */
export class Risco {
  constructor(scene, n = 46) {
    const g = new THREE.BufferGeometry(), idx = [];
    for (const f of [0, 2]) for (let i = 0; i < n - 1; i++) { const a = i * 4 + f; idx.push(a, a + 1, a + 4, a + 4, a + 1, a + 5); }
    Object.assign(this, { n, pontos: [], pos: new THREE.BufferAttribute(new Float32Array(n * 12), 3), forca: new THREE.BufferAttribute(new Float32Array(n * 4), 1) });
    g.setAttribute('position', this.pos); g.setAttribute('forca', this.forca); g.setIndex(idx);
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`attribute float forca; varying float f, lado;
        void main() { lado = float(gl_VertexID % 2) * 2. - 1.; vec4 v = viewMatrix * vec4(position, 1.); f = forca * smoothstep(1.5, 5., -v.z); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying float f, lado; // some na borda e perto da câmera
        void main() { gl_FragColor = vec4(mix(vec3(2.4, .22, .05), vec3(4.6, 2.3, .7), f * f) * f * f * (1. - lado * lado), 1.);\n${FIM} }`,
    }));
    this.malha.frustumCulled = false; this.malha.renderOrder = 2; scene.add(this.malha);
  }
  /** forca 0 apaga a fita aos poucos. O primeiro ponto anda com o carro, e a cada 80 cm entra outro: a fita tem o mesmo tamanho em qualquer FPS, e não encolhe na pausa. */
  andar(x, z, ang, forca, dt) {
    for (const p of this.pontos) p.forca *= Math.exp(-dt * 2.6);
    const cos = Math.cos(ang), sen = Math.sin(ang), novo = { x: x - cos * 2, z: z - sen * 2, cos, sen, forca }, [, b] = this.pontos;
    if (b && Math.hypot(novo.x - b.x, novo.z - b.z) < 0.8) this.pontos[0] = novo; else if (this.pontos.unshift(novo) > this.n) this.pontos.pop();
    this.malha.visible = this.pontos.some((p) => p.forca > 0.02); if (!this.malha.visible) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pontos[Math.min(i, this.pontos.length - 1)], f = i < this.pontos.length ? p.forca * (1 - i / this.n) : 0;
      [[-0.5, 0.58], [-0.5, 0.69], [0.5, 0.58], [0.5, 0.69]].forEach(([l, y], k) => { this.pos.setXYZ(i * 4 + k, p.x - p.sen * l, y, p.z + p.cos * l); this.forca.setX(i * 4 + k, f); });
    }
    this.pos.needsUpdate = this.forca.needsUpdate = true;
  }
  zerar() { this.pontos.length = 0; this.malha.visible = false; }
}
