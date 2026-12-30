// O carro do jogador ganha chanfro, silhueta e recorte de peças. Os outros carros continuam simples.
export const meta = { titulo: 'High-poly hero', legendaAntes: 'caixas de 12 triângulos', legendaDepois: 'chanfro e silhueta no destaque' };
const AZUL = 0x1f55d0, VIDRO = 0x0c1016;

// trecho: pecas
/** Lataria: o perfil lateral é a silhueta que o jogador reconhece, então recebe curvas de verdade. O resto é extrusão com chanfro. */
function lataria(THREE) {
  const s = new THREE.Shape();
  s.moveTo(-2, 0.42); s.bezierCurveTo(-2.12, 0.72, -2, 0.86, -1.6, 0.9); s.lineTo(-0.7, 0.98); // frente e capô
  s.lineTo(1.7, 0.98); s.bezierCurveTo(2.02, 0.96, 2.06, 0.8, 2, 0.42);                        // traseira
  for (const z of [1.25, -1.25]) { s.lineTo(z + 0.46, 0.42); s.absarc(z, 0.4, 0.46, 0, Math.PI, false); } // caixas de roda
  s.lineTo(-2, 0.42);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 4, curveSegments: 20 });
  return g.translate(0, 0, -0.81).rotateY(-Math.PI / 2); // centro na origem, frente em -z
}

/** Junta as peças que usam o mesmo material em uma geometria só: cada malha solta é uma chamada de desenho. */
function juntarPorMaterial(mergeGeometries, pecas) {
  const grupos = new Map();
  for (const [geo, material] of pecas) {
    if (!grupos.has(material)) grupos.set(material, []);
    grupos.get(material).push(geo.index ? geo.toNonIndexed() : geo); // mergeGeometries não mistura com e sem índice
  }
  return [...grupos].map(([material, geos]) => [mergeGeometries(geos), material]);
}
// fim: pecas

export async function carroHeroi({ THREE, addon }, cor) {
  const { RoundedBoxGeometry } = await addon('geometries/RoundedBoxGeometry.js');
  const { mergeGeometries } = await addon('utils/BufferGeometryUtils.js');
  const M = (c, r, m = 0, e = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...e });
  const tinta = M(cor, 0.45, 0.4, { clearcoat: 1, clearcoatRoughness: 0.05 }), vidro = M(VIDRO, 0.08), borracha = M(0x101010, 0.95);
  const metal = M(0xb9bec4, 0.25, 1), preto = M(0x15171a, 0.6), luz = M(0x550000, 0.3, 0, { emissive: 0xff1a10, emissiveIntensity: 1.6 }), placa = M(0xf2f2ee, 0.6);
  const suave = (w, h, d, n, r) => new RoundedBoxGeometry(w, h, d, n, r); // largura, altura, fundo, segmentos, raio

  const c = new THREE.Shape(); c.moveTo(-0.85, 0.98); c.lineTo(-0.3, 1.42); c.lineTo(0.75, 1.42); c.lineTo(1.25, 0.98); c.lineTo(-0.85, 0.98);
  const cabine = new THREE.ExtrudeGeometry(c, { depth: 1.26, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.048, bevelSegments: 4 }).translate(0, 0, -0.63).rotateY(-Math.PI / 2);
  const corpo = [
    [lataria(THREE), tinta], [cabine, vidro], [suave(1.36, 0.07, 1.16, 4, 0.03).translate(0, 1.47, 0.22), tinta],
    [suave(1.7, 0.2, 0.14, 4, 0.05).translate(0, 0.45, 2.02), preto], [suave(1.5, 0.05, 0.3, 3, 0.02).translate(0, 1.18, 1.82), preto], // para-choque e aerofólio
    [suave(0.42, 0.13, 0.03, 2, 0.01).translate(0, 0.64, 2.1), placa],
  ];
  for (const x of [-0.58, 0.58]) corpo.push(
    [suave(0.46, 0.13, 0.06, 3, 0.025).translate(x, 0.79, 2.06), luz],
    [new THREE.CylinderGeometry(0.055, 0.055, 0.16, 20).rotateX(Math.PI / 2).translate(x * 0.8, 0.4, 2.08), metal], // escapamento
    [suave(0.2, 0.13, 0.12, 3, 0.04).translate(x * 1.72, 1.08, -0.45), tinta],                                      // retrovisor
    [new THREE.BoxGeometry(0.04, 0.2, 0.12).translate(x * 0.95, 1.07, 1.82), preto]);
  // Uma roda, com o eixo em x e a face para +x. A borda arredondada do toro lê melhor que um cilindro.
  const roda = [[new THREE.TorusGeometry(0.28, 0.115, 14, 40).rotateY(Math.PI / 2), borracha], [new THREE.CylinderGeometry(0.22, 0.22, 0.1, 32).rotateZ(Math.PI / 2), preto]];
  for (let k = 0; k < 5; k++) roda.push([new THREE.BoxGeometry(0.03, 0.4, 0.05).rotateX((k * Math.PI) / 5).translate(0.055, 0, 0), metal]);

  const g = new THREE.Group();
  for (const [geo, material] of juntarPorMaterial(mergeGeometries, corpo)) g.add(new THREE.Mesh(geo, material));
  // As rodas ficam fora da lataria porque giram. Instanciadas, as quatro custam uma chamada por material.
  const o = new THREE.Object3D(), lugares = [[-0.8, -1.25], [0.8, -1.25], [-0.8, 1.25], [0.8, 1.25]];
  for (const [geo, material] of juntarPorMaterial(mergeGeometries, roda)) {
    const quatro = new THREE.InstancedMesh(geo, material, 4);
    lugares.forEach(([x, z], i) => { o.position.set(x, 0.4, z); o.rotation.y = x < 0 ? Math.PI : 0; o.updateMatrix(); quatro.setMatrixAt(i, o.matrix); });
    g.add(quatro);
  }
  return g;
}

