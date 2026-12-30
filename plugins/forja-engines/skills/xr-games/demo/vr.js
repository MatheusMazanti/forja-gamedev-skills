// Corpo, mãos, locomoção, vinheta e painel para WebXR com three.js. A conta está em ../scripts/xr.mjs; aqui fica o que precisa da cena.
import { BackSide, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, Quaternion, Raycaster, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { AJUSTE, Arremesso, arco, escolher, girarEmVolta, GiroEmPassos, levarCabecaA, painelNaFrente, servePousar, Vinheta } from '../scripts/xr.mjs';

// trecho: vinheta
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
// fim: vinheta

// trecho: mao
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
// fim: mao

// trecho: corpo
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
// fim: corpo
