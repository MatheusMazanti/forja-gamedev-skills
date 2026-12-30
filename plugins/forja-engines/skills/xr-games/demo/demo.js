// Os dois olhos de um headset, lado a lado, com alguém andando no analógico. Antes: a vista inteira corre. Depois: a vinheta fecha.
// O resto do vr.js (pegar, arremessar, girar, teleportar, painel) roda em measure(), com mãos de mentira.
import { BoxGeometry, CanvasTexture, Color, DirectionalLight, Euler, EventDispatcher, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { Corpo, menu } from './vr.js';
import { AJUSTE, emGraus, lance } from '../scripts/xr.mjs';

export const meta = { titulo: 'A vinheta de conforto, nos dois olhos', legendaAntes: 'andando sem vinheta', legendaDepois: 'andando com a vinheta em 30°', frames: 40, dt: 1 / 72 };

// Frustum torto como o de um headset, em graus: para fora vê mais do que para dentro. Números inventados, só para o teste.
const FORA = 54, DENTRO = 40, CIMA = 45, BAIXO = 56, tan = (g) => Math.tan((g * Math.PI) / 180), IPD = 0.063;

const controle = (handedness, extra = {}) => ({ handedness, targetRayMode: 'tracked-pointer', gripSpace: {}, gamepad: { axes: [0, 0, 0, 0], buttons: [{ pressed: false }, { pressed: false }], hapticActuators: [{ pulse() {} }] }, ...extra });
const dedos = (handedness) => controle(handedness, { hand: new Map(), gamepad: null }), toque = () => controle('none', { targetRayMode: 'screen', gripSpace: null, gamepad: null }), olhar = (handedness) => controle(handedness, { targetRayMode: 'transient-pointer', gamepad: null });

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
  const pose = { position: sala, orientation: vira }, espaco = new EventDispatcher(), xr = Object.assign(new EventDispatcher(), { getController: dar('raio'), getControllerGrip: dar('punho'), getReferenceSpace: () => espaco, getFrame: () => ({ getViewerPose: () => { if (fechado) throw new Error('InvalidStateError: o quadro já acabou'); return { transform: pose }; } }) });
  const cena = new Scene(), piso = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2)), parede = new Mesh(new BoxGeometry(4, 4, 0.2)); parede.position.set(0, 2, -9); cena.add(piso, parede);
  const bola = { malha: new Mesh(new SphereGeometry(0.05)), raio: 0.05, livre: true }; cena.add(bola.malha); cena.updateMatrixWorld(true);
  const corpo = new Corpo({ xr }, new PerspectiveCamera(), cena, { chao: [piso, parede], coisas: [bola], ...opcoes }), fontes = [controle('left'), controle('right')];
  const por = (i, p, q = [0, 0, 0, 1]) => { for (const e of ['raio', 'punho']) { const o = grupos[e + i]; o.position.fromArray(p); o.quaternion.fromArray(q); o.updateMatrix(); o.updateMatrixWorld(true); } };
  const avisar = (i, type, data) => { for (const e of ['raio', 'punho']) grupos[e + i].dispatchEvent({ type, data }); };
  fontes.forEach((f, i) => { por(i, [i, 1, 0]); avisar(i, 'connected', f); }); xr.dispatchEvent({ type: 'sessionstart' });
  let t = 0; const passar = (s, fazer) => { for (let i = Math.round(s * 90); i > 0; i--) { t += 1 / 90; fazer?.(t); corpo.passo(t, 1 / 90); } }, saidas = [];
  corpo.aoSoltar = (coisa, v, w) => { saidas.push({ coisa, v, w }); };
  return { corpo, bola, fontes, por, avisar, cena, parede, passar, saidas, sala, recentrar: () => espaco.dispatchEvent({ type: 'reset' }), fechar: () => { fechado = true; } };
}
/** Com a bola na mão direita, na palma. */
function comBola(opcoes) {
  const a = aparelho(opcoes); a.por(1, [0.3, 1.2, -0.4]); a.passar(0.02); a.bola.malha.position.copy(a.corpo.maos[1].punho.getWorldPosition(new Vector3())); a.avisar(1, 'squeezestart'); a.passar(0.02);
  return a;
}