export function setup({ THREE, scene, camera, renderer, rng, util }) {
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.2;
  scene.background = scene.environment = util.ceuHDR({ direcao: [-0.6, 0.3, 0.7], sol: 40, topo: [0.3, 0.45, 0.8], horizonte: [1.2, 0.9, 0.7] });
  const sol = new THREE.DirectionalLight(0xffe0b8, 3); sol.position.set(-6, 5, 7); sol.castShadow = true; scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x5b5d61, roughness: 0.95 })); chao.rotation.x = -Math.PI / 2; scene.add(chao, util.floresta(60, rng, { largura: 7 }));
  const heroi = util.carro(AZUL); scene.add(heroi);
  for (const [x, z, c] of [[-2.4, -9, 0xb8461a], [2.6, -15, 0xd8b020]]) { const o = util.carro(c); o.position.set(x, 0, z); scene.add(o); }
  camera.position.set(2.2, 1.75, 5.2); camera.lookAt(0, 0.75, 0);
  return { heroi };
}

export async function apply(ctx, estado) {
  ctx.scene.remove(estado.heroi);
  estado.heroi = await carroHeroi(ctx, AZUL);
  ctx.scene.add(estado.heroi);
}

/** Desenha só o carro, de lado e em preto, e devolve a parte do contorno de cima que é curva ou inclinada (0 a 1). */
function contornoCurvo({ THREE, renderer }, carro) {
  const w = 480, h = 180, alvo = new THREE.WebGLRenderTarget(w, h), cena = new THREE.Scene(), px = new Uint8Array(w * h * 4), topo = [];
  const cam = new THREE.OrthographicCamera(-2.4, 2.4, 1.7, -0.1, 0.1, 20); cam.position.set(8, 0, 0); cam.lookAt(0, 0, 0);
  cena.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff }); cena.add(carro.clone());
  renderer.setRenderTarget(alvo); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(cena, cam);
  renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); renderer.setRenderTarget(null); alvo.dispose();
  for (let x = 0; x < w; x++) { let y = h - 1; while (y >= 0 && px[(y * w + x) * 4] < 128) y--; if (y >= 0) topo.push(y); }
  // Em uma janela de 8 cm, o trecho reto não muda de altura e o degrau da caixa muda de uma vez. Só a curva ou a rampa muda aos poucos.
  let curvo = 0;
  for (let i = 4; i < topo.length - 4; i++) {
    let salto = 0;
    for (let k = i - 4; k < i + 4; k++) salto = Math.max(salto, Math.abs(topo[k + 1] - topo[k]));
    if (topo[i + 4] !== topo[i - 4] && salto < 8) curvo++;
  }
  return curvo / (topo.length - 8);
}

