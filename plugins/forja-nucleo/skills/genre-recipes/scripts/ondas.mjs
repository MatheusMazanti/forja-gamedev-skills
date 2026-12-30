#!/usr/bin/env node
// Joga as ondas antes de o jogo existir: tower defense (arquivo com "torres") ou hordas (arquivo com "arma").
// Joga com cada torre ou melhoria sozinha e com cada mistura de até três, e diz onde a curva fica impossível, vazia ou sem escolha.
// Uso:
//   node ondas.mjs jogo.json                 (sai com 1 se ninguém vence, ou se uma torre só basta)
//   node ondas.mjs --exemplo torres          imprime um jogo.json de tower defense      --exemplo hordas   de survivors
//   node ondas.mjs --teste
//
// torres: { "dinheiro", "vidas", "caminho": [[x,y]...], "lugares": [[x,y]...], "melhora": { "custo", "dano" },
//   "torres": { "flecha": { "preco", "dano", "por_segundo", "alcance", "raio"?, "lento"?, "dura"? } },
//   "inimigos": { "comum": { "vida", "vel", "premio", "armadura"? } }, "ondas": { "total", "cresce", "a_cada", "mistura": [{ "comum": 10 }] } }
//   Na onda k usa-se a mistura k (em rodízio), com vida × cresce^(k-1). raio: dano em área. armadura: desconta de cada tiro, até sobrar 1.
// hordas: { "duracao", "teto", "jogador": { "vida", "vel" }, "arma": { "dano", "por_segundo", "alvos", "alcance" }, "xp": { "base", "soma" },
//   "melhorias": { "força": { "dano": 1.3 }, "leque": { "alvos": 1 } }, "inimigos": { "morcego": { "vida", "vel", "dano", "xp" } },
//   "linha": [{ "de", "ate", "inimigo", "por_segundo" }] }     alvos soma; dano, por_segundo, alcance, vel e vida multiplicam.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TORRES = {
  dinheiro: 200, vidas: 10, melhora: { custo: 1.3, dano: 1.6 },
  caminho: [[0, 2], [8, 2], [8, 6], [2, 6], [2, 10], [12, 10]],
  lugares: [[1, 4], [4, 4], [6, 4], [9, 4], [4, 8], [6, 8], [3, 0], [11, 8]],
  torres: { flecha: { preco: 50, dano: 6, por_segundo: 2, alcance: 2.5 }, canhão: { preco: 100, dano: 22, por_segundo: 0.4, alcance: 2.3, raio: 1 }, gelo: { preco: 60, dano: 2, por_segundo: 1, alcance: 2.3, lento: 0.4, dura: 1.5 } },
  inimigos: { comum: { vida: 40, vel: 1, premio: 6 }, rapido: { vida: 26, vel: 2, premio: 5 }, blindado: { vida: 60, vel: 0.8, premio: 14, armadura: 4 } },
  ondas: { total: 15, cresce: 1.12, a_cada: 0.8, mistura: [{ comum: 8 }, { comum: 6, rapido: 6 }, { blindado: 5 }] } };

export const HORDAS = {
  duracao: 300, teto: 300, jogador: { vida: 100, vel: 3.5 }, arma: { dano: 10, por_segundo: 1.5, alvos: 1, alcance: 4 }, xp: { base: 5, soma: 8 },
  melhorias: { força: { dano: 1.3 }, ritmo: { por_segundo: 1.2 }, leque: { alvos: 1 } },
  inimigos: { morcego: { vida: 10, vel: 1.8, dano: 5, xp: 1 }, zumbi: { vida: 40, vel: 1.2, dano: 10, xp: 2 }, lobo: { vida: 45, vel: 2.6, dano: 12, xp: 3 } },
  linha: [{ de: 0, ate: 60, inimigo: 'morcego', por_segundo: 1 }, { de: 45, ate: 180, inimigo: 'zumbi', por_segundo: 2 }, { de: 120, ate: 300, inimigo: 'morcego', por_segundo: 5 }, { de: 180, ate: 300, inimigo: 'lobo', por_segundo: 3 }] };

/** Sorteio com semente. O estado é um número só: guarde-o no save e a partida continua igual. */
export const sorteador = (semente) => ({ s: semente >>> 0, proximo() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } });

