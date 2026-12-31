#!/usr/bin/env node
// Peças de impacto: tremor por trauma, pausa no golpe, mola de escala e a ligação entre elas.   Uso: node impacto.mjs --teste

/** Tremor: some trauma por evento; o deslocamento usa o quadrado, então batida pequena quase não treme. max está na unidade da câmera: 0,35 vale para uma tela de 10 unidades de altura, e giro é em radianos. */
export class Tremor {
  constructor({ decai = 1.6, max = 0.35, giro = 0.04, forca = 1 } = {}) { Object.assign(this, { decai, max, giro, forca, trauma: 0, t: 0 }); }
  bater(x) { this.trauma = Math.min(1, this.trauma + x); }
  passo(dt) { // dt REAL, não o da câmera lenta
    this.t += dt; this.trauma = Math.max(0, this.trauma - this.decai * dt);
    const s = this.trauma ** 2 * this.forca, n = (k) => (Math.sin(this.t * 37 * k) + Math.sin(this.t * 61 * k + k)) / 2; // contínuo: sorteio puro parece defeito
    return { x: this.max * s * n(1), y: this.max * s * n(1.31), giro: this.giro * s * n(0.77) };
  }
}
/** Pausa no golpe: um dono só para a escala do tempo. Golpes sobrepostos usam o maior prazo, não a soma. */
export class Pausa {
  constructor(lento = 0.05) { this.lento = lento; this.resta = 0; }
  bater(s) { this.resta = Math.max(this.resta, Math.min(s, 0.2)); }
  escala(dtReal) { if (this.resta <= 0) return 1; this.resta -= dtReal; return this.lento; }
}
/** Mola para squash e stretch. chute(v) deforma; o volume se conserva com (1/√y, y, 1/√y). */
export class Mola {
  constructor(rigidez = 320, amortece = 16) { Object.assign(this, { rigidez, amortece, x: 1, v: 0 }); }
  chute(v) { this.v += v; }
  passo(dt) { const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.rigidez * (this.x - 1) - this.amortece * this.v) * h; this.x += this.v * h; } const y = Math.min(1.6, Math.max(0.5, this.x)); return { y, xz: 1 / Math.sqrt(y) }; }
}
// trecho: ligar
/**
 * Liga as peças, em 2D ou 3D. A unidade é a do seu jogo, metro ou pixel, e quem diz a escala é alturaDaTela.
 * alturaDaTela: quanto do mundo cabe na tela, de cima a baixo: 10 em metros, 540 em um Canvas de 540 px. O tremor vai até 3,5% dela.
 * camera: { position: { x, y }, rotation: { z } }, como a do three.js. No Canvas não existe câmera: deixe de fora e use a que volta daqui.
 * alvos: o que deforma, cada um com scale: { x, y } e mola: new Mola(). A escala do primeiro quadro vira o repouso; se o jogo mudar o tamanho depois, mude alvo.repouso.
 * simular(dt): avança o jogo. moverBase(base, dt): leva a base, que é onde a câmera estaria sem tremor. Em câmera fixa, não passe.
 */
export function criarImpacto({ camera = { position: { x: 0, y: 0 }, rotation: { z: 0 } }, alvos, simular, moverBase = () => {}, alturaDaTela = 10 }) {
  const tremor = new Tremor({ max: 0.035 * alturaDaTela }), pausa = new Pausa(), base = { x: camera.position.x, y: camera.position.y };
  function impacto(nivel, alvo) {
    tremor.bater([0.1, 0.3, 0.7][nivel]); pausa.bater([0, 0.06, 0.12][nivel]);
    alvo.mola.chute([-2, -5, -9][nivel]);
  }
  function quadro(dtReal) { // todo quadro, com o tempo real
    simular(dtReal * pausa.escala(dtReal));
    moverBase(base, dtReal);
    const t = tremor.passo(dtReal);
    // Atribui, nunca +=: somado sobre si mesmo, o tremor empurra a câmera a cada golpe.
    camera.position.x = base.x + t.x; camera.position.y = base.y + t.y;
    camera.rotation.z = t.giro;
    for (const alvo of alvos) {
      const { mola, scale } = alvo, m = mola.passo(dtReal), r = alvo.repouso ??= { x: scale.x, y: scale.y, z: scale.z ?? 1 }; // modelo que o jogo já reduziu a 0,01 continua com 0,01
      scale.x = r.x * m.xz; scale.y = r.y * m.y; scale.z = r.z * m.xz; // conserva o volume
    }
  }
  return { impacto, quadro, tremor, camera }; // tremor.forca é a opção do menu: 0 desliga, 1 é o normal
}
// fim: ligar

