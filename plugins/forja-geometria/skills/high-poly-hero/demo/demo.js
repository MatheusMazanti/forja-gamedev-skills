// O carro do jogador ganha chanfro, silhueta e recorte de peças. Os outros carros continuam simples.
export const meta = { titulo: 'High-poly hero', legendaAntes: 'caixas de 12 triângulos', legendaDepois: 'chanfro e silhueta no destaque' };

export async function carroHeroi({ THREE, addon }, cor) {
  const { RoundedBoxGeometry } = await addon('geometries/RoundedBoxGeometry.js');
  const g = new THREE.Group();
  const M = (c, r, m = 0, e = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...e });
  const tinta = M(cor, 0.45, 0.4, { clearcoat: 1, clearcoatRoughness: 0.05 }), vidro = M(0x0c1016, 0.08), borracha = M(0x101010, 0.95), metal = M(0xb9bec4, 0.25, 1), preto = M(0x15171a, 0.6), luz = M(0x550000, 0.3, 0, { emissive: 0xff1a10, emissiveIntensity: 1.6 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // Perfil lateral: é a silhueta que o jogador reconhece, então recebe curvas de verdade.
  const s = new THREE.Shape(); s.moveTo(-2, 0.42); s.bezierCurveTo(-2.12, 0.72, -2, 0.86, -1.6, 0.9); s.lineTo(-0.7, 0.98); s.lineTo(1.7, 0.98); s.bezierCurveTo(2.02, 0.96, 2.06, 0.8, 2, 0.42);
  for (const cx of [1.25, -1.25]) { s.lineTo(cx + 0.46, 0.42); s.absarc(cx, 0.4, 0.46, 0, Math.PI, false); } s.lineTo(-2, 0.42);
  const corpo = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 4, curveSegments: 20 }); corpo.translate(0, 0, -0.81); add(corpo, tinta, 0, 0, 0, 0, -Math.PI / 2);
  const c = new THREE.Shape(); c.moveTo(-0.85, 0.98); c.lineTo(-0.3, 1.42); c.lineTo(0.75, 1.42); c.lineTo(1.25, 0.98); c.lineTo(-0.85, 0.98);
  const cab = (d, b) => { const x = new THREE.ExtrudeGeometry(c, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.6, bevelSegments: 4 }); x.translate(0, 0, -d / 2); return x; };
  add(cab(1.26, 0.08), vidro, 0, 0, 0, 0, -Math.PI / 2); add(new RoundedBoxGeometry(1.36, 0.07, 1.16, 4, 0.03), tinta, 0, 1.47, 0.22);
  for (const x of [-0.58, 0.58]) { add(new RoundedBoxGeometry(0.46, 0.13, 0.06, 3, 0.025), luz, x, 0.79, 2.06); add(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 20), metal, x * 0.8, 0.4, 2.08, Math.PI / 2); add(new RoundedBoxGeometry(0.2, 0.13, 0.12, 3, 0.04), tinta, x * 1.72, 1.08, -0.45); }
  add(new RoundedBoxGeometry(1.7, 0.2, 0.14, 4, 0.05), preto, 0, 0.45, 2.02); add(new RoundedBoxGeometry(1.5, 0.05, 0.3, 3, 0.02), preto, 0, 1.18, 1.82); for (const x of [-0.55, 0.55]) add(new THREE.BoxGeometry(0.04, 0.2, 0.12), preto, x, 1.07, 1.82);
  add(new RoundedBoxGeometry(0.42, 0.13, 0.03, 2, 0.01), M(0xf2f2ee, 0.6), 0, 0.64, 2.1);
  for (const x of [-0.8, 0.8]) for (const z of [-1.25, 1.25]) { add(new THREE.TorusGeometry(0.28, 0.115, 14, 40), borracha, x, 0.4, z, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 32), preto, x, 0.4, z, 0, 0, Math.PI / 2); for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.03, 0.4, 0.05), metal, x + Math.sign(x) * 0.055, 0.4, z, (k * Math.PI) / 5); }
  return g;
}

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.2;
  scene.background = scene.environment = util.ceuHDR({ direcao: [-0.6, 0.3, 0.7], sol: 40, topo: [0.3, 0.45, 0.8], horizonte: [1.2, 0.9, 0.7] });
  const sol = new THREE.DirectionalLight(0xffe0b8, 3); sol.position.set(-6, 5, 7); sol.castShadow = true; scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x5b5d61, roughness: 0.95 })); chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(60, rng, { largura: 7 }));
  const heroi = util.carro(0x1f55d0); scene.add(heroi);
  for (const [x, z, c] of [[-2.4, -9, 0xb8461a], [2.6, -15, 0xd8b020]]) { const o = util.carro(c); o.position.set(x, 0, z); scene.add(o); }
  camera.position.set(2.2, 1.75, 5.2); camera.lookAt(0, 0.75, 0);
  return { heroi };
}

export async function apply(ctx, { heroi }) { ctx.scene.remove(heroi); ctx.scene.add(await carroHeroi(ctx, 0x1f55d0)); }

export function check({ antes, depois, dif }) {
  const extra = depois.triangulos - antes.triangulos;
  return [
    { nome: 'o carro de destaque mudou', ok: dif.fracMudou > 0.08, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'dentro do orçamento de 30 mil triângulos', ok: extra > 2000 && extra < 30000, detalhe: `+${extra} triângulos em um único objeto` },
  ];
}
