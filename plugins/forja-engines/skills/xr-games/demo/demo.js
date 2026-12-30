// Os dois olhos de um headset, lado a lado, com alguém andando no analógico. Antes: a vista inteira corre. Depois: a vinheta fecha.
// O resto do vr.js (pegar, arremessar, girar, teleportar, painel) roda em measure(), com mãos de mentira.
import { BoxGeometry, CanvasTexture, Color, DirectionalLight, Euler, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { Corpo } from './vr.js';
import { AJUSTE, emGraus, lance } from '../scripts/xr.mjs';

export const meta = { titulo: 'A vinheta de conforto, nos dois olhos', legendaAntes: 'andando sem vinheta', legendaDepois: 'andando com a vinheta em 30°', frames: 40, dt: 1 / 72 };

// Frustum torto como o de um headset, em graus: para fora vê mais do que para dentro. Números inventados, só para o teste.
const FORA = 54, DENTRO = 40, CIMA = 45, BAIXO = 56, tan = (g) => Math.tan((g * Math.PI) / 180), IPD = 0.063;

const controle = (handedness, extra = {}) => ({ handedness, gamepad: { axes: [0, 0, 0, 0], hapticActuators: [{ pulse() {} }] }, ...extra });

export function setup(ctx) {
  const { scene, camera, renderer, rng } = ctx;
  scene.background = new Color(0x9cc4e4);
  scene.add(new HemisphereLight(0xffffff, 0x8a7a60, 2.2)); const sol = new DirectionalLight(0xfff2dd, 2.5); sol.position.set(3, 6, 2); scene.add(sol);
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d');
  for (let i = 0; i < 4; i++) { g.fillStyle = (i + (i >> 1)) % 2 ? '#c9b48a' : '#8f7a55'; g.fillRect((i % 2) * 32, (i >> 1) * 32, 32, 32); }
  const quadros = Object.assign(new CanvasTexture(c), { wrapS: RepeatWrapping, wrapT: RepeatWrapping, colorSpace: SRGBColorSpace }); quadros.repeat.set(20, 20);
  const piso = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: quadros })); scene.add(piso);
  for (let i = 0; i < 26; i++) { const alto = 1.5 + rng() * 3, m = new Mesh(new BoxGeometry(0.6, alto, 0.6), new MeshStandardMaterial({ color: new Color().setHSL(rng(), 0.5, 0.5) })); m.position.set((i % 2 ? 1 : -1) * (1.5 + rng() * 2.5), alto / 2, 4 - (i >> 1) * 1.6); scene.add(m); }

  const corpo = new Corpo(renderer, camera, scene, { chao: [piso], continuo: true, comVinheta: false });
  camera.position.set(0, 1.65, 0); camera.rotation.set(0, 0, 0);
  const esquerda = controle('left'); corpo.maos[0].raio.dispatchEvent({ type: 'connected', data: esquerda });
  const olhos = [-1, 1].map((lado) => { const o = new PerspectiveCamera(); o.position.x = (lado * IPD) / 2; camera.add(o); const [e, d] = lado < 0 ? [FORA, DENTRO] : [DENTRO, FORA], n = 0.05; o.projectionMatrix.makePerspective(-tan(e) * n, tan(d) * n, tan(CIMA) * n, -tan(BAIXO) * n, n, 100); o.projectionMatrixInverse.copy(o.projectionMatrix).invert(); return o; });
  ctx.render = () => { renderer.setScissorTest(true); olhos.forEach((o, i) => { const q = [(i * ctx.width) / 2, 0, ctx.width / 2, ctx.height]; renderer.setViewport(...q); renderer.setScissor(...q); renderer.render(scene, o); }); };
  return { corpo, esquerda };
}
export function apply(ctx, estado) { estado.corpo.comVinheta = true; }
export function update(ctx, { corpo, esquerda }, t, dt) {
  if (t === 0) corpo.por([0, 0, 3]);                                       // a mesma caminhada nas duas imagens
  esquerda.gamepad.axes[3] = -1;
  corpo.passo(t, dt);
}