// trecho: trilha
/** O inimigo de caminho fixo é um número: quanto já andou (s). A posição sai daqui, e "o primeiro da fila" é o maior s. */
export function pontoEm(caminho, s) {
  for (let i = 1; i < caminho.length; i++) {
    const [x, y] = caminho[i - 1], [u, v] = caminho[i], trecho = Math.hypot(u - x, v - y);
    if (s <= trecho) return [x + ((u - x) * s) / trecho, y + ((v - y) * s) / trecho];
    s -= trecho;
  }
  return caminho.at(-1);
}
export const comprimento = (caminho) => caminho.slice(1).reduce((soma, [x, y], i) => soma + Math.hypot(x - caminho[i][0], y - caminho[i][1]), 0);

/** Metros de caminho dentro do alcance. Dano de uma torre por inimigo = dano por segundo × cobertura ÷ velocidade dele. */
export function cobertura(caminho, [x, y], alcance, passo = 0.05) {
  const total = comprimento(caminho); let metros = 0;
  for (let s = passo / 2; s < total; s += passo) { const [u, v] = pontoEm(caminho, s); if (Math.hypot(u - x, v - y) <= alcance) metros += passo; }
  return metros;
}
// fim: trilha

/** Joga todas as ondas com quem compra as torres da lista em rodízio, sempre no lugar com mais cobertura; sem lugar livre, melhora. */
export function jogarTorres(j, lista, dt = 0.05) {
  const total = comprimento(j.caminho), torres = [], ondas = []; let dinheiro = j.dinheiro, vidas = j.vidas, vez = 0;
  const lugares = Object.fromEntries(Object.entries(j.torres).map(([nome, t]) => [nome, j.lugares.map((l) => ({ l, c: cobertura(j.caminho, l, t.alcance) })).sort((a, b) => b.c - a.c)]));
  const comprar = () => {
    for (let guarda = 0; guarda < 500; guarda++) {
      const nome = lista[vez % lista.length], t = j.torres[nome], livre = lugares[nome].find(({ l }) => !torres.some((o) => o.l === l));
      const velha = livre ? null : torres.filter((o) => o.nome === nome).sort((a, b) => a.nivel - b.nivel)[0];
      if (!livre && (!velha || !j.melhora)) { if (torres.some((o) => lista.includes(o.nome)) && j.melhora) { vez++; continue; } return; }
      const preco = livre ? t.preco : t.preco * j.melhora.custo ** velha.nivel; if (preco > dinheiro) return;
      dinheiro -= preco; vez++; if (livre) torres.push({ nome, l: livre.l, nivel: 1, dano: t.dano, prox: 0 }); else { velha.nivel++; velha.dano *= j.melhora.dano; }
    }
  };
  for (let k = 0; k < j.ondas.total && vidas > 0; k++) {
    comprar();
    const fator = j.ondas.cresce ** k, fila = Object.entries(j.ondas.mistura[k % j.ondas.mistura.length]).flatMap(([nome, n]) => Array.from({ length: n }, () => ({ ...j.inimigos[nome], vida: j.inimigos[nome].vida * fator })));
    const vida = fila.reduce((s, i) => s + i.vida, 0); let vivos = [], nasce = 0, longe = 0, passaram = 0;
    for (let t = 0; (fila.length || vivos.length) && t < 600; t += dt) {
      if ((nasce -= dt) <= 0 && fila.length) { vivos.push({ ...fila.shift(), s: 0, lento: 0 }); nasce += j.ondas.a_cada; }
      for (const i of vivos) { i.s += i.vel * (i.lento > 0 ? i.freio : 1) * dt; i.lento -= dt; [i.x, i.y] = pontoEm(j.caminho, i.s); longe = Math.max(longe, i.s / total); }
      for (const o of torres) {
        const d = j.torres[o.nome]; if ((o.prox -= dt) > 0) continue;
        const alvo = vivos.filter((i) => i.vida > 0 && Math.hypot(i.x - o.l[0], i.y - o.l[1]) <= d.alcance).sort((a, b) => b.s - a.s)[0]; if (!alvo) { o.prox = 0; continue; }
        o.prox += 1 / d.por_segundo;
        for (const i of d.raio ? vivos.filter((x) => Math.hypot(x.x - alvo.x, x.y - alvo.y) <= d.raio) : [alvo]) { i.vida -= Math.max(1, o.dano - (i.armadura ?? 0)); if (d.lento) { i.lento = d.dura; i.freio = d.lento; } }
      }
      vivos = vivos.filter((i) => { if (i.vida <= 0) { dinheiro += i.premio; return false; } if (i.s >= total) { passaram++; vidas--; return false; } return true; });
    }
    ondas.push({ vida, passaram, longe: Math.min(1, longe), torres: torres.length });
  }
  return { ondas, vidas: Math.max(0, vidas), venceu: vidas > 0 };
}

