#!/usr/bin/env node
// Peças de impacto: tremor por trauma, pausa no golpe e mola de escala.   Uso: node impacto.mjs --teste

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

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  const t = new Tremor(); t.bater(0.5); t.bater(0.9); certo(t.trauma === 1, 'trauma passou de 1'); let pico = 0; for (let i = 0; i < 60; i++) pico = Math.max(pico, Math.abs(t.passo(1 / 60).x)); certo(pico > 0.1 && pico <= 0.35, 'amplitude'); certo(t.trauma === 0, 'não parou em 1 s');
  const fraco = new Tremor(); fraco.bater(0.2); let pf = 0; for (let i = 0; i < 30; i++) pf = Math.max(pf, Math.abs(fraco.passo(1 / 60).x)); certo(pf < pico * 0.1, 'batida pequena treme demais');
  const p = new Pausa(); p.bater(0.08); let parado = 0; for (let i = 0; i < 120; i++) { if (i === 2) p.bater(0.08); if (p.escala(1 / 60) < 1) parado++; } certo(parado >= 6 && parado <= 8, `pausas somaram: ${parado} quadros`); certo(p.escala(1 / 60) === 1, 'o tempo não voltou ao normal');
  const rodar = (fps) => { const m = new Mola(); m.chute(-6); let min = 1; for (let i = 0; i < fps; i++) min = Math.min(min, m.passo(1 / fps).y); return [min, m.x]; };
  const [a, fa] = rodar(30), [b, fb] = rodar(144); certo(a < 0.9 && Math.abs(a - b) < 0.02, `a mola depende do FPS: ${a} e ${b}`); certo(Math.abs(fa - 1) < 0.01 && Math.abs(fb - 1) < 0.01, 'não voltou ao repouso');
  console.log('ok');
}
if (process.argv.includes('--teste')) testar(); else if (process.argv[1]?.endsWith('impacto.mjs')) console.log('node impacto.mjs --teste');