/** Metros de quina viva (mais de 60 graus entre duas faces) na pintura e no vidro, só onde a peça aparece. */
function quinaViva(THREE, carro) {
  const acimaDe = { [AZUL]: 0.5, [VIDRO]: 1.06 }; // abaixo disso ficam a soleira e a base da cabine, que a lataria esconde
  let metros = 0;
  carro.updateMatrixWorld(true);
  carro.traverse((m) => {
    const piso = m.isMesh && acimaDe[m.material.color.getHex()];
    if (!piso) return;
    const p = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry).attributes.position, arestas = new Map(), soldados = [];
    // Solda pontos a menos de 5 mm: as facetas de um chanfro que ninguém vê somem, e as faces grandes voltam a se encontrar em quina.
    const soldar = (q) => { const i = soldados.findIndex((s) => s.distanceToSquared(q) < 0.005 ** 2); return i < 0 ? soldados.push(q) - 1 : i; };
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld));
      const n = new THREE.Triangle(...v).getNormal(new THREE.Vector3()), nome = v.map(soldar);
      if (new Set(nome).size < 3) continue;
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3], chave = [nome[k], nome[(k + 1) % 3]].sort().join('|'), outra = arestas.get(chave);
        if (outra && outra.angleTo(n) > Math.PI / 3 && (a.y + b.y) / 2 > piso) metros += a.distanceTo(b);
        arestas.set(chave, n);
      }
    }
  });
  return metros;
}

export function measure(ctx, { heroi }) {
  let pecas = 0; heroi.traverse((o) => { if (o.isMesh) pecas++; });
  return { chamadasDoCarro: pecas, contornoCurvo: contornoCurvo(ctx, heroi), quinaViva: quinaViva(ctx.THREE, heroi) };
}

export function check({ antes, depois, dif }) {
  const extra = depois.triangulos - antes.triangulos, pct = (x) => `${(x * 100).toFixed(0)}%`;
  return [
    { nome: 'o carro de destaque mudou', ok: dif.fracMudou > 0.08, detalhe: `${pct(dif.fracMudou)} dos pixels` },
    { nome: 'dentro do orçamento de 30 mil triângulos', ok: extra > 2000 && extra < 30000, detalhe: `+${extra} triângulos em um único carro` },
    { nome: 'o carro detalhado não gasta mais chamadas que o de caixas', ok: depois.chamadas <= antes.chamadas, detalhe: `carro: ${antes.chamadasDoCarro} → ${depois.chamadasDoCarro}; cena: ${antes.chamadas} → ${depois.chamadas}` },
    { nome: 'a silhueta deixou de ser quadrada', ok: depois.contornoCurvo > 0.3 && antes.contornoCurvo < 0.05, detalhe: `${pct(antes.contornoCurvo)} → ${pct(depois.contornoCurvo)} do contorno em curva ou rampa` },
    { nome: 'as quinas visíveis da lataria e da cabine têm chanfro', ok: depois.quinaViva < 0.5 && antes.quinaViva > 10, detalhe: `${antes.quinaViva.toFixed(1)} → ${depois.quinaViva.toFixed(1)} m de quina viva` },
  ];
}
