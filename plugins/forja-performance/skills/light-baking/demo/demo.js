// Túnel com 24 lâmpadas. Antes: 24 luzes calculadas em cada pixel, todo quadro. Depois: nenhuma; a luz e a sombra estão em uma textura, lida pela segunda UV.
export const meta = { titulo: 'Light baking', legendaAntes: '24 luzes dinâmicas, sem sombra' };
const COMPRIMENTO = 60, RAIO = 4.6;

/**
 * Assa a luz direta em um lightmap só para todas as malhas. Cada malha precisa de uv1 sem sobreposição.
 * sombra(p, l) devolve de 0 (tapado) a 1 (livre). Devolve a irradiância em ponto flutuante, linear.
 */
export function assarLuz(THREE, malhas, luzes, ambiente, n, sombra = () => 1) {
  const px = new Float32Array(n * n * 4), p = new THREE.Vector3(), normal = new THREE.Vector3(), d = new THREE.Vector3();
  const v = [0, 1, 2].map(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), x: 0, y: 0 }));
  for (const m of malhas) {
    m.updateWorldMatrix(true, false);
    const { position, normal: nor, uv1 } = m.geometry.attributes, ind = m.geometry.index, giro = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    for (let t = 0; t < (ind ?? position).count; t += 3) {
      v.forEach((k, j) => { const i = ind ? ind.getX(t + j) : t + j; k.p.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld); k.n.fromBufferAttribute(nor, i).applyMatrix3(giro); k.x = uv1.getX(i) * n; k.y = uv1.getY(i) * n; });
      const [a, b, c] = v, area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      for (let y = Math.floor(Math.min(a.y, b.y, c.y)); y <= Math.max(a.y, b.y, c.y); y++) for (let x = Math.floor(Math.min(a.x, b.x, c.x)); x <= Math.max(a.x, b.x, c.x); x++) {
        const s = x + 0.5, r = y + 0.5, wb = ((s - a.x) * (c.y - a.y) - (c.x - a.x) * (r - a.y)) / area, wc = ((b.x - a.x) * (r - a.y) - (s - a.x) * (b.y - a.y)) / area, wa = 1 - wb - wc;
        if (Math.min(wa, wb, wc) < -1e-4) continue; // o centro do texel está fora deste triângulo
        p.set(0, 0, 0).addScaledVector(a.p, wa).addScaledVector(b.p, wb).addScaledVector(c.p, wc);
        normal.set(0, 0, 0).addScaledVector(a.n, wa).addScaledVector(b.n, wb).addScaledVector(c.n, wc).normalize();
        const luz = [...ambiente];
        for (const l of luzes) {
          d.subVectors(l.position, p); const dist = d.length(), cos = d.dot(normal) / dist;
          const alcance = l.distance || Infinity; // distance 0, o padrão do three.js, é luz sem limite
          if (cos <= 0 || dist > alcance) continue;
          const janela = (1 - (dist / alcance) ** 4) ** 2, i = (l.intensity * cos * janela * sombra(p, l)) / Math.max(dist * dist, 0.01); // a mesma queda do PointLight
          luz[0] += l.color.r * i; luz[1] += l.color.g * i; luz[2] += l.color.b * i;
        }
        px.set([...luz, 1], (y * n + x) * 4);
      }
    }
  }
  encherMargem(px, n, 3);
  const mapa = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.FloatType);
  mapa.magFilter = mapa.minFilter = THREE.LinearFilter; mapa.needsUpdate = true;
  return mapa;
}

/** Repete a borda de cada ilha para fora. Sem isto, o filtro da placa mistura o preto do vazio e desenha a costura. */
function encherMargem(px, n, voltas) {
  for (let k = 0; k < voltas; k++) {
    const antes = px.slice();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4; if (antes[i + 3]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = ((y + dy) * n + x + dx) * 4; if (x + dx >= 0 && x + dx < n && antes[j + 3]) { px.set(antes.subarray(j, j + 4), i); break; } }
    }
  }
}

