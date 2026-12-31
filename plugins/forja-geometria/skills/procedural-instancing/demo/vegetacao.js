// Árvore, arbusto e capim feitos por código, para references/vegetacao.md. O teste está no fim.
// trecho: textura
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 256 × 256, desenhada na hora: um punhado de folhas com recorte e, no alto, uma faixa branca para tronco e capim. */
export function texturaDeFolhas(rng) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 24); // e um vão embaixo dela: colada, a faixa vazaria para as folhas vistas de longe
  for (let i = 0; i < 46; i++) {
    const a = rng() * 6.28, r = 78 * Math.sqrt(rng()), tom = 150 + 105 * rng();
    g.save(); g.translate(128 + Math.cos(a) * r, 153 + Math.sin(a) * r); g.rotate(a + rng() - 0.5);
    g.fillStyle = `rgb(${tom}, ${tom}, ${tom * 0.8})`; g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(0, -17, 22, 0); g.quadraticCurveTo(0, 17, -20, 0); g.fill(); g.restore();
  }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(190, 190, 150, .016)'; g.fillRect(0, 0, 256, 256); // cor no vazio, quase sem alfa: preto ali contornaria cada folha de escuro
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// fim: textura

// trecho: material
/** Um material para tudo. sopro: direção do vento em x e z, com o tamanho dizendo a força, de 0 a 1. */
export function materialDePlanta(textura) {
  const material = new THREE.MeshStandardMaterial({ map: textura, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.4 }); // recorte, e não transparência: não precisa ordenar
  const u = material.userData = { tempo: { value: 0 }, sopro: { value: new THREE.Vector2(0.6, 0.2) } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tempo: u.tempo, sopro: u.sopro });
    sh.vertexShader = `attribute float vento; uniform float tempo; uniform vec2 sopro;\n${sh.vertexShader}`.replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 copia = instanceMatrix;
      #else
        mat4 copia = mat4(1.);
      #endif
      float onda = tempo * 1.8 - dot(copia[3].xz, sopro) * .5;                                        // a rajada corre pelo campo
      float forca = .55 + .45 * sin(onda) + .2 * sin(tempo * 6. + dot(position, vec3(5., 3., 7.)));   // e a folha treme
      vec3 anda = vec3(sopro.x, 0., sopro.y) * vento * forca;                                         // vento: quantos metros este vértice cede
      transformed += anda * mat3(copia) / dot(copia[0].xyz, copia[0].xyz);                            // desfaz o giro da cópia: sem isto, cada planta cede para um lado`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = nonPerturbedNormal = normalize(vNormal); // com DoubleSide, o three.js vira a normal no verso, e metade das folhas sairia preta`);
  };
  return material;
}
// fim: material

// trecho: plantas
/** Acaba uma peça: cor por vértice, lugar na textura e quanto ela cede ao vento em cada altura. */
function acabar(g, cor, cede, folha) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, cores = new Float32Array(n * 3), vento = new Float32Array(n), { uv, position } = g.attributes;
  for (let i = 0; i < n; i++) {
    cor.toArray(cores, i * 3); vento[i] = cede(position.getY(i));
    if (folha) uv.setY(i, uv.getY(i) * 0.8); else uv.setXY(i, 0.5, 0.97); // as folhas ocupam 80% da altura; 0,97 cai na faixa branca
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3)); g.setAttribute('vento', new THREE.BufferAttribute(vento, 1));
  return g;
}

/** Cilindro sem tampa de um ponto a outro. */
function galho(de, ate, raioDe, raioAte, lados, cor, cede) {
  const a = new THREE.Vector3(...de), d = new THREE.Vector3(...ate).sub(a), g = new THREE.CylinderGeometry(raioAte, raioDe, d.length(), lados, 1, true).translate(0, d.length() / 2, 0);
  return acabar(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...de), cor, cede);
}

