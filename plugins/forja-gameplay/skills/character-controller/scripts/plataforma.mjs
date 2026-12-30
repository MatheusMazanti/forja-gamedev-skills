#!/usr/bin/env node
// Personagem de plataforma 2D para jogos web: pulo por altura e tempo, tolerância de borda, memória do botão, pulo variável,
// plataforma que só segura quem vem de cima e desvio de quina quando a cabeça raspa em um bloco.
// Sem dependências: serve para Canvas, Phaser, PixiJS ou three.js. y cresce para baixo, como na tela.
// Uso: import { passo, novoPersonagem, moverEmBlocos } from './plataforma.mjs'
//      node plataforma.mjs --teste      joga sozinho a 30, 60, 144 e 240 Hz e confere cada número

// trecho: personagem
export const AJUSTES = {
  velocidade: 220,    // px/s
  ateMaxima: 0.10,    // s, de parado à máxima
  ateParar: 0.08,     // s
  paraVirar: 0.08,    // s, da máxima de um lado à do outro
  altura: 72,         // px do pulo
  ateTopo: 0.36,      // s
  queda: 0.28,        // s: menor que a subida
  alturaMinima: 22,   // px, soltando o botão cedo
  borda: 0.10,        // s em que ainda dá para pular depois de sair do chão
  memoria: 0.12,      // s em que o botão apertado cedo continua valendo
  quedaMaxima: 720,   // px/s
};
export const novoPersonagem = (x = 0, y = 0) => ({ x, y, vx: 0, vy: 0, noChao: false, naVazada: false, descendo: false, virando: false, pulando: false, tBorda: 0, tBotao: 0 });

const rumoA = (v, alvo, max) => v < alvo ? Math.min(v + max, alvo) : Math.max(v - max, alvo);

/** Um passo fixo. entrada: { direcao: -1 a 1, apertou, segura, baixo }. mover(p, dx, dy) desloca, trata a colisão e devolve { chao, teto, vazada }. */
export function passo(p, entrada, dt, mover, a = AJUSTES) {
  const alvo = entrada.direcao * a.velocidade;
  if (entrada.direcao * p.vx < 0) p.virando = true; // vale até a máxima do outro lado, e não só até o zero
  else if (!entrada.direcao || p.vx === alvo) p.virando = false;
  const tempo = !entrada.direcao ? a.ateParar : p.virando ? a.paraVirar / 2 : a.ateMaxima;
  p.vx = rumoA(p.vx, alvo, a.velocidade / tempo * dt);

  const gSobe = 2 * a.altura / a.ateTopo ** 2, gDesce = 2 * a.altura / a.queda ** 2;
  p.tBorda = p.noChao ? a.borda : p.tBorda - dt;
  p.tBotao = entrada.apertou ? a.memoria : p.tBotao - dt;
  if (p.noChao) p.pulando = false;
  p.descendo = Boolean(entrada.baixo) && p.naVazada && p.tBotao > 0; // baixo + pulo: desce da plataforma vazada, em vez de pular
  if (p.descendo) p.tBorda = p.tBotao = 0;
  if (p.tBotao > 0 && p.tBorda > 0) {
    p.vy = -gSobe * a.ateTopo;
    p.tBotao = p.tBorda = 0; // sem zerar os dois, um aperto vira dois pulos
    p.pulando = true;
  }
  if (p.pulando && !entrada.segura) p.vy = Math.max(p.vy, -Math.sqrt(2 * gSobe * a.alturaMinima)); // soltou cedo: pulo curto

  const antes = p.vy;
  p.vy = Math.min(p.vy + (p.vy < 0 ? gSobe : gDesce) * dt, a.quedaMaxima);
  const bateu = mover(p, p.vx * dt, (antes + p.vy) / 2 * dt); // média das duas velocidades: a altura sai igual em qualquer taxa
  p.noChao = bateu.chao;
  p.naVazada = Boolean(bateu.vazada);
  if (bateu.chao || (bateu.teto && p.vy < 0)) p.vy = 0;
}
// fim: personagem

// trecho: blocos
const FIO = 1e-6; // encostar não é entrar, mesmo com o erro de arredondamento
/** Colisão com retângulos { x, y, l, a, vazada } (canto de cima à esquerda). Um eixo por vez, senão o personagem prende na quina.
 *  vazada: true só segura quem vem de cima. quina: até quanto a cabeça pode raspar em um bloco e ainda passar ao lado dele. */
