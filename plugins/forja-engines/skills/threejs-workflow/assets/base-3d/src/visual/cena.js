// Junta renderer, câmera, céu, imagem e mundo, e cuida do tamanho da tela. Raramente muda: a sua arte fica em mundo.js.
import * as THREE from 'three';
import { Ceu } from './ceu.js';
import { Imagem, QUALIDADES } from './imagem.js';
import { Mundo } from './mundo.js';

const RECUO = new THREE.Vector3(0, 5.2, 10.5), ABERTURA = 46, LARGURA = 9; // metros atrás e acima do herói; graus na vertical; e metros que cabem sempre de lado a lado, em pé ou deitado

export class Cena {
  constructor(canvas) {
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.info.autoReset = false; // a conta de um quadro soma sombra e passes
    const scene = this.scene = new THREE.Scene(), camera = this.camera = new THREE.PerspectiveCamera(ABERTURA, 1, 0.3, 400);
    this.ceu = new Ceu(renderer, scene); this.imagem = new Imagem(renderer, scene, camera); this.mundo = new Mundo(scene);
    Object.assign(canvas.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', touchAction: 'none' });
    this.foco = new THREE.Vector3(); this.l = this.a = this.densidade = 0;
    canvas.addEventListener('webglcontextrestored', () => this.ceu.pintar()); // o three.js refaz o resto sozinho
  }
  qualidade(nivel) {
    const q = QUALIDADES[nivel]; this.nivel = nivel;
    this.imagem.usar(q); this.ceu.sombra(...q.sombra); this.mundo.enfeitar(q.enfeite); this.l = 0; // l = 0 obriga medir() a refazer o tamanho
  }
  /** No começo de todo quadro: pega o celular que girou, a janela arrastada e a troca de monitor. Devolve false se não há onde desenhar. */
  medir() {
    const { clientWidth: l, clientHeight: a } = this.renderer.domElement, { camera } = this;
    if (!l || !a) return false;                                               // o quadro de um portal pode nascer com tamanho zero
    if (l === this.l && a === this.a && devicePixelRatio === this.densidade) return true;
    Object.assign(this, { l, a, densidade: devicePixelRatio }); this.imagem.medir(l, a);
    const cabe = LARGURA / 2 / RECUO.length() / (l / a);                      // tangente que mostra LARGURA metros na altura do herói
    camera.aspect = l / a; camera.fov = Math.max(ABERTURA, 2 * Math.atan(cabe) * 180 / Math.PI); camera.updateProjectionMatrix();
    return true;
  }
  /** Avise quando o herói pular de lugar: a câmera corta, em vez de deslizar. */
  cortar() { this.corte = true; }

  /** e: o estado da partida. alfa: de 0 a 1, em que ponto entre o passo anterior e o atual o desenho está. dt: 0 em pausa. */
  quadro(e, alfa, dt) {
    if (!this.medir()) return;
    const { camera, foco } = this, heroi = this.mundo.quadro(e, alfa, dt);
    foco.lerp(heroi, this.corte ? 1 : 1 - Math.exp(-6 * dt)); this.corte = false; // chega igual em 30, 60 ou 144 FPS
    camera.position.copy(foco).add(RECUO); camera.lookAt(foco.x, 1.5, foco.z);
    this.ceu.seguir(foco); this.renderer.info.reset(); this.imagem.desenhar(dt);
  }
}
