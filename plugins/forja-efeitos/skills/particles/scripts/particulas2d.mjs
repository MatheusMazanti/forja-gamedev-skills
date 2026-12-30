#!/usr/bin/env node
// Partículas para jogo 2D em Canvas: poeira do passo e do pouso, faísca e moeda.   Uso: node particulas2d.mjs --teste

// trecho: receitas
/**
 * Para personagem de 32 a 48 px de altura; em outro tamanho, mude a escala da lista. tam em px, forca em px/s, peso em px/s², vida em s.
 * angulo e abertura em radianos: 0 é a direita e -Math.PI / 2 é para cima. freio: quanto da velocidade se perde, por segundo.
 */
export const RECEITAS = {
  passo: { n: 4, forma: 'bola', cores: ['#efe0c4'], angulo: -2.7, abertura: 0.8, forca: 90, tam: 6, vida: 0.4, peso: -30, freio: 6 }, // para trás e para cima, atrás do pé
  pouso: { n: 12, forma: 'bola', cores: ['#efe0c4', '#d2b78f'], angulo: -0.15, abertura: 0.3, forca: 420, tam: 6.5, vida: 0.45, peso: -40, freio: 8, doisLados: true }, // rente ao chão
  faisca: { n: 14, forma: 'risco', cores: ['#ffffff', '#ffd23f', '#ff8a1f'], angulo: 0, abertura: 2.2, forca: 520, tam: 3.4, vida: 0.34, peso: 600, freio: 5 },
  moeda: { n: 8, forma: 'estrela', cores: ['#fff6c9', '#ffd45e'], angulo: 0, abertura: Math.PI * 2, forca: 230, tam: 8, vida: 0.45, peso: 0, freio: 6 }, // roda igual para todos os lados
};
// fim: receitas

// trecho: particulas
const FORMAS = ['bola', 'risco', 'estrela'], CAMPOS = ['x', 'y', 'vx', 'vy', 'peso', 'freio', 'resta', 'vida', 'tam', 'giro', 'cor', 'forma'];
/** Lista de tamanho fixo: nada é criado nem apagado durante o jogo, então o coletor de lixo não engasga a tela. */
export class Particulas {
  constructor({ limite = 300, escala = 1, sorteio = Math.random } = {}) {
    for (const campo of CAMPOS) this[campo] = new Float32Array(limite);
    Object.assign(this, { limite, escala, sorteio, vivas: 0, vez: 0, cores: [] });
  }
  /** lado: 1 ou -1, espelha a receita. quanto: de 0 a 1, a força do acontecimento. angulo: para onde, quando a receita não basta. */
  soltar(receita, x, y, { lado = 1, quanto = 1, angulo = receita.angulo } = {}) {
    const { sorteio, escala } = this, n = Math.max(1, Math.round(receita.n * quanto));
    for (let k = 0; k < n; k++) {
      const i = this.vivas < this.limite ? this.vivas++ : this.vez++ % this.limite; // cheia, a nova toma o lugar de uma velha: recusar esconderia o que acabou de acontecer
      const a = angulo + ((k + sorteio()) / n - 0.5) * receita.abertura, forca = receita.forca * escala * (0.35 + 0.65 * sorteio()); // uma fatia do leque para cada: sorteio puro faz montinho
      const cor = receita.cores[(receita.doisLados ? k >> 1 : k) % receita.cores.length], doLado = receita.doisLados && k % 2 ? -lado : lado;
      if (!this.cores.includes(cor)) this.cores.push(cor);
      this.x[i] = x; this.y[i] = y; this.vx[i] = Math.cos(a) * forca * doLado; this.vy[i] = Math.sin(a) * forca;
      this.peso[i] = receita.peso * escala; this.freio[i] = receita.freio; this.giro[i] = sorteio() * 6.28;
      this.vida[i] = this.resta[i] = receita.vida * (0.6 + 0.4 * sorteio()); this.tam[i] = receita.tam * escala * (0.45 + 0.55 * sorteio() ** 2); // muitas pequenas, poucas grandes
      this.cor[i] = this.cores.indexOf(cor); this.forma[i] = FORMAS.indexOf(receita.forma);
    }
  }
  passo(dt) {
    for (let i = this.vivas - 1; i >= 0; i--) {
      if ((this.resta[i] -= dt) <= 0) { this.vivas--; for (const campo of CAMPOS) this[campo][i] = this[campo][this.vivas]; continue; } // a última ocupa a vaga
      const f = Math.exp(-this.freio[i] * dt); // e não 1 - freio × dt, que muda com o FPS
      this.vx[i] *= f; this.vy[i] = this.vy[i] * f + this.peso[i] * dt;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt;
    }
  }
  /** Um beginPath e um fill por cor. Elas somem encolhendo, porque transparência diferente em cada uma pediria um fill por partícula. */
  pintar(ctx) {
    for (let c = 0; c < this.cores.length; c++) {
      let alguma = false;
      for (let i = 0; i < this.vivas; i++) {
        if (this.cor[i] !== c) continue;
        if (!alguma) { alguma = true; ctx.fillStyle = this.cores[c]; ctx.beginPath(); }
        const x = this.x[i], y = this.y[i], k = this.resta[i] / this.vida[i], forma = this.forma[i];
        if (forma === 0) { const r = this.tam[i] * Math.min(1, (1 - k) * 6 + 0.3, k * 1.6); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); } // abre rápido e murcha. Sem o moveTo, uma linha liga as bolas
        else if (forma === 1) { // risco: a ponta grossa vai na frente, e o rabo mostra a velocidade
          const v = Math.max(1, Math.hypot(this.vx[i], this.vy[i])), px = -this.vy[i] / v * this.tam[i] * k, py = this.vx[i] / v * this.tam[i] * k;
          ctx.moveTo(x + px, y + py); ctx.lineTo(x - this.vx[i] * 0.05, y - this.vy[i] * 0.05); ctx.lineTo(x - px, y - py); ctx.closePath();
        } else for (let q = 0; q <= 8; q++) { // estrela de quatro pontas
          const r = this.tam[i] * Math.min(1, k * 1.6) * (q % 2 ? 0.35 : 1), a = this.giro[i] + q * Math.PI / 4;
          if (q) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
      }
      if (alguma) ctx.fill();
    }
  }
}
// fim: particulas