export const moverEmBlocos = (blocos, largura, altura, quina = largura / 4) => (p, dx, dy) => {
  const toca = (b) => p.x < b.x + b.l - FIO && p.x + largura > b.x + FIO && p.y < b.y + b.a - FIO && p.y + altura > b.y + FIO;
  const entrou = (b) => !b.vazada && toca(b), pesAntes = p.y + altura;
  const bateu = { chao: false, teto: false, vazada: false };
  p.x += dx;
  for (const b of blocos) if (entrou(b)) { p.x = dx > 0 ? b.x - largura : b.x + b.l; p.vx = 0; }
  p.y += dy;
  if (dy < 0) { // a cabeça raspou? Tenta sair pelo lado mais perto, e o pulo continua
    const x = p.x, saidas = blocos.filter(entrou).flatMap((b) => [b.x - largura, b.x + b.l]).filter((s) => Math.abs(s - x) <= quina + FIO);
    for (const s of saidas.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))) { p.x = s; if (!blocos.some(entrou)) return bateu; }
    p.x = x;
  }
  for (const b of blocos) if (entrou(b)) {
    if (dy > 0) { p.y = b.y - altura; bateu.chao = true; } else { p.y = b.y + b.a; bateu.teto = true; }
  }
  // As vazadas ficam por último: com um pé no bloco cheio e outro nela, ele está no cheio, e baixo + pulo pula.
  if (dy > 0 && !p.descendo) for (const b of blocos) if (b.vazada && pesAntes <= b.y + FIO && toca(b)) { p.y = b.y - altura; bateu.chao = bateu.vazada = true; }
  return bateu;
};
// fim: blocos

