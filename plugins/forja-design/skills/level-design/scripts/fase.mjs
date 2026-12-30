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
const jogadas = ({ andar, soltas, seguras, depois }) => {
  const lista = [{ minimo: 2, faz: (n) => ({ direcao: 0, apertou: n === 0, segura: true }) }];
  for (const direcao of [1, -1]) {
    for (const minimo of andar) for (const noAr of [direcao, 0]) lista.push({ minimo, faz: (n, p) => ({ direcao: p.noChao ? direcao : noAr }) }); // anda, e cai para a frente ou reto
    for (const beira of [false, true]) for (const segura of seguras) for (const solta of soltas) for (const volta of solta === 999 ? [0] : depois) {
      lista.push({ minimo: 2, beira, faz: (n) => ({ direcao: n < solta ? direcao : volta * direcao, apertou: n === 0, segura: n >= 0 && n < segura }) });
    }
  }
  for (const direcao of [0, 1, -1]) lista.push({ minimo: 2, vazada: true, faz: (n) => ({ direcao: n ? direcao : 0, apertou: n === 0, segura: true, baixo: n === 0 }) });
  return lista;
};
const COMUNS = jogadas({ andar: [8], soltas: [999, 22, 12], seguras: [999, 1], depois: [0] });
const TODAS = jogadas({ andar: [2, 8], soltas: [999, 28, 22, 17, 12, 8, 4], seguras: [999, 1], depois: [0, -1] }); // com passinho, meio pulo e freio no ar: umas 4 vezes mais

/** Visita todo lugar em que dá para ficar de pé, a partir do começo. Não conhece inimigo nem plataforma que anda. */
function explorar(fase, bloco, corpo, { passo, novoPersonagem, moverEmBlocos }, ajustes, lista) {
  const nos = new Map(), fila = [], moedas = new Set(), voltas = new Map(), letra = (lugar) => ({ x: lugar.x - bloco / 2, y: lugar.y - bloco, l: bloco, a: bloco }), alvo = letra(fase.fim), postes = fase.voltas.map(letra);
  const guardar = (p) => {
    const chave = [Math.round(p.x / (bloco / 2)), Math.round(p.y / (bloco / 8)), Math.round(p.vx / ajustes.velocidade)].join();
    if (!nos.has(chave)) { nos.set(chave, { p, vai: [], sai: false, vence: false }); fila.push(nos.get(chave)); }
    return nos.get(chave);
  };
  const nascer = (lugar) => guardar(novoPersonagem(lugar.x - corpo.l / 2, lugar.y - corpo.a));
  let chegou = false;
  nascer(fase.inicio);
  for (let k = 0; k < fila.length; k++) {
    const no = fila[k], perto = fase.blocos.filter((b) => b.x < no.p.x + 30 * bloco && b.x + b.l > no.p.x - 30 * bloco), mover = moverEmBlocos(perto, corpo.l, corpo.a);
    for (const { minimo, beira, vazada, faz } of lista) {
      if (vazada && !no.p.naVazada) continue;
      const p = { ...no.p }, pegou = [];
      let n = beira ? -1 : 0, morreu = false, venceu = false, andou = true;
      for (let i = 0; i < 600 && !morreu && !venceu && andou; i++) {
        let q = null;
        if (n < 0) { // acabou o chão no próximo passo? Então é agora que se pula
          q = { ...p }; passo(q, faz(n, q), DT, mover, ajustes);
          if (q.noChao) andou = q.x !== p.x; else { n = 0; q = null; }
        }
        if (q) Object.assign(p, q); else passo(p, faz(n, p), DT, mover, ajustes);
        if (n >= 0) n++;
        fase.moedas.forEach((m, j) => { if (encosta(p, corpo, m)) pegou.push(j); });
        postes.forEach((r, j) => { if (!voltas.has(j) && encosta(p, corpo, r)) voltas.set(j, nascer(fase.voltas[j])); }); // morreu depois daqui? É deste lugar que se continua
        morreu = p.y > fase.a + bloco || fase.espinhos.some((e) => encosta(p, corpo, e));
        venceu = encosta(p, corpo, alvo);
        if (n >= minimo && p.noChao) break;
      }
      if (!morreu) for (const j of pegou) moedas.add(j); // a que só se pega morrendo não conta
      if (morreu || venceu) { no.sai = true; no.vence ||= venceu; chegou ||= venceu; } else if (p.noChao) no.vai.push(guardar(p));
    }
  }
  // Beco: lugar em que se fica de pé, sem caminho até o fim nem um jeito de morrer e voltar. Do ponto de volta, morrer não ajuda: só serve chegar ao fim.
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const no of fila) { if (!no.sai && no.vai.some((v) => v.sai)) mudou = no.sai = true; if (!no.vence && no.vai.some((v) => v.vence)) mudou = no.vence = true; }
  }
  return { chegou, moedas, longe: fila.reduce((m, no) => Math.max(m, no.p.x + corpo.l), 0), becos: fila.filter((no) => !no.sai).map((no) => no.p.x), presas: [...voltas].filter(([, no]) => !no.vence).map(([j]) => fase.voltas[j].x) };
}