/** Um headset de mentira: o que o renderer.xr entrega ao jogo, posto à mão pelo teste. */
function aparelho({ sala = new Vector3(0.6, 1.6, -0.4), vira = new Quaternion(), ...opcoes } = {}) {
  let fechado = false; const grupos = {}, dar = (nome) => (i) => (grupos[nome + i] ??= Object.assign(new Group(), { matrixAutoUpdate: false }));
  const pose = { position: sala, orientation: vira }, xr = { getController: dar('raio'), getControllerGrip: dar('punho'), getReferenceSpace: () => 'local-floor', getFrame: () => ({ getViewerPose: () => { if (fechado) throw new Error('InvalidStateError: o quadro já acabou'); return { transform: pose }; } }) };
  const cena = new Scene(), piso = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2)), parede = new Mesh(new BoxGeometry(4, 4, 0.2)); parede.position.set(0, 2, -9); cena.add(piso, parede);
  const bola = { malha: new Mesh(new SphereGeometry(0.05)), raio: 0.05, livre: true }; cena.add(bola.malha); cena.updateMatrixWorld(true);
  const corpo = new Corpo({ xr }, new PerspectiveCamera(), cena, { chao: [piso, parede], coisas: [bola], ...opcoes }), fontes = [controle('left'), controle('right')];
  const por = (i, p, q = [0, 0, 0, 1]) => { for (const e of ['raio', 'punho']) { const o = grupos[e + i]; o.position.fromArray(p); o.quaternion.fromArray(q); o.updateMatrix(); o.updateMatrixWorld(true); } };
  const avisar = (i, type, data) => { for (const e of ['raio', 'punho']) grupos[e + i].dispatchEvent({ type, data }); };
  fontes.forEach((f, i) => { por(i, [i, 1, 0]); avisar(i, 'connected', f); });
  return { corpo, bola, fontes, por, avisar, cena, parede, fechar: () => { fechado = true; } };
}

