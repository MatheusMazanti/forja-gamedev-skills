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

// 0 = aço à mostra, 1 = ferrugem. A mesma máscara decide a cor, o relevo, a roughness e o metal.
const ferrugem = ({ fbm }) => (u, v) => Math.min(1, Math.max(0, (fbm(u, v, 5, 6, 3) + 0.25 * Math.abs(v - 0.5) - 0.5) / 0.05));

// trecho: aplicar
// cor em SRGBColorSpace; normal e orm em NoColorSpace.
export function aplicarPBR(m, { cor, normal, orm }) {
  m.color.set(0xffffff); // a cor multiplica o mapa; branco = não altera
  m.map = cor;
  m.normalMap = normal;
  m.aoMap = m.roughnessMap = m.metalnessMap = orm; // a mesma textura nos três: R = oclusão, G = roughness, B = metal
  m.roughness = m.metalness = 1; // também multiplicam
  m.needsUpdate = true;
}
// fim: aplicar

export function apply({ util }, { parede, tambor }) {
  const { textura, normalDe, fbm, ruido } = util, N = 512;
  const aplicar = (malha, rep, cor, altura, orm, forca) => {
    const mapas = { cor: textura(N, cor, { cor: true }), normal: normalDe(N, altura, forca), orm: textura(N, orm) }; // só a cor é sRGB
    for (const t of Object.values(mapas)) t.repeat.set(...rep);
    aplicarPBR(malha.material, mapas);
  };
  const altTijolo = (u, v) => { const t = tijolo(u, v); return t.dentro * (0.8 + 0.2 * ruido(u, v, 64)) - 0.12 * fbm(u, v, 16); };
  aplicar(parede, [2, 1], (u, v) => {
    const t = tijolo(u, v), k = 0.75 + 0.45 * ruido((t.id * 0.137) % 1, 0.3, 64), s = 0.8 + 0.4 * fbm(u, v, 8);
    const b = [0.58 * k * s, 0.27 * k * s, 0.19 * k * s], a = [0.55 * s, 0.52 * s, 0.47 * s];
    return b.map((c, i) => c * t.dentro + a[i] * (1 - t.dentro));
  }, altTijolo, (u, v) => { const t = tijolo(u, v); return [0.45 + 0.55 * t.dentro, 0.95 - 0.2 * t.dentro * fbm(u, v, 12), 0]; }, 3);
  // Ferrugem não é metal: metalness cai para 0 e roughness sobe exatamente onde a cor muda.
  const ferr = ferrugem(util);
  aplicar(tambor, [2, 1], (u, v) => {
    const f = ferr(u, v), g = fbm(u, v, 20), r = [0.36 + 0.25 * g, 0.16 + 0.1 * g, 0.07], m = [0.56, 0.6, 0.62];
    return m.map((c, i) => c * (1 - f) + r[i] * f);
  }, (u, v) => 0.5 + ferr(u, v) * 0.25 * fbm(u, v, 32) + (Math.abs((v * 3) % 1 - 0.5) < 0.06 ? 0.3 : 0),
  (u, v) => { const f = ferr(u, v); return [1 - 0.3 * f, 0.28 + 0.12 * ruido(u, v, 48) + 0.5 * f, 1 - f]; }, 3);
}

// O que chega ao shader, em média, em cada parte do desenho, de 0 a 1. Sem dizer a saída, é o pacote: [oclusão, roughness, metal].
export function measure({ THREE, renderer, util }, { parede, tambor }) {
  if (!tambor.material.map) return {};
  const n = 256, alvo = new THREE.WebGLRenderTarget(n, n), px = new Uint8Array(n * n * 4), cena = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  camera.position.z = 1;
  const medir = (material, partes, saida = 'ambientOcclusion, roughnessFactor, metalnessFactor') => {
    const m = material.clone(), geo = new THREE.PlaneGeometry(2, 2), quad = new THREE.Mesh(geo, m), { x: ru, y: rv } = m.map.repeat, uv = geo.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) / ru, uv.getY(i) / rv); // uma repetição ocupa a tela toda
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `gl_FragColor = vec4(${saida}, 1.);`); };
    cena.add(quad); renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.setRenderTarget(null); cena.remove(quad);
    renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); m.dispose(); geo.dispose();
    return Object.fromEntries(Object.entries(partes).map(([nome, dentro]) => {
      const s = [0, 0, 0]; let q = 0;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (dentro((x + 0.5) / n, (y + 0.5) / n)) { for (let k = 0; k < 3; k++) s[k] += px[(y * n + x) * 4 + k] / 255; q++; }
      return [nome, s.map((v) => +(v / q).toFixed(2))];
    }));
  };
  const f = ferrugem(util), aco = (u, v) => f(u, v) === 0, r = { ...medir(tambor.material, { aco, ferrugem: (u, v) => f(u, v) === 1 }),
    ...medir(tambor.material, { espaco: aco }, 'texture2D(normalMap, vNormalMapUv).xy, diffuseColor.b'), // a normal e o azul da cor base
    ...medir(parede.material, { junta: (u, v) => tijolo(u, v).dentro === 0, tijolo: (u, v) => tijolo(u, v).dentro === 1 }) };
  alvo.dispose();
  return r;
}

const entre = (v, a, b) => v >= a && v <= b;

export function check({ antes, depois, dif }) {
  const { aco = [], ferrugem: fe = [], junta = [], tijolo: ti = [], espaco = [] } = depois, t = (v) => v.join(' ');
  return [
    { nome: 'os materiais ganharam estrutura', ok: depois.luzDesvio > antes.luzDesvio * 1.05 && dif.fracMudou > 0.4, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'ferrugem chega ao shader áspera e sem metal; aço, liso e com metal', ok: entre(fe[1], 0.75, 0.95) && fe[2] < 0.05 && entre(aco[1], 0.2, 0.45) && aco[2] > 0.95, detalhe: `oclusão, roughness e metal: ferrugem ${t(fe)}; aço ${t(aco)}` },
    { nome: 'a junta chega mais ocluída que o tijolo', ok: entre(junta[0], 0.4, 0.55) && ti[0] > 0.95 && entre(junta[1], 0.85, 1) && junta[2] < 0.05, detalhe: `oclusão, roughness e metal: junta ${t(junta)}; tijolo ${t(ti)}` },
    // No aço, a normal gravada é a neutra (0,5) e o azul é 0,62 em sRGB, que vale 0,34 em luz linear.
    { nome: 'só a cor é convertida de sRGB; a normal chega como foi gravada', ok: entre(espaco[0], 0.47, 0.53) && entre(espaco[1], 0.47, 0.53) && entre(espaco[2], 0.3, 0.38), detalhe: `no aço, normal ${t(espaco.slice(0, 2))} e azul da cor ${espaco[2]}` },
    { nome: 'ORM empacotado: 3 texturas por material, não 5', ok: depois.texturas - antes.texturas === 6, detalhe: `+${depois.texturas - antes.texturas} texturas para 2 materiais` },
    { nome: 'mesma geometria', ok: antes.triangulos === depois.triangulos },
  ];
}
