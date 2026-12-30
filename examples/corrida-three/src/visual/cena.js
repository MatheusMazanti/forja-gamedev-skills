// Junta o visual e lê a simulação. Nada aqui muda a corrida.
import * as THREE from 'three';
import { velocidade } from '../sim/carro.js';
import { criarCeu, acompanharSombra, ajustarSombra } from './ceu.js';
import { criarPista, criarEspelho } from './pista.js';
import { criarMundo } from './mundo.js';
import { criarCarro, criarFantasma } from './carro.js';
import { Particulas, Risco } from './efeitos.js';
import { Imagem, QUALIDADES } from './imagem.js';
import { folhas, relevoDoAsfalto, ruidoAssado } from './texturas.js';
import { enquadrar, novaPerseguicao, perseguir } from '../camera.js';

const TINTAS = [[0x0fb5b0, '24', 0xf4ead2], [0xb3202c, '7'], [0xe0a11b, '13'], [0xd9d4c8, '51']];

export class Cena {
  constructor(tela) {
    this.renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' }); this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600);
    this.sol = criarCeu(this.renderer, this.scene); const ruidos = ruidoAssado();
    this.pista = criarPista(this.scene, { ruidos, relevo: relevoDoAsfalto() }); this.mundo = criarMundo(this.scene, { ruidos, folha: folhas() });
    this.carros = TINTAS.map((t) => criarCarro(...t)); this.fantasma = criarFantasma(); this.scene.add(...this.carros, this.fantasma);
    this.particulas = new Particulas(this.scene); this.risco = new Risco(this.scene); this.imagem = new Imagem(this.renderer, this.scene, this.camera);
    this.tempo = 0; this.trauma = 0; this.calmo = false; this.sobra = {};
  }
  /** nivel: 0, 1 ou 2, de imagem.js. */
  qualidade(nivel, w = innerWidth, h = innerHeight) {
    const q = this.q = QUALIDADES[nivel]; this.nivel = nivel; this.camera.aspect = w / h; this.imagem.usar(q, w, h); ajustarSombra(this.sol, q.sombra[1], q.sombra[0]);
    for (const l of this.mundo.lotes) l.count = Math.ceil(l.instanceMatrix.count * (l.userData.enfeite ? q.mato : 1)); // menos planta onde a placa é fraca; o que marca a pista fica
    const t = this.renderer.getDrawingBufferSize(new THREE.Vector2()), k = q.espelho;
    if (this.espelho) { this.scene.remove(this.espelho); this.espelho.dispose(); this.espelho = null; }
    if (k) { this.espelho = criarEspelho(this.scene, this.pista.comuns, Math.round(t.x * k), Math.round(t.y * k)); this.espelho.getReflectionCamera(this.camera).layers.disable(1); } // camada 1: o que não vale a pena desenhar duas vezes
    for (const o of [this.particulas.malha, ...this.mundo.extras]) o.layers.set(1); this.camera.layers.enable(1);
  }
  cortar(carro) { this.cam = null; this.imagem.borrao && (this.imagem.borrao.cortou = true); this.risco.zerar(); this.quadroDoCarro = carro; }

  sentir(ev) {
    const p = this.particulas;
    if (ev.tipo === 'batida' || ev.tipo === 'toque') { for (let i = 0; i < 8 + 26 * ev.forca; i++) p.nascer('faisca', ev.x, 0.5, ev.z, 0, 2, 0, 5); if (ev.eu) this.trauma = Math.min(1, this.trauma + 0.35 + ev.forca * 0.5); }
    if (ev.tipo === 'poca') for (let i = 0; i < 26; i++) p.nascer('agua', ev.x, 0.1, ev.z, 0, 2.6, 0, 3.4, 1.1);
    if (ev.tipo === 'turbo' && ev.eu) this.trauma = Math.min(1, this.trauma + 0.25 * ev.forca);
  }
  /** Quantas partículas por segundo saem de cada roda de trás: a causa vem da simulação. */
  espirrar(c, i, dt) {
    const v = Math.hypot(c.vx, c.vz), derrapa = Math.min(1, Math.max(0, (Math.abs(c.deriva) - 10) / 20)), [mx, mz] = velocidade(c), cos = Math.cos(c.ang), sen = Math.sin(c.ang);
    const taxas = { agua: c.agua > 0.4 && v > 5 ? v * 5 + derrapa * 120 : 0, fumaca: c.agua < 0.4 && !c.terra && v > 6 ? derrapa * 130 : 0, terra: c.terra && v > 5 ? v * 3 : 0, luz: derrapa > 0 && c.agua > 0.4 ? 26 : 0 };
    for (const [tipo, taxa] of Object.entries(taxas)) {
      const k = tipo + i; this.sobra[k] = (this.sobra[k] ?? 0) + taxa * dt;
      for (; this.sobra[k] >= 1; this.sobra[k]--) { const l = Math.random() < 0.5 ? -0.7 : 0.7, a = -1.3; this.particulas.nascer(tipo, c.x + cos * a - sen * l, tipo === 'luz' ? 0.3 : 0.08, c.z + sen * a + cos * l, mx * 0.62 - sen * l * 2, tipo === 'fumaca' ? 0.3 : 1.6, mz * 0.62 + cos * l * 2, 1 + v * 0.03); }
    }
  }