export function measure() {
  const graus = (r) => (r * 180) / Math.PI, frente = (o) => new Vector3(0, 0, -1).applyQuaternion(o.quaternion);
  // Arremesso: o corpo está virado 90 graus e se teleporta no meio do gesto. O centro de massa está 8 cm além da mão, e por isso sai mais rápido do que ela.
  const a = aparelho(); let saiu = null, avisou = 0; a.corpo.aoPegar = () => { avisou++; }; a.corpo.aoSoltar = (coisa, v, w) => { saiu = { v, w }; };
  a.corpo.por([2, 0, 1]); a.corpo.girar(90);
  const S = lance({ hz: 90, tremor: 0 }); a.por(1, S[0].p, S[0].q); const naMao = (z) => a.corpo.maos[1].punho.localToWorld(new Vector3(0, 0, z)); a.bola.malha.position.copy(naMao(-0.02)); a.bola.malha.updateMatrixWorld(); a.bola.centro = a.bola.malha.worldToLocal(naMao(-0.08)).toArray();
  a.corpo.passo(S[0].t, 1 / 90); const destacou = a.corpo.maos[1].destaque === a.bola; a.avisar(1, 'squeezestart'); const pegou = a.corpo.maos[1].presa === a.bola && a.bola.malha.parent === a.corpo.maos[1].punho;
  S.forEach((x, i) => { a.por(1, x.p, x.q); if (i === S.length - 4) a.corpo.teleportar(new Vector3(5, 0, 5)); a.corpo.passo(x.t, 1 / 90); });
  a.avisar(0, 'squeezestart'); a.avisar(0, 'squeezeend');                  // a outra mão, longe de tudo: não pega nem quebra
  a.avisar(1, 'squeezeend'); const noAr = a.bola.malha.parent === a.cena && !a.bola.mao;
  // Pelo raio, a 3 m, com a pinça dos dedos, e largada porque a mão saiu de vista.
  const h = aparelho(); let largou = 0; h.corpo.aoSoltar = () => { largou++; }; h.avisar(1, 'connected', controle('right', { hand: new Map() })); h.por(1, [0, 1.2, 0]); h.bola.malha.position.set(0.1, 1.2, -3);
  h.avisar(1, 'squeezestart'); const soPinca = h.corpo.maos[1].presa === null; h.avisar(1, 'selectstart'); const veio = h.corpo.maos[1].presa === h.bola ? h.bola.malha.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, 1.2, 0)) : NaN;
  h.corpo.passo(0, 1 / 90); h.corpo.maos[1].punho.visible = false; h.corpo.passo(0.1, 1 / 90); h.avisar(1, 'disconnected');
  // Giro: a cabeça não sai do lugar, e a vista roda 30 graus para a direita com um empurrão só.
  const b = aparelho(), antes = b.corpo.cabeca(); b.fontes[1].gamepad.axes[2] = 1; for (let i = 0; i < 30; i++) b.corpo.passo(i / 90, 1 / 90); const agora = b.corpo.cabeca();
  // Teleporte: empurra para a frente, mira, solta. Parede não serve.
  const d = aparelho(); d.por(1, [0.2, 1.2, 0], new Quaternion().setFromEuler(new Euler(-0.3, 0, 0)).toArray()); const eixo = d.fontes[1].gamepad.axes; eixo[3] = -1; d.corpo.passo(0, 1 / 90); const linha = d.corpo.linha.visible, alvo = d.corpo.destino.clone(); eixo[3] = 0; d.corpo.passo(0.1, 1 / 90);
  const pousou = d.corpo.cabeca().p, escuro = d.corpo.casca.material.uniforms.escuro.value; for (let i = 0; i < 20; i++) d.corpo.passo(0.2 + i / 90, 1 / 90);
  d.corpo.por([0, 0, -7]); d.por(1, [0, 1.4, 0]); eixo[3] = -1; d.corpo.passo(1, 1 / 90); const naParede = d.corpo.destino; d.corpo.por([60, 0, 0]); d.corpo.passo(1.05, 1 / 90); const noVazio = d.corpo.destino, mundo = d.corpo.grupo.position.clone(); eixo[3] = 0; d.corpo.passo(1.1, 1 / 90); const ficou = d.corpo.grupo.position.distanceTo(mundo);
  // Andar: 1,5 m/s para onde a cabeça olha, sem rampa; quem o jogo barra não anda nem fecha a vinheta.
  const e = aparelho({ continuo: true, vira: new Quaternion().setFromEuler(new Euler(0, -Math.PI / 2, 0)) }), de = e.corpo.grupo.position.clone(); e.fontes[0].gamepad.axes[3] = -1; for (let i = 0; i < 90; i++) e.corpo.passo(i / 90, 1 / 90); const andou = e.corpo.grupo.position.clone().sub(de), fechou = e.corpo.vinheta.angulo;
  e.corpo.podeIr = () => false; for (let i = 0; i < 90; i++) e.corpo.passo(1 + i / 90, 1 / 90); const barrado = e.corpo.grupo.position.clone().sub(de).sub(andou).length(), abriu = e.corpo.casca.visible;
  // Em AR, o analógico não gira nem leva ninguém. E a pose da cabeça continua servindo depois que o quadro acaba.
  const f = aparelho({ locomocao: false }); f.fontes[1].gamepad.axes[2] = 1; f.corpo.passo(0, 1 / 90); f.fontes[1].gamepad.axes.splice(2, 2, 0, -1); f.corpo.passo(0.1, 1 / 90); f.fechar(); const quieto = f.corpo.grupo.rotation.y === 0 && f.corpo.destino === null && f.corpo.cabeca().p.distanceTo(new Vector3(0.6, 1.6, -0.4)) < 1e-9;
  // Painel.
  const painel = new Mesh(new PlaneGeometry(1.12, 0.6)); e.corpo.mostrar(painel); const olho = e.corpo.cabeca().p, dir = painel.position.clone().sub(olho);
  return { saiu: saiu.v.toArray(), rolou: saiu.w.length(), pegou: destacou && pegou && noAr && avisou === 1, soPinca, veio, largou, girou: graus(antes.frente.angleTo(agora.frente)), direita: agora.frente.x > 0, arrastou: agora.p.distanceTo(antes.p),
    linha, erroPouso: Math.hypot(pousou.x - alvo.x, pousou.y - 1.6, pousou.z - alvo.z), escuro, clareou: !d.corpo.casca.visible, quieto, naParede: naParede !== null || noVazio !== null, ficou, andou: andou.toArray(), fechou, barrado, aberta: !abriu,
    painel: { distancia: dir.length(), abaixo: graus(Math.asin(-dir.y / dir.length())), torto: graus(dir.clone().negate().angleTo(frente(painel).negate())), largura: emGraus(1.12, dir.length()), noMundo: painel.parent === e.cena } };
}