/** Cartas de folha espalhadas em um elipsoide. A normal aponta para fora dele: a luz lê um volume, e não papéis soltos. */
function moita(rng, cartas, [x, y, z], [rx, ry, rz], tamanho, cor, cede) {
  return Array.from({ length: cartas }, () => {
    const v = new THREE.Vector3(rng() - 0.5, rng() - 0.45, rng() - 0.5).normalize(), fundo = 0.45 + 0.55 * rng(), t = tamanho * (0.8 + 0.4 * rng()), torto = () => (rng() - 0.5) * 1.4;
    const g = new THREE.PlaneGeometry(t, t).rotateZ(rng() * 6.28).lookAt(new THREE.Vector3(v.x + torto(), v.y + torto(), v.z + torto())).translate(x + v.x * rx * fundo, y + v.y * ry * fundo, z + v.z * rz * fundo);
    const carta = acabar(g, cor.clone().multiplyScalar((0.35 + 0.65 * fundo) * (0.8 + 0.3 * v.y)), cede, true), { normal } = carta.attributes; // folha de dentro e de baixo, mais escura
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, v.x, v.y * 0.8 + 0.4, v.z);
    return carta;
  });
}

const MADEIRA = new THREE.Color(0x4b3a2c), VERDE = new THREE.Color(0x6f9a3a);

/** Árvore de uns 5 m. longe: a versão com poucas cartas grandes, para depois dos 40 m. */
export function arvore(rng, longe = false) {
  const cede = (y) => 0.18 * (y / 5) ** 2, peças = [galho([0, 0, 0], [0.1, 2.4, 0], 0.17, 0.1, longe ? 3 : 6, MADEIRA, cede)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.257 + rng() * 0.5, r = i < 5 ? 1 + rng() * 0.35 : 0, onde = [Math.cos(a) * r, i < 5 ? 3 + rng() * 0.7 : 4.2, Math.sin(a) * r];
    if (!longe) peças.push(galho([0.09, 1.9 + rng() * 0.4, 0], onde, 0.06, 0.02, 3, MADEIRA, cede));
    peças.push(...moita(rng, longe ? 4 : 13, onde, [1, 0.75, 1], longe ? 1.7 : 1, VERDE, cede));
  }
  return mergeGeometries(peças);
}

/** Arbusto de uns 90 cm. */
export const arbusto = (rng) => mergeGeometries(moita(rng, 18, [0, 0.42, 0], [0.62, 0.45, 0.62], 0.6, VERDE, (y) => 0.05 * y * y));

/** Tufo de capim de uns 50 cm: um triângulo por folha, sem textura. */
export function capim(rng) {
  const folhas = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4, alto = 0.3 + 0.25 * rng(), r = 0.1 * rng(), abre = 0.1 + 0.16 * rng(), c = Math.cos(a), s = Math.sin(a), l = 0.022;
    const g = new THREE.BufferGeometry(); // a base larga fica de lado para a direção em que a folha tomba
    g.setAttribute('position', new THREE.Float32BufferAttribute([c * r - s * l, 0, s * r + c * l, c * r + s * l, 0, s * r - c * l, c * (r + abre), alto, s * (r + abre)], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); // normal para cima: recebe a mesma luz do chão, e o tufo não parece espetado nele
    g.setAttribute('uv', new THREE.Float32BufferAttribute(6, 2));
    const { color } = acabar(g, new THREE.Color(0xa3b855), (y) => 0.35 * y).attributes;
    for (let k = 0; k < 6; k++) color.array[k] *= 0.4; // escura no pé, clara na ponta: é o que separa o capim do chão
    return g;
  });
  return mergeGeometries(folhas);
}
// fim: plantas