  /** carros: estados já interpolados. fantasma: { x, z, ang } ou null. */
  quadro(carros, fantasma, dt, { parado = false, orbita = null } = {}) {
    this.tempo += dt; this.mundo.tempo.value = this.particulas.tempo.value = this.tempo;
    carros.forEach((c, i) => {
      const { pose, lanterna } = this.carros[i].userData, cheia = Math.max(c.luz, c.turbo > 0 ? 1 : 0); pose(c, dt);
      lanterna.emissiveIntensity = 0.9 + (c.freio ? 2.5 : 0) + cheia * 7; lanterna.emissive.setRGB(1, 0.025 + 0.4 * cheia ** 1.5, 0.008 + 0.12 * cheia ** 2); // a lanterna é o medidor: quanto mais luz juntou, mais acesa
      if (!parado) this.espirrar(c, i, dt);
    });
    const eu = carros[0], cos = Math.cos(eu.ang), sen = Math.sin(eu.ang), [vx, vz] = velocidade(eu), alvo = { x: eu.x, z: eu.z, ang: eu.ang, vx, vz };
    this.fantasma.visible = !!fantasma; if (fantasma) { this.fantasma.position.set(fantasma.x, 0, fantasma.z); this.fantasma.rotation.y = -fantasma.ang; this.fantasma.userData.luz.uniforms.forca.value = Math.min(1, Math.hypot(fantasma.x - eu.x, fantasma.z - eu.z) / 7); } // some quando está em cima de você
    this.risco.andar(eu.x, eu.z, eu.ang, eu.turbo > 0 ? 1 : 0, dt); this.particulas.enviar();
    this.pista.comuns.farol.value.set(eu.x + cos * 1.8, eu.z + sen * 1.8, cos, sen); if (this.espelho) this.espelho.material.uniforms.tempo.value = this.tempo;

    if (orbita !== null) { // título: a câmera passeia baixo, com o carro no terço livre da tela
      const a = eu.ang + Math.PI + orbita, r = 5.4, { x, y } = this.renderer.getSize(new THREE.Vector2()); this.cam = null; this.camera.fov = x > y ? 50 : 66;
      this.camera.position.set(eu.x + Math.cos(a) * r, 1.05, eu.z + Math.sin(a) * r); this.camera.lookAt(eu.x, 0.95, eu.z); this.camera.setViewOffset(x, y, x > y ? -x * 0.21 : 0, x > y ? 0 : y * 0.02, x, y);
    } else {
      if (this.camera.view?.enabled) this.camera.clearViewOffset(); this.cam ??= novaPerseguicao(alvo); perseguir(this.cam, alvo, dt); this.trauma = Math.max(0, this.trauma - 1.6 * dt);
      enquadrar(this.camera, this.cam, alvo, eu.turbo > 0 ? 1 : 0, dt, this.calmo ? 0 : this.trauma ** 2 + 0.012 * Math.min(1, Math.hypot(vx, vz) / 60), this.tempo);
    }
    for (const l of this.mundo.extras) l.visible = l.count > 0 && l.boundingSphere.center.distanceToSquared(this.camera.position) < (l.userData.alcance + l.boundingSphere.radius) ** 2;
    acompanharSombra(this.sol, this.camera.position.x + (eu.x - this.camera.position.x) * 2.2, this.camera.position.z + (eu.z - this.camera.position.z) * 2.2);
    this.camera.updateMatrixWorld(); this.carros[0].updateMatrixWorld(); this.imagem.desenhar(dt, this.carros[0], this.calmo ? 0 : 1);
  }
}