// trecho: poeira
/** A poeira sai do que o corpo fez, e não de um sorteio por quadro. Chame a cada passo da simulação. Corpo: { x, y, vy, noChao }, com x e y no pé. */
export function criarPoeira(particulas, { passada = 26, quedaMin = 150, quedaMax = 600 } = {}) { // px e px/s
  let andou = 0;
  return (antes, agora) => {
    if (agora.noChao && !antes.noChao && antes.vy > quedaMin) particulas.soltar(RECEITAS.pouso, agora.x, agora.y, { quanto: Math.min(1, antes.vy / quedaMax) });
    andou = agora.noChao ? andou + Math.abs(agora.x - antes.x) : 0;
    if (andou >= passada) { andou %= passada; particulas.soltar(RECEITAS.passo, agora.x, agora.y, { lado: Math.sign(agora.x - antes.x) }); }
  };
}
// fim: poeira

function testar() {
  const falhas = [], certo = (ok, m) => { if (!ok) falhas.push(m); };
  const semente = (s = 7) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const nova = (op) => new Particulas({ sorteio: semente(), ...op });
  /** Um ctx que só anota: quantos fill, com que cor, e os pontos de cada um. */
  const anotar = (p) => { const r = { fills: 0, cores: [], raios: [], pontos: [], moves: 0, arcos: 0 }; p.pintar({ set fillStyle(c) { r.cor = c; }, beginPath() {}, closePath() {}, moveTo(x, y) { r.moves++; r.pontos.push([x, y]); }, lineTo(x, y) { r.pontos.push([x, y]); }, arc(x, y, q) { r.arcos++; r.raios.push(q); }, fill() { r.fills++; r.cores.push(r.cor); } }); return r; };

  // Uma chamada por cor, com tudo na tela ao mesmo tempo.
  const p = nova(); for (let i = 0; i < 7; i++) for (const r of Object.values(RECEITAS)) p.soltar(r, i * 40, 100);
  p.passo(1 / 60); const tela = anotar(p), cores = new Set(Object.values(RECEITAS).flatMap((r) => r.cores)).size;
  certo(p.vivas === 266 && tela.fills === cores && new Set(tela.cores).size === cores, `deveria pintar uma vez por cor: ${tela.fills} fill para ${cores} cores e ${p.vivas} partículas`);
  const naTela = p.vivas; certo(tela.arcos > 0 && tela.moves === p.vivas, 'faltou o moveTo de alguma partícula: uma linha ligaria uma à outra');

  // Lista cheia: não passa do limite, e a última notícia aparece.
  for (let i = 0; i < 50; i++) p.soltar(RECEITAS.faisca, 0, 0); p.soltar(RECEITAS.moeda, 9999, 9999);
  certo(p.vivas === 300 && p.x.length === 300, `a lista passou do limite: ${p.vivas}`); certo([...p.x].filter((x) => x > 9000).length === 8, 'com a lista cheia, a moeda nova não apareceu');

  // Nada criado por quadro: um minuto de jogo com a lista cheia, soltando só no começo de cada segundo.
  const cheia = nova(), minuto = () => { for (let q = 0; q < 3600; q++) { if (q % 15 === 0) for (const r of Object.values(RECEITAS)) cheia.soltar(r, 0, 0); cheia.passo(1 / 60); } };
  minuto(); minuto(); const antes = process.memoryUsage().heapUsed; minuto(); const lixo = (process.memoryUsage().heapUsed - antes) / 1024;
  certo(lixo < 600, `um minuto de partículas criou ${lixo.toFixed(0)} KB de lixo`);

  // O mesmo movimento em qualquer FPS, e cada uma some do tamanho de um grão, sem estalo.
  const voar = (fps, receita) => { const q = nova(); q.soltar(receita, 0, 0); for (let i = 0; i < fps * 0.1; i++) q.passo(1 / fps); return [...q.x.slice(0, receita.n)].map((x, i) => [x, q.y[i]]); };
  for (const [nome, r] of Object.entries(RECEITAS)) { const [a, b] = [voar(30, r), voar(240, r)], longe = Math.max(...a.map(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1]))); certo(longe < 6, `${nome}: a ${longe.toFixed(1)} px de distância entre 30 e 240 FPS`); }
  const uma = nova(); uma.soltar(RECEITAS.pouso, 0, 0); let fim = 0; while (uma.vivas) { fim = Math.max(...anotar(uma).raios); uma.passo(1 / 240); } certo(fim > 0 && fim < 0.4, `a poeira sumiu de uma vez, com ${fim.toFixed(1)} px de raio`);

  // Cada receita faz o que o nome diz.
  const voa = (nome, op, s = 0.12) => { const q = nova(); q.soltar(RECEITAS[nome], 0, 0, op); for (let i = 0; i < s * 60; i++) q.passo(1 / 60); return Array.from({ length: q.vivas }, (_, i) => ({ x: q.x[i], y: q.y[i], tam: q.tam[i] })); };
  const pouso = voa('pouso'), dir = pouso.filter((q) => q.x > 0).length; certo(dir === pouso.length / 2 && pouso.every((q) => q.y <= 0) && Math.max(...pouso.map((q) => Math.abs(q.x))) > 3 * Math.max(...pouso.map((q) => -q.y)), 'a poeira do pouso não abriu para os dois lados, rente ao chão');
  certo(voa('pouso', { quanto: 0.3 }).length < pouso.length / 2, 'pouso fraco levantou a mesma poeira do forte');
  certo(voa('passo').every((q) => q.x < 0 && q.y < 0) && voa('passo', { lado: -1 }).every((q) => q.x > 0), 'a poeira do passo não ficou para trás de quem anda');
  const moeda = voa('moeda'), quadrantes = new Set(moeda.map((q) => `${q.x > 0}${q.y > 0}`)).size; certo(quadrantes === 4, 'as estrelas da moeda não abriram em roda');
  const faisca = voa('faisca', { angulo: Math.PI }), queda = voa('faisca', {}, 0.15).reduce((s, q) => s + q.y, 0) / 14; certo(faisca.every((q) => q.x < 20) && queda > 0, `a faísca ignorou a direção do golpe ou o peso: ${queda.toFixed(1)}`);
  const muitas = nova(); for (let i = 0; i < 20; i++) muitas.soltar(RECEITAS.pouso, 0, 0); const pequenas = [...muitas.tam.slice(0, muitas.vivas)].filter((t) => t < 6.5 * 0.65).length / muitas.vivas; certo(pequenas > 0.45, `só ${(pequenas * 100).toFixed(0)}% das partículas são pequenas`);
  const dobro = nova({ escala: 2 }); dobro.soltar(RECEITAS.moeda, 0, 0); const um = nova(); um.soltar(RECEITAS.moeda, 0, 0); certo(Math.abs(dobro.vx[0] / um.vx[0] - 2) < 1e-3 && Math.abs(dobro.tam[0] / um.tam[0] - 2) < 1e-3, 'a escala não mudou tamanho e velocidade juntos');

  // A poeira do corpo: a mesma quantidade em 30 e em 144 passos por segundo, nada parado, nada no ar, e o pouso conforme a queda.
  const correr = (fps, noChao = true) => { let n = 0; const mexer = criarPoeira({ soltar: (r) => { n += r === RECEITAS.passo; } }); let c = { x: 0, y: 0, vy: 0, noChao }; for (let i = 0; i < fps * 5; i++) { const d = { ...c, x: c.x + 160 / fps }; mexer(c, d); c = d; } return n; };
  certo(correr(30) === 30 && correr(144) === 30 && correr(60, false) === 0, `a poeira do passo depende do FPS, ou sai no ar: ${correr(30)}, ${correr(144)} e ${correr(60, false)} em 5 s`);
  let montes = 0; const pular = criarPoeira({ soltar: () => montes++ }), aqui = { x: 0, y: 0, vy: 0, noChao: true }, la = { ...aqui, x: 900 }; pular(aqui, la); for (let i = 0; i < 60; i++) pular(la, la);
  certo(montes === 1, `quem muda de lugar no chão, como em uma porta, solta uma poeira, e não ${montes}`);
  const cair = (vy) => { let q = 0; criarPoeira({ soltar: (r, x, y, op) => { q = r === RECEITAS.pouso ? op.quanto : 0; } })({ x: 0, y: 0, vy, noChao: false }, { x: 0, y: 0, vy: 0, noChao: true }); return q; };
  certo(cair(80) === 0 && Math.abs(cair(300) - 0.5) < 1e-9 && cair(2000) === 1, `a poeira do pouso não seguiu a queda: ${cair(80)}, ${cair(300)} e ${cair(2000)}`);

  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log(`ok: ${naTela} partículas em ${tela.fills} chamadas, ${lixo.toFixed(0)} KB de lixo por minuto, e as quatro receitas conferidas`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('particulas2d.mjs')) { if (argv.includes('--teste')) testar(); else console.log('node particulas2d.mjs --teste'); }
