# VR e AR no navegador, com WebXR e three.js

**Prova:** executado no three.js 0.188, com mãos de mentira (`demo/vr.js`, em `visual.mjs xr-games`). Os blocos sem arquivo de origem não foram executados pela bancada: rodaram à parte, em 30/12/2026, em uma sessão de verdade do WebXR emulada pelo [iwer](https://www.npmjs.com/package/iwer) 2.10, com Playwright 1.66. Nada rodou em um headset.

Copie dois arquivos: a conta, para `scripts/xr.mjs`, e o corpo com as mãos, de `demo/vr.js` para `src/vr.js`. Ele importa `../scripts/xr.mjs`: em outra pasta, acerte essa linha. O three.js entrega sessão, câmera por olho e poses. Locomoção, pegar e conforto são seus.

## Entrar

```js
// src/entrar.js
import { escolherTaxa } from '../scripts/xr.mjs';

/** Chame dentro do clique: fora dele, o navegador recusa. modo: 'immersive-vr' ou 'immersive-ar'. */
export async function entrar(renderer, { modo = 'immersive-vr', extras = [], taxa = 90, aoPausar = () => {} } = {}) {
  const sessao = await navigator.xr.requestSession(modo, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'layers', ...extras] });
  await renderer.xr.setSession(sessao);
  // Vários aparelhos começam em 72 Hz. Peça a maior taxa que o SEU jogo sustenta. Fora do navegador da Meta, a lista não existe.
  const nova = escolherTaxa(sessao.supportedFrameRates, taxa);
  if (nova && nova !== sessao.frameRate) await sessao.updateTargetFrameRate(nova).catch(() => {});
  // Menu do sistema aberto: o jogo continua na tela, sem controles. Pause. Quem sai do VR por ele volta para a tela comum: despause.
  sessao.addEventListener('visibilitychange', () => aoPausar(sessao.visibilityState !== 'visible'));
  sessao.addEventListener('end', () => aoPausar(false));
  return sessao;
}
```

```js
// src/jogo.js: `cena`, `piso`, `parede`, `bola`, `botao` e `simular` são do seu jogo
const renderer = new WebGLRenderer({ antialias: true });   // MSAA: serrilhado cintila muito mais em um headset
renderer.xr.enabled = true;
const camera = new PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 100); camera.position.set(0, 1.65, 0); // só vale na tela comum
const corpo = new Corpo(renderer, camera, cena, {
  chao: [piso, parede],                                    // tudo o que barra o arco do teleporte: parede fora da lista, ele atravessa
  coisas: [{ malha: bola, raio: 0.05 }],                   // espada: ponha também centro: [x, y, z], o de massa, na malha
});
corpo.aoPegar = ({ malha }) => { /* tire o corpo da física, ou deixe-o cinemático */ };
corpo.aoSoltar = ({ malha }, velocidade, giro) => { /* devolva à física com os dois, em m/s e rad/s */ };
corpo.aoUsar = ({ malha }) => { /* o gatilho, com a coisa na mão */ };

let antes = 0, pausado = false, semFoco = false;           // a pausa do jogo e a do sistema: voltar de uma não desfaz a outra
const opcoes = menu([
  ['Jogar sentado', () => corpo.sentar(!corpo.sentado)],
  ['Andar com o analógico esquerdo', () => { corpo.continuo = !corpo.continuo; }],
  ['Girar sem passos', () => { corpo.giroContinuo = !corpo.giroContinuo; }],
  ['Continuar', () => { pausado = false; corpo.esconder(); }],
]);
renderer.setAnimationLoop((ms) => {                        // e não requestAnimationFrame: quem dá o ritmo na sessão é o aparelho
  const t = ms / 1000, dt = Math.min(t - antes, 0.05); antes = t;
  if (!semFoco) {
    if (!corpo.painel && corpo.maos.some((m) => m.fonte?.gamepad?.buttons[5]?.pressed)) { pausado = true; corpo.mostrar(opcoes.painel, opcoes.botoes); } // B ou Y
    corpo.passo(t, dt);                                    // com o menu do jogo aberto, as mãos continuam
    if (!pausado) simular(dt);
  }
  renderer.render(cena, camera);
});
if (await navigator.xr?.isSessionSupported('immersive-vr')) botao.hidden = false;
botao.onclick = () => entrar(renderer, { aoPausar: (p) => { semFoco = p; } });
```

Botão lateral pega, e gatilho usa. Dedos, toque na tela e a pinça do Vision Pro não têm botão lateral, e pegam com o gesto deles. Analógico para o lado gira. Para a frente mira, e soltar teleporta. No andar contínuo, `corpo.podeIr = (de, para) => ...` segura quem atravessaria a parede.

Sem controle não há analógico nem B. Deixe um menu à mão desde o começo, com botões que chamem `corpo.girar(30)` e `corpo.teleportar(ponto)`.

## As mãos (testado)

```js demo/vr.js#mao
/** Uma entrada do WebXR: o raio que aponta, o punho que segura, e o que está preso nele. */
export class Mao {
  constructor(corpo, i) {
    const xr = corpo.renderer.xr;
    Object.assign(this, { corpo, raio: xr.getController(i), punho: xr.getControllerGrip(i), fonte: null, presa: null, destaque: null, fechada: false, confere: 0, mirando: false, giro: new GiroEmPassos(corpo.ajuste), memoria: new Arremesso(corpo.ajuste) });
    corpo.grupo.add(this.raio, this.punho);
    // O índice não diz a mão, e ele troca quando a pessoa larga o controle e usa os dedos: guarde a fonte e leia handedness dela.
    this.raio.addEventListener('connected', (e) => { this.fonte = e.data; corpo.devolver(this); });
    // As câmeras perderam a mão, ou o menu do sistema abriu: não é a mão que abriu, e o corpo guarda a coisa. Já o toque na tela e a pinça do Vision Pro só existem durante o gesto.
    this.raio.addEventListener('disconnected', () => {
      if (this.presa && this.fonte.targetRayMode === 'tracked-pointer') corpo.guardar(this); else this.soltar();
      Object.assign(this, { fonte: null, presa: null, destaque: null, mirando: false });
    });
    this.raio.addEventListener('squeezestart', () => { if (this.pegaCom === 'squeeze') this.pegar(); });
    this.raio.addEventListener('selectstart', () => {
      const botao = this.apontado();
      if (botao) botao.aoClicar(); else if (this.pegaCom === 'select') this.pegar(); else if (this.presa) corpo.aoUsar?.(this.presa);
    });
    // Só anota: quem larga é o próximo quadro. O navegador também manda este aviso logo antes de desligar a fonte de uma mão que ainda está fechada.
    for (const tipo of ['squeeze', 'select']) this.raio.addEventListener(`${tipo}end`, () => { if (this.pegaCom === tipo) this.fechada = false; });
  }
  /** Controle pega no botão lateral, que é o 1 do mapa xr-standard. Dedos, toque na tela e a pinça do Vision Pro não têm esse botão: só mandam select. */
  get pegaCom() { return !this.fonte?.hand && this.fonte?.gamepad?.buttons?.length > 1 ? 'squeeze' : 'select'; }
  /** Onde a coisa fica presa. O toque na tela não tem punho: ela segue o raio. */
  get suporte() { return this.fonte?.gripSpace ? this.punho : this.raio; }
  /** O analógico, no mapa xr-standard. Para a frente é negativo. */
  get analogico() { const e = this.fonte?.gamepad?.axes ?? []; return [e[2] ?? 0, e[3] ?? 0]; }
  get frente() { return new Vector3(0, 0, -1).applyQuaternion(this.raio.getWorldQuaternion(new Quaternion())); }
  tremer(forca, ms) { this.fonte?.gamepad?.hapticActuators?.[0]?.pulse(forca, ms); }
  /** O botão do painel aberto que o raio acerta. */
  apontado() {
    const alvo = this.fonte && new Raycaster(this.raio.getWorldPosition(new Vector3()), this.frente).intersectObjects(this.corpo.botoes.map((b) => b.malha))[0]?.object;
    return this.corpo.botoes.find((b) => b.malha === alvo);
  }
  /** O que ela pegaria agora. Destaque isto na tela antes de a pessoa apertar. */
  procurar() {
    const p = this.suporte.getWorldPosition(new Vector3()).toArray(), livre = this.fonte && !this.presa;
    const novo = livre ? escolher({ p, frente: this.frente.toArray() }, this.corpo.coisas.map((c) => Object.assign(c, { p: c.malha.getWorldPosition(new Vector3()).toArray(), livre: !c.mao })), this.destaque) : null;
    if (novo && novo !== this.destaque) this.tremer(0.2, 15);
    this.destaque = novo;
  }
  pegar() {
    this.fechada = true; this.procurar();
    if (!this.destaque) return;
    const coisa = this.destaque, { suporte } = this; Object.assign(this, { presa: coisa, destaque: null, confere: 0 }); coisa.mao = this;
    suporte.attach(coisa.malha);                                           // guarda a posição e o giro em relação à mão
    if (suporte === this.punho && coisa.malha.position.length() > coisa.raio + this.corpo.ajuste.perto) coisa.malha.position.set(0, 0, 0); // veio pelo raio
    this.memoria.esquecer(); this.tremer(0.5, 30); this.corpo.aoPegar?.(coisa);
  }
  /** Uma vez por quadro, antes de mexer no corpo. Guarda o centro de massa do OBJETO, visto do corpo: o centro de um taco anda bem mais do que a mão. */
  segurar(dt) {
    if (!this.presa) return;
    const { suporte, presa: { malha, centro = [0, 0, 0] } } = this; malha.updateMatrix();
    if (suporte.visible) this.memoria.guardar(this.corpo.t, new Vector3(...centro).applyMatrix4(malha.matrix.clone().premultiply(suporte.matrix)).toArray(), suporte.quaternion.clone().multiply(malha.quaternion).toArray()); // sem ver a mão, a pose congela
    if (this.confere > 0 && (this.confere -= dt) <= 0 && this.fonte.gamepad?.buttons?.[this.pegaCom === 'squeeze' ? 1 : 0]?.pressed === false) this.fechada = false; // voltou aberta
    if (!this.fechada) this.soltar();
  }
  soltar() {
    if (!this.presa) return;
    const { v, w } = this.memoria.soltar(this.corpo.t), coisa = this.presa;
    this.presa = null; this.corpo.largar(coisa, v, w);
  }
}
```

## O corpo (testado)

```js demo/vr.js#corpo
/** O corpo é um grupo com a câmera e as mãos dentro. Locomoção mexe no grupo; a câmera é da cabeça da pessoa, e o código nunca encosta nela. */
export class Corpo {
  constructor(renderer, camera, cena, { chao = [], coisas = [], ajuste = AJUSTE, locomocao = true, continuo = false, giroContinuo = false, andar = 1.5, alturaDoJogo = 1.65, comVinheta = true, podeIr = () => true } = {}) {
    Object.assign(this, { renderer, camera, cena, chao, coisas, ajuste, locomocao, continuo, giroContinuo, andar, alturaDoJogo, comVinheta, podeIr, t: 0, velocidade: new Vector3(), vinheta: new Vinheta(ajuste), casca: cascaDaVinheta(), olhos: { p: new Vector3(), q: new Quaternion() }, destino: null, piscada: 0, sentado: false, subida: 0, recentrou: false, guardadas: [], painel: null, botoes: [] });
    this.grupo = new Group(); this.grupo.add(camera); cena.add(this.grupo); camera.add(this.casca);
    this.linha = new Line(new BufferGeometry(), new LineBasicMaterial()); this.linha.frustumCulled = false; this.linha.visible = false; cena.add(this.linha);
    this.maos = [0, 1].map((i) => new Mao(this, i)); this.olhar();
    // A pessoa recentrou: a altura e o painel são refeitos no quadro seguinte, já com a pose nova.
    renderer.xr.addEventListener('sessionstart', () => renderer.xr.getReferenceSpace().addEventListener('reset', () => { this.recentrou = true; }));
  }
  /** Na sessão, camera.position é o olho ESQUERDO, e do quadro passado. A pose da cabeça só existe dentro do laço: guarde-a para quem perguntar em um evento de botão. */
  olhar() {
    const { xr } = this.renderer, quadro = xr.getFrame(), pose = quadro ? quadro.getViewerPose(xr.getReferenceSpace())?.transform : { position: this.camera.position, orientation: this.camera.quaternion };
    if (pose) { this.olhos.p.copy(pose.position); this.olhos.q.copy(pose.orientation); } // sem pose, o aparelho se perdeu: fica a última
  }
  /** Centro da cabeça, no mundo, e para onde ela está virada. Serve também dentro de um evento de botão. */
  cabeca() { return { p: this.grupo.localToWorld(this.olhos.p.clone()), frente: new Vector3(0, 0, -1).applyQuaternion(this.olhos.q).applyQuaternion(this.grupo.quaternion).setY(0).normalize() }; }
  por(p) { this.grupo.position.fromArray(p); this.grupo.updateMatrixWorld(true); }
  girar(graus) { this.por(girarEmVolta(this.grupo.position.toArray(), this.cabeca().p.toArray(), graus)); this.grupo.rotation.y += (graus * Math.PI) / 180; this.grupo.updateMatrixWorld(true); }
  teleportar(p) { this.por(levarCabecaA(this.grupo.position.toArray(), this.cabeca().p.toArray(), p.toArray(), this.subida)); this.piscada = 0.2; }
  /** Sentado, a pessoa vê da altura do jogo. Chame com ela olhando para a frente. */
  sentar(sim) {
    const subida = sim ? subirSentado(this.olhos.p.y, this.alturaDoJogo) : 0;
    for (const o of [this.grupo, this.painel]) if (o) o.position.y += subida - this.subida;    // o menu em que a pessoa escolheu isto sobe junto
    this.grupo.updateMatrixWorld(true); Object.assign(this, { sentado: sim, subida });
  }
  /** A fonte sumiu com algo na mão: a coisa fica parada onde estava, à espera da mesma mão. */
  guardar({ presa: coisa, fonte }) {
    this.guardadas.push({ coisa, lado: fonte.handedness, p: coisa.malha.position.clone(), q: coisa.malha.quaternion.clone(), resta: this.ajuste.guarda }); this.grupo.attach(coisa.malha);
  }
  devolver(mao) {
    const g = this.guardadas.find((x) => x.lado === mao.fonte.handedness);
    if (!g) return;
    this.guardadas = this.guardadas.filter((x) => x !== g); mao.suporte.add(g.coisa.malha); g.coisa.malha.position.copy(g.p); g.coisa.malha.quaternion.copy(g.q);
    g.coisa.mao = mao; Object.assign(mao, { presa: g.coisa, fechada: true, confere: 0.1 }); // o botão da fonte nova demora uns quadros para valer
  }
  /** Do espaço do corpo para o mundo, com a velocidade de quem está andando no analógico. */
  largar(coisa, v = [0, 0, 0], w = [0, 0, 0]) {
    const giro = this.grupo.quaternion; coisa.mao = null; this.cena.attach(coisa.malha);
    this.aoSoltar?.(coisa, new Vector3(...v).applyQuaternion(giro).add(this.velocidade), new Vector3(...w).applyQuaternion(giro));
  }
  /** Desenha o arco e devolve o ponto do chão em que ele bate, ou null. */
  mirar(mao) {
    const pontos = arco(mao.raio.getWorldPosition(new Vector3()).toArray(), mao.frente.toArray()).map((p) => new Vector3(...p)), raio = new Raycaster();
    let bate = null, k = 0;
    while (!bate && ++k < pontos.length) { const passo = pontos[k].clone().sub(pontos[k - 1]); raio.far = passo.length(); raio.set(pontos[k - 1], passo.normalize()); bate = raio.intersectObjects(this.chao)[0]; }
    const serve = !!bate && servePousar(bate.face.normal.clone().transformDirection(bate.object.matrixWorld).toArray(), 2);
    this.linha.geometry.setFromPoints(bate ? [...pontos.slice(0, k), bate.point] : pontos); this.linha.material.color.set(serve ? 0x66ddff : 0xff5544);
    return serve ? bate.point : null;
  }
  /** Uma vez por quadro, antes do render: t e dt em segundos. */
  passo(t, dt) {
    this.t = t; this.olhar();
    if (this.recentrou) { this.recentrou = false; this.sentar(this.sentado); if (this.painel) this.mostrar(this.painel, this.botoes, this.distancia); }
    for (const mao of this.maos) mao.segurar(dt);
    this.guardadas = this.guardadas.filter((g) => (g.resta -= dt) > 0 || this.largar(g.coisa)); // a mão não voltou: a coisa cai
    this.velocidade.set(0, 0, 0); let girando = false;
    for (const mao of this.maos) {
      const [x, y] = mao.analogico, anda = this.continuo && mao.fonte?.handedness === 'left';
      mao.procurar();
      if (!this.locomocao) continue;                                        // em AR, a sala é a de verdade: o corpo não anda nem gira
      if (anda) {                                                           // velocidade cheia ou zero: rampa de aceleração enjoa mais
        const n = Math.hypot(x, y), f = this.cabeca().frente;
        if (n > this.ajuste.solta) this.velocidade.set(-f.z * x - f.x * y, 0, f.x * x - f.z * y).multiplyScalar(this.andar / n);
        continue;
      }
      const semPassos = Math.abs(x) > Math.max(this.ajuste.solta, Math.abs(y)) ? -Math.sign(x) * this.ajuste.porSegundo * dt : 0;
      const graus = mao.mirando ? 0 : this.giroContinuo ? semPassos : mao.giro.passo(x, y);
      if (graus) { this.girar(graus); girando = this.giroContinuo; }
      if (y < -this.ajuste.vira && !this.maos.some((m) => m.mirando)) mao.mirando = true;
      if (!mao.mirando) continue;
      this.destino = this.mirar(mao);
      if (Math.hypot(x, y) < this.ajuste.solta) { mao.mirando = false; if (this.destino) this.teleportar(this.destino); }
    }
    this.linha.visible = this.maos.some((m) => m.mirando);
    const { p } = this.cabeca(), leva = this.velocidade.clone().multiplyScalar(dt), move = leva.lengthSq() > 0 && this.podeIr(p, p.clone().add(leva));
    if (move) this.por(this.grupo.position.clone().add(leva).toArray()); else this.velocidade.set(0, 0, 0);
    const { angulo, escuro } = this.casca.material.uniforms;
    angulo.value = this.vinheta.passo((move || girando) && this.comVinheta, dt);
    escuro.value = Math.min(1, (this.piscada = Math.max(0, this.piscada - dt)) / 0.1); // preto por 0,1 s e abre em 0,1 s
    this.casca.visible = angulo.value < this.ajuste.aberta || escuro.value > 0;                // aberta, não custa nada
    const mirados = this.maos.map((m) => m.apontado());
    for (const b of this.botoes) b.malha.scale.setScalar(mirados.includes(b) ? 1.08 : 1);        // o que o gatilho vai apertar cresce
  }
  /** Abre o painel no mundo, na frente de quem olha. Ele fica lá: painel preso na cabeça incomoda e não deixa olhar em volta. botoes: [{ malha, aoClicar }] */
  mostrar(painel, botoes = [], distancia = 1.5) {
    const { p, frente } = this.cabeca(); this.esconder(); Object.assign(this, { painel, botoes, distancia });
    painel.position.fromArray(painelNaFrente(p.toArray(), frente.toArray(), distancia)); painel.lookAt(p); this.cena.add(painel);
  }
  esconder() { this.painel?.removeFromParent(); Object.assign(this, { painel: null, botoes: [] }); }
}
```

## O menu (testado)

O raio de qualquer mão aponta, e o gatilho ou a pinça aperta. O botão mirado cresce. Serve também um painel seu: passe a `corpo.mostrar` a malha e a lista de `{ malha, aoClicar }`.

```js demo/vr.js#menu
/** Um botão embaixo do outro, para corpo.mostrar(painel, botoes). A `distancia` metros, a letra tem 1,5 grau e o botão, 4 de altura. opcoes: [[texto, aoClicar], ...] */
export function menu(opcoes, distancia = 1.5) {
  const alto = emMetros(4, distancia), painel = new Group();
  const botoes = opcoes.map(([texto, aoClicar], i) => {
    const tela = Object.assign(document.createElement('canvas'), { width: 768, height: 128 }), g = tela.getContext('2d');
    g.fillStyle = '#1c2733'; g.fillRect(0, 0, 768, 128); g.fillStyle = '#ffffff'; g.font = '48px sans-serif'; g.textBaseline = 'middle'; g.fillText(texto, 32, 64, 704);
    const malha = new Mesh(new PlaneGeometry(alto * 6, alto), new MeshBasicMaterial({ map: Object.assign(new CanvasTexture(tela), { colorSpace: SRGBColorSpace }) }));
    malha.position.y = ((opcoes.length - 1) / 2 - i) * alto * 1.25; painel.add(malha);
    return { malha, aoClicar };
  });
  return { painel, botoes };
}
```

## A vinheta (testado)

```js demo/vr.js#vinheta
/** Casca preta em volta da cabeça, com um furo. O ângulo sai da direção do pixel vista de CADA olho: o frustum de cada um é torto, e um círculo no meio da tela cairia fora do centro da vista. */
export function cascaDaVinheta() {
  const casca = new Mesh(new SphereGeometry(0.5, 32, 16), new ShaderMaterial({
    uniforms: { angulo: { value: 90 }, escuro: { value: 0 } }, side: BackSide, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec3 v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); v = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float angulo, escuro; varying vec3 v;
      void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, max(escuro, smoothstep(angulo, angulo + 10.0, degrees(acos(-normalize(v).z))))); }`,
  }));
  casca.renderOrder = 999; casca.frustumCulled = false; casca.visible = false;
  return casca;
}
```

## AR: superfície, âncora e luz

Entre com `modo: 'immersive-ar'` e `extras: ['hit-test', 'anchors', 'light-estimation']`. Crie o `Corpo` com `locomocao: false`: andar ou girar pelo analógico descolaria o jogo da sala.

```js
// src/ar.js
/** Acha o chão e a mesa de verdade, e prende coisas neles. Crie depois de entrar. */
export class Superficie {
  /** marca: a malha que mostra onde vai pousar. pai: corpo.grupo, que é o espaço do rastreamento, e não a cena. */
  constructor(renderer, pai, marca) {
    Object.assign(this, { renderer, pai, marca, fonte: null, espera: null, presas: new Map() });
    marca.matrixAutoUpdate = false; marca.visible = false; pai.add(marca);
  }
  async comecar() {
    const sessao = this.renderer.xr.getSession();
    this.fonte = await sessao.requestHitTestSource({ space: await sessao.requestReferenceSpace('viewer') }); // sai do meio da vista
    sessao.addEventListener('end', () => { this.fonte = null; this.presas.clear(); });
  }
  /** Prende no próximo quadro: createAnchor só aceita um acerto do quadro que está rodando. */
  prender(malha) { this.espera = malha; }
  /** Dentro do laço, com o frame que setAnimationLoop entrega no segundo argumento. */
  passo(frame) {
    if (!frame || !this.fonte) return;
    const ref = this.renderer.xr.getReferenceSpace(), acerto = frame.getHitTestResults(this.fonte)[0], pose = acerto?.getPose(ref);
    this.marca.visible = !!pose;
    if (pose) { this.marca.matrix.fromArray(pose.transform.matrix); this.marca.matrixWorldNeedsUpdate = true; }
    if (pose && this.espera) {
      const malha = this.espera; this.espera = null; this.pai.add(malha); this.por(malha, pose);
      acerto.createAnchor?.().then((a) => this.presas.set(a, malha), () => {}); // sem âncora, ele fica, e escorrega quando o aparelho corrige o mapa
    }
    for (const [ancora, malha] of this.presas) {
      const p = frame.trackedAnchors.has(ancora) ? frame.getPose(ancora.anchorSpace, ref) : null;
      malha.visible = !!p; if (p) this.por(malha, p);        // perdida: esconder é melhor do que flutuar no lugar errado
    }
  }
  por(malha, { transform }) { malha.position.copy(transform.position); malha.quaternion.copy(transform.orientation); }
}
```

Quem chama `prender` é o `select` da sessão: toque na tela no celular, gatilho no controle, pinça nos dedos.

```js
// depois de entrar em AR; `marca` e `novaMesa` são do seu jogo
const lugar = new Superficie(renderer, corpo.grupo, marca); await lugar.comecar();
renderer.xr.getSession().addEventListener('select', () => {
  if (marca.visible && !corpo.maos.some((m) => m.presa)) lugar.prender(novaMesa()); // quem estava arrastando algo não quer outra mesa
});
// e no laço, que recebe o quadro: renderer.setAnimationLoop((ms, quadro) => { ...; lugar.passo(quadro); renderer.render(cena, camera); });
```

- **Luz do lugar:** `new XREstimatedLight(renderer)`, de `three/addons/webxr/XREstimatedLight.js`. Ponha na cena no evento `estimationstart`, tire no `estimationend`, e apague as suas luzes nesse meio tempo. Conferido no código do 0.188; não foi executado, porque o emulador não estima luz.
- **Fundo:** cor em `scene.background` some sozinha em AR. Céu em textura, não: ele cobre a câmera. Use `scene.background = null`.
- **Sombra:** um plano com `ShadowMaterial` na superfície achada é o que faz o objeto encostar no chão.

## Testar sem o aparelho

O iwer põe um Quest de mentira no navegador, antes do jogo. Com `npm i -D iwer playwright` e o jogo aberto em `npx vite`:

```js
// prova-vr.mjs, executado à parte: node prova-vr.mjs http://localhost:5173
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 320 } });
p.on('console', (m) => console.log(m.type(), m.text())); p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.addInitScript({ path: 'node_modules/iwer/build/iwer.js' });
await p.addInitScript(() => {
  window.xr = new IWER.XRDevice(IWER.metaQuest3);
  xr.installRuntime({ forceInstall: true });                 // o Chromium já traz um navigator.xr, sem aparelho nenhum
  xr.stereoEnabled = true; xr.position.set(0, 1.65, 0);
});
await p.goto(process.argv[2]);
await p.click('#entrar');                                    // o clique de verdade: sem ele, a sessão é recusada
await p.waitForFunction(() => window.__jogo?.renderer.xr.isPresenting);
console.log(await p.evaluate(async () => {                   // window.__jogo é o gancho do seu jogo: { renderer, corpo }
  const { renderer, corpo } = __jogo, mao = xr.controllers.right, z = mao.position.z;
  const quadro = () => new Promise((ok) => renderer.xr.getSession().requestAnimationFrame(ok));
  let saiu = null; corpo.aoSoltar = (coisa, v) => { saiu = v.length(); };
  mao.position.set(0.2, 1.2, -0.45); for (let i = 0; i < 5; i++) await quadro();   // onde está a bola
  mao.updateButtonValue('squeeze', 1); for (let i = 0; i < 3; i++) await quadro();
  const pegou = corpo.maos.some((m) => m.presa), t0 = await quadro();
  for (let t = t0; t - t0 < 300; t = await quadro()) mao.position.z = -0.45 - 3 * (t - t0) / 1000;  // 3 m/s
  mao.updateButtonValue('squeeze', 0); await quadro(); await quadro();
  mao.updateAxes('thumbstick', 1, 0); await quadro(); await quadro();
  return { taxa: renderer.xr.getSession().frameRate, pegou, saiu, giro: corpo.grupo.rotation.y * 180 / Math.PI };
}));
await p.screenshot({ path: 'vr.png' });                      // os dois olhos, lado a lado
await b.close();
```

Aqui saiu `{ taxa: 90, pegou: true, saiu: 3.4, giro: -30 }`. A mão ia a 3 m/s, e a bola variou de 2,9 a 4: sem placa de vídeo, o quadro atrasa e o relógio oscila. O número serve para achar 0 ou 100, e não 10% de erro.

Prove também o que interrompe. Com a bola na mão, `xr.updateVisibilityState('visible-blurred')` abre o menu do sistema, e `'visible'` fecha; `xr.controllers.right.connected = false` some com a mão. Na volta, aperte de novo, porque o iwer zera o botão. Aqui a bola continuou na mão nos dois casos, e `session.end()` com o menu aberto devolveu o jogo rodando à tela comum.

Para AR, some `@iwer/sem`: `xr.installSEM(IWER_SEM.SyntheticEnvironmentModule)` e `xr.sem.loadEnvironment(json)`, com uma das salas da pasta `captures/` do pacote. Foi assim que a `Superficie` achou o chão, prendeu uma caixa e a escondeu quando a âncora sumiu.

## Publicar

- **HTTPS.** Fora dele, `navigator.xr` não existe; `localhost` vale. No headset, abra pelo cabo (`adb reverse tcp:5173 tcp:5173`) ou com um certificado.
- **Dentro de um iframe**, a página de fora precisa de `allow="xr-spatial-tracking"`. Sem isso, `isSessionSupported` responde `false`, e `requestSession` dá `SecurityError`.
- **Onde abre:** Chrome no Android desde a 79, e o navegador dos Quest. Firefox e Safari do iPhone, não ([dados do MDN](https://github.com/mdn/browser-compat-data/blob/main/api/XRSystem.json), abertos em 30/12/2026). O jogo precisa funcionar na tela comum, ou dizer isso com clareza.
- O resto do caminho está em `web-publish`.

## Só no navegador

- **`camera.position` na sessão é o olho esquerdo, do quadro passado.** Medido no iwer: 31,5 mm para o lado. Para a cabeça, use `corpo.cabeca()`.
- **Mexer na câmera não faz nada.** O `renderer.xr` a sobrescreve a cada quadro. Mexa no grupo em que ela está.
- **Controle 0 não é a mão esquerda.** Leia `fonte.handedness`, e de novo a cada `connected`.
- **Desenhar os dedos com `renderer.xr.getHand(i)` congela o punho.** No three.js 0.188, com a mão rastreada, o [WebXRController](https://github.com/mrdoob/three.js/blob/r188/src/renderers/webxr/WebXRController.js) atualiza as juntas ou o punho, nunca os dois (código lido em 30/12/2026). A coisa presa em `getControllerGrip(i)` ficaria parada no ar. Prenda na junta `wrist` da mão, ou no raio.
- **`EffectComposer` deixa o headset preto.** Medido no iwer com o 0.188: com o composer, nada chega à sessão; com `renderer.render`, a cena volta. Na sessão, desenhe direto, e faça a cena funcionar sem bloom nem AO.
- **`WebGLRenderer` desenha a cena uma vez por olho:** duas malhas viraram quatro chamadas. Junte malhas (`draw-call-batching`) antes de cortar triângulos.
- **Foveated rendering já nasce no máximo** (`renderer.xr.setFoveation(1)`). Texto borrado na borda? Baixe para 0,5 e meça.
- **HTML não aparece no headset.** Menu vira malha: textura de canvas em um plano, ou texto 3D.
- O código cria uns vetores por quadro. Se o perfil mostrar coleta de lixo, reaproveite-os.