/** Um morro com tudo isso plantado. conserto: false tira a linha da normal, para comparar. */
function cena({ criarRng }, criarLote, conserto) {
  const rng = criarRng(14), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 640 / 360, 0.1, 300);
  scene.background = new THREE.Color(0xa9c6dd); scene.fog = new THREE.Fog(0xa9c6dd, 30, 130);
  const sol = new THREE.DirectionalLight(0xffe6c0, 3.4); sol.position.set(9, 12, 10); sol.castShadow = true; scene.add(sol, new THREE.HemisphereLight(0xdbe9ff, 0x5c5a3c, 1.6));
  Object.assign(sol.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 70 }); sol.shadow.mapSize.set(2048, 2048); sol.shadow.normalBias = 0.06;
  const morro = (x, z) => 1.6 * Math.sin(x * 0.09 + 1) * Math.cos(z * 0.07) + 0.4 * Math.sin(x * 0.31 + z * 0.23);
  const g = new THREE.PlaneGeometry(160, 160, 80, 80).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, morro(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const chao = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5f7034, roughness: 1 })); chao.receiveShadow = true; scene.add(chao);
  // trecho: plantar
  const material = materialDePlanta(texturaDeFolhas(rng)), varia = (de, ate) => de + (ate - de) * rng(); // rng: sorteio de 0 a 1 com semente
  const lotes = {
    arvore: criarLote(THREE, arvore(rng), material), longe: criarLote(THREE, arvore(rng, true), material),
    arbusto: criarLote(THREE, arbusto(rng), material), capim: criarLote(THREE, capim(rng), material),
  };
  const plantar = (nome, x, z) => { // 3 cm enterrada, para não flutuar no barranco; morro(x, z) é a altura do seu terreno
    const t = varia(0.8, 1.4); lotes[nome].por(x, morro(x, z) - 0.03, z, t, t, t, varia(0, 6.28), new THREE.Color().setHSL(varia(0.14, 0.27), 0.35, varia(0.6, 0.85)));
  };
  // fim: plantar
  if (!conserto) { const f = material.onBeforeCompile; material.onBeforeCompile = (sh) => { f(sh); sh.fragmentShader = sh.fragmentShader.replace(/\n[^\n]*normal = nonPerturbedNormal[^\n]*/, ''); }; material.customProgramCacheKey = () => 'sem conserto'; }
  const lugar = (largo, fundo) => { const x = varia(-largo, largo), z = 6 - fundo * rng(); return [x, z, Math.hypot(x, z - 9)]; };
  for (let i = 0; i < 90; i++) { const [x, z, longe] = lugar(45, 72); if (longe > 11 && (Math.abs(x) > 3.5 || z < -20)) plantar(longe < 38 ? 'arvore' : 'longe', x, z); }
  for (let i = 0; i < 70; i++) { const [x, z, longe] = lugar(22, 34); if (longe > 7) plantar('arbusto', x, z); }
  for (let i = 0; i < 6000; i++) { const [x, z] = lugar(17, 34); plantar('capim', x, z); }
  // trecho: plantar
  // Chame plantar() para cada lugar e, no fim, ponha os lotes na cena:
  const malhas = {};
  for (const [nome, lote] of Object.entries(lotes)) {
    malhas[nome] = lote.construir(); malhas[nome].receiveShadow = true; malhas[nome].castShadow = nome === 'arvore' || nome === 'arbusto';
    scene.add(malhas[nome]);
  }
  // a cada quadro: material.userData.tempo.value += dt;
  // fim: plantar
  camera.position.set(0, morro(0, 9) + 1.7, 9); camera.lookAt(0, 2.2, -8);
  return { scene, camera, malhas };
}

/** Duas árvores iguais, uma girada meia volta e com metade do tamanho, com o vento para a direita. Quantos centímetros a copa e o pé de cada uma andam, e quanto da copa sobra depois do recorte. */
function balanco({ renderer, criarRng }, criarLote) {
  const scene = new THREE.Scene(), w = 480, h = 240, alvo = new THREE.WebGLRenderTarget(w, h), px = new Uint8Array(w * h * 4), camera = new THREE.OrthographicCamera(-6, 6, 6, 0, 0, 20), material = materialDePlanta(texturaDeFolhas(criarRng(3))), { sopro, tempo } = material.userData;
  const lote = criarLote(THREE, arvore(criarRng(3)), material); lote.por(-3, 0, 0); lote.por(3, 0, 0, 0.5, 0.5, 0.5, Math.PI); scene.add(lote.construir()); scene.background = new THREE.Color(1, 0, 1); camera.position.z = 10;
  const meio = (x0, y0, y1) => { let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x0 + w / 2; x++) { const i = (y * w + x) * 4; if (px[i] < 200 || px[i + 1] > 40) { s += x; n++; } } return (s / n) * 1200 / w; };
  const medir = (forca, t) => { sopro.value.set(forca, 0); tempo.value = t; renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); return [[0, 1], [w / 2, 0.5]].map(([x, t]) => [meio(x, 130 * t, 230 * t), meio(x, 2, 12 * t)]); };
  const parado = medir(0, 0), a = medir(1, 0.9), cheia = medir(1, 0.04), vazia = medir(1, 1.79);
  const cheios = () => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 200 || px[i + 1] > 40) n++; return n; };
  medir(0, 0); const comRecorte = cheios(), { alphaTest } = material; Object.assign(material, { alphaTest: 0, needsUpdate: true }); medir(0, 0); const recorte = comRecorte / cheios(); Object.assign(material, { alphaTest, needsUpdate: true });
  scene.clear(); const avulsa = new THREE.Mesh(arvore(criarRng(3)), material); avulsa.position.x = -3; scene.add(avulsa); const fora = medir(1, 0.9)[0]; alvo.dispose(); // a mesma árvore em um Mesh comum
  return { recorte, avulsa: fora[0] - parado[0][0], copa: a.map((k, i) => k[0] - parado[i][0]), pe: a.map((k, i) => k[1] - parado[i][1]), rajada: [vazia, cheia].map((k) => k[0][0] - parado[0][0]) };
}