/** dados: o fase.json. controle: o módulo do personagem, com passo, novoPersonagem, moverEmBlocos e AJUSTES. */
export function conferir(dados, controle, folga = 0.75) {
  const { bloco, corpo } = dados;
  if (!(corpo?.l > 0 && corpo?.a > 0)) throw new Error('falta corpo: { "l": largura, "a": altura }, na unidade de bloco');
  const fase = lerFase(dados), ajustes = { ...controle.AJUSTES, ...dados.ajustes }, erros = [], texto = [];
  const onde = (x) => { const s = fase.salas.findLast((t) => t.x <= x) ?? fase.salas[0]; return `"${s.nome}", coluna ${Math.floor((x - s.x) / bloco) + 1}`; };
  const procurar = (a, bom) => { const r = explorar(fase, bloco, corpo, controle, a, COMUNS); return bom(r) ? r : explorar(fase, bloco, corpo, controle, a, TODAS); }; // antes de se queixar, tenta tudo
  const inteiro = procurar(ajustes, (r) => r.chegou && !r.becos.length && !r.presas.length && r.moedas.size === fase.moedas.length);
  const menor = inteiro.chegou && procurar({ ...ajustes, altura: ajustes.altura * folga, velocidade: ajustes.velocidade * folga }, (r) => r.chegou);
  const conta = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  texto.push(`${conta(fase.salas.length, 'sala', 'salas')}, ${fase.l / bloco} × ${fase.a / bloco} blocos, ${conta(fase.voltas.length, 'ponto', 'pontos')} de volta, ${conta(fase.moedas.length, 'moeda', 'moedas')}`);
  if (!inteiro.chegou) erros.push(`não dá para terminar: quem joga para em ${onde(inteiro.longe)}`);
  else if (!menor.chegou) erros.push(`há um pulo obrigatório acima de ${Math.round(folga * 100)}% do alcance: com o pulo menor, quem joga para em ${onde(menor.longe)}`);
  else texto.push(`dá para terminar, até com ${Math.round(folga * 100)}% do pulo`);
  if (inteiro.chegou && inteiro.becos.length) erros.push(`dá para ficar preso em ${onde(Math.min(...inteiro.becos))}: sem saída e sem perigo que devolva`);
  if (inteiro.chegou) for (const x of inteiro.presas) erros.push(`quem volta ao ponto em ${onde(x)} não chega mais ao fim`);
  if (inteiro.chegou) fase.moedas.forEach((m, j) => { if (!inteiro.moedas.has(j)) erros.push(`ninguém alcança a moeda em ${onde(m.x)}`); });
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

async function testar() {
  const falhas = [], certo = (c, m) => { if (!c) falhas.push(m); }, copia = (x) => JSON.parse(JSON.stringify(x)), virgula = (n) => n.toFixed(1).replace('.', ',');
  const { existsSync, readFileSync } = await import('node:fs'), ler = (caminho) => { const u = new URL(caminho, import.meta.url); return existsSync(u) ? readFileSync(u, 'utf8') : null; };
  // O leitor.
  const f = lerFase(EXEMPLO), tem = (lista, r) => lista.some((b) => Object.entries(r).every(([k, v]) => b[k] === v));
  certo(f.l === 1280 && f.a === 160 && f.voltas.length === 2 && f.moedas.length === 3 && f.espinhos.length === 6, 'o leitor contou errado');
  certo(tem(f.blocos, { x: 160, y: 80, l: 80, a: 32 }) && tem(f.blocos, { x: 320, y: 112, l: 112, a: 32 }), 'o leitor não juntou os blocos em retângulos');
  certo(tem(f.blocos, { x: 752, y: 64, l: 64, a: 4, vazada: true }), 'o leitor não marcou a plataforma vazada');
  certo(f.inicio.x === 40 && f.inicio.y === 112 && f.fim.x === 1240 && f.fim.y === 112, 'o leitor errou o lugar do começo ou do fim');
  certo(tem(f.espinhos, { x: 1076, y: 152, l: 8, a: 8 }), 'o espinho devia ferir em metade da letra, no meio e embaixo'); certo([-16, 1280].every((x) => tem(f.blocos, { x, l: 16 })), 'faltou a parede invisível em uma das pontas');
  const queixa = (mudar) => { const d = copia(EXEMPLO); mudar(d); try { lerFase(d); } catch (e) { return e.message; } return ''; };
  certo(/sala "vazada": são 10 linhas/.test(queixa((d) => { d.salas[2].mapa[3] += '.'; })), 'linha de outro tamanho passou sem aviso');
  certo(/a letra "x" não existe/.test(queixa((d) => { d.salas[0].mapa[0] = `x${'.'.repeat(19)}`; })), 'letra desconhecida passou sem aviso');
  certo(/falta o começo/.test(queixa((d) => { d.salas[3].mapa[6] = '.'.repeat(20); })), 'fase sem fim passou sem aviso');
  const controle = await import(VIZINHO).catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; });
  if (!controle) console.log('sem character-controller ao lado: só o leitor foi conferido');
  else {
    const jogar = (mudar = () => {}, folga) => { const d = copia(EXEMPLO); mudar(d); return conferir(d, controle, folga); }, bom = jogar(), linha = (sala, j, texto) => (d) => { d.salas[sala].mapa[j] = texto; };
    certo(!bom.erros.length, `o exemplo não passa: ${bom.erros}`);
    const guia = ler('../references/fase-linear.md'); if (guia !== null) certo(guia.includes(bom.texto), `references/fase-linear.md não traz a saída do exemplo:\n${bom.texto}`);
    // Uma sala plana com um buraco: o pulo cheio passa por 9 blocos e não por 10, e 75% dele, por 7 e não por 8.
    const buraco = (n) => conferir({ bloco: 16, corpo: { l: 16, a: 32 }, salas: [{ nome: 'buraco', mapa: [...Array(8).fill('.'.repeat(24 + n)), `P${'.'.repeat(22 + n)}F`, `${'#'.repeat(12)}${'.'.repeat(n)}${'#'.repeat(12)}`] }] }, controle).texto;
    certo(/dá para terminar/.test(buraco(7)), `7 blocos de vão deviam caber em 75% do pulo: ${buraco(7)}`);
    for (const n of [8, 9]) certo(/acima de 75% do alcance.*"buraco", coluna 1[23]/.test(buraco(n)), `${n} blocos de vão deviam passar só com o pulo inteiro: ${buraco(n)}`);
    certo(/não dá para terminar: quem joga para em "buraco", coluna 1[23]/.test(buraco(10)), `10 blocos de vão são impossíveis, e passaram: ${buraco(10)}`);
    // Salas pequenas, uma pergunta cada: descer da vazada, altura no limite, corpo que não cabe e pilar que pede meio pulo com freio no ar.
    const sala = (mapa, corpo = { l: 16, a: 32 }) => conferir({ bloco: 16, corpo, salas: [{ nome: 'sala', mapa }] }, controle).texto, tunel = ['##########', '#...##...#', '#........#', '#P......F#', '##########'];
    certo(/dá para terminar, até/.test(sala(['########', '#......#', '#P.....#', '#======#', '#......#', '#.....F#', '########'])), 'o caminho por dentro da plataforma vazada, de cima para baixo, não foi achado');
    certo(/acima de 75% do alcance/.test(sala(['..........', '..........', '..........', '.........F', '.....#####', '.....#####', '.....#####', 'P....#####', '##########'])), 'um degrau de 4 blocos, que 75% do pulo não sobe, passou por fácil');
    certo(/dá para terminar, até/.test(sala(tunel)) && /não dá para terminar/.test(sala(tunel, { l: 16, a: 40 })), 'um corpo de 40 px passou em um túnel de 32, ou o de 32 não passou');
    certo(/dá para terminar, até/.test(sala(['...............', '...............', '..........^....', '...............', '...............', 'P.........#...F', '###.......#.###', '..........#....', '...^^^^^^^#^...'])), 'o pilar embaixo do espinho, que pede soltar a direção na hora certa, foi dado por impossível');
    // Defeitos plantados no exemplo.
    certo(/ninguém alcança a moeda em "vazada", coluna 5/.test(jogar(linha(2, 8, '####o###############')).texto), 'a moeda dentro da parede passou');
    const sem = jogar(linha(2, 4, '.............#######')); certo(/não dá para terminar: quem joga para em "vazada", coluna 14/.test(sem.texto) && sem.erros.length === 1, `sem a plataforma vazada, a fase é impossível, e passou: ${sem.texto}`);
    const poco = jogar((d) => { d.salas[1].mapa.splice(9, 1, ...Array(4).fill('#######.....########'), '#'.repeat(20)); for (const k of [0, 2, 3]) d.salas[k].mapa.splice(9, 0, ...Array(4).fill(d.salas[k].mapa[8])); });
    certo(/dá para ficar preso em "vão raso", coluna 8/.test(poco.texto) && poco.erros.length === 1, `o poço sem saída passou: ${poco.texto}`);
    certo(jogar((d) => { d.salas[3].mapa[7] = d.salas[3].mapa[8] = '#######^^^^^^#######'; }).erros.length === 0, 'espinho no buraco não devia atrapalhar quem pula por cima');
    certo(jogar((d) => { d.salas[3].mapa[6] = '.i.....^.........F..'; d.salas[3].mapa[7] = '####################'; }).erros.length === 0 && jogar((d) => { for (const j of [0, 1, 2, 3, 4, 5, 6]) d.salas[3].mapa[j] = `.......^${j === 6 ? '.........F..' : '.'.repeat(12)}`; }).erros.length > 0, 'uma parede de espinhos devia parar a fase, e um espinho só, não');
    certo(jogar((d) => { d.ajustes = { altura: 40 }; }).erros.length > 0, 'os ajustes do fase.json não entraram na conta');
    // O alcance de verdade: corre, pula no último passo de chão (ou depois dele, com a tolerância de borda) e vê onde a frente do corpo pousa.
    const { passo, novoPersonagem, moverEmBlocos, AJUSTES } = controle, mover = moverEmBlocos([{ x: -9999, y: 0, l: 9999, a: 999 }], 16, 32), corre = { direcao: 1, segura: true };
    const alcance = (atrasos) => Math.max(...Array.from({ length: 30 }, (_, fase) => Math.max(...atrasos.map((atraso) => {
      const p = novoPersonagem(-150 - fase / 8, -32); let fora = -1, pulou = false;
      for (let i = 0; i < 300; i++) { const q = { ...p }; passo(q, corre, DT, mover); if (!q.noChao && i > 2 && !pulou) fora++; const apertou = fora === atraso && !pulou; pulou ||= apertou; passo(p, { ...corre, apertou }, DT, mover); if (pulou && p.vy > 0 && p.y >= -32) return p.x + 16; }
      return 0;
    })))) / 16, seco = alcance([0]), borda = alcance([0, 1, 2, 3, 4, 5, 6]);
    const sobe = (vezes) => { const p = novoPersonagem(-100, -32); let topo = 0; for (let i = 0; i < 200; i++) { const ali = i > 3 && !p.pulando || (vezes > 1 && p.pulando && p.vy >= 0); if (ali && i > 5) { vezes--; p.tBorda = 1; } passo(p, { direcao: 0, segura: true, apertou: ali }, DT, mover); topo = Math.min(topo, p.y + 32); if (vezes < 1 && p.vy > 0) break; } return -topo / 16; };
    const skill = ler('../SKILL.md'), ficha = ler('../../../../forja-nucleo/skills/genre-recipes/references/plataforma-e-metroidvania.md');
    const dito = `${virgula(seco)} blocos, e ${virgula(borda)} com a tolerância de borda`; certo(skill === null || skill.includes(dito), `o SKILL.md não traz o alcance medido: ${dito}`);
    certo(AJUSTES.altura === 72 && sobe(1) > 4 && sobe(1) < 5 && sobe(2) > 8.9 && sobe(2) < 9.1, `o pulo devia subir 4,5 blocos, e dois seguidos, 9: ${sobe(1)} e ${sobe(2)}`);
    certo(ficha === null || (ficha.includes(dito) && borda > 11 && borda < 12), `a ficha de plataforma não traz o alcance medido, ou o vão de 12 já não barra: ${dito}`);
  }
  if (falhas.length) { console.error(falhas.map((x) => `FALHOU: ${x}`).join('\n')); process.exitCode = 1; } else console.log('ok');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('fase.mjs')) await (argv.includes('--teste') ? testar() : principal(argv.slice(2)));