function testar() {
  const conferir = (ok, caso) => { if (!ok) { console.error(`FALHOU: ${caso}`); process.exitCode = 1; } };
  const perto = (a, b, folga) => Math.abs(a - b) <= folga;
  const chao = [{ x: -5000, y: 0, l: 10000, a: 50 }];
  const NADA = { direcao: 0, apertou: false, segura: false };
  for (const hz of [30, 60, 144, 240]) {
    const dt = 1 / hz, novo = (blocos = chao) => { const p = novoPersonagem(0, -32), mover = moverEmBlocos(blocos, 16, 32); for (let i = 0; i < 3; i++) passo(p, NADA, dt, mover); return { p, mover }; };
    const pular = (quadrosSegurando, blocos) => {
      const { p, mover } = novo(blocos); let topo = p.y, tTopo = 0, t = 0;
      passo(p, { direcao: 0, apertou: true, segura: true }, dt, mover); t += dt;
      for (let i = 1; i < hz * 2 && !(p.noChao && i > 2); i++) { if (p.y < topo) { topo = p.y; tTopo = t; } passo(p, { direcao: 0, apertou: false, segura: i < quadrosSegurando }, dt, mover); t += dt; }
      return { altura: -32 - topo, tTopo, total: t };
    };
    const cheio = pular(999), curto = pular(1);
    conferir(perto(cheio.altura, 72, 0.6), `altura do pulo a ${hz} Hz: ${cheio.altura.toFixed(1)} px`);
    conferir(perto(cheio.tTopo, 0.36, dt) && perto(cheio.total, 0.64, 2 * dt), `tempo do pulo a ${hz} Hz: topo ${cheio.tTopo.toFixed(3)} s, total ${cheio.total.toFixed(3)} s`);
    conferir(curto.altura > 21 && curto.altura < 22 + 400 * dt, `altura do pulo curto a ${hz} Hz: ${curto.altura.toFixed(1)} px`); // no passo do aperto, a subida ainda é a cheia: 400 px/s
    const { p, mover } = novo(), quando = (direcao, chegou) => { let t = 0; while (!chegou() && t < 1) { passo(p, { ...NADA, direcao }, dt, mover); t += dt; } return t; };
    const arranca = quando(1, () => p.vx === 220), vira = quando(-1, () => p.vx === -220), para = quando(0, () => p.vx === 0);
    conferir(perto(arranca, 0.10, dt) && perto(para, 0.08, dt), `tempo de arrancada e parada a ${hz} Hz: ${arranca.toFixed(3)} e ${para.toFixed(3)} s`);
    conferir(perto(vira, 0.08, dt) && vira < arranca + dt / 2, `tempo da virada a ${hz} Hz: ${vira.toFixed(3)} s`);
    // Sai andando da plataforma e aperta 0,06 s depois: ainda pula. Com 0,2 s, não.
    const daBorda = (espera) => { const q = novo([{ x: -300, y: 0, l: 316, a: 50 }]); while (q.p.noChao) passo(q.p, { ...NADA, direcao: 1 }, dt, q.mover); for (let t = 0; t < espera - dt / 2; t += dt) passo(q.p, NADA, dt, q.mover); passo(q.p, { direcao: 0, apertou: true, segura: true }, dt, q.mover); return q.p.vy < 0; };
    conferir(daBorda(0.06) && !daBorda(0.2), `tolerância de borda a ${hz} Hz`);
    // Aperta 0,08 s antes de pousar: o pulo sai sozinho no pouso, uma vez só, mesmo com teto baixo.
    const teto = [...chao, { x: -5000, y: -90, l: 10000, a: 50 }], q = novo(teto); let pulos = 0, eraChao = false;
    q.p.y = -40; q.p.noChao = false; q.p.tBorda = 0; q.p.vy = 60;
    for (let i = 0; i < hz; i++) { const pisava = q.p.noChao; passo(q.p, { direcao: 0, apertou: i === 0, segura: true }, dt, q.mover); if (pisava && q.p.pulando) pulos++; eraChao = q.p.noChao; }
    conferir(pulos === 1 && eraChao, `memória do botão a ${hz} Hz: ${pulos} pulo(s)`);
    // No chão, com o teto 4 px acima da cabeça, ele pousa antes de a memória acabar. Um aperto continua valendo um pulo só.
    const b = novo([...chao, { x: -5000, y: -86, l: 10000, a: 50 }]); let vezes = 0;
    for (let i = 0; i < hz / 2; i++) { const pisava = b.p.noChao; passo(b.p, { direcao: 0, apertou: i === 0, segura: true }, dt, b.mover); if (pisava && b.p.pulando) vezes++; }
    conferir(vezes === 1, `pulos por aperto sob teto baixo a ${hz} Hz: ${vezes}`);
    // Corre contra uma parede de cada lado: para nela sem tremer nem subir.
    const w = novo([...chao, { x: 60, y: -200, l: 20, a: 200 }, { x: -80, y: -200, l: 20, a: 200 }]);
    for (const [direcao, x] of [[1, 44], [-1, -60]]) {
      for (let i = 0; i < hz; i++) passo(w.p, { ...NADA, direcao }, dt, w.mover);
      conferir(w.p.x === x && w.p.noChao, `parede a ${hz} Hz: parou em ${w.p.x}, e não em ${x}`);
    }
    // Plataforma vazada 48 px acima do chão: atravessa subindo e andando, pousa nela, e só desce com baixo + pulo.
    const PULA = { direcao: 0, apertou: true, segura: true }, DESCE = { ...PULA, baixo: true }, rodar = (q, entrada, segundos, depois = { ...entrada, apertou: false }) => { let topo = q.p.y; for (let i = 0; i < Math.round(segundos * hz); i++) { passo(q.p, i ? depois : entrada, dt, q.mover); topo = Math.min(topo, q.p.y); } return topo; };
    const vazada = { x: -40, y: -48, l: 96, a: 4, vazada: true }, v = novo([...chao, vazada]);
    const topo = rodar(v, PULA, 1);
    conferir(perto(-32 - topo, 72, 0.6) && v.p.y === -80 && v.p.noChao, `pulou por baixo da plataforma vazada a ${hz} Hz: subiu ${(-32 - topo).toFixed(1)} px e parou em ${v.p.y}, esperado 72 e -80`);
    rodar(v, { ...NADA, baixo: true }, 0.5); conferir(v.p.y === -80, `caiu da plataforma vazada só com baixo, a ${hz} Hz`);
    const sobe = rodar(v, DESCE, 0.6); conferir(v.p.y === -32 && v.p.noChao && sobe >= -80, `baixo + pulo na plataforma vazada a ${hz} Hz: parou em ${v.p.y}, esperado -32, sem subir`);
    conferir(rodar(v, DESCE, 0.3) < -90, `baixo + pulo no chão cheio deixou de pular, a ${hz} Hz`);
    const lado = novo([...chao, { x: 40, y: -20, l: 30, a: 4, vazada: true }]); rodar(lado, { ...NADA, direcao: 1 }, 0.6);
    conferir(lado.p.x > 70 && lado.p.y === -32, `a plataforma vazada barrou quem vinha andando, a ${hz} Hz: parou em ${lado.p.x.toFixed(0)}`);
    const meio = novo([...chao, { x: 8, y: -48, l: 60, a: 48 }, { x: -60, y: -48, l: 68, a: 4, vazada: true }]); Object.assign(meio.p, { x: 0, y: -81 }); rodar(meio, NADA, 0.2);
    conferir(meio.p.y === -80 && rodar(meio, DESCE, 0.3) < -140, `com um pé no bloco cheio e outro na vazada, baixo + pulo devia pular, a ${hz} Hz`);
    const escada = novo([...chao, vazada, { ...vazada, y: -96 }]); Object.assign(escada.p, { y: -129 }); rodar(escada, NADA, 0.2); rodar(escada, DESCE, 0.5);
    conferir(escada.p.y === -80, `ao descer de uma vazada, a de baixo não segurou, a ${hz} Hz: parou em ${escada.p.y}, esperado -80`);
    // Queda na velocidade máxima, de 24 alturas diferentes, em uma plataforma de 2 px: segura, enquanto o corpo for mais alto que o passo.
    const segurou = (altura, vazada) => Array.from({ length: 24 }, (_, k) => { const q = novoPersonagem(0, -900 - k), m = moverEmBlocos([{ x: -50, y: 0, l: 100, a: 2, vazada }], 16, altura); for (let i = 0; i < hz * 2 && !q.noChao; i++) passo(q, NADA, dt, m); return q.noChao; });
    conferir([...segurou(32, true), ...segurou(32, false)].every(Boolean), `a queda atravessou uma plataforma fina a ${hz} Hz`);
    if (hz === 30) conferir(segurou(16, true).includes(false), 'o texto diz que um corpo de 16 px pode atravessar a plataforma fina a 30 Hz');
    // Bloco 20 px acima da cabeça. A quina: com 3 px por baixo dele, o personagem desvia e sobe tudo; com 6, bate a cabeça.
    for (const [cobre, x, altura, caso] of [[3, 3, 72, 'a quina não deixou passar'], [6, 0, 20, 'a quina deixou passar demais']]) for (const de of [-1, 1]) {
      const q = novo([...chao, { x: de < 0 ? cobre - 40 : 16 - cobre, y: -72, l: 40, a: 20 }]), foi = -32 - rodar(q, PULA, 0.4);
      conferir(perto(foi, altura, 0.6) && perto(q.p.x, -de * x, 1e-6), `${caso} a ${hz} Hz, com ${cobre} px de cabeça sob o bloco: subiu ${foi.toFixed(1)} px e andou ${q.p.x.toFixed(1)}`);
    }
    const fresta = novo([...chao, { x: -60, y: -72, l: 58, a: 20 }, { x: 14, y: -72, l: 60, a: 20 }]);
    conferir(perto(-32 - rodar(fresta, PULA, 0.4), 72, 0.6) && fresta.p.x === -2, `não entrou pela fresta da largura do corpo, a ${hz} Hz: x ${fresta.p.x}`);
    const justa = novo([...chao, { x: -60, y: -72, l: 58, a: 20 }, { x: 12, y: -72, l: 60, a: 20 }]), bateu = -32 - rodar(justa, PULA, 0.4);
    conferir(perto(bateu, 20, 0.6) && justa.p.x === 0, `em uma fresta mais estreita que o corpo, a ${hz} Hz, ele devia bater a cabeça sem sair do lugar: subiu ${bateu.toFixed(1)} px e foi para x ${justa.p.x}`);
    const viga = [...chao, { x: 6, y: -72, l: 8, a: 20 }], larga = novo(viga); larga.mover = moverEmBlocos(viga, 16, 32, 14); rodar(larga, PULA, 0.4);
    conferir(larga.p.x === -10, `com saída dos dois lados, a quina devia escolher a mais perto, a ${hz} Hz: x ${larga.p.x}, esperado -10`);
  }
  if (!process.exitCode) console.log('ok');
}

const argv = globalThis.process?.argv ?? [];
if (argv[1]?.endsWith('plataforma.mjs')) {
  if (argv.includes('--teste')) testar();
  else console.log('Uso: importe { passo, novoPersonagem, moverEmBlocos } no jogo, ou rode com --teste para conferir os números.');
}
