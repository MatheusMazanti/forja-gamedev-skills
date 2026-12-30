#!/usr/bin/env node
// Fase linear de plataforma: lê o desenho em letras e joga cada pulo com o controlador do jogo, para saber se dá para terminar.
// Uso: node fase.mjs fase.json [--controle src/plataforma.mjs] [--folga 0.75]
//      node fase.mjs --exemplo > fase.json        node fase.mjs --teste
// O jogo importa lerFase() e usa o mesmo fase.json: o que passa aqui é o que se joga.

// trecho: ler-fase
/** Letras: "#" bloco cheio, "=" plataforma vazada, "^" espinho, "o" moeda, "i" ponto de volta, "P" começo, "F" fim, "." nada.
 *  As salas ficam lado a lado. Tudo sai na unidade de `bloco`; y cresce para baixo, e os lugares apontam para o chão, no meio da letra. */
export function lerFase({ bloco, salas }) {
  const linhas = salas[0].mapa.length, a = linhas * bloco;
  const fase = { l: 0, a, blocos: [], espinhos: [], moedas: [], voltas: [], salas: [], inicio: null, fim: null };
  for (const { nome, mapa } of salas) {
    const colunas = mapa[0].length;
    if (mapa.length !== linhas || mapa.some((linha) => linha.length !== colunas)) throw new Error(`sala "${nome}": são ${linhas} linhas, todas do mesmo tamanho`);
    for (const [j, linha] of mapa.entries()) for (const { 0: letras, index } of linha.matchAll(/#+|=+|[^#=.]/g)) {
      const x = fase.l + index * bloco, y = j * bloco, l = letras.length * bloco, lugar = { x: x + bloco / 2, y: y + bloco };
      const emCima = letras[0] === '#' && fase.blocos.find((b) => !b.vazada && b.x === x && b.l === l && b.y + b.a === y);
      if (emCima) emCima.a += bloco; // menos retângulos para a colisão percorrer
      else if (letras[0] === '#') fase.blocos.push({ x, y, l, a: bloco });
      else if (letras[0] === '=') fase.blocos.push({ x, y, l, a: bloco / 4, vazada: true });
      else if (letras === '^') fase.espinhos.push({ x: x + bloco / 4, y: y + bloco / 2, l: bloco / 2, a: bloco / 2 }); // menor que o desenho: raspar não mata
      else if (letras === 'o') fase.moedas.push({ x, y, l: bloco, a: bloco });
      else if (letras === 'i') fase.voltas.push(lugar);
      else if (letras === 'P') fase.inicio = lugar;
      else if (letras === 'F') fase.fim = lugar;
      else throw new Error(`sala "${nome}", linha ${j + 1}: a letra "${letras}" não existe`);
    }
    fase.salas.push({ nome, x: fase.l, l: colunas * bloco });
    fase.l += colunas * bloco;
  }
  if (!fase.inicio || !fase.fim) throw new Error('falta o começo (P) ou o fim (F)');
  for (const x of [-bloco, fase.l]) fase.blocos.push({ x, y: -9 * a, l: bloco, a: 11 * a }); // paredes invisíveis nas pontas
  return fase;
}
// fim: ler-fase

const DT = 1 / 60, encosta = (p, corpo, r) => p.x < r.x + r.l && p.x + corpo.l > r.x && p.y < r.y + r.a && p.y + corpo.a > r.y;

/** Tudo o que se tenta fazer de pé. faz(n) é a entrada do passo n; com beira, ele corre (n = -1) e só pula no último passo de chão. */
const JOGADAS = [{ minimo: 2, faz: (n) => ({ direcao: 0, apertou: n === 0, segura: true }) }];
for (const direcao of [1, -1]) {
  for (const noAr of [direcao, 0]) JOGADAS.push({ minimo: 8, faz: (n, p) => ({ direcao: p.noChao ? direcao : noAr }) }); // anda, e cai para a frente ou reto
  for (const beira of [false, true]) for (const segura of [999, 1]) for (const solta of [999, 22, 12]) {
    JOGADAS.push({ minimo: 2, beira, faz: (n) => ({ direcao: n < solta ? direcao : 0, apertou: n === 0, segura: n >= 0 && n < segura }) });
  }
}
for (const direcao of [0, 1, -1]) JOGADAS.push({ minimo: 2, vazada: true, faz: (n) => ({ direcao: n ? direcao : 0, apertou: n === 0, segura: true, baixo: n === 0 }) });

/** Visita todo lugar em que dá para ficar de pé, a partir do começo. Não conhece inimigo nem plataforma que anda. */
function explorar(fase, bloco, corpo, { passo, novoPersonagem, moverEmBlocos }, ajustes) {
  const nos = new Map(), fila = [], moedas = new Set(), alvo = { x: fase.fim.x - bloco / 2, y: fase.fim.y - bloco, l: bloco, a: bloco };
  const guardar = (p) => {
    const chave = [Math.round(p.x / (bloco / 2)), Math.round(p.y / (bloco / 8)), Math.round(p.vx / ajustes.velocidade)].join();
    if (!nos.has(chave)) { nos.set(chave, { p, vai: [], sai: false }); fila.push(nos.get(chave)); }
    return nos.get(chave);
  };
  const cai = novoPersonagem(fase.inicio.x - corpo.l / 2, fase.inicio.y - corpo.a);
  let chegou = false;
  guardar(cai);
  for (let k = 0; k < fila.length; k++) {
    const no = fila[k], perto = fase.blocos.filter((b) => b.x < no.p.x + 40 * bloco && b.x + b.l > no.p.x - 40 * bloco), mover = moverEmBlocos(perto, corpo.l, corpo.a);
    for (const { minimo, beira, vazada, faz } of JOGADAS) {
      if (vazada && !no.p.naVazada) continue;
      const p = { ...no.p };
      let n = beira ? -1 : 0, morreu = false, venceu = false, andou = true;
      for (let i = 0; i < 600 && !morreu && !venceu && andou; i++) {
        if (n < 0) { // acabou o chão no próximo passo? Então é agora que se pula
          const q = { ...p }; passo(q, faz(n, q), DT, mover, ajustes);
          if (!q.noChao) n = 0; else andou = q.x !== p.x;
        }
        passo(p, faz(n, p), DT, mover, ajustes);
        if (n >= 0) n++;
        fase.moedas.forEach((m, j) => { if (encosta(p, corpo, m)) moedas.add(j); });
        morreu = p.y > fase.a + bloco || fase.espinhos.some((e) => encosta(p, corpo, e));
        venceu = encosta(p, corpo, alvo);
        if (n >= minimo && p.noChao) break;
      }
      if (morreu || venceu) { no.sai = true; chegou ||= venceu; } else if (p.noChao) no.vai.push(guardar(p));
    }
  }
  // Beco: lugar em que se fica de pé, sem caminho até o fim nem um jeito de morrer e voltar.
  for (let mudou = true; mudou;) { mudou = false; for (const no of fila) if (!no.sai && no.vai.some((v) => v.sai)) mudou = no.sai = true; }
  return { chegou, moedas, longe: fila.reduce((m, no) => Math.max(m, no.p.x + corpo.l), 0), becos: fila.filter((no) => !no.sai).map((no) => no.p.x) };
}

/** dados: o fase.json. controle: o módulo do personagem, com passo, novoPersonagem, moverEmBlocos e AJUSTES. */
export function conferir(dados, controle, folga = 0.75) {
  const { bloco, corpo } = dados;
  if (!(corpo?.l > 0 && corpo?.a > 0)) throw new Error('falta corpo: { "l": largura, "a": altura }, na unidade de bloco');
  const fase = lerFase(dados), ajustes = { ...controle.AJUSTES, ...dados.ajustes }, erros = [], texto = [];
  const onde = (x) => { const s = fase.salas.findLast((t) => t.x <= x) ?? fase.salas[0]; return `"${s.nome}", coluna ${Math.floor((x - s.x) / bloco) + 1}`; };
  const inteiro = explorar(fase, bloco, corpo, controle, ajustes);
  const menor = inteiro.chegou && explorar(fase, bloco, corpo, controle, { ...ajustes, altura: ajustes.altura * folga, velocidade: ajustes.velocidade * folga });
  const conta = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  texto.push(`${conta(fase.salas.length, 'sala', 'salas')}, ${fase.l / bloco} × ${fase.a / bloco} blocos, ${conta(fase.voltas.length, 'ponto', 'pontos')} de volta, ${conta(fase.moedas.length, 'moeda', 'moedas')}`);
  if (!inteiro.chegou) erros.push(`não dá para terminar: quem joga para em ${onde(inteiro.longe)}`);
  else if (!menor.chegou) erros.push(`há um pulo obrigatório acima de ${Math.round(folga * 100)}% do alcance: com o pulo menor, quem joga para em ${onde(menor.longe)}`);
  else texto.push(`dá para terminar, até com ${Math.round(folga * 100)}% do pulo`);
  if (inteiro.becos.length) erros.push(`dá para ficar preso em ${onde(Math.min(...inteiro.becos))}: sem saída e sem perigo que devolva`);
  fase.moedas.forEach((m, j) => { if (!inteiro.moedas.has(j)) erros.push(`ninguém alcança a moeda em ${onde(m.x)}`); });
  return { erros, texto: [...texto, ...erros.map((e) => `ERRO  ${e}`)].join('\n') };
}

const EXEMPLO = {
  bloco: 16, corpo: { l: 16, a: 32 },
  salas: [
    { nome: 'degrau', pergunta: 'consigo andar e pular?', mapa: [
      '....................',
      '....................',
      '............o.......',
      '....................',
      '....................',
      '..........#####.....',
      '..P.......#####.....',
      '####################',
      '####################',
      '####################'] },
    { nome: 'vão raso', pergunta: 'atravesso sem cair? E se cair, saio de lá?', mapa: [
      '....................',
      '....................',
      '....................',
      '.........o..........',
      '....................',
      '....................',
      '.i..................',
      '#######.....########',
      '#######.....########',
      '####################'] },
    { nome: 'vazada', pergunta: 'dá para passar por baixo dela e pousar em cima?', mapa: [
      '....................',
      '...............o....',
      '.............#######',
      '.............#######',
      '.......====..#######',
      '.............#######',
      '.............#######',
      '####################',
      '####################',
      '####################'] },
    { nome: 'espinhos', pergunta: 'o mesmo vão, agora com perigo?', mapa: [
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '.i...............F..',
      '#######......#######',
      '#######......#######',
      '#######^^^^^^#######'] },
  ],
};
const VIZINHO = new URL('../../../../forja-gameplay/skills/character-controller/scripts/plataforma.mjs', import.meta.url);

async function principal(argv) {
  const { readFileSync } = await import('node:fs'), { pathToFileURL } = await import('node:url'), { resolve } = await import('node:path');
  const valor = (nome) => { const i = argv.indexOf(nome); return i < 0 ? undefined : argv[i + 1]; };
  if (argv.includes('--exemplo')) return console.log(JSON.stringify(EXEMPLO, null, 1));
  const arquivo = argv.find((x, i) => !x.startsWith('--') && !['--controle', '--folga'].includes(argv[i - 1]));
  if (!arquivo) return console.log('node fase.mjs fase.json [--controle src/plataforma.mjs] [--folga 0.75]\nnode fase.mjs --exemplo > fase.json');
  const controle = await import(valor('--controle') ? pathToFileURL(resolve(valor('--controle'))) : VIZINHO).catch(() => null);
  if (!controle?.passo) { console.error('Não achei o personagem. Diga onde ele está com --controle: o plataforma.mjs de character-controller, ou um módulo seu com passo, novoPersonagem, moverEmBlocos e AJUSTES.'); process.exitCode = 2; return; }
  try { const { texto, erros } = conferir(JSON.parse(readFileSync(arquivo, 'utf8')), controle, Number(valor('--folga') ?? 0.75)); console.log(texto); if (erros.length) process.exitCode = 1; }
  catch (e) { console.error(`ERRO  ${e.message}`); process.exitCode = 1; }
}

async function testar() { console.log('todo'); }

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('fase.mjs')) await (argv.includes('--teste') ? testar() : principal(argv.slice(2)));
