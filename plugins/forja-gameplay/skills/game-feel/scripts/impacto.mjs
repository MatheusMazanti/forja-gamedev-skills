#!/usr/bin/env node
// Peças de impacto: tremor por trauma, pausa no golpe, mola de escala e a ligação entre elas.   Uso: node impacto.mjs --teste

/** Tremor: some trauma por evento; o deslocamento usa o quadrado, então batida pequena quase não treme. */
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
/** Liga as peças. simular(dt) avança o jogo; moverBase(base, dt) leva a base, que é onde a câmera estaria sem tremor. Em câmera fixa, não passe moverBase. Cada alvo tem scale e mola = new Mola(). */
// trecho: ligar
export function criarImpacto({ camera, alvos, simular, moverBase = () => {} }) {
  const tremor = new Tremor(), pausa = new Pausa(), base = { x: camera.position.x, y: camera.position.y };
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
    for (const alvo of alvos) { const m = alvo.mola.passo(dtReal); alvo.scale.set(m.xz, m.y, m.xz); } // conserva o volume
  }
  return { impacto, quadro, tremor }; // tremor.forca é a opção do menu: 0 desliga, 1 é o normal
}
// fim: ligar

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
    const alvo = { mola: new Mola(), scale: { set(x, y, z) { r.baixo = Math.min(r.baixo, y); r.primeiro ??= y; r.volume = Math.max(r.volume, Math.abs(x * y * z - 1)); } } }, { impacto, quadro, tremor } = criarImpacto({ camera, alvos: [alvo], simular(dt) { r.jogo += dt; } });
    tremor.forca = forca; impacto(nivel, alvo);
    for (let i = 0; i < fps; i++) { quadro(1 / fps); r.treme = Math.max(r.treme, Math.abs(camera.position.x)); r.sobe = Math.max(r.sobe, Math.abs(camera.position.y)); r.gira = Math.max(r.gira, Math.abs(camera.rotation.z)); if (i === fps / 2) r.aosMeio = camera.position.x; }
    return r;
  };
  for (const [nivel, treme, seguro, baixo] of [[0, 0.0014, 0, 0.939], [1, 0.019, 0.063, 0.848], [2, 0.118, 0.127, 0.727]]) {
    const r = golpear(nivel, 1); perto(r.treme, treme, treme * 0.1, `golpe de nível ${nivel}, tremor`); perto(1 - r.jogo, seguro, 0.002, `golpe de nível ${nivel}, segundos que o jogo segurou`); perto(r.baixo, baixo, 0.005, `golpe de nível ${nivel}, altura mínima do alvo`);
    certo(r.primeiro < 1 && r.volume < 1e-9, 'o alvo não achatou no mesmo quadro, ou mudou de volume'); certo(r.sobe > treme / 3 && r.gira > treme / 20, 'o tremor não chegou à altura ou ao giro da câmera'); certo(r.aosMeio === 0, 'meio segundo depois do golpe, a câmera ainda treme');
  }
  const sem = golpear(2, 0); certo(sem.treme === 0 && sem.gira === 0 && sem.baixo < 0.75, 'com a opção de tremor em 0, a câmera tremeu ou o alvo deixou de reagir');
  // Vinte golpes: a câmera volta exatamente para a base, em posição e giro. moverBase soma na base, em vez de reescrevê-la, para um resto somado nela aparecer.
  for (const [nome, vel] of [['fixa', 0], ['em movimento', 5]]) for (const nivel of [1, 2]) {
    const camera = { position: { x: 3, y: 1 }, rotation: { z: 0 } }, alvo = { mola: new Mola(), scale: { set() {} } }; let onde = 3, longe = 0;
    const { impacto, quadro } = criarImpacto({ camera, alvos: [alvo], simular() {}, moverBase: vel ? (base, dt) => { base.x += vel * dt; } : undefined });
    for (let golpe = 0; golpe < 20; golpe++) { impacto(nivel, alvo); for (let i = 0; i < 60; i++) { onde += vel / 60; quadro(1 / 60); longe = Math.max(longe, Math.abs(camera.position.x - onde)); } }
    const sobra = Math.hypot(camera.position.x - onde, camera.position.y - 1, camera.rotation.z);
    certo(sobra < 1e-9, `a câmera ${nome} saiu do lugar depois de 20 golpes: sobra ${sobra.toFixed(3)}, com golpes de nível ${nivel}`);
    certo(longe > 0.01 && longe <= 0.35, `o tremor da câmera ${nome} passou do máximo: ${longe.toFixed(3)}`);
  }
  const torto = new Tremor(); let x = 0; for (let golpe = 0; golpe < 20; golpe++) { torto.bater(0.7); for (let i = 0; i < 60; i++) x += torto.passo(1 / 60).x; } perto(x, 0.305, 0.005, 'com +=, onde a câmera fixa para depois de 20 golpes fortes');
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: três níveis medidos, o tempo volta ao normal e a câmera volta para a base');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('impacto.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node impacto.mjs --teste');
}
