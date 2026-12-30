#!/usr/bin/env node
// Laço de passo fixo com interpolação. Copie a classe para o jogo.   Uso: node passo_fixo.mjs --teste

export class PassoFixo {
  /** passo(dt) avança a simulação; desenhar(alfa) recebe a fração entre o estado anterior e o atual. */
  constructor(passo, desenhar, hz = 60, maxPassos = 5) { Object.assign(this, { passo, desenhar, dt: 1 / hz, maxPassos, acumulado: 0, descartado: 0 }); }
  /** Chame uma vez por quadro com o tempo real decorrido, em segundos. */
  quadro(decorrido) {
    this.acumulado += Math.min(decorrido, 0.25); // aba escondida ou ponto de parada não viram um salto gigante
    let n = 0;
    while (this.acumulado >= this.dt - 1e-9 && n < this.maxPassos) { this.passo(this.dt); this.acumulado -= this.dt; n++; }
    if (n === this.maxPassos && this.acumulado >= this.dt) { this.descartado += this.acumulado; this.acumulado = 0; } // evita a espiral: atrasar é melhor que travar
    this.desenhar(Math.max(0, this.acumulado / this.dt));
    return n;
  }
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  // Pulo com colisão no chão: a conta mais sensível ao tamanho do passo.
  const simular = (fps, fixo) => {
    const s = { y: 0, v: 9, topo: 0 }, passo = (dt) => { s.v -= 25 * dt; s.y = Math.max(0, s.y + s.v * dt); s.topo = Math.max(s.topo, s.y); };
    const laco = new PassoFixo(passo, () => {}, 60);
    for (let i = 0; i < fps; i++) fixo ? laco.quadro(1 / fps) : passo(1 / fps);
    return s.topo;
  };
  const variavel = [30, 60, 144].map((f) => simular(f, false)), fixo = [30, 60, 144].map((f) => simular(f, true));
  certo(Math.max(...fixo) - Math.min(...fixo) < 1e-9, `passo fixo variou: ${fixo}`);
  certo(Math.max(...variavel) - Math.min(...variavel) > 0.1, 'o teste deveria mostrar a diferença do passo variável');
  let x = 0, antes = 0; const visto = [];
  const l = new PassoFixo((dt) => { antes = x; x += 6 * dt; }, (a) => visto.push(antes + (x - antes) * a), 60);
  for (let i = 0; i < 288; i++) l.quadro(1 / 144);
  const saltos = visto.slice(20).map((v, i, a) => (i ? v - a[i - 1] : null)).slice(1);
  certo(Math.max(...saltos) - Math.min(...saltos) < 1e-6, 'a interpolação não ficou uniforme a 144 Hz');
  const lento = new PassoFixo(() => {}, () => {}, 60, 5); certo(lento.quadro(10) === 5 && lento.acumulado === 0, 'não protegeu contra a espiral');
  console.log(`ok: altura do pulo com passo variável a 30/60/144 FPS: ${variavel.map((v) => v.toFixed(2)).join(' / ')}; com passo fixo: ${fixo[0].toFixed(2)} nos três`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv.includes('--teste')) testar(); else if (argv[1]?.endsWith('passo_fixo.mjs')) console.log('node passo_fixo.mjs --teste');
