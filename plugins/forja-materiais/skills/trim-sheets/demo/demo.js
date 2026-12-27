// Fachada com 7 peças. Antes: uma textura por peça. Depois: uma folha única; cada peça usa uma faixa por UV.
export const meta = { titulo: 'Trim sheets', legendaAntes: '7 texturas', legendaDepois: '1 trim sheet' };

// Faixas da folha, de baixo para cima (v0, v1). A largura inteira repete em U.
export const FAIXAS = { reboco: [0, 0.375], tijolo: [0.375, 0.625], moldura: [0.625, 0.75], calcada: [0.75, 0.875], metal: [0.875, 0.9375], friso: [0.9375, 1] };

function pintar(u, v, util) {
  const [nome, [a, b]] = Object.entries(FAIXAS).find(([, [x, y]]) => v >= x && v < y), t = (v - a) / (b - a), r = util.fbm(u, v, 16);
  const linha = (n, l) => Math.min(1, Math.max(0, (Math.abs((n % 1) - 0.5) * 2 - (1 - l)) / 0.04));
  switch (nome) {
    case 'reboco': { const g = 0.62 + 0.25 * r; return [g, g * 0.92, g * 0.8]; }
    case 'tijolo': { const f = Math.floor(t * 4), j = Math.max(linha(t * 4, 0.12), linha(u * 8 + (f % 2) * 0.5, 0.06)), k = 0.7 + 0.5 * r; return [0.55 * k, 0.24 * k, 0.17 * k].map((c) => c * (1 - j) + 0.6 * j); }
    case 'moldura': { const s = 0.45 + 0.4 * Math.sin(t * Math.PI) + 0.15 * (t > 0.7); return [s * 0.9, s * 0.86, s * 0.78]; }
    case 'calcada': { const j = linha(u * 8, 0.04), g = 0.42 + 0.2 * r; return [g, g, g].map((c) => c * (1 - 0.6 * j)); }
    case 'metal': { const g = 0.2 + 0.12 * r; return [g, g * 1.05, g * 1.1]; }
    default: { const d = Math.abs(((u * 32) % 1) - 0.5) < 0.25 && t > 0.2 && t < 0.8 ? 1 : 0.55; return [0.75 * d, 0.7 * d, 0.6 * d]; }
  }
}

// Projeta a caixa na faixa: U acompanha o metro real, V ocupa a faixa exata.
export function mapearFaixa(geo, [v0, v1], metrosPorFolha = 4) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  for (let i = 0; i < p.count; i++) {
    const topo = Math.abs(n.getY(i)) > 0.5, lado = Math.abs(n.getX(i)) > 0.5;
    const u = (lado ? p.getZ(i) : p.getX(i)) / metrosPorFolha;
    const t = topo ? (p.getZ(i) - min.z) / (max.z - min.z) : (p.getY(i) - min.y) / (max.y - min.y);
    uv.setXY(i, u, v0 + (v1 - v0) * (0.02 + 0.96 * t)); // 2% de folga evita vazar a faixa vizinha nos mipmaps
  }
  return geo;
}

export async function setup({ THREE, scene, camera, util }) {
  scene.background = new THREE.Color(0x9fb8cc);
  scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x6a5e50, 1.5));
  const sol = new THREE.DirectionalLight(0xfff0d5, 2.6); sol.position.set(-5, 7, 6); scene.add(sol);
  const pecas = [ // [faixa, largura, altura, fundo, x, y, z]
    ['reboco', 8, 2, 0.4, 0, 3.4, 0], ['tijolo', 8, 1.6, 0.4, 0, 1.4, 0.02], ['moldura', 8.2, 0.3, 0.6, 0, 2.35, 0.05],
    ['calcada', 9, 0.3, 2, 0, 0.35, 1], ['friso', 8.2, 0.22, 0.7, 0, 4.5, 0.05], ['metal', 0.14, 1.9, 0.14, -2.6, 1.45, 1.2], ['metal', 0.14, 1.9, 0.14, 2.6, 1.45, 1.2]];
  const folha = (n) => util.textura(n, (u, v) => pintar(u, v, util), { cor: true });
  const malhas = pecas.map(([f, l, a, p, x, y, z]) => {
    const geo = mapearFaixa(new THREE.BoxGeometry(l, a, p), FAIXAS[f]);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: folha(256), roughness: 0.85 }));
    m.position.set(x, y, z); scene.add(m); return m;
  });
  camera.position.set(1.2, 2.3, 7.4); camera.lookAt(0, 2.35, 0);
  return { malhas, folha };
}

export async function apply({ THREE, scene, addon }, { malhas, folha }) {
  const { mergeGeometries } = await addon('utils/BufferGeometryUtils.js');
  const geos = malhas.map((m) => { m.updateMatrixWorld(); return m.geometry.clone().applyMatrix4(m.matrixWorld); });
  for (const m of malhas) { scene.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); }
  scene.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: folha(256), roughness: 0.85 })));
}

export function check({ antes, depois, dif }) {
  return [
    { nome: 'uma textura no lugar de sete', ok: antes.texturas - depois.texturas === 6, detalhe: `${antes.texturas} → ${depois.texturas}` },
    { nome: 'uma chamada de desenho', ok: antes.chamadas - depois.chamadas === 6, detalhe: `${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a imagem não mudou', ok: dif.media < 0.005, detalhe: `diferença média ${(dif.media * 100).toFixed(2)}%` },
  ];
}
