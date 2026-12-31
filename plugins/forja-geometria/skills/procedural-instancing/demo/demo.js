// Uma rua. Antes: 24 prédios lisos, um mesh cada. Depois: a mesma rua com milhares de peças variadas em poucas chamadas.
import * as vegetacao from './vegetacao.js'; // a parte de references/vegetacao.md

export const meta = { titulo: 'Procedural instancing', legendaAntes: '24 caixas', legendaDepois: '3.000 peças, 4 chamadas' };

// trecho: lote
/** Acumula instâncias e cria um InstancedMesh por tipo de peça. */
export function criarLote(THREE, geo, material) {
  const itens = [], o = new THREE.Object3D(), cor = new THREE.Color();
  return {
    por(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, c = 0xffffff) { itens.push([x, y, z, sx, sy, sz, ry, c]); },
    total: () => itens.length,
    construir() {
      const lote = new THREE.InstancedMesh(geo, material, itens.length);
      itens.forEach(([x, y, z, sx, sy, sz, ry, c], i) => {
        o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry;
        o.updateMatrix();                // Object3D fora da cena não se atualiza sozinho
        lote.setMatrixAt(i, o.matrix);
        lote.setColorAt(i, cor.set(c));  // multiplica a cor do material: deixe-o branco
      });
      return lote;
    },
  };
}

/** Muda uma peça de lugar em um lote que já foi desenhado. */
export function moverPeca(lote, i, matriz) {
  lote.setMatrixAt(i, matriz);
  lote.instanceMatrix.needsUpdate = true; // sem isto, a placa de vídeo continua com a posição antiga
  lote.computeBoundingSphere();           // só a primeira conta é automática: sem refazer, o lote some quando o lugar antigo sai da tela
}
// fim: lote

export function setup({ THREE, scene, camera, renderer, rng }) {
  renderer.toneMapping = THREE.AgXToneMapping;
  scene.background = new THREE.Color(0x8d9bb0); scene.fog = new THREE.Fog(0x8d9bb0, 12, 75);
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x5a5048, 2.6)); const sol = new THREE.DirectionalLight(0xffe2c0, 2.4); sol.position.set(-5, 9, 6); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(9, 110), new THREE.MeshStandardMaterial({ color: 0x4a4d53, roughness: 0.9 })); chao.rotation.x = -Math.PI / 2; chao.position.z = -45; scene.add(chao);
  const caixa = new THREE.BoxGeometry(1, 1, 1), predios = [], cores = [0xa87660, 0x8c8f96, 0xb49a78, 0x7a8a86];
  for (let i = 0; i < 24; i++) {
    const p = { lado: i % 2 ? 1 : -1, z: 2 - Math.floor(i / 2) * 7.5, h: 7 + rng() * 14, cor: cores[Math.floor(rng() * 4)] };
    const m = new THREE.Mesh(caixa, new THREE.MeshStandardMaterial({ color: p.cor, roughness: 0.9 })); m.scale.set(5, p.h, 7); m.position.set(p.lado * 7.5, p.h / 2, p.z); scene.add(m); predios.push(p);
  }
  camera.position.set(0.6, 1.8, 9); camera.lookAt(0, 3.6, -8);
  return { caixa, predios, pecas: 24 };
}

export function apply(ctx, estado) {
  const { THREE, scene, criarRng } = ctx, { caixa, predios } = estado, r = criarRng(21);
  const mate = new THREE.MeshStandardMaterial({ roughness: 0.85 }), vidro = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.3 });
  const moldura = criarLote(THREE, caixa, mate), janela = criarLote(THREE, caixa, vidro), cano = criarLote(THREE, new THREE.CylinderGeometry(0.06, 0.06, 1, 8), mate), cone = criarLote(THREE, new THREE.ConeGeometry(0.16, 0.5, 10), mate);
  for (const { lado, z, h, cor } of predios) {
    const face = lado * 5, base = new THREE.Color(cor), claro = base.clone().multiplyScalar(1.35).getHex(), escuro = base.clone().multiplyScalar(0.55).getHex();
    for (let y = 1.2; y < h - 1; y += 1.55) {
      moldura.por(face - lado * 0.06, y - 0.75, z, 0.18, 0.09, 7, 0, claro);
      for (let k = 0; k < 6; k++) {
        const jz = z - 2.9 + k * 1.16; if (r() < 0.06) continue;                 // falhas quebram a grade
        janela.por(face - lado * 0.03, y, jz, 0.08, 1, 0.72, 0, r() < 0.14 ? 0xffd890 : [0x28313c, 0x36424f, 0x1d242d][Math.floor(r() * 3)]);
        moldura.por(face - lado * 0.09, y - 0.56, jz, 0.2, 0.07, 0.86, 0, claro);
        const s = r(); if (s < 0.2) moldura.por(face - lado * 0.28, y - 0.32, jz, 0.42, 0.36, 0.56, 0, 0xc6c8c4);        // ar-condicionado
        else if (s < 0.3) for (let q = 0; q < 5; q++) cano.por(face - lado * 0.42, y - 0.36, jz - 0.36 + q * 0.18, 0.4, 0.42, 0.4, 0, escuro); // sacada
      }
    }
    cano.por(face - lado * 0.1, h / 2, z + 3.35, 1.4, h, 1.4, 0, escuro);
    for (let k = 0; k < 3; k++) moldura.por(lado * (5.8 + r() * 2.6), h + 0.35, z - 2.4 + r() * 4.8, 0.5 + r(), 0.7, 0.5 + r(), r(), 0x8f9092);
    if (r() < 0.75) moldura.por(face - lado * 0.55, 2.7 + r() * 2.4, z - 2 + r() * 4, 0.9, 1.3 + r() * 1.3, 0.12, 0, [0xb23a3a, 0x2f7a78, 0xc99a2e][Math.floor(r() * 3)]); // letreiro
    for (let k = 0; k < 4; k++) if (r() < 0.6) cone.por(lado * (3.9 + r() * 0.5), 0.25, z - 3 + r() * 6, 1, 1, 1, 0, 0xe0702a);
  }
  const lotes = [moldura, janela, cano, cone]; scene.add(...lotes.map((l) => l.construir())); estado.pecas += lotes.reduce((s, l) => s + l.total(), 0);
}

