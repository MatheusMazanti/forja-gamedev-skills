// Placa de metal pintado com a mesma cor e o mesmo relevo em três versões: RGBA8 na placa de vídeo, tudo em ETC1S, e cor em ETC1S com relevo em UASTC.
export const meta = { titulo: 'Texture compression', legendaAntes: 'PNG: 2,7 MB na VRAM' };
const N = 512;

/** Cor: tinta com degradê suave, faixas de borda dura e sujeira. É onde a compressão em blocos aparece. */
export const cor = (util) => (u, v) => {
  const faixa = v > 0.36 && v < 0.64, sujo = util.fbm(u, v, 6, 5, 3) ** 2 * 0.5, listra = (((u * 6 + v * 6) % 1) + 1) % 1 < 0.5;
  const c = faixa ? (listra ? [0.92, 0.7, 0.08] : [0.09, 0.09, 0.1]) : [0.16 + 0.3 * v, 0.34 + 0.22 * u, 0.5 + 0.2 * v];
  return c.map((x) => x * (1 - sujo));
};

/** Altura: dois bojos lisos, emenda entre chapas e rebites. Superfície lisa e brilhante é o pior caso para o normal map. */
export const altura = (util) => (u, v) => {
  const bojo = 0.5 + 0.5 * Math.sin(u * Math.PI * 4 - 1) * Math.sin(v * Math.PI * 2);
  const du = ((u * 8) % 1) - 0.5, dv = v < 0.5 ? v - 0.3 : v - 0.7, d = Math.hypot(du / 8, dv) / 0.02;
  const rebite = d < 1 ? Math.sqrt(1 - d * d) * 0.05 : 0, emenda = Math.abs(v - 0.34) < 0.004 || Math.abs(v - 0.66) < 0.004 ? -0.05 : 0;
  return bojo * 0.6 + rebite + emenda + util.fbm(u, v, 32, 3, 9) * 0.004;
};

export function setup({ THREE, scene, camera, renderer, util }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x15181c); scene.environment = util.ceuHDR({ direcao: [-0.5, 0.35, 0.8], sol: 20 }); scene.environmentIntensity = 0.5;
  const sol = new THREE.DirectionalLight(0xfff2e0, 2.2); sol.position.set(-3, 2.5, 2); scene.add(sol);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.1, map: util.textura(N, cor(util), { cor: true }), normalMap: util.normalDe(N, altura(util), 24) });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(4, 4), material));
  camera.position.set(-0.5, 0.55, 1.7); camera.lookAt(-0.25, 0.4, 0);
  return { material };
}

// trecho: carregar
// transcoder: pasta com uma cópia de three/examples/jsm/libs/basis/
export async function carregarKTX2(THREE, KTX2Loader, renderer, transcoder, arquivos) {
  const ktx2 = new KTX2Loader().setTranscoderPath(transcoder).detectSupport(renderer); // escolhe BC, ASTC ou ETC2 conforme o aparelho
  const texturas = await Promise.all(arquivos.map((a) => ktx2.loadAsync(a)));
  for (const t of texturas) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  ktx2.dispose(); // encerra os workers; as texturas continuam valendo
  return texturas;
}
// fim: carregar

// Arquivos gerados com o ktx 4.4.2 a partir de cor() e altura(), em 512 × 512 com mipmaps. Os comandos estão no SKILL.md.
const trocar = (...nomes) => async ({ THREE, renderer, addon }, { material }) => {
  const { KTX2Loader } = await addon('loaders/KTX2Loader.js');
  [material.map, material.normalMap] = await carregarKTX2(THREE, KTX2Loader, renderer, '/bancada/node_modules/three/examples/jsm/libs/basis/', nomes.map((n) => new URL(n, import.meta.url).href));
};
export const passos = [
  { nome: 'tudo em ETC1S', fazer: trocar('cor-etc1s.ktx2', 'normal-etc1s.ktx2') },
  { nome: 'cor ETC1S, normal UASTC', fazer: trocar('cor-etc1s.ktx2', 'normal-uastc.ktx2') },
];

export function measure(ctx, { material }) {
  const bytes = (t) => t.mipmaps?.length ? t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0) : (N * N * 4 * 4) / 3;
  return { vram: bytes(material.map) + bytes(material.normalMap), formatoNormal: material.normalMap.format };
}

export function check({ antes, depois, dif, etapas }) {
  const mb = (x) => `${(x / 1048576).toFixed(2)} MB`;
  return [
    { nome: 'KTX2 ocupa no máximo um terço da VRAM', ok: depois.vram < antes.vram * 0.34, detalhe: `${mb(antes.vram)} → ${mb(depois.vram)}` },
    { nome: 'normal map em UASTC erra bem menos que em ETC1S', ok: dif.media < etapas[0]?.dif.media * 0.6, detalhe: `diferença média da imagem: ${(etapas[0]?.dif.media * 100).toFixed(2)}% com ETC1S, ${(dif.media * 100).toFixed(2)}% com UASTC` },
  ];
}
