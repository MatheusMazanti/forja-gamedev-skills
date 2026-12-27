// Carroceria simplificada: a base continua fosca e metálica; o verniz é uma segunda camada, lisa, por cima.
export const meta = { titulo: 'Clear coat', legendaAntes: 'tinta sem verniz', legendaDepois: 'clearcoat 1.0' };

export async function setup({ THREE, scene, camera, renderer, util, addon }) {
  // Estúdio com painéis de luz: verniz só aparece se houver algo nítido para refletir.
  const { RoomEnvironment } = await addon('environments/RoomEnvironment.js');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.01).texture;
  scene.background = new THREE.Color(0x30343a);
  const flocos = util.normalDe(256, (u, v) => util.ruido(u, v, 128, 5), 0.6); flocos.repeat.set(6, 6);
  const tinta = new THREE.MeshPhysicalMaterial({ color: 0x0b3fc4, metalness: 0.55, roughness: 0.5, normalMap: flocos });
  const s = new THREE.Shape();
  s.moveTo(-2.1, 0.35); s.bezierCurveTo(-2.25, 0.8, -1.9, 0.98, -1.3, 1.02); s.bezierCurveTo(-0.8, 1.08, -0.6, 1.5, 0.1, 1.52);
  s.bezierCurveTo(0.9, 1.52, 1.2, 1.12, 1.6, 1.02); s.bezierCurveTo(2.1, 0.92, 2.2, 0.7, 2.1, 0.35); s.lineTo(-2.1, 0.35);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.28, bevelSize: 0.22, bevelSegments: 10, curveSegments: 40 });
  geo.translate(0, 0, -0.65);
  const corpo = new THREE.Mesh(geo, tinta);
  const chao = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x3a3a3d, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2;
  scene.add(corpo, chao);
  for (const x of [-1.25, 1.25]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 32), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }));
    r.rotation.x = Math.PI / 2; r.position.set(x, 0.42, 0.9); scene.add(r);
  }
  camera.position.set(-2.6, 1.9, 4.4); camera.lookAt(0, 0.8, 0);
  return { tinta };
}

export function apply(_, { tinta }) {
  tinta.clearcoat = 1;
  tinta.clearcoatRoughness = 0.04;
  tinta.needsUpdate = true; // clearcoat de 0 para >0 muda o shader
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'reflexo nítido apareceu sobre a tinta', ok: dif.fracMudou > 0.1 && depois.luzMax > antes.luzMax, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'nenhuma textura ou malha nova', ok: antes.texturas === depois.texturas && antes.triangulos === depois.triangulos },
  ];
}
