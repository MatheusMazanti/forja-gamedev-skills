// Carroceria simplificada: a base continua fosca e metálica; o verniz é uma segunda camada, lisa, por cima.
export const meta = { titulo: 'Clear coat', legendaAntes: 'tinta sem verniz', legendaDepois: 'clearcoat 1.0' };

export async function setup({ THREE, scene, camera, renderer, util, addon }) {
  // Estúdio com painéis de luz: verniz só aparece se houver algo nítido para refletir.
  const { RoomEnvironment } = await addon('environments/RoomEnvironment.js');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.01).texture;
  scene.background = new THREE.Color(0x30343a);
  const flocos = util.normalDe(256, (u, v) => util.ruido(u, v, 128, 5), 0.6); flocos.repeat.set(6, 6);
  // trecho: tinta
  const tinta = new THREE.MeshPhysicalMaterial({ // MeshStandardMaterial não tem clearcoat
    color: 0x0b3fc4, metalness: 0.55, roughness: 0.5,
    normalMap: flocos, // só na base; o verniz teria o clearcoatNormalMap dele
  });
  // fim: tinta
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
  return { tinta, corpo };
}

export function apply(ctx, { tinta }) {
  // trecho: verniz
  tinta.clearcoat = 1;
  tinta.clearcoatRoughness = 0.05;
  // fim: verniz
}

export const ROUGHNESS_DO_VERNIZ = [0.05, 0.1, 0.2]; // os valores da tabela da skill

// Mede só os pixels da lataria: o ponto mais branco, a borda mais dura do brilho e o azul da tinta por baixo.
export function measure({ THREE, renderer, scene, camera, width, height, render }, { tinta, corpo }) {
  const gl = renderer.getContext(), ler = () => { const p = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  const silhueta = new THREE.Scene(), pintar = (c) => new THREE.MeshBasicMaterial({ color: c });
  scene.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, pintar(o === corpo ? 0xffffff : 0)); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); silhueta.add(m); });
  renderer.render(silhueta, camera);
  const mascara = ler(), lataria = [];
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) { const i = y * width + x; if ([i, i - 1, i + 1, i - width, i + width].every((k) => mascara[k * 4] === 255)) lataria.push(i * 4); }
  const brilho = () => {
    render();
    const px = ler(), azul = [];
    let branco = 0, borda = 0;
    for (const i of lataria) {
      branco = Math.max(branco, Math.min(px[i], px[i + 1], px[i + 2]));
      borda = Math.max(borda, Math.abs(px[i + 4] - px[i]), Math.abs(px[i + width * 4] - px[i]));
      azul.push(px[i + 2]);
    }
    return { branco, borda, azul: azul.sort((a, b) => a - b)[azul.length >> 1] };
  };
  const m = brilho();
  // Duas condições em que o verniz não ajuda: ambiente sem contraste e base já lisa. Na captura sem verniz, também o ambiente 60% mais forte.
  const { environment } = scene, liso = new THREE.Scene(), gerador = new THREE.PMREMGenerator(renderer);
  liso.background = new THREE.Color(0.6, 0.6, 0.6);
  const ceuLiso = gerador.fromScene(liso);
  scene.environment = ceuLiso.texture; m.noCeuLiso = brilho(); scene.environment = environment;
  tinta.roughness = 0.1; m.baseLisa = brilho(); tinta.roughness = 0.5;
  ceuLiso.dispose(); gerador.dispose();
  if (!tinta.clearcoat) { scene.environmentIntensity = 1.6; m.ambienteForte = brilho(); scene.environmentIntensity = 1; render(); return m; }
  // Mesma cena com cada roughness de verniz: quantos pixels da lataria mudam de um valor para o outro.
  const original = tinta.clearcoatRoughness, foto = (r) => { tinta.clearcoatRoughness = r; render(); return ler(); };
  const mudou = (a, b) => lataria.filter((i) => [0, 1, 2].some((k) => Math.abs(a[i + k] - b[i + k]) > 1)).length / lataria.length;
  const fotos = ROUGHNESS_DO_VERNIZ.map(foto);
  m.passosDaTabela = fotos.slice(1).map((f, k) => mudou(fotos[k], f));
  m.abaixoDoMinimo = mudou(foto(0), foto(0.045));
  tinta.clearcoatRoughness = original;
  // A pintura com e sem flocos. Depois, o mesmo só com o verniz: base preta e sem brilho próprio.
  const { normalMap, clearcoatNormalMap, metalness, specularIntensity } = tinta, cor = tinta.color.clone();
  const semFlocos = (medir) => { Object.assign(tinta, { normalMap: null, clearcoatNormalMap: null, needsUpdate: true }); const r = medir(); Object.assign(tinta, { normalMap, clearcoatNormalMap, needsUpdate: true }); return r; };
  const ver = () => foto(original);
  m.flocosNaTinta = mudou(ver(), semFlocos(ver));
  tinta.color.set(0); Object.assign(tinta, { metalness: 0, specularIntensity: 0 }); m.flocosNoVerniz = mudou(ver(), semFlocos(ver)); m.soVerniz = brilho().branco;
  tinta.color.copy(cor); Object.assign(tinta, { metalness, specularIntensity }); render();
  return m;
}

export function check({ antes, depois, dif }) {
  const pct = (x) => `${(x * 100).toFixed(1)}%`, { passosDaTabela = [0], abaixoDoMinimo = 1 } = depois;
  return [
    { nome: 'reflexo nítido apareceu sobre a tinta', ok: dif.fracMudou > 0.1 && depois.luzMax > antes.luzMax, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels mudaram` },
    { nome: 'há um brilho estreito e branco sobre um largo e azul', ok: depois.branco > 230 && depois.borda > 2 * antes.borda && Math.abs(depois.azul / antes.azul - 1) < 0.08,
      detalhe: `ponto mais branco ${antes.branco} → ${depois.branco}, borda mais dura ${antes.borda} → ${depois.borda}, azul da tinta ${antes.azul} → ${depois.azul}` },
    { nome: 'clarear o ambiente não imita o verniz', ok: antes.ambienteForte.branco < 180, detalhe: `ponto mais branco com o ambiente 60% mais forte: ${antes.ambienteForte.branco}` },
    { nome: 'num céu liso o verniz perde as linhas nítidas', ok: depois.noCeuLiso.borda < 0.4 * depois.borda, detalhe: `borda mais dura ${depois.borda} no estúdio, ${depois.noCeuLiso.borda} no céu liso` },
    { nome: 'sobre base já lisa o verniz quase não acrescenta', ok: depois.baseLisa.borda < 1.1 * antes.baseLisa.borda, detalhe: `borda mais dura ${antes.baseLisa.borda} → ${depois.baseLisa.borda}` },
    { nome: 'cada roughness de verniz da tabela muda a imagem', ok: passosDaTabela.every((x) => x > 0.01) && abaixoDoMinimo === 0,
      detalhe: `${ROUGHNESS_DO_VERNIZ.join(' → ')} muda ${passosDaTabela.map(pct).join(' e ')} da lataria; de 0 a 0.045, ${pct(abaixoDoMinimo)}` },
    { nome: 'os flocos mexem na tinta e não no verniz', ok: depois.flocosNaTinta > 0.05 && depois.flocosNoVerniz < 0.01 && depois.soVerniz > 100, detalhe: `mudam ${pct(depois.flocosNaTinta)} da lataria; só com o verniz, ${pct(depois.flocosNoVerniz)}` },
    { nome: 'nenhuma textura ou malha nova', ok: antes.texturas === depois.texturas && antes.triangulos === depois.triangulos },
  ];
}