// trecho: assar
/** Troca as luzes por um lightmap. cenario: grupo com as malhas paradas. Devolve os dados do atlas. */
export function assarCenario(THREE, unwrapUVs, scene, cenario, luzes, amb, sombra) {
  const n = 1024, texels = 6; // lado do atlas e texels por metro
  const atlas = unwrapUVs(cenario, { attribute: 'uv1', resolution: n, padding: 4, texelsPerUnit: texels }); // cria uv1 sem sobreposição
  if (!(atlas?.texelsPerUnit >= texels)) throw new Error(`não cabe a ${texels} texels por metro: aumente n ou divida o cenário`); // o addon só avisa no console e borra a sombra
  const ambiente = amb.color.toArray().map((c) => c * amb.intensity);
  const malhas = []; cenario.traverse((o) => { if (o.isMesh) malhas.push(o); }); // inclui as que estão em subgrupos, como em todo GLB
  const lightMap = assarLuz(THREE, malhas, luzes, ambiente, n, sombra);
  lightMap.channel = 1; // lê uv1; 0 leria a UV comum, que repete a textura
  const assado = ({ color, map, side, alphaTest }) => new THREE.MeshBasicMaterial({ color, map, side, alphaTest, lightMap }); // nenhuma conta de luz no shader
  for (const m of malhas) m.material = Array.isArray(m.material) ? m.material.map(assado) : assado(m.material);
  scene.remove(amb, ...luzes); // o material assado as ignora, mas os materiais comuns que sobraram na cena ainda pagariam por elas
  return atlas;
}
// fim: assar

// trecho: so-reflexo
/** Tira do material a luz difusa do environment, que já está no lightmap, e deixa só o reflexo. */
export function soReflexo(THREE, material) {
  const alvo = 'irradiance += getIBLIrradiance( geometryNormal );', trecho = THREE.ShaderChunk.lights_fragment_maps;
  if (!trecho.includes(alvo)) throw new Error('esta versão do three mudou lights_fragment_maps');
  const anterior = material.onBeforeCompile, chave = material.customProgramCacheKey(); // não perde outra técnica no mesmo material
  material.onBeforeCompile = (shader, renderer) => {
    anterior.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', trecho.replace(alvo, ''));
  };
  material.customProgramCacheKey = () => `${chave}|so-reflexo`;
}
// fim: so-reflexo

export function setup({ THREE, scene, camera, renderer, util }) {
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.7; scene.background = new THREE.Color(0x05060a);
  const amb = new THREE.AmbientLight(0x40557a, 1.0); scene.add(amb);
  const cor = util.textura(256, (u, v) => { const g = 0.4 + 0.25 * util.fbm(u, v, 8) - (Math.abs(((v * 8) % 1) - 0.5) > 0.47 ? 0.2 : 0); return [g, g * 0.98, g * 0.95]; }, { cor: true });
  const pintar = (x, y) => { const map = cor.clone(); map.repeat.set(x, y); map.needsUpdate = true; return new THREE.MeshLambertMaterial({ map }); };
  const cenario = new THREE.Group(); scene.add(cenario);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(RAIO * 2, COMPRIMENTO), pintar(2, 15)); chao.rotation.x = -Math.PI / 2; chao.position.z = -COMPRIMENTO / 2; cenario.add(chao);
  const arco = new THREE.CylinderGeometry(RAIO, RAIO, COMPRIMENTO, 32, 20, true, 0, Math.PI); // abóbada: malha curva, vista por dentro
  arco.scale(-1, 1, 1); arco.rotateZ(-Math.PI / 2).rotateY(Math.PI / 2); arco.computeVertexNormals();
  const teto = new THREE.Mesh(arco, pintar(8, 15)); teto.position.z = -COMPRIMENTO / 2; cenario.add(teto);
  const caixas = [];
  for (let i = 0; i < 14; i++) { const l = 1 + (i % 3) * 0.25, h = 1.5 + (i % 2) * 0.9, m = new THREE.Mesh(new THREE.BoxGeometry(l, h, l), pintar(1, 1)); m.position.set([-1.3, 0.9, -0.2][i % 3], h / 2, -4.2 - i * 3.8); cenario.add(m); caixas.push(m); }
  const luzes = [];
  for (let i = 0; i < 24; i++) { const l = new THREE.PointLight(i % 3 ? 0xffd9a8 : 0xffa060, 9, 9); l.position.set(-2.9, 3.1, -2.6 - Math.floor(i / 2) * 5 - (i % 2) * 1.3); scene.add(l); luzes.push(l); const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.color).multiplyScalar(4) })); b.position.copy(l.position); b.position.y += 0.2; scene.add(b); }
  camera.position.set(1.2, 2.9, 0.3); camera.lookAt(0.5, 0.6, -9);
  return { cenario, caixas, luzes, amb };
}

