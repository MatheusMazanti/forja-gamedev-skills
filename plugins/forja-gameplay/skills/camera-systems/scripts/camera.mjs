#!/usr/bin/env node
// Seguimento de câmera independente do FPS: zona morta, antecipação, amortecimento crítico, plataforma 2D e perseguição de veículo.   Uso: node camera.mjs --teste
// Nada aqui supõe a unidade: posição, velocidade e `tela` vão todas em pixels ou todas em metros. Só os números de perseguir() e enquadrar() são de carro, em metros.

/** Mola com amortecimento crítico: chega rápido e não passa do ponto. estado = { v: 0 }; tempo ≈ segundos até alcançar. */
export function seguir(atual, alvo, estado, tempo, dt) {
  const w = 2 / Math.max(1e-4, tempo), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = atual - alvo, t = (estado.v + w * d) * dt;
  estado.v = (estado.v - w * t) * e;
  return alvo + (d + t) * e;
}
/** Dentro da zona morta a câmera não se mexe; fora dela, segue só o excesso. */
export const zonaMorta = (camera, alvo, meia) => (Math.abs(alvo - camera) <= meia ? camera : alvo - Math.sign(alvo - camera) * meia);
/** FOV que abre com a velocidade. */
export const fovPorVelocidade = (v, vmax, min = 60, max = 78) => min + (max - min) * Math.min(1, Math.max(0, v / vmax)) ** 1.5;
/** Personagem a pé, um eixo: zona morta, antecipação e mola na posição. cam: { x, mola: { v: 0 } }. */
// trecho: a-pe
/** tela: quanto a câmera mostra neste eixo. vmax: a velocidade máxima dele. Na mesma unidade da posição: 480 px e 220 px/s, ou 18 m e 6 m/s. */
export function acompanhar(cam, jogador, dt, { tela, vmax, tempo = 0.3, frente = 0.15, morta = 0.02 }) {
  if (!(tela > 0 && vmax > 0)) throw new Error('acompanhar() precisa de tela e vmax, na unidade da posição');
  const max = frente * tela, segundos = max / vmax, antecipar = (velocidade) => Math.max(-max, Math.min(max, velocidade * segundos));
  const alvo = zonaMorta(cam.x, jogador.x + antecipar(jogador.vx), morta * tela) + jogador.vx * tempo; // a mola fica velocidade × tempo para trás: isto devolve
  cam.x = seguir(cam.x, alvo, cam.mola, tempo, dt); // a velocidade da mola fica guardada em cam.mola.v
}
// fim: a-pe

// trecho: altura
/** Vertical de plataforma, com y para baixo. cam: { y, chao, molaY: { v: 0 } }. jogador.y é o pé, e não a cabeça. tela: a altura que a câmera mostra. */
export function acompanharAltura(cam, jogador, dt, { tela, calma = 0.4, rapida = 0.1 }) {
  const { y, noChao } = jogador, folga = 0.4 * tela;      // precisa ser mais que a altura do pulo
  const caindo = !noChao && y > cam.chao, voando = y < cam.chao - folga; // passou do último chão, para baixo; ou subiu mais que um pulo
  if (voando) cam.chao = y + folga;                       // trampolim, elevador: a tela sobe junto
  else if (noChao || caindo) {
    if (y < cam.chao - 0.01 * tela) cam.tempo = calma;    // pousou mais alto: a tela sobe devagar. A folga é para o pé que treme ao pousar
    cam.chao = y;
  }
  if (caindo || voando) cam.tempo = rapida;               // sem isto, ele sai da tela
  const junto = caindo || voando ? jogador.vy * rapida : 0; // devolve o atraso da mola, como na horizontal
  cam.y = seguir(cam.y, cam.chao + junto, cam.molaY, cam.tempo ?? calma, dt);
}
// fim: altura

/** Câmera de plataforma 2D inteira. O exemplo está em pixels do mundo, com y para baixo, como no Canvas. */
// trecho: plataforma
export const novaCamera = ({ x, y }) => ({ x, y, chao: y, mola: { v: 0 }, molaY: { v: 0 } });

