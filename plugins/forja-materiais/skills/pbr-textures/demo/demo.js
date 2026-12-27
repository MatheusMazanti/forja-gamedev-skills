// Parede de tijolo e tambor enferrujado: um conjunto coerente de mapas nascido da mesma altura.
export const meta = { titulo: 'PBR textures', legendaAntes: 'só cor', legendaDepois: 'cor + normal + ORM' };

const tijolo = (u, v) => { // altura e identidade do tijolo; 8 fiadas, junta de argamassa
  const lin = Math.floor(v * 8), x = u * 4 + (lin % 2) * 0.5, y = v * 8;
  const bx = Math.abs((x % 1) - 0.5) * 2, by = Math.abs((y % 1) - 0.5) * 2;
  const borda = Math.min((1 - bx) * 2, 1 - by);
  return { dentro: Math.min(1, Math.max(0, (borda - 0.06) / 0.1)), id: (Math.floor(x) % 4) + lin * 7 };
};

export function setup({ THREE, scene, camera, util }) {
  scene.background = new THREE.Color(0x2b2f36);
  scene.environment = util.ceuHDR({ direcao: [-0.7, 0.5, 0.6], sol: 20 });
  scene.environmentIntensity = 0.45;
  const sol = new THREE.DirectionalLight(0xffe2bd, 3.2);
  sol.position.set(-7, 4, 3);
  scene.add(sol);
  const parede = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshStandardMaterial({ color: 0x9a5038, roughness: 0.6 }));
  parede.position.set(0, 2, -1);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.9 }));
  chao.rotation.x = -Math.PI / 2;
  const tambor = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.9, 64), new THREE.MeshStandardMaterial({ color: 0x6f7f86, roughness: 0.6 }));
  tambor.position.set(1.7, 0.95, 0.5); tambor.rotation.y = 1;
  scene.add(parede, chao, tambor);
  camera.position.set(0.3, 1.6, 4.6); camera.lookAt(0.3, 1.4, 0);
  return { parede, tambor };
}

export function apply({ THREE, util }, { parede, tambor }) {
  const { textura, normalDe, fbm, ruido } = util, N = 512;
  const aplicar = (malha, rep, cor, altura, orm, forca) => {
    const m = malha.material;
    m.color.set(0xffffff);
    m.map = textura(N, cor, { cor: true });     // única em sRGB
    m.normalMap = normalDe(N, altura, forca);   // linear
    const pacote = textura(N, orm);             // R = AO, G = roughness, B = metal; linear
    m.aoMap = m.roughnessMap = m.metalnessMap = pacote;
    m.roughness = m.metalness = 1;
    for (const t of [m.map, m.normalMap, pacote]) t.repeat.set(...rep);
    m.needsUpdate = true;
  };
  const altTijolo = (u, v) => { const t = tijolo(u, v); return t.dentro * (0.8 + 0.2 * ruido(u, v, 64)) - 0.12 * fbm(u, v, 16); };
  aplicar(parede, [2, 1], (u, v) => {
    const t = tijolo(u, v), k = 0.75 + 0.45 * ruido((t.id * 0.137) % 1, 0.3, 64), s = 0.8 + 0.4 * fbm(u, v, 8);
    const b = [0.58 * k * s, 0.27 * k * s, 0.19 * k * s], a = [0.55 * s, 0.52 * s, 0.47 * s];
    return b.map((c, i) => c * t.dentro + a[i] * (1 - t.dentro));
  }, altTijolo, (u, v) => { const t = tijolo(u, v); return [0.45 + 0.55 * t.dentro, 0.95 - 0.2 * t.dentro * fbm(u, v, 12), 0]; }, 3);
  // Ferrugem não é metal: metalness cai para 0 e roughness sobe exatamente onde a cor muda.
  const ferr = (u, v) => Math.min(1, Math.max(0, (fbm(u, v, 5, 6, 3) + 0.25 * Math.abs(v - 0.5) - 0.5) / 0.05));
  aplicar(tambor, [2, 1], (u, v) => {
    const f = ferr(u, v), g = fbm(u, v, 20), r = [0.36 + 0.25 * g, 0.16 + 0.1 * g, 0.07], m = [0.56, 0.6, 0.62];
    return m.map((c, i) => c * (1 - f) + r[i] * f);
  }, (u, v) => 0.5 + ferr(u, v) * 0.25 * fbm(u, v, 32) + (Math.abs((v * 3) % 1 - 0.5) < 0.06 ? 0.3 : 0),
  (u, v) => { const f = ferr(u, v); return [1 - 0.3 * f, 0.28 + 0.12 * ruido(u, v, 48) + 0.5 * f, 1 - f]; }, 3);
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'os materiais ganharam estrutura', ok: depois.luzDesvio > antes.luzDesvio * 1.05 && dif.fracMudou > 0.4, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'ORM empacotado: 3 texturas por material, não 5', ok: depois.texturas - antes.texturas === 6, detalhe: `+${depois.texturas - antes.texturas} texturas para 2 materiais` },
    { nome: 'mesma geometria', ok: antes.triangulos === depois.triangulos },
  ];
}