// trecho: canvas
/**
 * Desenha o mundo em Canvas 2D, com o tremor e o achatamento. Tudo em pixels do jogo; camera.position é o canto de cima, à esquerda.
 * cenario(ctx) desenha o que não deforma. Cada alvo traz x, y, que é o pé dele, e pintar(ctx), que desenha com o pé em (0, 0).
 * Céu e HUD ficam fora desta função: o céu para não mostrar a beirada quando a tela treme, e o HUD para continuar legível.
 */
export function pintarMundo(ctx, { largura, altura, camera, alvos, cenario }) {
  ctx.save();
  ctx.translate(largura / 2, altura / 2); ctx.rotate(camera.rotation.z); ctx.translate(-largura / 2, -altura / 2); // gira em volta do meio da tela
  ctx.translate(-camera.position.x, -camera.position.y);
  cenario(ctx);
  for (const alvo of alvos) {
    ctx.save(); ctx.translate(alvo.x, alvo.y); ctx.scale(alvo.scale.x, alvo.scale.y); // achata em volta do pé, que não sai do chão
    alvo.pintar(ctx);
    ctx.restore();
  }
  ctx.restore();
}

/** O jogo inteiro ligado, em 960 × 540. heroi.x e heroi.y são o pé dele; simular e os quatro pintar são seus. */
export function ligarNoCanvas(ctx, heroi, { simular, pintarCeu, pintarChao, pintarHud }) {
  const TELA = { largura: 960, altura: 540 };
  heroi.mola = new Mola(); heroi.scale = { x: 1, y: 1 };
  const { impacto, quadro, tremor, camera } = criarImpacto({ alvos: [heroi], simular, alturaDaTela: TELA.altura,
    moverBase(base) { base.x = heroi.x - TELA.largura / 2; } }); // o herói no meio da tela
  function desenhar(dtReal) { // uma vez por quadro
    quadro(dtReal);
    pintarCeu(ctx);
    pintarMundo(ctx, { ...TELA, camera, alvos: [heroi], cenario: pintarChao });
    pintarHud(ctx);
  }
  return { impacto, desenhar, tremor, camera };
}
// fim: canvas