/** jogador: { x: o meio do corpo, y: o pé, vx, vy, noChao }. vista: { l, a }, o que a tela mostra. fase: { l, a }. Devolve o canto de cima à esquerda da tela. */
export function enquadrarPlataforma(cam, jogador, dt, vista, fase, { vmax, chaoNaTela = 0.66 }) {
  if (Math.hypot(jogador.x - cam.x, jogador.y - cam.y) > 2 * vista.l) Object.assign(cam, novaCamera(jogador)); // teleporte: corta, em vez de deslizar
  acompanhar(cam, jogador, dt, { tela: vista.l, vmax });
  acompanharAltura(cam, jogador, dt, { tela: vista.a });
  const caber = (v, sobra, lado) => (sobra < 0 ? sobra * lado : Math.max(0, Math.min(v, sobra))); // nunca mostra o lado de fora da fase
  return { x: caber(cam.x - vista.l / 2, fase.l - vista.l, 0.5), y: caber(cam.y - vista.a * chaoNaTela, fase.a - vista.a, 1) }; // fase menor que a tela: no meio, e encostada embaixo
}
// fim: plataforma

/** Veículo: amortece o ângulo e o recuo no referencial do alvo, e a posição sai deles. alvo: { x, z, ang, vx, vz } já interpolado, com a frente em (cos ang, sen ang) e a velocidade nos eixos do mundo. */
// trecho: perseguir
export function perseguir(cam, alvo, dt, { tempo = 0.25, recuo = 6, folga = 1.5, altura = 2.2, olhar = 0.4, vmax = 64, caminho = 0.5, pancada = 0.1 } = {}) {
  const curto = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // pelo lado curto, senão ela dá a volta ao cruzar 180°
  const desvio = curto(Math.atan2(alvo.vz, alvo.vx) - alvo.ang); // na derrapagem, o bico aponta para um lado, e o carro vai para o outro
  const peso = Math.abs(desvio) < 1.5 ? caminho * Math.min(1, Math.hypot(alvo.vx, alvo.vz) / 14) : 0; // de ré e parado, vale só o bico
  const falta = curto(alvo.ang + desvio * peso - cam.ang);
  cam.ang = seguir(cam.ang, cam.ang + falta, cam.molaAng, tempo, dt);
  const rapidez = Math.min(1, Math.hypot(alvo.vx, alvo.vz) / vmax);
  cam.recuo = seguir(cam.recuo, recuo + folga * rapidez, cam.molaRecuo, tempo, dt); // recua um pouco com a velocidade, até a folga
  cam.x = alvo.x - Math.cos(cam.ang) * cam.recuo;
  cam.y = (alvo.y ?? 0) + altura;
  cam.z = alvo.z - Math.sin(cam.ang) * cam.recuo;
  cam.vx = seguir(cam.vx, alvo.vx, cam.molaVx, pancada, dt); cam.vz = seguir(cam.vz, alvo.vz, cam.molaVz, pancada, dt); // na batida a velocidade muda em um quadro: crua, ela viraria a câmera até 20° de uma vez
  cam.mira = { x: alvo.x + cam.vx * olhar, z: alvo.z + cam.vz * olhar }; // para onde apontar
}
export const novaPerseguicao = (alvo, recuo = 6) => ({ x: alvo.x, y: 0, z: alvo.z, ang: alvo.ang, vx: alvo.vx, vz: alvo.vz, recuo, molaAng: { v: 0 }, molaRecuo: { v: 0 }, molaVx: { v: 0 }, molaVz: { v: 0 } });
// fim: perseguir

/** Leva o resultado para a câmera do three.js, uma vez por quadro, depois de perseguir(). */
// trecho: enquadrar
export function enquadrar(camera, cam, alvo) {
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(cam.mira.x, alvo.y ?? 0, cam.mira.z); // na altura do carro
  camera.fov = fovPorVelocidade(Math.hypot(cam.vx, cam.vz), 64); // em m/s: 60° parado, 78° a 64 m/s (230 km/h)
  camera.updateProjectionMatrix(); // sem isto, o FOV novo não aparece
}
// fim: enquadrar

