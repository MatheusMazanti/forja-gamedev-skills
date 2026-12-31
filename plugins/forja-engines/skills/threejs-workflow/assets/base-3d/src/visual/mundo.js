// O que se vê: lê o estado da partida e mexe nas peças. TROQUE PELA SUA ARTE. Nada aqui muda a regra.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ILHA, PEDRA } from '../sim/jogo.js';
import { folha, relva, rocha, vento } from './material.js';

const BEIRA = ILHA + 4;                                                       // metros: o chão passa de onde se anda, e as árvores ficam ali
const sorteio = (semente) => () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; }; // o cenário nasce igual toda vez
const liga = (malha) => { malha.traverse((o) => { o.castShadow = o.receiveShadow = true; }); return malha; };  // em cada malha: marcar só o grupo não vale

function ilha() {
  const g = new THREE.CylinderGeometry(BEIRA, 5, 9, 72, 8), p = g.attributes.position, r = sorteio(11), onda = Array.from({ length: 73 * 9 }, () => 0.86 + r() * 0.28);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y > 4.4) continue;                               // só o barranco é torto; a borda de cima encaixa na tampa
    const a = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI + 1) * 36) % 72, k = onda[a * 9 + Math.round(y + 4.5) % 9];
    p.setXYZ(i, p.getX(i) * k, y * (0.9 + k * 0.1), p.getZ(i) * k);
  }
  g.translate(0, -4.5, 0); g.computeVertexNormals();
  const lado = rocha(), m = new THREE.Mesh(g, [lado, relva(), lado]); m.receiveShadow = true;
  return m;
}
/** Muitas cópias em um desenho só. onde(i) devolve [x, z, escala, estica]. */
function espalhar(geometria, material, n, onde) {
  const m = new THREE.InstancedMesh(geometria, material, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const [x, z, e, estica = 1] = onde(i); o.position.set(x, 0, z); o.scale.set(e, e * estica, e); o.rotation.y = i * 2.4; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  return liga(m);
}
function heroi() {
  const g = new THREE.Group(), por = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const pano = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.6 }), escuro = new THREE.MeshStandardMaterial({ color: 0x17131c, roughness: 0.3 });
  por(new THREE.CapsuleGeometry(0.36, 0.5, 8, 24), pano, 0, 0.62, 0);
  for (const lado of [-1, 1]) por(new THREE.SphereGeometry(0.065, 12, 12), escuro, lado * 0.14, 0.86, 0.325);
  por(new THREE.TorusGeometry(0.34, 0.09, 10, 28), new THREE.MeshStandardMaterial({ color: 0xc8412b, roughness: 0.8 }), 0, 0.58, 0).rotation.x = Math.PI / 2;
  return liga(g);
}

export class Mundo {
  constructor(scene) {
    const r = sorteio(5), cone = (raio, alto, y) => new THREE.ConeGeometry(raio, alto, 7).translate(0, y, 0);
    const pinheiro = mergeGeometries([cone(1.05, 1.9, 1.5), cone(0.8, 1.6, 2.5), cone(0.5, 1.3, 3.4), new THREE.CylinderGeometry(0.14, 0.18, 1, 7).translate(0, 0.4, 0)]);
    const arvores = espalhar(pinheiro, folha(0x2c4630), 46, () => { const a = Math.PI * (0.93 + r() * 1.14), d = ILHA + 1.2 + r() * 2.2; return [Math.cos(a) * d, Math.sin(a) * d, 0.75 + r() * 0.75, 0.9 + r() * 0.5]; }); // só no fundo: na frente, tapariam a câmera
    const fio = (giro, x) => new THREE.ConeGeometry(0.03, 0.46, 3).translate(0, 0.2, 0).rotateZ(0.32).translate(x, 0, 0).rotateY(giro);
    this.capim = espalhar(mergeGeometries([fio(0, 0), fio(2.1, 0.05), fio(4.2, 0.09)]), folha(0x5f8f2c), 3000, () => { const a = r() * 6.283, d = Math.sqrt(r()) * (BEIRA - 0.4); return [Math.cos(a) * d, Math.sin(a) * d, 0.6 + r() * 0.9]; });
    this.capim.castShadow = false;                                            // cada peça que projeta sombra é desenhada duas vezes
    this.luz = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3), new THREE.MeshStandardMaterial({ color: 0x0b2a33, emissive: 0x7fe9ff, emissiveIntensity: 3.4, roughness: 0.3 })); // acima do limite do bloom
    this.clarao = new THREE.PointLight(0x7fe9ff, 14, 7);
    const pedra = rocha(), bola = new THREE.IcosahedronGeometry(PEDRA.raio, 1);
    this.pedras = Array.from({ length: 24 }, () => liga(new THREE.Mesh(bola, pedra)));                   // criadas na carga: criar no meio do jogo engasga
    this.heroi = heroi(); this.pe = new THREE.Vector3(); this.eixo = new THREE.Vector3(); this.pulso = 0;
    scene.add(ilha(), arvores, this.capim, this.luz, this.clarao, this.heroi, ...this.pedras);
  }
  /** quanto: de 0 a 1, vindo da qualidade. */
  enfeitar(quanto) { this.capim.count = Math.round(this.capim.instanceMatrix.count * quanto); }
  /** Um evento da regra por vez. Partícula, tremor e clarão entram aqui. */
  sentir({ tipo }) { if (tipo === 'pegou' || tipo === 'pulou') this.pulso = 1; }

  /** Devolve onde o herói está, já misturado. */
  quadro(e, alfa, dt) {
    const h = e.heroi, mistura = (antes, agora) => antes + (agora - antes) * alfa;
    this.pe.set(mistura(h.ax, h.x), mistura(h.ay, h.y), mistura(h.az, h.z)); this.heroi.position.copy(this.pe);
    const falta = Math.atan2(Math.sin(h.rumo - this.heroi.rotation.y), Math.cos(h.rumo - this.heroi.rotation.y)); this.heroi.rotation.y += falta * (1 - Math.exp(-16 * dt)); // pelo lado curto
    this.pulso *= Math.exp(-9 * dt); this.heroi.scale.set(1 - this.pulso * 0.16, 1 + this.pulso * 0.22, 1 - this.pulso * 0.16);

    vento.value += dt; const sobe = 0.75 + Math.sin(vento.value * 2.4) * 0.12;
    this.luz.position.set(e.luz.x, sobe, e.luz.z); this.luz.rotation.y += dt * 1.6; this.clarao.position.set(e.luz.x, 1.1, e.luz.z);
    this.pedras.forEach((m, i) => {
      const p = e.pedras[i]; m.visible = !!p; if (!p) return;
      m.position.set(mistura(p.ax, p.x), PEDRA.raio, mistura(p.az, p.z));
      const v = Math.hypot(p.vx, p.vz); this.eixo.set(p.vz / v, 0, -p.vx / v); m.setRotationFromAxisAngle(this.eixo, (m.position.x * p.vx + m.position.z * p.vz) / v / PEDRA.raio); // rola sem escorregar
    });
    return this.pe;
  }
}
