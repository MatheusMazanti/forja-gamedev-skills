#!/usr/bin/env node
// Diz se um objeto rápido atravessa a parede, e o que fazer. Traz também a varredura para jogo web sem motor de física.
//   node atravessa.mjs --velocidade 40 --tamanho 0.1 --parede 0.1 [--hz 60]     em metros, ou tudo em pixels
//   node atravessa.mjs --teste

// trecho: conta
/** Velocidades-limite, na unidade de tamanho e parede por segundo. tamanho: o do objeto na direção em que ele anda.
 *  A física só olha onde o objeto está no fim de cada passo. Abaixo de 'parede', o centro nunca passa do meio dela sem ser visto, e ele é devolvido.
 *  Abaixo de 'gatilho', ao menos um passo cai em cima da área. */
export const limites = ({ tamanho, parede, hz = 60 }) => ({ parede: ((tamanho + parede) * hz) / 2, gatilho: (tamanho + parede) * hz });
/** De cada 1, quantos passam a esta velocidade: depende só de onde o passo cai. */
export const escapa = (velocidade, limite) => Math.max(0, 1 - limite / velocidade);
// fim: conta

// trecho: varrer
/** Leva um círculo (ou uma esfera) de a até b e devolve o primeiro toque: { t, caixa, normal }, com t de 0 a 1, ou null. Pontos são [x, y] ou [x, y, z]; caixa é { min, max }.
 *  A quina da caixa conta como reta: em diagonal, o toque vem até 0,41 raio antes. */
export function varrer(a, b, raio, caixas) {
  let melhor = null;
  for (const caixa of caixas) {
    let entra = -Infinity, sai = Infinity, eixo = -1;
    for (let i = 0; i < a.length; i++) {
      const min = caixa.min[i] - raio, max = caixa.max[i] + raio, d = b[i] - a[i];
      if (!d) { if (a[i] <= min || a[i] >= max) sai = -Infinity; continue; }
      const t1 = (min - a[i]) / d, t2 = (max - a[i]) / d;
      if (Math.min(t1, t2) > entra) { entra = Math.min(t1, t2); eixo = i; }
      sai = Math.min(sai, Math.max(t1, t2));
    }
    if (eixo < 0 || entra < 0 || entra > 1 || entra >= sai || entra >= (melhor?.t ?? Infinity)) continue; // quem já começa dentro não é varrido: deslizar() o tira antes
    melhor = { t: entra, caixa, normal: a.map((_, i) => (i === eixo ? -Math.sign(b[i] - a[i]) : 0)) };
  }
  return melhor;
}
/** Tira de dentro das caixas, pelo lado mais perto: quem nasceu pousado (0,3 não é 0,1 + 0,2), a plataforma que subiu, a porta que fechou. */
export function soltar(pos, raio, caixas) {
  const p = [...pos];
  for (let volta = 0, mexeu = true; mexeu && volta < 4; volta++) { // saindo de uma, pode entrar na vizinha
    mexeu = false;
    for (const { min, max } of caixas) {
      const saidas = p.flatMap((x, i) => [[x - min[i] + raio, i, min[i] - raio - 1e-4], [max[i] + raio - x, i, max[i] + raio + 1e-4]]); // quanto falta para sair por cada lado
      if (saidas.some(([falta]) => falta <= 0)) continue;
      const [, eixo, ate] = saidas.reduce((a, b) => (b[0] < a[0] ? b : a));
      p[eixo] = ate; mexeu = true;
    }
  }
  return p;
}
/** Anda e desliza pelas paredes, em qualquer velocidade. Devolve a posição nova e a velocidade que sobrou. */
export function deslizar(pos, vel, raio, caixas, dt) {
  let p = soltar(pos, raio, caixas), v = [...vel], resta = dt;
  for (let k = 0; k < 4 && resta > 1e-9; k++) { // cada volta gasta uma parede: canto de sala usa duas, ou três em 3D
    const ate = p.map((x, i) => x + v[i] * resta), toque = varrer(p, ate, raio, caixas);
    if (!toque) return { pos: ate, vel: v };
    p = p.map((x, i) => x + v[i] * resta * toque.t + toque.normal[i] * 1e-4); // 0,1 mm de folga: encostado de verdade, o próximo passo já começa dentro
    resta *= 1 - toque.t;
    v = v.map((x, i) => (toque.normal[i] ? 0 : x));
  }
  return { pos: p, vel: v };
}
// fim: varrer