/** A câmera de plataforma, em pixels, com o personagem de character-controller jogando de verdade: 480 × 270 px de tela, 220 px/s, pulo de 72 px. */
async function testarPlataforma(certo, perto) {
  const P = await import(new URL('../../character-controller/scripts/plataforma.mjs', import.meta.url)).catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; });
  if (!P) return console.log('sem character-controller ao lado: a câmera de plataforma não foi conferida');
  const vista = { l: 480, a: 270 }, fase = { l: 12000, a: 4000 }, NADA = { direcao: 0, apertou: false, segura: false }, corpo = 32;
  const cena = (blocos, x, pe, hz) => {
    const p = P.novoPersonagem(x, pe - corpo), mover = P.moverEmBlocos(blocos, 16, corpo), q = () => ({ x: p.x + 8, y: p.y + corpo, vx: p.vx, vy: p.vy, noChao: p.noChao }), cam = novaCamera(q());
    const r = { p, cam, topos: [], pes: [], alturas: [], canto: null };
    r.rodar = (segundos, entrada) => { for (let i = 0; i < Math.round(segundos * hz); i++) { P.passo(p, typeof entrada === 'function' ? entrada(i) : entrada, 1 / hz, mover); const j = q(); r.canto = enquadrarPlataforma(cam, j, 1 / hz, vista, fase, { vmax: 220 }); r.pes.push(j.y - r.canto.y); r.alturas.push(cam.y); } return r; };
    return r;
  };
  for (const hz of [30, 60, 240]) {
    const chao = [{ x: 0, y: 3000, l: 12000, a: 1000 }], pulo = (i) => ({ ...NADA, apertou: i === 0, segura: true });
    const corre = cena(chao, 5000, 3000, hz); corre.rodar(2, { ...NADA, direcao: 1 });
    perto((corre.cam.x - corre.p.x - 8) / vista.l, 0.13, 0.012, `em pixels, fração da tela que a câmera vai à frente de quem corre, a ${hz} Hz`);
    perto((corre.p.x + 8 - corre.canto.x) / vista.l, 0.37, 0.012, `correndo para a direita, fração da tela entre a beira esquerda e o personagem, a ${hz} Hz`);
    corre.rodar(2, { ...NADA, direcao: -1 }); perto((corre.p.x + 8 - corre.cam.x) / vista.l, 0.13, 0.012, `em pixels, fração da tela à frente depois de virar, a ${hz} Hz`);
    const pula = cena(chao, 5000, 3000, hz).rodar(1, pulo); certo(pula.alturas.every((y) => y === 3000), `o pulo de 72 px mexeu a tela, a ${hz} Hz`);
    // Sobe em um bloco de 64 px: a tela sobe só depois do pouso, sem passar do ponto.
    const degrau = cena([...chao, { x: 5030, y: 2936, l: 400, a: 64 }], 5000, 3000, hz); degrau.rodar(0.35, (i) => ({ ...pulo(i), direcao: 1 })); certo(degrau.cam.y === 3000, `a tela subiu antes do pouso, a ${hz} Hz`);
    degrau.rodar(1.6, NADA); certo(degrau.p.y === 2936 - corpo && Math.abs(degrau.cam.y - 2936) < 1 && Math.min(...degrau.alturas) > 2935.9, `a tela não subiu depois do pouso, a ${hz} Hz: ${degrau.cam.y.toFixed(1)}`);
    // Queda de 100 blocos, a 720 px/s: a câmera desce junto, e o pé fica onde estava na tela. A exceção do "espere o pouso".
    const cai = cena([...chao, { x: 4000, y: 1400, l: 1016, a: 32 }], 5000, 1400, hz); cai.rodar(3.2, { ...NADA, direcao: 1 });
    certo(cai.p.noChao && cai.p.y === 3000 - corpo, 'a queda do teste não chegou ao chão'); const [alto, baixo] = [Math.min(...cai.pes) / 270, Math.max(...cai.pes) / 270];
    certo(alto > 0.58 && baixo < 0.7, `na queda longa, o pé saiu do lugar na tela, a ${hz} Hz: de ${(alto * 100).toFixed(0)} a ${(baixo * 100).toFixed(0)}% da altura`);
    // Trampolim de 800 px/s, que sobe 288 px: a cabeça continua dentro da tela.
    const voa = cena(chao, 5000, 3000, hz); voa.rodar(0.1, NADA); Object.assign(voa.p, { vy: -800, noChao: false }); voa.pes.length = 0; voa.rodar(1.4, NADA);
    certo(Math.min(...voa.pes) > corpo, `no trampolim, a cabeça saiu da tela, a ${hz} Hz: pé a ${Math.min(...voa.pes).toFixed(0)} px do topo`);
    // Muitas engines assentam o corpo uma fração de pixel acima de onde ele bateu. Isso não é pousar mais alto.
    const treme = novaCamera({ x: 0, y: 0 }); let y = 0; for (let i = 0; i < hz; i++) { y += 720 / hz; acompanharAltura(treme, { y, vy: 720, noChao: false }, 1 / hz, { tela: 270 }); }
    let passou = 0; for (let i = 0; i < hz; i++) { acompanharAltura(treme, { y: y - 0.05, vy: 0, noChao: true }, 1 / hz, { tela: 270 }); passou = Math.max(passou, treme.y - y); }
    certo(passou < 25, `o pé que treme ao pousar fez a câmera passar ${passou.toFixed(0)} px do chão, a ${hz} Hz`);
    // Depois da queda, a mola volta a ser calma: pousar 64 px acima sobe a tela devagar, e não com a pressa da queda.
    const subiu = treme.y; for (let i = 0; i < Math.round(0.1 * hz); i++) acompanharAltura(treme, { y: y - 64, vy: 0, noChao: true }, 1 / hz, { tela: 270 });
    certo((subiu - treme.y) / 64 < 0.2, `depois de uma queda, a tela subiu depressa no pouso seguinte, a ${hz} Hz: ${((subiu - treme.y) / 0.64).toFixed(0)}% em 0,1 s`);
    // Borda da fase e volta ao ponto de salvamento.
    const canto = cena(chao, 20, 3000, hz).rodar(0.5, { ...NADA, direcao: -1 }); certo(canto.canto.x === 0, 'a câmera mostrou o lado de fora da fase');
    const curta = enquadrarPlataforma(novaCamera({ x: 50, y: 100 }), { x: 50, y: 100, vx: 0, vy: 0, noChao: true }, 1 / hz, vista, { l: 320, a: 160 }, { vmax: 220 }); certo(curta.x === -80 && curta.y === -110, `fase menor que a tela devia ficar no meio e embaixo: ${curta.x}, ${curta.y}`);
    const morre = cena(chao, 9000, 3000, hz); morre.rodar(0.5, { ...NADA, direcao: 1 }); Object.assign(morre.p, { x: 1000, vx: 0 }); morre.rodar(1 / hz, NADA); perto(morre.cam.x, 1008, 1, 'a volta ao poste deslizou em vez de cortar');
  }
}

