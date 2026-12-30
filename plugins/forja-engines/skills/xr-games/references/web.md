# VR e AR no navegador, com WebXR e three.js

**Prova:** executado no three.js 0.188, com mãos de mentira (`demo/vr.js`, em `visual.mjs xr-games`). Os blocos sem arquivo de origem não foram executados pela bancada: rodaram à parte, em 30/12/2026, em uma sessão de verdade do WebXR emulada pelo [iwer](https://www.npmjs.com/package/iwer) 2.10, com Playwright 1.66. Nada rodou em um headset.

Copie dois arquivos: `scripts/xr.mjs`, a conta, e `demo/vr.js`, o corpo e as mãos. O three.js entrega sessão, câmera por olho e poses. Locomoção, pegar e conforto são seus.

## Entrar

```js
// entrar.js
import { escolherTaxa } from './xr.mjs';

/** Chame dentro do clique: fora dele, o navegador recusa. modo: 'immersive-vr' ou 'immersive-ar'. */
export async function entrar(renderer, { modo = 'immersive-vr', extras = [], taxa = 90, aoPausar = () => {} } = {}) {
  const sessao = await navigator.xr.requestSession(modo, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'layers', ...extras] });
  await renderer.xr.setSession(sessao);
  // Vários aparelhos começam em 72 Hz. Peça a maior taxa que o SEU jogo sustenta. Fora do navegador da Meta, a lista não existe.
  const nova = escolherTaxa(sessao.supportedFrameRates, taxa);
  if (nova && nova !== sessao.frameRate) await sessao.updateTargetFrameRate(nova).catch(() => {});
  // Menu do sistema aberto: o jogo continua na tela, sem controles. Pause.
  sessao.addEventListener('visibilitychange', () => aoPausar(sessao.visibilityState !== 'visible'));
  return sessao;
}
```

```js
// jogo.js: `cena`, `piso`, `bola` e `simular` são do seu jogo
const renderer = new WebGLRenderer({ antialias: true });   // MSAA: serrilhado cintila muito mais em um headset
renderer.xr.enabled = true;
const camera = new PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 100); camera.position.set(0, 1.65, 0); // só vale na tela comum
const corpo = new Corpo(renderer, camera, cena, { chao: [piso], coisas: [{ malha: bola, raio: 0.05 }] }); // espada: ponha também centro: [x, y, z], o de massa, na malha
corpo.aoPegar = ({ malha }) => { /* tire o corpo da física, ou deixe-o cinemático */ };
corpo.aoSoltar = ({ malha }, velocidade, giro) => { /* devolva à física com os dois, em m/s e rad/s */ };

let antes = 0, pausado = false;
renderer.setAnimationLoop((ms) => {                        // e não requestAnimationFrame: quem dá o ritmo na sessão é o aparelho
  const t = ms / 1000, dt = Math.min(t - antes, 0.05); antes = t;
  if (!pausado) { corpo.passo(t, dt); simular(dt); }
  renderer.render(cena, camera);
});
if (await navigator.xr?.isSessionSupported('immersive-vr')) botao.hidden = false;
botao.onclick = () => entrar(renderer, { aoPausar: (p) => { pausado = p; } });
```

Botão lateral, ou pinça dos dedos, pega. Analógico para o lado gira. Para a frente mira, e soltar teleporta. Com `continuo: true`, o analógico esquerdo passa a andar. `corpo.podeIr = (de, para) => ...` segura quem atravessaria a parede. `corpo.mostrar(malha)` abre um painel.

## As mãos (testado)

```js demo/vr.js#mao
/** Uma entrada do WebXR: o raio que aponta, o punho que segura, e o que está preso nele. */
export class Mao {
  constructor(corpo, i) {
    const xr = corpo.renderer.xr;
    Object.assign(this, { corpo, raio: xr.getController(i), punho: xr.getControllerGrip(i), fonte: null, presa: null, destaque: null, mirando: false, giro: new GiroEmPassos(corpo.ajuste), memoria: new Arremesso(corpo.ajuste) });
    corpo.grupo.add(this.raio, this.punho);
    // O índice não diz a mão, e ele troca quando a pessoa larga o controle e usa os dedos: guarde a fonte e leia handedness dela.
    this.raio.addEventListener('connected', (e) => { this.fonte = e.data; });
    this.raio.addEventListener('disconnected', () => { this.soltar(); this.fonte = null; this.mirando = false; });
    // Controle pega no botão lateral. Dedo não tem botão lateral: a pinça chega como select.
    for (const tipo of ['squeeze', 'select']) {
      this.raio.addEventListener(`${tipo}start`, () => { if (this.pegaCom === tipo) this.pegar(); });
      this.raio.addEventListener(`${tipo}end`, () => { if (this.pegaCom === tipo) this.soltar(); });
    }
  }
  get pegaCom() { return this.fonte?.hand ? 'select' : 'squeeze'; }
  /** O analógico, no mapa xr-standard. Para a frente é negativo. */
  get analogico() { const e = this.fonte?.gamepad?.axes ?? []; return [e[2] ?? 0, e[3] ?? 0]; }
  tremer(forca, ms) { this.fonte?.gamepad?.hapticActuators?.[0]?.pulse(forca, ms); }
  /** O que ela pegaria agora. Destaque isto na tela antes de a pessoa apertar. */
  procurar() {
    const p = this.punho.getWorldPosition(new Vector3()), frente = new Vector3(0, 0, -1).applyQuaternion(this.raio.getWorldQuaternion(new Quaternion()));
    const novo = this.presa ? null : escolher({ p: p.toArray(), frente: frente.toArray() }, this.corpo.coisas.map((c) => Object.assign(c, { p: c.malha.getWorldPosition(new Vector3()).toArray(), livre: !c.mao })), this.destaque);
    if (novo && novo !== this.destaque) this.tremer(0.2, 15);
    this.destaque = novo;
  }
  pegar() {
    this.procurar();
    if (!this.destaque) return;
    Object.assign(this, { presa: this.destaque, destaque: null }); this.presa.mao = this;
    this.punho.attach(this.presa.malha);                                   // guarda a posição e o giro em relação à mão
    if (this.presa.malha.position.length() > this.presa.raio + this.corpo.ajuste.perto) this.presa.malha.position.set(0, 0, 0); // veio pelo raio
    this.memoria.esquecer(); this.tremer(0.5, 30); this.corpo.aoPegar?.(this.presa);
  }
  /** Uma vez por quadro, antes de mexer no corpo. Guarda o centro de massa do OBJETO, visto do corpo: o centro de um taco anda bem mais do que a mão. */
  lembrar(t) {
    if (!this.presa || !this.punho.visible) return;                        // atrás da cabeça as câmeras perdem a mão, e a pose congela
    const m = this.presa.malha; m.updateMatrix();
    const pose = m.matrix.clone().premultiply(this.punho.matrix), p = new Vector3(...(this.presa.centro ?? [0, 0, 0])).applyMatrix4(pose);
    this.memoria.guardar(t, p.toArray(), this.punho.quaternion.clone().multiply(m.quaternion).toArray());
  }
  soltar() {
    if (!this.presa) return;
    const { v, w } = this.memoria.soltar(), solta = this.presa, giro = this.corpo.grupo.quaternion;
    this.presa = solta.mao = null; this.corpo.cena.attach(solta.malha);
    // Do espaço do corpo para o mundo, com a velocidade de quem está andando no analógico.
    this.corpo.aoSoltar?.(solta, new Vector3(...v).applyQuaternion(giro).add(this.corpo.velocidade), new Vector3(...w).applyQuaternion(giro));
  }
}
```

## O corpo (testado)

```js demo/vr.js#corpo
/** O corpo é um grupo com a câmera e as mãos dentro. Locomoção mexe no grupo; a câmera é da cabeça da pessoa, e o código nunca encosta nela. */
export class Corpo {
  constructor(renderer, camera, cena, { chao = [], coisas = [], ajuste = AJUSTE, locomocao = true, continuo = false, andar = 1.5, comVinheta = true, podeIr = () => true } = {}) {
    Object.assign(this, { renderer, camera, cena, chao, coisas, ajuste, locomocao, continuo, andar, comVinheta, podeIr, velocidade: new Vector3(), vinheta: new Vinheta(ajuste), casca: cascaDaVinheta(), olhos: { p: new Vector3(), q: new Quaternion() }, destino: null, piscada: 0 });
    this.grupo = new Group(); this.grupo.add(camera); cena.add(this.grupo); camera.add(this.casca);
    this.linha = new Line(new BufferGeometry(), new LineBasicMaterial()); this.linha.frustumCulled = false; this.linha.visible = false; cena.add(this.linha);
    this.maos = [0, 1].map((i) => new Mao(this, i)); this.olhar();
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
  teleportar(p) { this.por(levarCabecaA(this.grupo.position.toArray(), this.cabeca().p.toArray(), p.toArray())); this.piscada = 0.2; }
  /** Desenha o arco e devolve o ponto do chão em que ele bate, ou null. */
  mirar(mao) {
    const sai = mao.raio.getWorldPosition(new Vector3()), frente = new Vector3(0, 0, -1).applyQuaternion(mao.raio.getWorldQuaternion(new Quaternion()));
    const pontos = arco(sai.toArray(), frente.toArray()).map((p) => new Vector3(...p)), raio = new Raycaster();
    let bate = null, k = 0;
    while (!bate && ++k < pontos.length) { const passo = pontos[k].clone().sub(pontos[k - 1]); raio.far = passo.length(); raio.set(pontos[k - 1], passo.normalize()); bate = raio.intersectObjects(this.chao)[0]; }
    const serve = !!bate && servePousar(bate.face.normal.clone().transformDirection(bate.object.matrixWorld).toArray(), 2);
    this.linha.geometry.setFromPoints(bate ? [...pontos.slice(0, k), bate.point] : pontos); this.linha.material.color.set(serve ? 0x66ddff : 0xff5544);
    return serve ? bate.point : null;
  }
  /** Uma vez por quadro, antes do render: t e dt em segundos. */
  passo(t, dt) {
    this.velocidade.set(0, 0, 0); this.olhar();
    for (const mao of this.maos) mao.lembrar(t);
    for (const mao of this.maos) {
      const [x, y] = mao.analogico, anda = this.continuo && mao.fonte?.handedness === 'left';
      mao.procurar();
      if (!this.locomocao) continue;                                        // em AR, a sala é a de verdade: o corpo não anda nem gira
      if (anda) {                                                           // velocidade cheia ou zero: rampa de aceleração enjoa mais
        const n = Math.hypot(x, y), f = this.cabeca().frente;
        if (n > this.ajuste.solta) this.velocidade.set(-f.z * x - f.x * y, 0, f.x * x - f.z * y).multiplyScalar(this.andar / n);
        continue;
      }
      const graus = mao.mirando ? 0 : mao.giro.passo(x, y);
      if (graus) this.girar(graus);
      if (y < -this.ajuste.vira && !this.maos.some((m) => m.mirando)) mao.mirando = true;
      if (!mao.mirando) continue;
      this.destino = this.mirar(mao);
      if (Math.hypot(x, y) < this.ajuste.solta) { mao.mirando = false; if (this.destino) this.teleportar(this.destino); }
    }
    this.linha.visible = this.maos.some((m) => m.mirando);
    const { p } = this.cabeca(), leva = this.velocidade.clone().multiplyScalar(dt), move = leva.lengthSq() > 0 && this.podeIr(p, p.clone().add(leva));
    if (move) this.por(this.grupo.position.clone().add(leva).toArray()); else this.velocidade.set(0, 0, 0);
    const { angulo, escuro } = this.casca.material.uniforms;
    angulo.value = this.vinheta.passo(move && this.comVinheta, dt);
    escuro.value = Math.min(1, (this.piscada = Math.max(0, this.piscada - dt)) / 0.1); // preto por 0,1 s e abre em 0,1 s
    this.casca.visible = angulo.value < this.ajuste.aberta || escuro.value > 0;                // aberta, não custa nada
  }
  /** Abre o painel no mundo, na frente de quem olha. Ele fica lá: painel preso na cabeça incomoda e não deixa olhar em volta. */
  mostrar(painel, distancia = 1.5) {
    const { p, frente } = this.cabeca();
    painel.position.fromArray(painelNaFrente(p.toArray(), frente.toArray(), distancia)); painel.lookAt(p); this.cena.add(painel);
  }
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
// ar.js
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

Aqui saiu `{ taxa: 90, pegou: true, saiu: 3.4, giro: -30 }`. A mão ia a 3 m/s, e a bola variou de 2,9 a 4: sem placa de vídeo, o quadro atrasa e o relógio oscila. O número serve para achar 0 ou 100, e não 10% de erro. Para AR, some `@iwer/sem`: `xr.installSEM(IWER_SEM.SyntheticEnvironmentModule)` e `xr.sem.loadEnvironment(json)`, com uma das salas da pasta `captures/` do pacote. Foi assim que a `Superficie` achou o chão, prendeu uma caixa e a escondeu quando a âncora sumiu.

## Publicar

- **HTTPS.** Fora dele, `navigator.xr` não existe; `localhost` vale. No headset, abra pelo cabo (`adb reverse tcp:5173 tcp:5173`) ou com um certificado.
- **Dentro de um iframe**, a página de fora precisa de `allow="xr-spatial-tracking"`. Sem isso, `isSessionSupported` responde `false`, e `requestSession` dá `SecurityError`.
- **Onde abre:** Chrome no Android desde a 79, e o navegador dos Quest. Firefox e Safari do iPhone, não ([dados do MDN](https://github.com/mdn/browser-compat-data/blob/main/api/XRSystem.json), abertos em 30/12/2026). O jogo precisa funcionar na tela comum, ou dizer isso com clareza.
- O resto do caminho está em `web-publish`.

## Só no navegador

- **`camera.position` na sessão é o olho esquerdo, do quadro passado.** Medido no iwer: 31,5 mm para o lado. Para a cabeça, use `corpo.cabeca()`.
- **Mexer na câmera não faz nada.** O `renderer.xr` a sobrescreve a cada quadro. Mexa no grupo em que ela está.
- **Controle 0 não é a mão esquerda.** Leia `fonte.handedness`, e de novo a cada `connected`.
- **`EffectComposer` deixa o headset preto.** Medido no iwer com o 0.188: com o composer, nada chega à sessão; com `renderer.render`, a cena volta. Na sessão, desenhe direto, e faça a cena funcionar sem bloom nem AO.
- **`WebGLRenderer` desenha a cena uma vez por olho:** duas malhas viraram quatro chamadas. Junte malhas (`draw-call-batching`) antes de cortar triângulos.
- **Foveated rendering já nasce no máximo** (`renderer.xr.setFoveation(1)`). Texto borrado na borda? Baixe para 0,5 e meça.
- **HTML não aparece no headset.** Menu vira malha: textura de canvas em um plano, ou texto 3D.
- O código cria uns vetores por quadro. Se o perfil mostrar coleta de lixo, reaproveite-os.