/** Uma física que confere só o fim do passo, como a das engines sem CCD: empurra para o lado mais perto. Só para provar a conta. */
function simular({ velocidade, tamanho, parede, hz, comeco }) {
  let x = comeco, v = velocidade, visto = false;
  const alcance = (tamanho + parede) / 2;
  for (let i = 0; i < 1e5 && Math.abs(x) < 10 * alcance + (2 * velocidade) / hz; i++) {
    x += v / hz;
    if (Math.abs(x) < alcance) { visto = true; x = Math.sign(x || -1) * alcance; if (x < 0) v = 0; }
    if (!v) break;
  }
  return { passou: x > 0, visto };
}

export function aconselhar({ velocidade, tamanho, parede, hz = 60 }) {
  const l = limites({ tamanho, parede, hz }), num = (n) => String(+n.toPrecision(3)).replace('.', ','), pct = (n) => `${Math.round(100 * n)}%`;
  const linhas = [`${num(velocidade / hz)} por passo, a ${hz} Hz. Limite: ${num(l.parede)} por segundo para a parede segurar, ${num(l.gatilho)} para um gatilho enxergar.`];
  if (velocidade <= l.parede) linhas.push('Está dentro do limite: não precisa de nada. Se ele gira, refaça a conta com a menor medida dele.');
  else {
    linhas.push(`Sem ajuda, a parede perde ${pct(escapa(velocidade, l.parede))}, e um gatilho da mesma espessura não vê ${pct(escapa(velocidade, l.gatilho))}.`);
    linhas.push(`Serve qualquer uma: varrer do ponto de antes ao de agora; CCD (não vale para gatilho); parede de ${num((2 * velocidade) / hz - tamanho)}; ou ${Math.ceil((2 * velocidade) / (tamanho + parede))} Hz.`);
  }
  return linhas.join('\n');
}