async function testar() {
  const falhas = [], certo = (c, m) => { if (!c) falhas.push(m); }, perto = (v, alvo, folga, m) => certo(Math.abs(v - alvo) < folga, `${m}: ${v.toFixed(3)}, esperado ${alvo}`);
  // A mola contra o lerp por quadro, 0,3 s depois de o alvo pular 10 m. O valor exato da mola crítica é 10 × (1 − 3,4 × e^−2,4) = 6,92.
  const rodar = (fps) => { let x = 0, maior = 0; const s = { v: 0 }; for (let i = 0; i < fps * 2; i++) { x = seguir(x, 10, s, 0.25, 1 / fps); maior = Math.max(maior, x); if (i === Math.round(fps * 0.3) - 1) s.aos = x; } return [s.aos, maior]; };
  const [a, ma] = rodar(30), [b, mb] = rodar(240);
  perto(a, 6.915, 0.02, 'a mola depende do FPS, a 30'); perto(b, 6.915, 0.02, 'a mola depende do FPS, a 240'); certo(Math.max(ma, mb) <= 10.0001 && Math.min(ma, mb) > 9.99, 'a mola passou do alvo ou não chegou nele');
  const ingenuo = (fps, segundos = 0.3) => { let x = 0; for (let i = 0; i < fps * segundos; i++) x += (10 - x) * 0.1; return x; }, demora = (fps) => { let x = 0, n = 0; for (; x < 9; n++) x += (10 - x) * 0.1; return n / fps; };
  perto(ingenuo(30), 6.13, 0.01, 'lerp por quadro a 30'); perto(ingenuo(240), 9.99, 0.01, 'lerp por quadro a 240'); perto(demora(60) / demora(240), 4, 1e-9, 'quantas vezes o lerp é mais rápido a 240 que a 60');
  certo(zonaMorta(0, 0.4, 0.5) === 0 && zonaMorta(0, 2, 0.5) === 1.5 && zonaMorta(0, -2, 0.5) === -1.5 && zonaMorta(10, 10.4, 0.5) === 10 && zonaMorta(10, 12, 0.5) === 11.5, 'zona morta');
  certo(fovPorVelocidade(0, 50) === 60 && fovPorVelocidade(99, 50) === 78, 'FOV fora da faixa'); perto(fovPorVelocidade(32, 64), 66.4, 0.1, 'FOV a meia velocidade');
  // A mola na posição do mundo fica para trás cerca de velocidade × tempo.
  for (const [v, tempo, atras] of [[6, 0.15, 0.87], [64, 0.25, 15.5]]) { let cam = 0, x = 0; const m = { v: 0 }; for (let i = 0; i < 600; i++) { x += v / 60; cam = seguir(cam, x, m, tempo, 1 / 60); } perto(x - cam, atras, 0.1, `a ${v} m/s, metros que a mola na posição fica para trás`); }
  // A pé, nas duas unidades: a mesma corrida, com a tela de 18 m e com a de 480 px, enquadra igual. Nenhum número da função pode ter unidade.
  for (const fps of [30, 60, 240]) {
    const correrAPe = (tela, vmax) => {
      const cam = { x: 0, mola: { v: 0 } }, eu = { x: tela * 0.015, vx: 0 }, onde = [], ate = (vx, segundos) => { eu.vx = vx; for (let i = 0; i < fps * segundos; i++) { eu.x += vx / fps; acompanhar(cam, eu, 1 / fps, { tela, vmax }); onde.push(cam.x / tela); } return (cam.x - eu.x) / tela; };
      ate(0, 1); const parada = cam.x; return { parada, frentes: [ate(vmax, 3), -ate(-vmax, 3), ate(vmax / 2, 3)], arranque: ate(3 * vmax, 3), onde };
    };
    const m = correrAPe(18, 6), px = correrAPe(480, 220 * 480 / 18 / (220 / 6)); // a mesma cena, 26,7 vezes maior
    certo(m.parada === 0 && px.parada === 0, 'a câmera andou com o jogador dentro da zona morta');
    certo(m.onde.every((v, i) => Math.abs(v - px.onde[i]) < 1e-9), 'a pé, a câmera em pixels enquadra diferente da em metros');
    for (const f of m.frentes.slice(0, 2)) perto(f, 0.13, 0.008, `a pé, metros que a câmera vai à frente do jogador, em fração da tela, a ${fps} FPS`);
    perto(m.arranque, 0.13, 1.1 / fps, `antecipação sem limite, a três vezes a velocidade máxima e ${fps} FPS`);
  }
  let queixa = ''; try { acompanhar({ x: 0, mola: { v: 0 } }, { x: 0, vx: 0 }, 1 / 60, { tela: 480 }); } catch (e) { queixa = e.message; } certo(/precisa de tela e vmax/.test(queixa), 'acompanhar() sem vmax não reclamou');
  if (!falhas.length) await testarPlataforma(certo, perto); // com a mola quebrada, tudo aqui reprova junto e esconde a causa
  // Carro parado: nada se mexe, desde o primeiro quadro. Muito acima da velocidade máxima, o recuo para na folga.
  const vaga = { x: 5, z: -2, ang: 1, vx: 0, vz: 0 }, cf = novaPerseguicao(vaga); perseguir(cf, vaga, 1 / 60); const onde = [cf.x, cf.y, cf.z]; for (let i = 0; i < 60; i++) perseguir(cf, vaga, 1 / 60);
  certo(cf.y === 2.2 && Math.hypot(cf.x - onde[0], cf.y - onde[1], cf.z - onde[2]) < 1e-9 && Math.abs(cf.recuo - 6) < 1e-9, 'a câmera se mexeu com o carro parado');
  const foguete = { ...vaga, vx: 200 }; for (let i = 0; i < 300; i++) perseguir(cf, foguete, 1 / 60); perto(cf.recuo, 7.5, 0.01, 'recuo a 200 m/s');
  // Batida: de 64 m/s a zero em um quadro. A mola do recuo traz a câmera de volta aos poucos, em vez de pular 1,5 m.
  let antes = cf.recuo, pulo = 0; for (let i = 0; i < 60; i++) { perseguir(cf, vaga, 1 / 60); const d = Math.hypot(cf.x - vaga.x, cf.z - vaga.z); pulo = Math.max(pulo, Math.abs(d - antes)); antes = d; }
  certo(pulo < 0.15, `na batida, a câmera pulou ${pulo.toFixed(2)} m em um quadro`); perto(antes, 6, 0.02, 'metros até o carro, 1 s depois da batida');
  // enquadrar() em uma câmera que segue a regra do three.js: o FOV só vale depois de updateProjectionMatrix().
  for (const [vx, vz, fov, y] of [[0, 0, 60], [0, 32, 66.36, 3], [-45.25, 45.25, 78, 3]]) {
    const pos = [], foco = [], camera = { fov: 0, valendo: 0, position: { set: (...p) => pos.push(...p) }, lookAt: (...p) => foco.push(...p), updateProjectionMatrix() { this.valendo = this.fov; } }, carro = { x: 5, y, z: -2, ang: 1, vx, vz }, c = novaPerseguicao(carro);
    perseguir(c, carro, 1 / 60); enquadrar(camera, c, carro); perto(camera.valendo, fov, 0.02, `FOV que vale a ${Math.hypot(vx, vz).toFixed(0)} m/s`);
    certo(`${pos}` === `${[c.x, c.y, c.z]}` && `${foco}` === `${[c.mira.x, y ?? 0, c.mira.z]}`, `enquadrar() não pôs a câmera em cam e a mira na altura do carro: ${pos} olhando para ${foco}`);
  }
  const curto = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Corrida: arranca até 64 m/s (230 km/h), faz uma curva e freia. A distância até o carro fica na faixa pedida, de 6 a 7,5 m.
  const correr = (fps) => {
    const alvo = { x: 0, y: 3, z: 0, ang: 0, vx: 0, vz: 0 }, cam = novaPerseguicao(alvo), dt = 1 / fps; let min = 99, max = 0, atraso = 0, rumo = 0, mira, erroMira = 0, aFrente = 0, aos16;
    for (let i = 0; i < fps * 20; i++) {
      const t = i * dt, v = t < 8 ? t * 8 : t < 16 ? 64 : Math.max(0, 64 - (t - 16) * 20); if (t > 10 && t < 13) rumo += 1.4 * dt; // 1,4 rad/s: passa de 180° no meio da curva
      alvo.ang = curto(rumo); // de -180° a 180°, como as engines devolvem
      alvo.vx = Math.cos(alvo.ang) * v; alvo.vz = Math.sin(alvo.ang) * v; alvo.x += alvo.vx * dt; alvo.z += alvo.vz * dt;
      perseguir(cam, alvo, dt); const d = Math.hypot(alvo.x - cam.x, alvo.z - cam.z); min = Math.min(min, d); max = Math.max(max, d); atraso = Math.max(atraso, Math.abs(curto(alvo.ang - cam.ang)));
      if ((alvo.x - cam.x) * Math.cos(alvo.ang) + (alvo.z - cam.z) * Math.sin(alvo.ang) < 5) aFrente++; // 5 m: o carro sempre bem à frente dela
      if (i === fps * 2) aos16 = d; if (i === Math.round(fps * 14)) mira = cam.mira; if (i === Math.round(fps * 14.4)) erroMira = Math.hypot(alvo.x - mira.x, alvo.z - mira.z);
    }
    return { min, max, atraso, erroMira, aFrente, aos16, altura: cam.y - alvo.y };
  };
  for (const fps of [30, 60, 240]) {
    const r = correr(fps); certo(r.min > 5.99 && r.max < 7.51, `a câmera ficou para trás em alta velocidade: de ${r.min.toFixed(1)} a ${r.max.toFixed(1)} m do carro a ${fps} FPS`);
    certo(r.max > 7.45 && r.aos16 > 6.2 && r.aos16 < 6.4, `a câmera não recua conforme a velocidade: ${r.aos16.toFixed(2)} m a 16 m/s e ${r.max.toFixed(2)} m a 64 m/s`);
    certo(r.aFrente === 0, `a câmera não ficou atrás do carro em ${r.aFrente} quadros a ${fps} FPS`); perto(r.altura, 2.2, 1e-9, 'altura da câmera sobre o carro');
    certo(r.atraso > 0.2 && r.atraso < 0.5, `na curva, a câmera deveria abrir um pouco e não dar a volta ao cruzar 180°: ${r.atraso.toFixed(2)} rad`);
    certo(r.erroMira < 1, `a câmera não aponta para onde o carro vai estar: erro de ${r.erroMira.toFixed(1)} m`); // mira de 0,4 s antes, com o carro virado e em velocidade constante
  }
  const alvo = { x: 0, z: 0, ang: 0, vx: 0, vz: 0 }, cam = novaPerseguicao(alvo); for (let i = 0; i < 300; i++) { alvo.ang += 0.8 / 60; perseguir(cam, alvo, 1 / 60); }
  perto((alvo.ang - cam.ang) * 180 / Math.PI, 11.1, 0.2, 'graus que a câmera abre em curva de 0,8 rad/s');
  // Com o carro de vehicle-handling, a velocidade precisa ir para os eixos do mundo. 15 s de curva, de parado: até onde a mira erra a posição do carro 0,4 s depois.
  const falou = [], { log } = console; console.log = (...x) => falou.push(x);
  const carro = await import(new URL('../../vehicle-handling/scripts/carro.mjs', import.meta.url)).catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; });
  console.log = log; certo(!falou.length, 'importar carro.mjs no jogo rodou o autoteste dele');
  if (carro) {
    const errar = (converter) => { const c = carro.novo(), cam = novaPerseguicao(c), miras = []; let pior = 0; for (let i = 0; i < 900; i++) { carro.passo(c, { gas: 0.4, freio: 0, direcao: 0.5, mao: false }); perseguir(cam, converter(c), 1 / 60); miras.push(cam.mira); if (i >= 24) pior = Math.max(pior, Math.hypot(c.x - miras[i - 24].x, c.z - miras[i - 24].z)); } return pior; };
    perto(errar(carro.noMundo), 1.18, 0.05, 'com noMundo, metros entre a mira e o carro'); perto(errar((c) => c), 12.8, 0.4, 'sem noMundo, metros entre a mira e o carro');
    // Derrapagem segurada em uns 30°, a 90 km/h. Na tela, quantos graus separam o carro do lugar onde ele vai estar 1 s depois.
    const saida = (caminho) => {
      const c = { ...carro.novo(), vx: 25 }, cam = novaPerseguicao(c), anda = []; let antes = 0;
      for (let i = 0; i < 170; i++) {
        const a = -carro.deriva(c); carro.passo(c, { gas: 1, freio: 0, direcao: carro.limitar((38 - a) / 12 - (a - antes) * 1.2, 1), mao: a < 12 }); antes = a;
        const k = 25 / Math.hypot(c.vx, c.vz); c.vx *= k; c.vz *= k; const m = carro.noMundo(c); perseguir(cam, m, 1 / 60, { caminho }); anda.push({ x: m.x, z: m.z, a, cam: { x: cam.x, z: cam.z } });
      }
      const agora = anda[100], logo = anda[160], ang = (p) => Math.atan2(p.z - agora.cam.z, p.x - agora.cam.x) * 180 / Math.PI;
      certo(agora.a > 25, `a derrapagem do teste não derrapou: ${agora.a.toFixed(0)}°`); return Math.abs(ang(logo) - ang(agora));
    };
    // Raspada no muro a 25 m/s: a velocidade muda em um quadro, e a câmera não pode virar de uma vez.
    const b = await import(new URL('../../vehicle-handling/scripts/batida.mjs', import.meta.url)), giros = [30, 60, 90].map((graus) => {
      const c = { ...carro.novo(), ang: graus * Math.PI / 180, vx: 25 }, cam = novaPerseguicao(carro.noMundo(c)); let antes = null, pior = 0, cru = 0, foi = carro.noMundo(c); c.x = -12 * Math.cos(c.ang); c.z = -12 * Math.sin(c.ang);
      for (let i = 0; i < 150; i++) {
        carro.passo(c, { gas: 1, freio: 0, direcao: 0, mao: false }); b.baterNoMuro(c, (x, z) => ({ nx: 0, nz: -1, dist: 3 - z })); const m = carro.noMundo(c); perseguir(cam, m, 1 / 60);
        const d = [cam.mira.x - cam.x, -cam.y, cam.mira.z - cam.z], n = Math.hypot(...d), olha = d.map((v) => v / n); if (antes && i > 12) pior = Math.max(pior, Math.acos(Math.min(1, olha[0] * antes[0] + olha[1] * antes[1] + olha[2] * antes[2])) * 180 / Math.PI); antes = olha; cru = Math.max(cru, Math.hypot(m.vx - foi.vx, m.vz - foi.vz)); foi = m;
      }
      return { pior, cru };
    });
    certo(giros.every((g) => g.cru > 8 && g.pior < 3), `na batida, a câmera virou de uma vez: ${giros.map((g) => g.pior.toFixed(1)).join(', ')} graus em um quadro`);
    const [so, meio] = [saida(0), saida(0.5)];
    certo(so < 3 && meio > 9, `na derrapagem, o carro tapa a saída da curva: ${meio.toFixed(0)}° entre os dois, e ${so.toFixed(0)}° com caminho em 0`);
  } else console.log('sem vehicle-handling ao lado: a mira com aquele carro não foi conferida');
  // De ré, a velocidade aponta para trás: a câmera fica atrás do bico, e não vai para a frente do carro.
  const re = { x: 0, z: 0, ang: 0, vx: -12, vz: 0.5 }, cr = novaPerseguicao(re); for (let i = 0; i < 120; i++) perseguir(cr, re, 1 / 60);
  certo(Math.abs(cr.ang) < 1e-6, `de ré, a câmera saiu de trás do carro: ${(cr.ang * 180 / Math.PI).toFixed(0)}°`);
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: depois de 0,3 s, a 30 e 240 FPS: mola ${a.toFixed(2)} e ${b.toFixed(2)}; lerp por quadro ${ingenuo(30).toFixed(2)} e ${ingenuo(240).toFixed(2)}`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('camera.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node camera.mjs --teste');
}