/** Quanto da lâmpada, um tubo de 1,2 m, o ponto enxerga: 4 raios contra as caixas. */
const sombraDe = (THREE, caixas) => {
  const limites = caixas.map((m) => new THREE.Box3().setFromObject(m)), raio = new THREE.Ray(), alvo = new THREE.Vector3(), bate = new THREE.Vector3();
  return (p, l) => {
    let livres = 0;
    for (const dz of [-0.45, -0.15, 0.15, 0.45]) { alvo.copy(l.position); alvo.z += dz; raio.origin.copy(p); raio.direction.subVectors(alvo, p); const dist = raio.direction.length(); raio.direction.divideScalar(dist); raio.origin.addScaledVector(raio.direction, 0.02); livres += limites.some((b) => raio.intersectBox(b, bate) && bate.distanceTo(p) < dist && bate.distanceTo(p) > 0.03) ? 0 : 0.25; }
    return livres;
  };
};

const assar = (comSombra) => async ({ THREE, scene, addon }, estado) => {
  const { unwrapUVs } = await addon('utils/unwrapUVs.js'), { cenario, caixas, luzes, amb } = estado;
  estado.atlas = assarCenario(THREE, unwrapUVs, scene, cenario, luzes, amb, comSombra ? sombraDe(THREE, caixas) : undefined);
};
export const passos = [
  { nome: '0 luzes, lightmap', fazer: assar(false) },
  { nome: '0 luzes, lightmap com sombra', fazer: assar(true) },
];

/** Cena montada como um GLB: malha com cor e sem textura, subgrupo girado, caixa com seis materiais, placa de dois lados vista por trás e textura recortada. Qual a maior diferença, de 0 a 1, entre a luz dinâmica e a assada? */
async function testarGLB({ THREE, renderer, addon }) {
  const { unwrapUVs } = await addon('utils/unwrapUVs.js'), n = 64;
  const cena = new THREE.Scene(), casa = new THREE.Group(), sala = new THREE.Group(), cam = new THREE.PerspectiveCamera(50, 1, 0.1, 50), tinta = (color) => new THREE.MeshLambertMaterial({ color });
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), tinta(0xaa2222)), dado = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), [0x3366cc, 0xcccc33, 0x33cc66, 0xffffff, 0xcc66cc, 0xff8833].map(tinta));
  chao.rotation.x = -Math.PI / 2; dado.position.y = 0.7; sala.rotation.y = 0.6; sala.position.x = 0.4; sala.add(chao, dado); casa.add(sala);
  const furos = new Uint8Array(8 * 8 * 4).map((_, i) => (i % 4 < 3 ? 255 : (i >> 3) % 2 ? 0 : 255)), folha = new THREE.DataTexture(furos, 8, 8); folha.needsUpdate = true; // metade das colunas é transparente
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })), grade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshLambertMaterial({ map: folha, alphaTest: 0.5 }));
  placa.position.set(-1.6, 1.4, 2.5); placa.rotation.y = Math.PI; grade.position.set(0.8, 1.2, 2.5); casa.add(placa, grade); // no plano da lâmpada: só a luz ambiente chega nelas, igual nos dois lados
  const luz = new THREE.PointLight(0xffffff, 30), amb = new THREE.AmbientLight(0xffffff, 0.4); luz.position.set(2.5, 4, 2.5); cena.add(casa, luz, amb);
  cam.position.set(3, 4, 5); cam.lookAt(0, 0.3, 0);
  const alvo = new THREE.WebGLRenderTarget(n, n), foto = () => { const px = new Uint8Array(n * n * 4); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, n, n, px); renderer.setRenderTarget(null); return px; };
  const viva = foto(); assarCenario(THREE, unwrapUVs, cena, casa, [luz], amb); const assada = foto(); alvo.dispose();
  return viva.reduce((s, x, i) => s + Math.abs(x - assada[i]), 0) / (n * n * 3) / 255;
}

/** Os dois avisos de quem não pode seguir calado: cenário grande demais para o atlas e versão do three com outro shader. */
async function recusas({ THREE, addon }) {
  const { unwrapUVs } = await addon('utils/unwrapUVs.js'), campo = new THREE.Group(); campo.add(new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial()));
  const motivo = (f) => { try { f(); return 'nenhum'; } catch (e) { return e.message; } };
  return [motivo(() => assarCenario(THREE, unwrapUVs, new THREE.Scene(), campo, [], new THREE.AmbientLight())), motivo(() => soReflexo({ ShaderChunk: { lights_fragment_maps: '' } }, new THREE.MeshStandardMaterial()))];
}