function testar() {
  const falhas = [], certo = (c, m) => { if (!c && !falhas.includes(m)) falhas.push(m); };
  // A conta contra a simulação: 400 começos diferentes dentro do mesmo passo.
  for (const [tamanho, parede, hz] of [[0.1, 0.1, 60], [0.4, 0.02, 50], [10, 32, 60], [0.05, 1, 30]]) {
    const l = limites({ tamanho, parede, hz });
    for (const vezes of [0.5, 0.99, 1.2, 1.98, 2.5, 6, 30]) {
      const velocidade = l.parede * vezes; let passou = 0, cego = 0; const n = 400;
      for (let k = 0; k < n; k++) { const r = simular({ velocidade, tamanho, parede, hz, comeco: -(tamanho + parede) - ((k + 0.5) / n) * (velocidade / hz) }); passou += r.passou; cego += !r.visto; }
      certo(Math.abs(passou / n - escapa(velocidade, l.parede)) < 0.01, `a conta diz que ${escapa(velocidade, l.parede).toFixed(2)} atravessam a ${vezes} vezes o limite, e a simulação deu ${(passou / n).toFixed(2)}`);
      certo(Math.abs(cego / n - escapa(velocidade, l.gatilho)) < 0.01, `a conta diz que o gatilho não vê ${escapa(velocidade, l.gatilho).toFixed(2)} a ${vezes} vezes o limite, e a simulação deu ${(cego / n).toFixed(2)}`);
    }
  }
  certo(limites({ tamanho: 0.1, parede: 0.1 }).parede === 6 && limites({ tamanho: 10, parede: 10 }).gatilho === 1200, 'os limites de 6 m/s e 1200 px/s, citados no texto, mudaram');
  // A varredura contra passinhos de um milésimo, em 2D e 3D.
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const eixos of [2, 3]) for (let k = 0; k < 1500; k++) {
    const ponto = (n) => Array.from({ length: eixos }, () => (r() - 0.5) * n), caixas = Array.from({ length: 4 }, () => { const c = ponto(8), m = Array.from({ length: eixos }, () => 0.02 + r()); return { min: c.map((x, i) => x - m[i]), max: c.map((x, i) => x + m[i]) }; }), raio = r() * 0.3;
    const a = ponto(16), b = ponto(16), dentro = (p) => caixas.some((c) => p.every((x, i) => x > c.min[i] - raio && x < c.max[i] + raio)); if (dentro(a)) continue;
    let bruta = null; for (let i = 1; i <= 1000 && bruta === null; i++) if (dentro(a.map((x, j) => x + ((b[j] - x) * i) / 1000))) bruta = i / 1000;
    const t = varrer(a, b, raio, caixas);
    certo(bruta === null ? !t || !dentro(a.map((x, j) => x + (b[j] - x) * (t.t + 1e-3))) : t && (Math.abs(t.t - bruta) <= 0.0011 || (t.t < bruta && dentro(a.map((x, j) => x + (b[j] - x) * (t.t + 1e-7))))), `a varredura parou em ${t?.t}, e andando de milésimo em milésimo o toque é em ${bruta}`);
    if (t) certo(t.normal.reduce((q, x, i) => q + x * (b[i] - a[i]), 0) < 0, 'a normal aponta para dentro da parede');
  }
  // Deslizar: em uma sala fechada, a qualquer velocidade, ninguém sai; e quem anda na parede continua andando nela.
  const sala = [{ min: [-6, -5], max: [-5, 5] }, { min: [5, -5], max: [6, 5] }, { min: [-6, -6], max: [6, -5] }, { min: [-6, 5], max: [6, 6] }, { min: [-1, -1], max: [1, 1] }];
  for (const v of [3, 60, 5000]) { let p = [-3, 0]; for (let k = 0; k < 2000; k++) { p = deslizar(p, [(r() - 0.5) * 2 * v, (r() - 0.5) * 2 * v], 0.3, sala, 1 / 60).pos; certo(Math.abs(p[0]) <= 4.7 && Math.abs(p[1]) <= 4.7 && Math.max(Math.abs(p[0]), Math.abs(p[1])) >= 1.3, `a ${v} m/s, saiu da sala ou entrou no pilar: ${p}`); } }
  const parede = deslizar([0, 4.6], [6, 6], 0.3, sala, 0.1); certo(Math.abs(parede.pos[0] - 0.6) < 0.01 && parede.vel[1] === 0 && parede.vel[0] === 6, `deslizar na parede deveria andar 0,6 de lado: ${parede.pos}`);
  // Nascer pousado, com o arredondamento do computador; ser levado para cima; e a porta que fecha.
  let caiu = 0; for (let i = 1; i <= 30; i++) for (let k = 1; k <= 10; k++) { const topo = i / 10, chao = [{ min: [-50, topo - 1], max: [50, topo] }]; let p = [0, +(topo + k / 10).toFixed(1)], v = [0, 0]; for (let n = 0; n < 60; n++) ({ pos: p, vel: v } = deslizar(p, [0, v[1] - 9.8 / 60], k / 10, chao, 1 / 60)); caiu += Math.abs(p[1] - topo - k / 10) > 0.001; }
  certo(!caiu, `${caiu} de 300 que nasceram pousados caíram através do chão`);
  { let p = [0, 0.3], v = [0, 0]; const sobe = { min: [-2, -1], max: [2, 0] }; for (let n = 0; n < 120; n++) { sobe.min[1] += 1 / 60; sobe.max[1] += 1 / 60; ({ pos: p, vel: v } = deslizar(p, [0, v[1] - 9.8 / 60], 0.3, [sobe], 1 / 60)); } certo(Math.abs(p[1] - 2.3) < 0.01, `a plataforma subiu 2 m, e a pessoa em cima dela foi para ${p[1].toFixed(2)}`); const porta = deslizar([0, 0], [0, 0], 0.3, [{ min: [-2, -2], max: [-0.2, 2] }], 1 / 60).pos; certo(Math.abs(porta[0] - 0.1) < 0.001 && porta[1] === 0, `a porta que fechou deveria empurrar para 0,1: ${porta}`); }
  const preso = deslizar([0.5, 0], [6, 0], 0.3, sala, 0.1); certo(preso.pos[0] > 1, 'quem começou dentro da parede ficou preso nela'); const parado = deslizar([-3, 0], [0, 0], 0.3, sala, 0.1); certo(parado.pos[0] === -3, 'parado, andou');
  const diz = aconselhar({ velocidade: 40, tamanho: 0.1, parede: 0.1 });
  certo(diz.includes('Limite: 6 por segundo') && diz.includes('a parede perde 85%') && diz.includes('não vê 70%') && diz.includes('parede de 1,23; ou 400 Hz'), `o exemplo do texto mudou: ${diz}`); certo(aconselhar({ velocidade: 5, tamanho: 0.1, parede: 0.1 }).includes('não precisa de nada'), 'mandou corrigir o que está dentro do limite');
  if (falhas.length) { console.error(falhas.slice(0, 8).map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: a conta bate com a simulação, e a varredura com 3.000 trajetos andados de milésimo em milésimo');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('atravessa.mjs')) {
  const ler = (nome) => { const i = argv.indexOf(`--${nome}`); return i < 0 ? undefined : Number(String(argv[i + 1]).replace(',', '.')); };
  const op = { velocidade: ler('velocidade'), tamanho: ler('tamanho'), parede: ler('parede'), hz: ler('hz') ?? 60 };
  if (argv.includes('--teste')) testar();
  else if (Object.values(op).every((n) => n > 0)) console.log(aconselhar(op));
  else { console.log('node atravessa.mjs --velocidade 40 --tamanho 0.1 --parede 0.1 [--hz 60] | --teste'); process.exitCode = argv.length > 2 && !argv.includes('--help') ? 1 : 0; }
}