function testar() {
  const falhas = [], certo = (c, m) => { if (!c) falhas.push(m); }, perto = (v, alvo, folga, m) => certo(Math.abs(v - alvo) <= folga, `${m}: ${v.toFixed(4)}, esperado ${alvo}`);
  const t = new Tremor(); t.bater(0.5); t.bater(0.9); certo(t.trauma === 1, 'trauma passou de 1'); let pico = 0; for (let i = 0; i < 60; i++) pico = Math.max(pico, Math.abs(t.passo(1 / 60).x)); certo(pico > 0.1 && pico <= 0.35, 'amplitude'); certo(t.trauma === 0, 'não parou em 1 s');
  const fraco = new Tremor(); fraco.bater(0.2); let pf = 0; for (let i = 0; i < 30; i++) pf = Math.max(pf, Math.abs(fraco.passo(1 / 60).x)); certo(pf < pico * 0.1, 'batida pequena treme demais');
  // Contínuo: a 240 FPS cada quadro anda um pedaço pequeno do balanço, e ele vai e volta. Sorteio a cada quadro pularia de um lado ao outro.
  const liso = new Tremor(), curva = []; liso.bater(1); for (let i = 0; i < 120; i++) curva.push(liso.passo(1 / 240)); let salto = 0, voltas = 0; for (let i = 1; i < 120; i++) { salto = Math.max(salto, Math.abs(curva[i].x - curva[i - 1].x)); if (curva[i].x * curva[i - 1].x < 0) voltas++; }
  certo(salto < pico * 0.2 && voltas > 5, `o tremor não é contínuo: salto de ${salto.toFixed(3)} em um quadro e ${voltas} voltas`); certo(curva.some((c) => Math.abs(c.x - c.y) > 0.05) && Math.max(...curva.map((c) => Math.abs(c.giro))) < 0.04, 'x e y tremeram juntos, ou o giro passou do máximo');
  const p = new Pausa(); p.bater(0.08); let parado = 0; for (let i = 0; i < 120; i++) { if (i === 2) p.bater(0.08); if (p.escala(1 / 60) < 1) parado++; } certo(parado >= 6 && parado <= 8, `pausas somaram: ${parado} quadros`); certo(p.escala(1 / 60) === 1, 'o tempo não voltou ao normal');
  p.bater(5); let preso = 0; while (p.escala(1 / 60) < 1 && preso < 999) preso++; certo(preso <= 13, `uma pausa pedida de 5 s prendeu o jogo por ${preso} quadros`);
  const rodar = (fps) => { const m = new Mola(); m.chute(-3); m.chute(-3); let min = 1; for (let i = 0; i < fps; i++) min = Math.min(min, m.passo(1 / fps).y); return [min, m.x]; };
  const [a, fa] = rodar(30), [b, fb] = rodar(144); certo(a < 0.83 && Math.abs(a - b) < 0.02, `a mola depende do FPS: ${a} e ${b}`); certo(Math.abs(fa - 1) < 0.01 && Math.abs(fb - 1) < 0.01, 'não voltou ao repouso');
  const doida = new Mola(); doida.chute(-99); const y0 = doida.passo(0.05).y; doida.chute(400); certo(y0 === 0.5 && doida.passo(0.05).y === 1.6, 'a mola deixou o alvo virar panqueca ou agulha');
  // Um golpe de cada nível, com a ligação inteira: quanto a câmera treme, quanto o tempo segura e quanto o alvo achata.
  const golpear = (nivel, forca, fps = 60) => {
    const camera = { position: { x: 0, y: 0 }, rotation: { z: 0 } }, r = { treme: 0, sobe: 0, gira: 0, jogo: 0, baixo: 1, volume: 0, primeiro: null };
    const alvo = { mola: new Mola(), scale: { x: 1, y: 1, z: 1 } }, { impacto, quadro, tremor } = criarImpacto({ camera, alvos: [alvo], simular(dt) { r.jogo += dt; } });
    tremor.forca = forca; impacto(nivel, alvo);
    for (let i = 0; i < fps; i++) { quadro(1 / fps); const { x, y, z } = alvo.scale; r.baixo = Math.min(r.baixo, y); r.primeiro ??= y; r.volume = Math.max(r.volume, Math.abs(x * y * z - 1)); r.treme = Math.max(r.treme, Math.abs(camera.position.x)); r.sobe = Math.max(r.sobe, Math.abs(camera.position.y)); r.gira = Math.max(r.gira, Math.abs(camera.rotation.z)); if (i === fps / 2) r.aosMeio = camera.position.x; }
    return r;
  };
  for (const [nivel, treme, seguro, baixo] of [[0, 0.0014, 0, 0.939], [1, 0.019, 0.063, 0.848], [2, 0.118, 0.127, 0.727]]) {
    const r = golpear(nivel, 1); perto(r.treme, treme, treme * 0.1, `golpe de nível ${nivel}, tremor`); perto(1 - r.jogo, seguro, 0.002, `golpe de nível ${nivel}, segundos que o jogo segurou`); perto(r.baixo, baixo, 0.005, `golpe de nível ${nivel}, altura mínima do alvo`);
    certo(r.primeiro < 1 && r.volume < 1e-9, 'o alvo não achatou no mesmo quadro, ou mudou de volume'); certo(r.sobe > treme / 3 && r.gira > treme / 20, 'o tremor não chegou à altura ou ao giro da câmera'); certo(r.aosMeio === 0, 'meio segundo depois do golpe, a câmera ainda treme');
  }
  const sem = golpear(2, 0); certo(sem.treme === 0 && sem.gira === 0 && sem.baixo < 0.75, 'com a opção de tremor em 0, a câmera tremeu ou o alvo deixou de reagir');
  // Vinte golpes: a câmera volta exatamente para a base, em posição e giro. moverBase soma na base, em vez de reescrevê-la, para um resto somado nela aparecer.
  for (const [nome, vel] of [['fixa', 0], ['em movimento', 5]]) for (const nivel of [1, 2]) {
    const camera = { position: { x: 3, y: 1 }, rotation: { z: 0 } }, alvo = { mola: new Mola(), scale: { x: 1, y: 1 } }; let onde = 3, longe = 0;
    const { impacto, quadro } = criarImpacto({ camera, alvos: [alvo], simular() {}, moverBase: vel ? (base, dt) => { base.x += vel * dt; } : undefined });
    for (let golpe = 0; golpe < 20; golpe++) { impacto(nivel, alvo); for (let i = 0; i < 60; i++) { onde += vel / 60; quadro(1 / 60); longe = Math.max(longe, Math.abs(camera.position.x - onde)); } }
    const sobra = Math.hypot(camera.position.x - onde, camera.position.y - 1, camera.rotation.z);
    certo(sobra < 1e-9, `a câmera ${nome} saiu do lugar depois de 20 golpes: sobra ${sobra.toFixed(3)}, com golpes de nível ${nivel}`);
    certo(longe > 0.01 && longe <= 0.35, `o tremor da câmera ${nome} passou do máximo: ${longe.toFixed(3)}`);
  }
  // Alvo que o jogo já usa em outra escala: deforma a partir dela e volta para ela. Personagem importado costuma vir com 0,01.
  const mini = { mola: new Mola(), scale: { x: 0.01, y: 0.02, z: 0.03 } }, peca = criarImpacto({ alvos: [mini], simular() {} }); let menor = 1; peca.impacto(2, mini);
  for (let i = 0; i < 180; i++) { peca.quadro(1 / 60); menor = Math.min(menor, mini.scale.y); }
  certo(Math.abs(menor / 0.02 - 0.727) < 0.005 && [0.01, 0.02, 0.03].every((v, i) => Math.abs(mini.scale['xyz'[i]] / v - 1) < 1e-3), `o alvo perdeu a escala que tinha: ${JSON.stringify(mini.scale)}`);
  const torto = new Tremor(); let x = 0; for (let golpe = 0; golpe < 20; golpe++) { torto.bater(0.7); for (let i = 0; i < 60; i++) x += torto.passo(1 / 60).x; } perto(x, 0.305, 0.005, 'com +=, onde a câmera fixa para depois de 20 golpes fortes');
  testarCanvas(certo, perto);
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: três níveis medidos, o tempo volta ao normal e a câmera volta para a base');
}
/** Um ctx de mentira, com as contas de transformação de verdade: diz onde cada ponto do desenho cai na tela. */
function telaDeMentira() {
  let m = [1, 0, 0, 1, 0, 0]; const pilha = [], somar = ([a, b, c, d, e, f]) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  return { save() { pilha.push(m); }, restore() { m = pilha.pop(); }, translate(x, y) { somar([1, 0, 0, 1, x, y]); }, scale(x, y) { somar([x, 0, 0, y, 0, 0]); },
    rotate(g) { somar([Math.cos(g), Math.sin(g), -Math.sin(g), Math.cos(g), 0, 0]); }, onde: (x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }) };
}
/** O mesmo golpe em um jogo de 960 × 540 px, com a câmera seguindo o herói, desenhado de verdade por pintarMundo. */
function testarCanvas(certo, perto) {
  const golpear = (nivel) => {
    const ctx = telaDeMentira(), visto = {}, r = { treme: 0, baixo: 48, solta: 0, gira: 0 }, heroi = { x: 700, y: 400, pintar(c) { visto.pe = c.onde(0, 0); visto.testa = c.onde(0, -48); } };
    const { impacto, desenhar, camera } = ligarNoCanvas(ctx, heroi, { simular(dt) { heroi.x += 120 * dt; }, pintarCeu(c) { visto.ceu = c.onde(7, 9); }, pintarHud(c) { visto.hud = c.onde(7, 9); },
      pintarChao(c) { visto.pedra = c.onde(heroi.x, 270); visto.reta = c.onde(heroi.x + 100, 270); } }); // a pedra passa pelo meio da tela
    impacto(nivel, heroi);
    for (let i = 0; i < 60; i++) {
      desenhar(1 / 60); r.treme = Math.max(r.treme, Math.abs(visto.pedra.x - 480)); r.baixo = Math.min(r.baixo, Math.hypot(visto.pe.x - visto.testa.x, visto.pe.y - visto.testa.y));
      r.solta = Math.max(r.solta, Math.abs(visto.pe.y - visto.pedra.y - 130)); // entre o pé e a pedra há 130 px, sempre
      r.gira = Math.max(r.gira, Math.abs(Math.atan2(visto.reta.y - visto.pedra.y, visto.reta.x - visto.pedra.x)));
      certo([visto.ceu, visto.hud].every((q) => q.x === 7 && q.y === 9), 'no Canvas, o céu ou o HUD tremeu junto com o mundo');
    }
    certo(camera.position.x === heroi.x - 480 && visto.pedra.x === 480 && visto.pe.y === 400 && camera.rotation.z === 0, 'no Canvas, a câmera não voltou para o lugar');
    return r;
  };
  const medio = golpear(1), forte = golpear(2);
  perto(medio.treme, 1.02, 0.1, 'no Canvas de 540 px, tremor do golpe médio em pixels'); perto(forte.treme, 6.4, 0.6, 'no Canvas de 540 px, tremor do golpe forte em pixels');
  certo(forte.gira > 0.004 && forte.gira < 0.04, `no Canvas, o giro do tremor não chegou ao desenho: ${forte.gira.toFixed(4)} rad`);
  perto(forte.baixo, 48 * 0.727, 0.5, 'no Canvas, altura mínima do herói de 48 px'); certo(forte.solta < 0.2, `no Canvas, achatar tirou o pé do chão: ${forte.solta.toFixed(2)} px`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('impacto.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node impacto.mjs --teste');
}