/** Desenha um lote de um cubo, move o cubo para a frente de outra câmera e devolve o brilho dele na tela (0 a 255). */
function brilhoDepoisDeMover({ THREE, renderer }) {
  const cena = new THREE.Scene(), alvo = new THREE.WebGLRenderTarget(9, 9), px = new Uint8Array(4), camera = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  const cubo = criarLote(THREE, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); cubo.por(0, 0, 0);
  const lote = cubo.construir(); cena.add(lote);
  renderer.setRenderTarget(alvo);
  camera.position.set(0, 0, 5); renderer.render(cena, camera); // o primeiro desenho calcula a esfera do lote no lugar antigo
  moverPeca(lote, 0, new THREE.Matrix4().makeTranslation(50, 0, 0));
  camera.position.x = 50; renderer.render(cena, camera);
  renderer.readRenderTargetPixels(alvo, 4, 4, 1, 1, px); renderer.setRenderTarget(null); alvo.dispose();
  return px[0];
}

/** Pixels de duas peças de 2 x 1 x 1 m, vistas de frente a 10 pixels por metro: a da esquerda sem giro, a da direita girada 90°, de ponta para a câmera. */
function tamanhoDasPecas({ THREE, renderer }) {
  const cena = new THREE.Scene(), alvo = new THREE.WebGLRenderTarget(80, 20), px = new Uint8Array(80 * 20 * 4), camera = new THREE.OrthographicCamera(-4, 4, 1, -1, 0.1, 20), r = [0, 0];
  const lote = criarLote(THREE, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); lote.por(-2, 0, 0, 2, 1, 1); lote.por(2, 0, 0, 2, 1, 1, Math.PI / 2);
  cena.add(lote.construir()); camera.position.z = 5;
  renderer.setRenderTarget(alvo); renderer.render(cena, camera); renderer.readRenderTargetPixels(alvo, 0, 0, 80, 20, px); renderer.setRenderTarget(null); alvo.dispose();
  for (let i = 0; i < 80 * 20; i++) if (px[i * 4] > 200) r[i % 80 < 40 ? 0 : 1]++;
  return r;
}

/** As plantas não dependem do antes e do depois: medem uma vez. */
function plantas(ctx, pecas) {
  if (pecas <= 24) return {};
  const { foto, ...v } = vegetacao.medir(ctx, criarLote); return { vegetacao: v, paineis: { vegetacao: foto } };
}

export const measure = (ctx, { pecas }) => ({ pecas, ...plantas(ctx, pecas), brilhoDepoisDeMover: brilhoDepoisDeMover(ctx), tamanhoDasPecas: tamanhoDasPecas(ctx) });
export function check({ antes, depois, dif }) {
  return [
    { nome: 'milhares de peças a mais', ok: depois.pecas > 2500, detalhe: `${antes.pecas} → ${depois.pecas} peças` },
    { nome: 'só 4 chamadas a mais', ok: depois.chamadas - antes.chamadas === 4, detalhe: `${antes.chamadas} → ${depois.chamadas} chamadas` },
    { nome: 'a rua ganhou detalhe', ok: dif.fracMudou > 0.25 && depois.luzDesvio > antes.luzDesvio, detalhe: `${(dif.fracMudou * 100).toFixed(0)}% dos pixels` },
    { nome: 'cada peça tem a sua cor', ok: depois.saturacao > 0.16, detalhe: `saturação ${antes.saturacao.toFixed(3)} → ${depois.saturacao.toFixed(3)}` },
    { nome: 'cada peça tem a sua escala e o seu giro', ok: Math.abs(depois.tamanhoDasPecas[0] - 200) < 15 && Math.abs(depois.tamanhoDasPecas[1] - 100) < 15, detalhe: `de lado ${depois.tamanhoDasPecas[0]} pixels, girada 90° ${depois.tamanhoDasPecas[1]}` },
    { nome: 'uma peça movida depois aparece no lugar novo', ok: depois.brilhoDepoisDeMover > 200, detalhe: `brilho ${depois.brilhoDepoisDeMover} de 255` },
    ...vegetacao.conferir(depois),
  ];
}