export function medir(ctx, criarLote) {
  const { renderer, width: w, height: h } = ctx, painel = document.createElement('canvas'), g = painel.getContext('2d', { willReadFrequently: true }), antes = [renderer.shadowMap.enabled, renderer.toneMappingExposure], r = { triangulos: {} };
  painel.width = w * 2 + 4; painel.height = h; g.fillStyle = '#fff'; g.fillRect(0, 0, painel.width, h); g.font = '600 18px sans-serif'; renderer.shadowMap.enabled = true; renderer.toneMappingExposure = 1.1;
  for (const [nome, x, texto] of [['virada', 0, 'como o three.js faz com DoubleSide'], ['certa', w + 4, 'normal consertada']]) {
    const { scene, camera, malhas } = cena(ctx, criarLote, nome === 'certa'); renderer.info.reset(); renderer.render(scene, camera); g.drawImage(renderer.domElement, x, 0);
    const px = g.getImageData(x, 0, w, h).data; let pretos = 0; for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) < 48) pretos++;
    r[nome] = pretos / (w * h); r.chamadas = renderer.info.render.calls; r.total = renderer.info.render.triangles;
    for (const [n, m] of Object.entries(malhas)) r.triangulos[n] = m.geometry.attributes.position.count / 3;
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 10, 10, g.measureText(texto).width + 20, 30); g.fillStyle = '#fff'; g.fillText(texto, x + 20, 31);
  }
  [renderer.shadowMap.enabled, renderer.toneMappingExposure] = antes;
  return { ...r, balanco: balanco(ctx, criarLote), foto: painel.toDataURL('image/jpeg', 0.85) };
}

export const conferir = ({ vegetacao: v }) => v ? [
  { nome: 'nenhuma folha preta com a normal consertada', ok: v.virada > 0.08 && v.certa < 0.04, detalhe: `${(100 * v.virada).toFixed(1)}% da tela quase preta como o three.js faz, ${(100 * v.certa).toFixed(1)}% com o conserto` },
  { nome: 'as plantas são baratas', ok: v.triangulos.arvore <= 210 && v.triangulos.longe <= 60 && v.triangulos.arbusto <= 40 && v.triangulos.capim <= 9 && v.chamadas === 7, detalhe: `triângulos: ${Object.entries(v.triangulos).map((x) => x.join(' ')).join(', ')}; a cena toda, com sombra, ${v.chamadas} chamadas e ${v.total} triângulos` },
  { nome: 'a copa cede ao vento e o pé fica no lugar', ok: v.balanco.copa.every((x) => x > 4 && x < 20) && v.balanco.pe.every((x) => Math.abs(x) < 0.5) && v.balanco.rajada[1] - v.balanco.rajada[0] > 5, detalhe: `a copa vai de ${v.balanco.rajada[0].toFixed(1)} a ${v.balanco.rajada[1].toFixed(1)} cm; o pé, ${v.balanco.pe[0].toFixed(1)}` },
  { nome: 'cópia girada cede para o mesmo lado', ok: v.balanco.copa[0] * v.balanco.copa[1] > 0, detalhe: `${v.balanco.copa.map((x) => x.toFixed(1)).join(' e ')} cm, a segunda com metade do tamanho` },
  { nome: 'a carta mostra só as folhas, e não o retângulo', ok: v.balanco.recorte < 0.8, detalhe: `com o recorte, a copa cobre ${(100 * v.balanco.recorte).toFixed(0)}% do que as cartas inteiras cobririam` },
  { nome: 'a planta também balança fora de um lote', ok: v.balanco.avulsa > 4, detalhe: `${v.balanco.avulsa.toFixed(1)} cm` },
] : [{ nome: 'nenhuma folha preta com a normal consertada', ok: false }];