/** Mão que some, menu do sistema, memória do arremesso, e quem pega com o quê. */
function medirMaos() {
  const local = (a) => a.bola.malha.position.toArray().map((x) => x.toFixed(3)).join(), tem = (a) => a.corpo.maos.findIndex((m) => m.presa === a.bola);
  // As câmeras perdem a mão fechada: antes de desligar a fonte, o navegador manda squeezeend. Ela volta em outro índice, e a bola, no mesmo lugar da palma.
  const a = comBola(), antes = local(a), f = a.fontes[1]; a.avisar(1, 'squeezeend'); a.avisar(1, 'disconnected'); a.avisar(0, 'disconnected'); a.passar(0.5); const esperou = tem(a) < 0 && a.saidas.length === 0 && a.bola.malha.parent === a.corpo.grupo;
  a.por(0, [0.5, 1.3, -0.2]); f.gamepad.buttons[1].pressed = true; a.avisar(0, 'connected', f); a.passar(0.3); const voltou = esperou && tem(a) === 0 && local(a) === antes;
  a.avisar(0, 'squeezestart'); a.avisar(0, 'disconnected'); f.gamepad.buttons[1].pressed = false; a.avisar(0, 'connected', f); a.passar(0.3); let largouAberta = tem(a) < 0 && a.saidas.length === 1;
  const s = comBola(), pinca = { ...dedos('right'), gamepad: { buttons: [{ pressed: false }] } }; s.avisar(1, 'disconnected'); s.avisar(1, 'connected', pinca); s.passar(0.05); const espera = tem(s) === 1; s.passar(0.1); largouAberta &&= espera && tem(s) < 0; // largou o controle e voltou com os dedos abertos
  const b = comBola(); b.avisar(1, 'disconnected'); b.passar(1.9); const cedo = b.saidas.length; b.passar(0.2); const caiu = cedo === 0 && b.saidas.length === 1 && b.saidas[0].v.length() === 0 && b.bola.malha.parent === b.cena;
  // A mão a 3 m/s some das câmeras. Solta 0,15 s depois, é o lance que passa atrás da cabeça; 5 s depois, a mão está parada.
  const soltar = (espera) => { const c = comBola(); c.passar(0.3, (t) => c.por(1, [0.3, 1.2, -0.4 - 3 * t])); c.corpo.maos[1].punho.visible = false; c.passar(espera); c.avisar(1, 'squeezeend'); c.passar(0.02); return c.saidas[0].v.length(); };
  // Toque na tela e pinça do Vision Pro nascem e morrem com o gesto, e largam na hora. A coisa tocada na tela não pula para a câmera.
  const pegou = Object.fromEntries([['controle', controle('right')], ['dedos', dedos('right')], ['toque', toque()], ['olhar', olhar('right')]].map(([nome, fonte]) => {
    const c = aparelho(); c.avisar(1, 'disconnected'); c.bola.malha.position.set(0.1, 1.2, -3); c.por(1, [0, 1.2, 0]); c.avisar(1, 'connected', fonte); c.avisar(1, 'selectstart'); c.passar(0.05);
    const longe = c.bola.malha.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, 1.2, 0)), veio = tem(c) === 1; c.avisar(1, 'selectend'); c.avisar(1, 'disconnected'); return [nome, [veio, longe, c.saidas.length]];
  }));
  // Pega de novo depois de girar e teleportar, com o corpo virado para a direita: para a frente da sala é +x no mundo.
  const d = comBola(); d.avisar(1, 'squeezeend'); d.passar(0.02); d.corpo.girar(-90); d.corpo.teleportar(new Vector3(4, 0, -2)); d.bola.malha.position.copy(d.corpo.maos[1].punho.getWorldPosition(new Vector3())); d.avisar(1, 'squeezestart'); d.passar(0.3, (t) => d.por(1, [0.3, 1.2, -0.4 - 3 * t])); let usou = 0; d.corpo.aoUsar = () => { usou++; }; d.avisar(1, 'selectstart'); d.avisar(1, 'squeezeend'); d.passar(0.02);
  return { voltou, largouAberta, caiu, atras: soltar(0.15), velho: soltar(5), fontes: pegou, segunda: d.saidas[1]?.v.toArray() ?? [], usou };
}
/** Sentar, recentrar, menu, giro contínuo, andar de lado. */
function medirConforto() {
  const a = aparelho({ sala: new Vector3(0.6, 1.2, -0.4) }), altura = () => a.corpo.cabeca().p.y, alturas = []; a.passar(0.02); a.corpo.sentar(true); alturas.push(altura()); a.corpo.teleportar(new Vector3(3, 0.5, 3)); alturas.push(altura());
  // Um menu aberto, a pessoa afunda na cadeira e recentra: a altura e o painel se refazem.
  const cliques = [], { painel, botoes } = menu([['Jogar sentado', () => cliques.push('a')], ['Continuar', () => cliques.push('b')]]); a.corpo.mostrar(painel, botoes); a.sala.set(0, 1, 0); a.recentrar(); a.passar(0.02); alturas.push(altura());
  const olho = a.corpo.cabeca().p, refeito = Math.abs(painel.position.distanceTo(olho) - 1.5) < 1e-6; const desce = painel.position.y - olho.y; a.corpo.sentar(false); alturas.push(altura()); const junto = Math.abs(painel.position.y - altura() - desce) < 1e-6; a.corpo.sentar(true);
  // Mira o segundo botão com a mão direita e puxa o gatilho. A bola na frente do raio não é pega, e o painel fechado não recebe clique.
  const alvo = a.corpo.grupo.worldToLocal(botoes[1].malha.getWorldPosition(new Vector3())), de = new Vector3(0.2, 1.1, -0.2), q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), alvo.clone().sub(de).normalize()).toArray();
  a.avisar(1, 'disconnected'); a.avisar(1, 'connected', dedos('right')); a.por(1, de.toArray(), q); a.bola.malha.position.copy(a.corpo.maos[1].punho.getWorldPosition(new Vector3())); a.passar(0.02); const cresceu = botoes[1].malha.scale.x > 1 && botoes[0].malha.scale.x === 1; a.avisar(1, 'selectstart'); a.passar(0.02);
  const clicou = cliques.join() === 'b' && a.corpo.maos[1].presa === null; a.corpo.esconder(); a.avisar(1, 'selectstart'); const fechou = cliques.length === 1 && painel.parent === null && a.corpo.maos[1].presa === a.bola;
  // Giro contínuo: 60 graus por segundo, em volta da cabeça, com a vinheta. Em passos, para a esquerda.
  const graus = (r) => (r * 180) / Math.PI, b = aparelho({ giroContinuo: true }); b.passar(0.02); const antes = b.corpo.cabeca().p; b.fontes[1].gamepad.axes[2] = -1; b.passar(0.5); const semPassos = [graus(b.corpo.grupo.rotation.y), b.corpo.cabeca().p.distanceTo(antes), b.corpo.vinheta.angulo];
  const c = aparelho(); c.fontes[1].gamepad.axes[2] = -1; c.passar(0.5); const esquerda = graus(c.corpo.grupo.rotation.y);
  // De lado, com a cabeça virada para -x: a direita dela é -z. Quem larga andando larga com a velocidade do passo.
  const d = comBola({ continuo: true, vira: new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0)) }), z = d.corpo.grupo.position.z; d.fontes[0].gamepad.axes[2] = 1; d.passar(1); const lado = d.corpo.grupo.position.z - z; d.avisar(1, 'squeezeend'); d.passar(0.02);
  return { alturas, refeito: refeito && junto, clicou, cresceu, fechouPainel: fechou, semPassos, esquerda, lado, andando: d.saidas[0].v.toArray() };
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
  a.avisar(1, 'squeezeend'); a.corpo.passo(S.at(-1).t + 1 / 90, 1 / 90); const noAr = a.bola.malha.parent === a.cena && !a.bola.mao;
  // Pelo raio, a 3 m, com a pinça dos dedos.
  const h = aparelho(); h.avisar(1, 'connected', dedos('right')); h.por(1, [0, 1.2, 0]); h.bola.malha.position.set(0.1, 1.2, -3);
  h.avisar(1, 'squeezestart'); const soPinca = h.corpo.maos[1].presa === null; h.avisar(1, 'selectstart'); const veio = h.corpo.maos[1].presa === h.bola ? h.bola.malha.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, 1.2, 0)) : NaN;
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
  return { saiu: saiu.v.toArray(), rolou: saiu.w.length(), pegou: destacou && pegou && noAr && avisou === 1, soPinca, veio, ...medirMaos(), ...medirConforto(), girou: graus(antes.frente.angleTo(agora.frente)), direita: agora.frente.x > 0, arrastou: agora.p.distanceTo(antes.p),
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
    { nome: 'pega o que estava destacado e devolve para a cena', ok: d.pegou && d.soPinca && d.veio < 0.01, detalhe: `pelo raio, parou a ${n(d.veio * 100, 1)} cm da mão` },
    { nome: 'o objeto sai com a velocidade do centro de massa, para o lado certo, com o teleporte no meio do gesto', ok: Math.abs(Math.hypot(...d.saiu) - 6.9) < 0.35 && Math.abs(d.saiu[2]) < 0.05 && d.rolou > 12, detalhe: d.saiu.map((x) => n(x)).join(', ') },
    { nome: 'pega de novo depois de girar e teleportar, e sai para o lado certo', ok: Math.abs(d.segunda[0] - 3) < 0.01 && Math.abs(d.segunda[2]) < 0.01 && d.usou === 1, detalhe: d.segunda.map((x) => n(x)).join(', ') },
    { nome: 'a mão que as câmeras perderam continua com o objeto, e quem volta aberta larga', ok: d.voltou && d.largouAberta, detalhe: '' },
    { nome: 'a mão que não volta em 2 s larga o objeto parado', ok: d.caiu, detalhe: '' },
    { nome: 'sem ver a mão, o arremesso vale por 0,2 s e depois vence', ok: Math.abs(d.atras - 3) < 0.05 && d.velho === 0, detalhe: `${n(d.atras)} e ${n(d.velho)} m/s` },
    { nome: 'dedos, toque na tela e Vision Pro pegam com select, e o controle não', ok: !d.fontes.controle[0] && ['dedos', 'toque', 'olhar'].every((x) => d.fontes[x][0]) && d.fontes.dedos[1] < 0.01 && d.fontes.olhar[1] < 0.01, detalhe: '' },
    { nome: 'o toque arrasta à distância, e o fim do gesto larga na hora', ok: Math.abs(d.fontes.toque[1] - 3) < 0.01 && d.fontes.toque[2] === 1 && d.fontes.olhar[2] === 1, detalhe: `${n(d.fontes.toque[1])} m` },
    { nome: 'sentado, vê da altura do jogo, depois do teleporte e de recentrar também', ok: [1.65, 2.15, 2.15, 1.5].every((x, i) => Math.abs(d.alturas[i] - x) < 1e-6), detalhe: d.alturas.map((x) => n(x)).join(' ') },
    { nome: 'o gatilho aperta o botão que o raio acerta, e só com o painel aberto', ok: d.clicou && d.cresceu && d.fechouPainel && d.refeito, detalhe: '' },
    { nome: 'o giro contínuo vai a 60 graus por segundo, em volta da cabeça e com vinheta', ok: Math.abs(d.semPassos[0] - 30) < 0.01 && d.semPassos[1] < 1e-6 && d.semPassos[2] === AJUSTE.fechada, detalhe: `${n(d.semPassos[0])} graus em 0,5 s` },
    { nome: 'um empurrão para a esquerda gira para a esquerda', ok: Math.abs(d.esquerda - 30) < 0.01, detalhe: `${n(d.esquerda)} graus` },
    { nome: 'anda de lado para a direita de quem olha, e o que larga andando herda o passo', ok: Math.abs(d.lado + 1.5) < 0.01 && Math.abs(d.andando[2] + 1.5) < 0.01, detalhe: `${n(d.lado)} m, ${n(d.andando[2])} m/s` },
    { nome: 'um empurrão gira 30 graus para a direita, e a cabeça fica no lugar', ok: Math.abs(d.girou - 30) < 0.01 && d.direita && d.arrastou < 1e-6, detalhe: `${n(d.girou)} graus, ${n(d.arrastou * 1000)} mm` },
    { nome: 'o teleporte põe a cabeça em cima do alvo, com a tela preta', ok: d.linha && d.erroPouso < 1e-6 && d.escuro === 1, detalhe: `${n(d.erroPouso * 1000)} mm` },
    { nome: 'em AR, o corpo não anda, e a cabeça pode ser lida fora do laço', ok: d.quieto, detalhe: '' },
    { nome: 'parede e buraco não são destino', ok: !d.naParede && d.ficou === 0, detalhe: '' },
    { nome: 'anda a 1,5 m/s para onde a cabeça olha, e parada no obstáculo', ok: Math.abs(d.andou[0] - 1.5) < 0.01 && Math.abs(d.andou[2]) < 0.01 && d.fechou === AJUSTE.fechada && d.barrado === 0, detalhe: d.andou.map((x) => n(x)).join(', ') },
    { nome: 'o painel abre a 1,5 m, 10 graus abaixo dos olhos e de frente', ok: Math.abs(d.painel.distancia - 1.5) < 1e-6 && Math.abs(d.painel.abaixo - 10) < 0.01 && d.painel.torto < 0.01 && d.painel.largura < 41.5 && d.painel.noMundo, detalhe: `${n(d.painel.largura, 1)} graus de largura` },
  ];
}