// trecho: nascer
/** Quantos nascem neste passo, onde, e o que fazer com quem ficou para trás. Roda uma vez por passo fixo. */
export function nascer(jogo, estado, rng, dt, raio = 12) {
  const { eu, vivos, t } = estado, naBorda = () => { const a = rng.proximo() * 2 * Math.PI; return { x: eu.x + Math.cos(a) * raio, y: eu.y + Math.sin(a) * raio }; };
  jogo.linha.forEach((l, i) => {
    if (t < l.de || t >= l.ate) return;
    estado.resto[i] = (estado.resto[i] ?? 0) + l.por_segundo * dt; // guarda a fração: 1,2 por segundo não vira 1
    for (; estado.resto[i] >= 1; estado.resto[i]--) vivos.push({ ...jogo.inimigos[l.inimigo], ...naBorda() });
  });
  for (const i of vivos) if (Math.hypot(i.x - eu.x, i.y - eu.y) > raio * 1.5) Object.assign(i, naBorda()); // reaparece na borda, e a horda não some
}
// fim: nascer

/** Uma partida de hordas. escolhas: melhorias em rodízio. anda: false é quem larga o controle. */
export function jogarHordas(j, escolhas, anda = true, semente = 1, dt = 0.05) {
  const rng = sorteador(semente), arma = { ...j.arma }, eu = { ...j.jogador }, e = { eu: { x: 0, y: 0 }, vivos: [], t: 0, resto: [] }, minutos = [];
  let vida = eu.vida, xp = 0, nivel = 0, prox = 0, imune = 0, pico = 0, vazio = 0, maiorVazio = 0, noTrecho = 0;
  for (; e.t < j.duracao && vida > 0; e.t += dt) {
    nascer(j, e, rng, dt);
    if (anda && e.vivos.length) { // chega perto para atirar e, com alguém a menos de 3/4 do alcance, foge para o lado com menos perigo
      let menor = Infinity, rumo = 0; const perto = [];
      for (const i of e.vivos) { const x = i.x - e.eu.x, y = i.y - e.eu.y, d = x * x + y * y; if (d < menor) { menor = d; rumo = Math.atan2(y, x); } if (d < 64) perto.push(i); }
      if (menor < (arma.alcance * 0.75) ** 2) {
        let melhor = Infinity;
        for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, x = e.eu.x + Math.cos(a) * 1.5, y = e.eu.y + Math.sin(a) * 1.5; let risco = 0; for (const i of perto) risco += 1 / (0.05 + (i.x - x) ** 2 + (i.y - y) ** 2); if (risco < melhor) { melhor = risco; rumo = a; } }
      }
      e.eu.x += Math.cos(rumo) * eu.vel * dt; e.eu.y += Math.sin(rumo) * eu.vel * dt;
    }
    imune -= dt;
    for (const i of e.vivos) { i.d = Math.hypot(e.eu.x - i.x, e.eu.y - i.y); if (i.d > 0.5) { i.x += ((e.eu.x - i.x) / i.d) * i.vel * dt; i.y += ((e.eu.y - i.y) / i.d) * i.vel * dt; } else if (imune <= 0) { vida -= i.dano; imune = 0.5; } }
    if ((prox -= dt) <= 0) {
      const alvos = e.vivos.filter((i) => i.d <= arma.alcance).sort((a, b) => a.d - b.d).slice(0, arma.alvos); prox = alvos.length ? prox + 1 / arma.por_segundo : 0;
      for (const i of alvos) if ((i.vida -= arma.dano) <= 0) xp += i.xp;
      if (alvos.length) e.vivos = e.vivos.filter((i) => i.vida > 0);
    }
    for (; xp >= j.xp.base + j.xp.soma * nivel; nivel++) { xp -= j.xp.base + j.xp.soma * nivel; for (const [k, v] of Object.entries(j.melhorias[escolhas[nivel % escolhas.length]])) { if (k === 'vida') vida += eu.vida * (v - 1); const dono = k in eu ? eu : arma; dono[k] = k === 'alvos' ? arma[k] + v : dono[k] * v; } }
    pico = Math.max(pico, e.vivos.length); noTrecho = Math.max(noTrecho, e.vivos.length); vazio = e.vivos.length ? 0 : vazio + dt; if (e.t > 10) maiorVazio = Math.max(maiorVazio, vazio);
    if (Math.floor((e.t + dt) / 60) > minutos.length) { minutos.push({ vivos: noTrecho, nivel, vida: Math.max(0, vida) }); noTrecho = 0; }
  }
  return { ate: Math.round(e.t), venceu: vida > 0, vida: Math.max(0, vida), pico, nivel, vazio: maiorVazio, minutos };
}

