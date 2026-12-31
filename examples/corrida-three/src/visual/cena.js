// Junta o visual e lê a simulação. Nada aqui muda a corrida.
import * as THREE from 'three';
import { velocidade } from '../sim/carro.js';
import { criarCeu, pintarCeu, acompanharSombra, ajustarSombra } from './ceu.js';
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
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true;
    const scene = this.scene = new THREE.Scene(), ruidos = ruidoAssado(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600); this.camera.layers.enable(1);
    this.sol = criarCeu(renderer, scene);
    this.comuns = criarPista(scene, { ruidos, relevo: relevoDoAsfalto() });
    this.mundo = criarMundo(scene, { ruidos, folha: folhas() });
    this.carros = TINTAS.map((t) => criarCarro(...t)); this.fantasma = criarFantasma(); scene.add(...this.carros, this.fantasma);
    this.particulas = new Particulas(scene); this.risco = new Risco(scene); this.imagem = new Imagem(renderer, scene, this.camera);
    for (const o of [this.particulas.malha, ...this.mundo.mato, ...this.mundo.azaleias]) o.layers.set(1); // camada 1: o que o espelho d'água não desenha
    Object.assign(this, { tempo: 0, trauma: 0, calmo: false, sobra: {}, espelho: null, cam: null });
  }
  /** nivel: 0, 1 ou 2, da lista de imagem.js. Também é por aqui que a tela muda de tamanho. */
  qualidade(nivel, w = innerWidth, h = innerHeight) {
    const q = QUALIDADES[nivel]; this.nivel = nivel; this.camera.aspect = w / h; this.imagem.usar(q, w, h); ajustarSombra(this.sol, ...q.sombra);
    for (const l of this.mundo.lotes) l.count = Math.ceil(l.instanceMatrix.count * (l.userData.enfeite ? q.mato : 1)); // menos planta onde a placa é fraca
    for (const l of this.mundo.azaleias) l.castShadow = q.mato > 0.5;
    if (this.espelho) { this.scene.remove(this.espelho); this.espelho.geometry.dispose(); this.espelho.dispose(); this.espelho = null; }
    this.comuns.ceuNaPoca.value = q.espelho ? 0.06 : 0.42; if (!q.espelho) return;
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.espelho = criarEspelho(this.scene, this.comuns, Math.round(x * q.espelho), Math.round(y * q.espelho), q.borrao); this.espelho.getReflectionCamera(this.camera).layers.disable(1);
  }
  repintar() { pintarCeu(this.renderer, this.scene); this.qualidade(this.nivel); }
  /** Avise quando o carro pular de lugar: câmera, borrão e fita recomeçam. */
  cortar() { this.cam = null; if (this.imagem.borrao) this.imagem.borrao.cortou = true; this.risco.zerar(); }

  /** Recados da simulação. */
  sentir({ tipo, eu, forca = 0, x, z }) {
    if (tipo === 'batida' || tipo === 'toque') for (let i = 0; i < 8 + 26 * forca; i++) this.particulas.nascer('faisca', x, 0.5, z, 0, 2, 0, 5);
    if (tipo === 'poca') for (let i = 0; i < 26; i++) this.particulas.nascer('agua', x, 0.1, z, 0, 2.6, 0, 3.4, 1.1);
    const susto = { batida: 0.35 + forca * 0.5, toque: 0.35 + forca * 0.5, turbo: 0.25 * forca }[tipo]; if (eu && susto) this.trauma = Math.min(1, this.trauma + susto);
  }
  /** Quantas partículas por segundo saem das rodas de trás: a causa vem da simulação. */
  espirrar(c, i, dt) {
    const v = Math.hypot(c.vx, c.vz), derrapa = Math.min(1, Math.max(0, (Math.abs(c.deriva) - 10) / 20)), [mx, mz] = velocidade(c), cos = Math.cos(c.ang), sen = Math.sin(c.ang);
    if (v < 5) return;
    const naAgua = c.agua > 0.4, taxas = { agua: naAgua ? v * 12 + derrapa * 160 : 0, luz: naAgua && derrapa ? 26 : 0, fumaca: naAgua || c.terra ? 0 : derrapa * 130, terra: c.terra ? v * 3 : 0 };
    for (const [tipo, taxa] of Object.entries(taxas)) {
      const k = tipo + i, abre = tipo === 'agua' ? 2 + v * 0.12 : 2, sobe = tipo === 'fumaca' ? 0.3 : 1.2 + v * 0.03;
      for (this.sobra[k] = (this.sobra[k] ?? 0) + taxa * dt; this.sobra[k] >= 1; this.sobra[k]--) {
        const l = Math.random() < 0.5 ? -1 : 1; // uma roda ou a outra
        this.particulas.nascer(tipo, c.x - cos * 1.3 - sen * l * 0.7, 0.1, c.z - sen * 1.3 + cos * l * 0.7, mx * 0.62 - sen * l * abre, sobe, mz * 0.62 + cos * l * abre, 1 + v * 0.03);
      }
    }
  }

  /** carros: estados já interpolados. fantasma: { x, z, ang } ou null. orbita: ângulo da câmera do título, ou null na corrida. */
  quadro(carros, fantasma, dt, { parado = false, orbita = null } = {}) {
    const { camera } = this, eu = carros[0], cos = Math.cos(eu.ang), sen = Math.sin(eu.ang), [vx, vz] = velocidade(eu), v = Math.hypot(vx, vz), turbo = eu.turbo > 0 ? 1 : 0;
    this.tempo += dt; this.mundo.tempo.value = this.particulas.tempo.value = this.tempo;
    carros.forEach((c, i) => {
      const { pose, lanterna } = this.carros[i].userData, cheia = c.turbo > 0 ? 1 : c.luz; pose(c, dt); if (!parado) this.espirrar(c, i, dt);
      lanterna.emissiveIntensity = 0.9 + (c.freio ? 2.5 : 0) + cheia * 7; // a lanterna é o medidor: quanto mais luz juntou, mais acesa e dourada
      lanterna.emissive.setRGB(1, 0.025 + 0.4 * cheia ** 1.5, 0.008 + 0.12 * cheia ** 2);
    });
    this.fantasma.visible = !!fantasma;
    if (fantasma) {
      this.fantasma.position.set(fantasma.x, 0, fantasma.z); this.fantasma.rotation.y = -fantasma.ang;
      this.fantasma.userData.luz.uniforms.forca.value = Math.min(1, Math.hypot(fantasma.x - eu.x, fantasma.z - eu.z) / 7); // some quando está em cima de você
    }
    this.risco.andar(eu.x, eu.z, eu.ang, turbo, dt); this.particulas.enviar();
    this.comuns.farol.value.set(eu.x + cos * 1.8, eu.z + sen * 1.8, cos, sen); if (this.espelho) this.espelho.material.uniforms.tempo.value = this.tempo;

    if (orbita !== null) { // título: a câmera passeia baixo, com o carro na parte livre da tela
      const a = eu.ang + Math.PI + orbita, { x, y } = this.renderer.getSize(new THREE.Vector2()), deitado = x > y; this.cam = null; camera.fov = deitado ? 50 : 66;
      camera.position.set(eu.x + Math.cos(a) * 5.4, 1.05, eu.z + Math.sin(a) * 5.4); camera.lookAt(eu.x, 0.95, eu.z); camera.setViewOffset(x, y, deitado ? -x * 0.21 : 0, deitado ? 0 : y * 0.02, x, y);
    } else {
      const alvo = { x: eu.x, z: eu.z, ang: eu.ang, i: eu.i, vx, vz }; if (camera.view?.enabled) camera.clearViewOffset();
      this.cam ??= novaPerseguicao(alvo); perseguir(this.cam, alvo, dt); this.trauma = Math.max(0, this.trauma - 1.6 * dt);
      enquadrar(camera, this.cam, alvo, turbo, dt, this.calmo ? 0 : this.trauma ** 2 + 0.012 * Math.min(1, v / 60), this.tempo);
    }
    for (const l of this.mundo.mato) l.visible = l.boundingSphere.center.distanceTo(camera.position) < l.userData.alcance + l.boundingSphere.radius; // capim longe não aparece
    const { x, z } = camera.position; acompanharSombra(this.sol, x + (eu.x - x) * 2.2, z + (eu.z - z) * 2.2); // a sombra cobre do para-choque para a frente
    camera.updateMatrixWorld(); this.carros[0].updateMatrixWorld(); this.imagem.desenhar(dt, this.carros[0], this.calmo ? 0 : 1);
  }
}
