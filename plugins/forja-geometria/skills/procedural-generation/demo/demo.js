// O arquivo da cidade é um número. Muda a semente, muda a cidade.
import { gerarCidade, PREDIO, PRACA, sorteio } from '../scripts/cidade.mjs';
export const meta = { titulo: 'Procedural generation', legendaAntes: 'terreno vazio', legendaDepois: 'semente 7' };

export function setup({ THREE, scene, camera, renderer }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0xe7b48c); scene.fog = new THREE.Fog(0xe7b48c, 30, 95);
  scene.add(new THREE.HemisphereLight(0xffe6cc, 0x5b5560, 2)); const sol = new THREE.DirectionalLight(0xffc890, 3.6); sol.position.set(-20, 14, 8); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshStandardMaterial({ color: 0x4c4e55, roughness: 0.95 })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  camera.position.set(10, 38, 27); camera.lookAt(0, 0, 2);
  return {};
}

export function apply({ THREE, scene }, estado) {
  const c = gerarCidade(7), o = new THREE.Object3D(), cor = new THREE.Color(), cel = [];
  c.mapa.forEach((v, i) => { if (v === PREDIO || v === PRACA) cel.push([i % c.n, (i / c.n) | 0, v, c.altura[i]]); });
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), cel.length);
  cel.forEach(([x, y, tipo, h], i) => {
    const a = tipo === PRACA ? 0.12 : h; o.position.set(x - c.n / 2 + 0.5, a / 2, y - c.n / 2 + 0.5); o.scale.set(tipo === PRACA ? 1 : 0.94, a, tipo === PRACA ? 1 : 0.94); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, tipo === PRACA ? cor.set(0x5f8a4a) : cor.setHSL(0.06 + 0.05 * sorteio(7, x, y, 5), 0.18, 0.42 + 0.25 * sorteio(7, x, y, 6)));
  });
  m.computeBoundingSphere(); scene.add(m);
  estado.bytes = JSON.stringify({ mapa: [...c.mapa], altura: [...c.altura].map((x) => +x.toFixed(2)) }).length;
  estado.predios = cel.length;
}

export const measure = (_, e) => ({ bytesDoMapaSalvo: e.bytes ?? 0, predios: e.predios ?? 0 });
export function check({ depois, dif }) {
  return [
    { nome: 'a cidade existe', ok: depois.predios > 1000 && dif.fracMudou > 0.3, detalhe: `${depois.predios} blocos` },
    { nome: 'o mapa salvo pesaria muito mais que a semente', ok: depois.bytesDoMapaSalvo > 10000, detalhe: `${depois.bytesDoMapaSalvo} bytes em JSON contra 1 número` },
  ];
}