/** Toda mistura de três escolhas, com repetição: [a,a,a] é quem só usa a. Com mais de 5 opções, de duas, para não demorar. */
export function misturas(nomes) {
  const s = [], par = nomes.length > 5;
  nomes.forEach((a, i) => nomes.slice(i).forEach((b, k) => { if (par) s.push([a, b]); else for (const c of nomes.slice(i + k)) s.push([a, b, c]); }));
  return s.map((lista) => ({ lista, nome: new Set(lista).size === 1 ? `só ${lista[0]}` : lista.join(' + '), so: new Set(lista).size === 1 }));
}

export function conferir(j) {
  const faltam = (j.torres ? ['dinheiro', 'vidas', 'caminho', 'lugares', 'inimigos', 'ondas'] : ['duracao', 'teto', 'jogador', 'arma', 'xp', 'melhorias', 'inimigos', 'linha']).filter((c) => j[c] === undefined); if (faltam.length) throw new Error(`falta "${faltam.join('", "')}" no arquivo: compare com o que sai de --exemplo`);
  const s = [], erros = [], avisos = [], pct = (x) => `${(x * 100).toFixed(0)}%`, col = (...xs) => xs.map((x, i) => String(x).padStart(i ? 12 : 6)).join('');
  const semFicha = [...new Set(j.torres ? j.ondas.mistura.flatMap((m) => Object.keys(m)) : j.linha.map((l) => l.inimigo))].filter((n) => !j.inimigos[n]);
  if (semFicha.length) { const e = `as ondas citam '${semFicha.join("', '")}', que não existe em "inimigos"`; return { texto: `ERRO  ${e}`, erros: [e], avisos, codigo: 1 }; }
  const entende = ['dano', 'por_segundo', 'alcance', 'alvos', 'vel', 'vida'], estranhas = Object.entries(j.torres ? {} : j.melhorias).flatMap(([nome, m]) => Object.keys(m).filter((k) => !entende.includes(k)).map((k) => `'${nome}' muda '${k}'`));
  if (estranhas.length) { const e = `${estranhas.join(', ')}: o modelo só entende ${entende.join(', ')}. Corrija o nome, ou tire a melhoria deste arquivo`; return { texto: `ERRO  ${e}`, erros: [e], avisos, codigo: 1 }; }
  const jogar = j.torres ? (l) => jogarTorres(j, l) : (l) => jogarHordas(j, l), nota = (r) => (j.torres ? r.ondas.length * 1000 + r.vidas : r.ate * 1000 + r.vida);
  const r = misturas(Object.keys(j.torres ?? j.melhorias)).map((m) => ({ ...m, ...jogar(m.lista) })).sort((a, b) => nota(b) - nota(a)), [melhor] = r, vencem = r.filter((x) => x.venceu).length;
  const fim = (x) => (j.torres ? (x.venceu ? `vence com ${x.vidas} vidas` : `cai na onda ${x.ondas.length}`) : x.venceu ? `chega ao fim com ${x.vida} de vida` : `morre aos ${x.ate} s`);
  if (j.torres) { s.push(col('onda', 'vida total', 'torres', 'passaram', 'chegou a')); melhor.ondas.forEach((o, i) => s.push(col(i + 1, o.vida.toFixed(0), o.torres, o.passaram, pct(o.longe)))); }
  else { s.push(col('minuto', 'vivos', 'nível', 'vida')); melhor.minutos.forEach((m, i) => s.push(col(i + 1, m.vivos, m.nivel, m.vida))); }
  s.push(`melhor mistura: ${melhor.nome}, ${fim(melhor)}`, `${vencem} de ${r.length} jeitos de jogar vencem`, ...r.filter((x) => x.so).map((x) => `${x.nome}: ${fim(x)}`));
  if (!vencem) erros.push('nenhum jeito de jogar vence');
  if (vencem === 1 && r.length > 1) avisos.push('só um jeito de jogar vence: é quebra-cabeça de uma resposta, e não estratégia');
  const sozinhas = r.filter((x) => x.so && x.venceu), [basta] = sozinhas, facil = sozinhas.length > 1 || (!basta && vencem > 0.6 * r.length); // uma só vence: é ela. Duas: é a curva
  if (facil && r.length > 1) (basta && j.torres ? erros : avisos).push(`${vencem} de ${r.length} jeitos vencem${basta ? `, até ${sozinhas.map((x) => x.nome).join(' e ')}` : ''}: a curva está fácil. Aperte a curva antes de mexer em ${j.torres ? 'torre' : 'melhoria'}`);
  if (j.torres) {
    if (basta && !facil && r.length > 1) erros.push(`${basta.nome} já vence: as outras torres são enfeite`);
    const [nome, t] = Object.entries(j.torres)[0], c = j.lugares.map((l) => cobertura(j.caminho, l, t.alcance)).sort((a, b) => b - a);
    s.push(`caminho coberto por '${nome}': ${c[0].toFixed(1)} no melhor lugar, ${c.at(-1).toFixed(1)} no pior`); if (c[0] < c.at(-1) * 1.3) avisos.push('todo lugar cobre quase o mesmo caminho: a posição não é decisão');
    let calmas = 0; [...melhor.ondas, { longe: 1 }].forEach((o, i) => { if (o.longe < 0.5) calmas++; else { if (calmas >= 3) avisos.push(`ondas ${i - calmas + 1} a ${i}: ninguém passa da metade do caminho, sem tensão`); calmas = 0; } });
  } else {
    const parado = jogarHordas(j, melhor.lista, false); s.push(`parado, com a melhor mistura: ${fim(parado)}`);
    if (parado.venceu) erros.push('quem fica parado chega ao fim: não há motivo para andar');
    if (basta && nota(basta) >= nota(melhor) && r.length > 1) avisos.push(`${basta.nome} já vai tão bem quanto misturar: a escolha de melhoria é tarefa`);
    if (melhor.pico > j.teto) avisos.push(`${melhor.pico} inimigos vivos ao mesmo tempo, acima do teto de ${j.teto}`);
    if (melhor.vazio > 5) avisos.push(`tela vazia por ${melhor.vazio.toFixed(0)} s: a horda morre mais rápido do que nasce`);
  }
  s.push(...erros.map((x) => `ERRO  ${x}`), ...avisos.map((x) => `AVISO ${x}`));
  return { texto: s.join('\n'), erros, avisos, pico: melhor.pico, codigo: erros.length ? 1 : 0 };
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, copia = (x) => JSON.parse(JSON.stringify(x)), perto = (a, b, f, m) => certo(Math.abs(a - b) <= f, `${m}: ${a}, e o esperado é ${b}`);
  // Trilha: conferida com a geometria. Reta que passa a 1,5 do centro de um alcance de 2,5: corda de 2 × raiz(2,5² − 1,5²) = 4.
  const reta = [[0, 0], [20, 0]], cotovelo = [[0, 0], [3, 0], [3, 4]];
  certo(pontoEm(cotovelo, 5).join() === '3,2' && pontoEm(cotovelo, 99).join() === '3,4' && comprimento(cotovelo) === 7, 'a posição no caminho está errada depois da curva');
  perto(cobertura(reta, [10, 1.5], 2.5), 4, 0.1, 'caminho coberto ao lado da reta'); certo(cobertura(reta, [10, 3], 2.5) === 0, 'cobriu caminho fora do alcance');
  perto(cobertura([[0, 0], [10, 0], [10, 2], [0, 2]], [5, 1], 2.5), 2 * cobertura(reta, [10, 1], 2.5), 0.2, 'entre duas passagens, a torre cobre o dobro');
  // Uma torre, um inimigo: o dano que ele leva é dano por segundo × cobertura ÷ velocidade.
  const um = (torre, inimigo, extra = {}) => ({ dinheiro: 10, vidas: 1, caminho: reta, lugares: [[10, 1.5]], torres: { a: { preco: 10, dano: 1, por_segundo: 20, alcance: 2.5, ...torre } }, inimigos: { x: { vida: 1, vel: 1, premio: 5, ...inimigo } }, ondas: { total: 1, cresce: 1, a_cada: 1, mistura: [{ x: 1 }] }, ...extra });
  const passa = (j) => !jogarTorres(j, ['a']).venceu;
  certo(!passa(um({}, { vida: 75 })) && passa(um({}, { vida: 85 })), 'o dano recebido não é dano por segundo × cobertura ÷ velocidade (80)');
  certo(!passa(um({}, { vida: 35, vel: 2 })) && passa(um({}, { vida: 45, vel: 2 })), 'inimigo duas vezes mais rápido não levou metade do dano');
  certo(!passa(um({ lento: 0.5, dura: 1 }, { vida: 150 })), 'a torre de gelo não dobrou o tempo no alcance');
  certo(!passa(um({ dano: 5 }, { vida: 75, armadura: 4 })) && passa(um({ dano: 5 }, { vida: 85, armadura: 4 })) && !passa(um({ dano: 5 }, { vida: 75, armadura: 9 })), 'a armadura não desconta de cada tiro, até sobrar 1');
  const bando = (raio) => jogarTorres(um({ raio }, { vida: 70 }, { vidas: 9, ondas: { total: 1, cresce: 1, a_cada: 0.2, mistura: [{ x: 3 }] } }), ['a']).ondas[0].passaram; certo(bando(1) === 0 && bando(0) === 2, `o dano em área não pegou o grupo: passaram ${bando(1)} e ${bando(0)}`);
  const paga = (premio) => jogarTorres(um({}, { vida: 10, premio }, { lugares: [[5, 1.5], [15, 1.5]], ondas: { total: 2, cresce: 1, a_cada: 1, mistura: [{ x: 1 }] } }), ['a']).ondas[1].torres; certo(paga(10) === 2 && paga(9) === 1, 'o prêmio não virou torre na onda seguinte');
  // Tower defense: o exemplo tem escolha, e cada defeito plantado aparece.
  let r = conferir(TORRES); certo(r.codigo === 0 && !r.avisos.length, `o exemplo de torres tem defeito: ${r.erros} ${r.avisos}`);
  const muda = (base, f) => { const j = copia(base); f(j); return conferir(j); }, tem = (lista, t) => lista.some((x) => x.includes(t));
  certo(tem(muda(TORRES, (j) => { j.torres.flecha.dano = 14; }).erros, 'só flecha já vence'), 'a torre que vence sozinha passou sem aviso');
  const folgada = (f = () => {}) => muda(TORRES, (j) => { Object.assign(j.ondas, { total: 30, cresce: 1.05 }); f(j); }), solta = folgada();
  certo(tem(solta.erros, '7 de 10 jeitos vencem, até só flecha e só canhão: a curva está fácil') && !tem(solta.erros, 'enfeite'), `a curva fácil foi posta na conta da torre: ${solta.erros}`);
  certo(solta.avisos.join() === 'ondas 4 a 30: ninguém passa da metade do caminho, sem tensão', `o trecho sem tensão não foi dito inteiro: ${solta.avisos}`);
  certo(tem(muda(TORRES, (j) => { j.ondas.cresce = 1.4; }).erros, 'nenhum jeito'), 'a curva impossível passou sem aviso');
  certo(tem(muda(TORRES, (j) => { j.caminho = [[0, 0], [40, 0]]; j.lugares = [10, 15, 20, 25, 30].map((x) => [x, 1]); }).avisos, 'a posição não é decisão'), 'lugares todos iguais passaram sem aviso');
  certo(tem(muda(TORRES, (j) => { j.dinheiro = 5000; }).avisos, 'sem tensão'), 'ondas que morrem na entrada passaram sem aviso');
  certo(tem(muda(TORRES, (j) => { delete j.inimigos.rapido; }).erros, "'rapido', que não existe") && tem(muda(HORDAS, (j) => { j.linha[0].inimigo = 'rato'; }).erros, "'rato', que não existe"), 'inimigo escrito errado passou sem aviso');
  certo(misturas(['a', 'b', 'c']).length === 10 && misturas(['a', 'b', 'c']).filter((m) => m.so).length === 3 && misturas([...'abcdef']).length === 21, 'não testou todas as misturas');
  // Hordas: quantos nascem não depende do passo, e quem ficou para trás volta para a borda.
  const nascidos = (dt) => { const e = { eu: { x: 0, y: 0 }, vivos: [], t: 0, resto: [] }, g = sorteador(1); for (let k = 0; k < Math.round(10 / dt); k++, e.t = k * dt) nascer({ linha: [{ de: 0, ate: 99, inimigo: 'x', por_segundo: 1.2 }], inimigos: { x: { vida: 1 } } }, e, g, dt); return e.vivos; };
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) perto(nascidos(dt).length, 12, 1, `nascimentos em 10 s com passo de ${dt.toFixed(4)}`);
  certo(nascidos(0.05).every((i) => Math.abs(Math.hypot(i.x, i.y) - 12) < 1e-9), 'nasceu fora da borda da tela');
  const e = { eu: { x: 100, y: 0 }, vivos: [{ x: 0, y: 0, vida: 7 }, { x: 95, y: 0 }], t: 0, resto: [] }; nascer({ linha: [], inimigos: {} }, e, sorteador(1), 0.05);
  certo(Math.abs(Math.hypot(e.vivos[0].x - 100, e.vivos[0].y) - 12) < 1e-9 && e.vivos[0].vida === 7 && e.vivos[1].x === 95, 'quem ficou para trás não voltou para a borda com a mesma vida');
  r = conferir(HORDAS); certo(r.codigo === 0 && !r.avisos.length, `o exemplo de hordas tem defeito: ${r.erros} ${r.avisos}`);
  certo(misturas(['força', 'ritmo', 'leque']).every((m) => jogarHordas(HORDAS, m.lista).venceu === (!m.so && m.lista.includes('leque'))), 'a ficha diz que vence quem junta mais alvos com outra melhoria, e só ele');
  certo(JSON.stringify(jogarHordas(HORDAS, ['ritmo', 'leque'])) === JSON.stringify(jogarHordas(HORDAS, ['ritmo', 'leque'])), 'a mesma semente deu partidas diferentes');
  const sozinho = (f) => muda(HORDAS, f);
  const so = (m) => { const j = copia(HORDAS); j.melhorias = { x: m }; return jogarHordas(j, ['x']).ate; };
  certo(so({ vida: 1.5 }) > so({}) + 10 && so({ vel: 1.25 }) !== so({}), `melhoria de vida ou de velocidade não muda a partida: ${so({ vida: 1.5 })}, ${so({ vel: 1.25 })} e ${so({})} s`);
  certo(tem(sozinho((j) => { j.melhorias.leque = { alvo: 1 }; j.melhorias.ima = { raio: 1.5 }; }).erros, "'leque' muda 'alvo', 'ima' muda 'raio'"), 'melhoria que o modelo não entende passou calada');
  let sem = ''; try { conferir({ linha: HORDAS.linha, inimigos: HORDAS.inimigos, xp: HORDAS.xp }); } catch (x) { sem = x.message; } certo(sem.startsWith('falta "duracao", "teto", "jogador", "arma", "melhorias" no arquivo'), `arquivo pela metade sem dizer o que falta: ${sem}`);
  certo(tem(sozinho((j) => { j.duracao = 60; }).erros, 'quem fica parado'), 'partida que se vence parado passou sem aviso');
  certo(tem(sozinho((j) => { j.teto = 100; }).avisos, 'acima do teto'), 'inimigos demais passaram sem aviso');
  certo(tem(sozinho((j) => { j.jogador.vida = 1e6; j.linha = [{ de: 0, ate: 20, inimigo: 'morcego', por_segundo: 1 }]; }).avisos, 'tela vazia'), 'tela vazia passou sem aviso');
  certo(tem(sozinho((j) => { j.melhorias.ritmo.por_segundo = 1.6; }).avisos, 'a escolha de melhoria é tarefa'), 'a melhoria que vence sozinha passou sem aviso');
  // Os números das fichas saem daqui.
  const ficha = (nome) => { const f = fileURLToPath(new URL(`../references/${nome}.md`, import.meta.url)); return existsSync(f) ? readFileSync(f, 'utf8') : null; }, resumo = (base) => conferir(base).texto.split('\n').filter((l) => /mistura|jeitos|só |parado|coberto/.test(l)).join('\n');
  for (const [nome, base] of [['tower-defense', TORRES], ['survivors', HORDAS]]) { const t = ficha(nome); if (t !== null) certo(t.includes(resumo(base)), `a ficha ${nome} não traz o resultado do exemplo:\n${resumo(base)}`); }
  const sv = ficha('survivors'), forte = (dano) => { const j = copia(HORDAS); j.melhorias.força.dano = dano; return jogarHordas(j, ['força']).ate; }, dito = `morre aos ${forte(1.3)} s com × 1,3, aos ${forte(1.6)} s com × 1,6 e aos ${forte(4)} s com × 4`, pico = `chega a ${conferir(HORDAS).pico}`;
  if (sv !== null) certo(sv.includes(dito) && sv.includes(pico), `a ficha não traz o dano desperdiçado ou o pico: ${dito}; ${pico}`);
  const caiEm = (cresce) => Math.max(...misturas(Object.keys(TORRES.torres)).map((m) => { const j = copia(TORRES); Object.assign(j.ondas, { cresce, total: 60 }); return jogarTorres(j, m.lista).ondas.length; }));
  const td = ficha('tower-defense'); if (td !== null) for (const c of [1.08, 1.12, 1.16, 1.2]) { const linha = `| ${String(c).replace('.', ',')} | ${caiEm(c)} |`; certo(td.includes(linha), `a ficha não traz a onda em que a curva cai: ${linha}`); }
  if (td !== null) {
    const linha = (nome, x) => `| ${nome} | ${x.texto.match(/(\d+ de \d+) jeitos/)[1]} | ${x.avisos.filter((a) => a.includes('sem tensão')).map((a) => a.match(/\d+ a \d+/)[0]).join(', ') || 'nenhuma'} |`, premio = (k) => (j) => { for (const i of Object.values(j.inimigos)) i.premio *= k; };
    for (const l of [linha('nada', solta), linha('prêmio pela metade', folgada(premio(0.5))), linha('vida × 1,07 por onda', folgada((j) => { j.ondas.cresce = 1.07; })), linha('prêmio × 0,6 e vida × 1,06', folgada((j) => { premio(0.6)(j); j.ondas.cresce = 1.06; })), linha('50% mais inimigos por onda', folgada((j) => { for (const m of j.ondas.mistura) for (const k in m) m[k] *= 1.5; }))]) certo(td.includes(l), `a ficha não traz o efeito de apertar a curva fácil: ${l}`);
  }
  console.log('ok: cobertura, dano no alcance, armadura, área, prêmio, nascimentos por segundo, e curvas sem escolha, sem tensão ou impossíveis');
}

const argv = globalThis.process?.argv ?? [];
if (argv[1]?.endsWith('ondas.mjs')) {
  const [op, qual] = argv.slice(2);
  if (op === '--teste') testar();
  else if (op === '--exemplo') console.log(JSON.stringify(qual === 'hordas' ? HORDAS : TORRES, null, 1));
  else if (!op || op === '--help') console.log('node ondas.mjs jogo.json | --exemplo torres | --exemplo hordas | --teste');
  else { let r; try { r = conferir(JSON.parse(readFileSync(op, 'utf8'))); } catch (e) { r = { texto: `ERRO  ${e.message}`, codigo: 1 }; } console.log(r.texto); process.exitCode = r.codigo; }
}