export async function measure(ctx, { cenario, atlas }) {
  const { THREE, renderer, scene, util } = ctx;
  let luzes = 0; scene.traverse((o) => { luzes += o.isLight ? 1 : 0; });
  if (!atlas) return { luzes };
  // Painel branco com lightmap de irradiância 1 e um environment: quanto a luz difusa sobe com cada material?
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 10), alvo = new THREE.WebGLRenderTarget(8, 8, { type: THREE.FloatType }), px = new Float32Array(8 * 8 * 4); cam.position.z = 2;
  const cinza = new THREE.DataTexture(new Float32Array([0.5, 0.5, 0.5, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); cinza.needsUpdate = true;
  const plano = new THREE.PlaneGeometry(4, 4); plano.setAttribute('uv1', plano.attributes.uv); cinza.channel = 1;
  const brilho = (preparar, ambiente, ...acesas) => { const m = new THREE.MeshStandardMaterial({ lightMap: cinza, lightMapIntensity: 2, roughness: 0.6 }); preparar(m); cena.environment = ambiente; cena.add(new THREE.Mesh(plano, m), ...acesas); renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.readRenderTargetPixels(alvo, 0, 0, 8, 8, px); renderer.setRenderTarget(null); cena.clear(); return px[4 * 36]; };
  const ceu = util.ceuHDR({ sol: 0 }), so = brilho(() => {}, null), dobro = brilho(() => {}, ceu), certo = brilho((m) => soReflexo(THREE, m), ceu), somada = brilho(() => {}, null, new THREE.AmbientLight(0xffffff, 1));
  // Um material que já tem outra técnica, que dobra a cor final: ela precisa continuar valendo.
  const outra = brilho((m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= 2.;'); }; soReflexo(THREE, m); }, ceu);
  return { outraTecnica: outra / certo, luzes, ilhas: atlas.charts.length, texels: atlas.texelsPerUnit, malhasComUV1: cenario.children.filter((m) => m.geometry.attributes.uv1).length, malhas: cenario.children.length, difusaExtra: dobro / so - 1, reflexoExtra: certo / so - 1, luzSomada: somada / so - 1, difGLB: await testarGLB(ctx), recusas: await recusas(ctx) };
}

export function check({ antes, depois, dif, etapas }) {
  const pct = (x) => `${(x * 100).toFixed(2)}%`, semSombra = etapas[0]?.dif.media;
  return [
    { nome: 'nenhuma luz dinâmica', ok: antes.luzes === 25 && depois.luzes === 0, detalhe: `${antes.luzes} → ${depois.luzes} luzes` },
    { nome: 'lido pela segunda UV, o lightmap repete a luz dinâmica', ok: semSombra < 0.001 && depois.malhasComUV1 === depois.malhas, detalhe: `diferença média ${pct(semSombra)}, ${depois.ilhas} ilhas a ${depois.texels} texels por metro` },
    { nome: 'a sombra das caixas entrou no lightmap', ok: dif.fracMudou > 0.05 && depois.luzMedia < antes.luzMedia, detalhe: `${pct(dif.fracMudou)} dos pixels mudaram` },
    { nome: 'o environment só acrescenta reflexo ao lightmap', ok: depois.reflexoExtra > 0.01 && depois.reflexoExtra < 0.2 && depois.difusaExtra > 0.5, detalhe: `luz a mais: ${pct(depois.difusaExtra)} no material comum, ${pct(depois.reflexoExtra)} com soReflexo` },
    { nome: 'soReflexo não perde outra técnica do mesmo material', ok: Math.abs(depois.outraTecnica - 2) < 0.02, detalhe: `a que dobra a cor multiplica por ${depois.outraTecnica?.toFixed(2)}` },
    { nome: 'luz acesa soma ao lightmap em material que calcula luz', ok: Math.abs(depois.luzSomada - 1) < 0.05, detalhe: `lightmap de irradiância 1 mais luz ambiente 1: ${pct(depois.luzSomada)} a mais` },
    { nome: 'subgrupo, seis materiais, placa vista por trás e textura recortada saem iguais do bake', ok: depois.difGLB < 0.001, detalhe: `diferença média ${pct(depois.difGLB)}` },
    { nome: 'avisa quando não cabe no atlas e quando o three mudou', ok: /não cabe a 6/.test(depois.recusas?.[0]) && /mudou/.test(depois.recusas?.[1]), detalhe: depois.recusas?.join('; ') },
  ];
}