export function check({ antes, depois, pxAntes, pxDepois, width, height }) {
  // Quanto da luz do "antes" sobra a `g` graus do eixo de cada olho, em quatro direções.
  const meio = width / 2, px = (olho, g, [x, y]) => { const e = olho ? DENTRO : FORA; return [Math.round(olho * meio + ((tan(e) + x * tan(g)) / (tan(FORA) + tan(DENTRO))) * meio), Math.round(((tan(CIMA) + y * tan(g)) / (tan(CIMA) + tan(BAIXO))) * height)]; };
  const luz = (p, [x, y]) => { let s = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = ((y + j) * width + x + i) * 4; s += p[k] + p[k + 1] + p[k + 2]; } return s; };
  const sobra = (g) => [0, 1].flatMap((olho) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map((d) => { const q = px(olho, g, d); return luz(pxDepois, q) / luz(pxAntes, q); }));
  const dentro = [0, 10, 20, 28].flatMap(sobra), fora = sobra(38.9), borda = sobra(35), n = (x, c = 2) => x.toFixed(c), d = depois;
  return [
    { nome: 'até 28 graus do eixo de cada olho, a imagem não muda', ok: dentro.every((x) => Math.abs(x - 1) < 0.03), detalhe: `${n(Math.min(...dentro))} a ${n(Math.max(...dentro))} da luz` },
    { nome: 'a 39 graus, está preto nos dois olhos', ok: fora.every((x) => x < 0.06), detalhe: `até ${n(Math.max(...fora))} da luz` },
    { nome: 'o círculo está centrado no eixo dos dois olhos', ok: borda.every((x) => x > 0.2 && x < 0.8), detalhe: borda.map((x) => n(x)).join(' ') },
    { nome: 'parada ou aberta, a vinheta não é desenhada', ok: antes.chamadas === depois.chamadas - 2 && d.aberta && d.clareou, detalhe: `${antes.chamadas} e ${depois.chamadas} chamadas` },
    { nome: 'pega o que estava destacado e devolve para a cena', ok: d.pegou && d.soPinca && d.veio < 0.01 && d.largou === 1, detalhe: `pelo raio, parou a ${n(d.veio * 100, 1)} cm da mão` },
    { nome: 'o objeto sai com a velocidade do centro de massa, para o lado certo, com o teleporte no meio do gesto', ok: Math.abs(Math.hypot(...d.saiu) - 6.9) < 0.35 && Math.abs(d.saiu[2]) < 0.05 && d.rolou > 12, detalhe: d.saiu.map((x) => n(x)).join(', ') },
    { nome: 'um empurrão gira 30 graus para a direita, e a cabeça fica no lugar', ok: Math.abs(d.girou - 30) < 0.01 && d.direita && d.arrastou < 1e-6, detalhe: `${n(d.girou)} graus, ${n(d.arrastou * 1000)} mm` },
    { nome: 'o teleporte põe a cabeça em cima do alvo, com a tela preta', ok: d.linha && d.erroPouso < 1e-6 && d.escuro === 1, detalhe: `${n(d.erroPouso * 1000)} mm` },
    { nome: 'em AR, o corpo não anda, e a cabeça pode ser lida fora do laço', ok: d.quieto, detalhe: '' },
    { nome: 'parede e buraco não são destino', ok: !d.naParede && d.ficou === 0, detalhe: '' },
    { nome: 'anda a 1,5 m/s para onde a cabeça olha, e parada no obstáculo', ok: Math.abs(d.andou[0] - 1.5) < 0.01 && Math.abs(d.andou[2]) < 0.01 && d.fechou === AJUSTE.fechada && d.barrado === 0, detalhe: d.andou.map((x) => n(x)).join(', ') },
    { nome: 'o painel abre a 1,5 m, 10 graus abaixo dos olhos e de frente', ok: Math.abs(d.painel.distancia - 1.5) < 1e-6 && Math.abs(d.painel.abaixo - 10) < 0.01 && d.painel.torto < 0.01 && d.painel.largura < 41.5 && d.painel.noMundo, detalhe: `${n(d.painel.largura, 1)} graus de largura` },
  ];
}
