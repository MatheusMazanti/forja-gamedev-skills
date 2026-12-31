#!/usr/bin/env node
// Lê uma fase desenhada em letras: letra vira bloco, objeto ou ponto de nascimento. Copie o trecho "mapa" para o jogo.
// Uso: node mapa.mjs fase.txt [--blocos '#^' --objetos 'P=heroi,F=fim,o=moeda']     confere um arquivo e sai com código 1 se houver erro
//      node mapa.mjs --teste

// trecho: mapa
/**
 * blocos: letras que ficam na grade ('#' chão, '^' espinho). solidos: as que seguram o corpo; tijolo novo entra nas duas listas, senão o herói o atravessa.
 * objetos: { letra: tipo }, que saem da grade e viram uma lista.
 * unicos: tipos que precisam aparecer uma vez só. O vazio é '.', e nunca espaço: editor e agente apagam espaço no fim da linha.
 * O erro diz todos os problemas de uma vez, com linha e coluna contadas a partir de 1, no canto do mapa.
 */
export function lerMapa(texto, { blocos = '#', solidos = '#', objetos = {}, unicos = [], bloco = 16 } = {}) {
  const linhas = texto.replace(/^\s*\n|\s+$/g, '').split('\n').map((l) => l.trim()), colunas = linhas[0].length, erros = [];
  const mapa = { colunas, linhas: linhas.length, bloco, largura: colunas * bloco, altura: linhas.length * bloco, objetos: [] };
  linhas.forEach((l, cy) => {
    if (l.length !== colunas) erros.push(`linha ${cy + 1}: tem ${l.length} letras, e a primeira tem ${colunas}`);
    [...l].forEach((c, cx) => {
      if (c in objetos) mapa.objetos.push({ tipo: objetos[c], cx, cy, x: (cx + 0.5) * bloco, y: (cy + 1) * bloco });   // o pé: meio do bloco, embaixo
      else if (c !== '.' && !blocos.includes(c)) erros.push(`linha ${cy + 1}, coluna ${cx + 1}: letra ${JSON.stringify(c)} desconhecida; valem . ${[...blocos, ...Object.keys(objetos)].join(' ')}`);
    });
  });
  for (const tipo of unicos) {
    const n = mapa.objetos.filter((o) => o.tipo === tipo).length;
    if (n !== 1) erros.push(`"${tipo}" aparece ${n} vezes, e precisa ser 1`);
  }
  if (erros.length) throw new Error(`mapa com ${erros.length} ${erros.length === 1 ? 'erro' : 'erros'}:\n${erros.slice(0, 10).join('\n')}`);
  mapa.letra = (cx, cy) => (blocos.includes(linhas[cy]?.[cx]) ? linhas[cy][cx] : '.');            // fora do mapa, vazio
  mapa.solido = (cx, cy) => cx < 0 || cx >= colunas || solidos.includes(mapa.letra(cx, cy));       // os lados são parede; em cima e embaixo se passa
  mapa.trocar = (cx, cy, letra) => { linhas[cy] = linhas[cy].slice(0, cx) + letra + linhas[cy].slice(cx + 1); };   // bloco que quebra ou porta que abre
  mapa.achar = (tipo) => mapa.objetos.filter((o) => o.tipo === tipo);
  return mapa;
}

/** Junta os blocos sólidos vizinhos em retângulos { x, y, l, a }, em pixels: menos contas por passo, e nenhuma emenda no meio do chão. Traz também os dois lados do mapa. */
export function juntarParedes(mapa) {
  const B = mapa.bloco, usado = new Set(), saida = [-B, mapa.largura].map((x) => ({ x, y: -mapa.altura, l: B, a: mapa.altura * 3 }));
  const livre = (cx, cy) => cx < mapa.colunas && cy < mapa.linhas && mapa.solido(cx, cy) && !usado.has(cy * mapa.colunas + cx);
  for (let cy = 0; cy < mapa.linhas; cy++) for (let cx = 0; cx < mapa.colunas; cx++) {
    if (!livre(cx, cy)) continue;
    let l = 1, a = 1;
    while (livre(cx + l, cy)) l++;
    const cabe = (y) => { for (let i = 0; i < l; i++) if (!livre(cx + i, y)) return false; return true; };
    while (cabe(cy + a)) a++;
    for (let y = cy; y < cy + a; y++) for (let x = cx; x < cx + l; x++) usado.add(y * mapa.colunas + x);
    saida.push({ x: cx * B, y: cy * B, l: l * B, a: a * B });
  }
  return saida;
}
// fim: mapa

// trecho: fase
/** A legenda do jogo fica em um lugar só: o leitor, o desenho e o teste usam a mesma. */
export const LEGENDA = { blocos: '#^', objetos: { P: 'heroi', F: 'fim', o: 'moeda' }, unicos: ['heroi', 'fim'], bloco: 16 };
export const FASE = `
......................
..........oo..........
.........####.........
.P..o............o..F.
#######..^^..#########
#######..##..#########
`;
export function montarFase(texto = FASE) {
  const mapa = lerMapa(texto, LEGENDA), [heroi] = mapa.achar('heroi'), [fim] = mapa.achar('fim');
  return { mapa, heroi: { x: heroi.x, y: heroi.y }, fim, moedas: mapa.achar('moeda'), paredes: juntarParedes(mapa) };
}
// fim: fase

async function testar() {
  const { default: certo } = await import('node:assert/strict'), { spawnSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url');
  const erro = (texto, op = LEGENDA) => { try { lerMapa(texto, op); return ''; } catch (e) { return e.message; } };
  const { mapa, heroi, fim, moedas, paredes } = montarFase();
  certo.deepEqual([mapa.colunas, mapa.linhas, mapa.largura, mapa.altura], [22, 6, 352, 96], 'o tamanho do mapa está errado');
  certo.deepEqual(heroi, { x: 24, y: 64 }, 'o P não virou o pé do herói, no meio do bloco');
  certo.deepEqual([fim.cx, fim.cy, moedas.length], [20, 3, 4], 'o fim ou as moedas saíram do lugar');
  certo.deepEqual([mapa.letra(9, 4), mapa.letra(1, 3), mapa.letra(5, 99)], ['^', '.', '.'], 'a grade guardou a letra de um objeto, ou perdeu a de um bloco');
  certo.deepEqual([mapa.solido(0, 4), mapa.solido(9, 4), mapa.solido(-1, 0), mapa.solido(22, 0), mapa.solido(3, 99), mapa.solido(3, -1)], [true, false, true, true, false, false], 'solido() errou o chão, o espinho ou as bordas do mapa');

  certo.match(erro(FASE.replace('.P..o', 'P..o')), /^mapa com 1 erro:\nlinha 4: tem 21 letras, e a primeira tem 22$/, 'a linha torta não foi dita');
  certo.match(erro(FASE.replace('^^', '^x')), /linha 5, coluna 11: letra "x" desconhecida; valem \. # \^ P F o/, 'a letra desconhecida não foi dita, com linha e coluna');
  certo.match(erro(FASE.replace('P', '.').replace('oo', 'FF')), /"heroi" aparece 0 vezes, e precisa ser 1\n"fim" aparece 3 vezes, e precisa ser 1/, 'faltou o herói, ou sobrou um fim, e ninguém disse');
  certo.equal(erro(FASE.replaceAll('\n', '\r\n')), '', 'o fim de linha do Windows virou letra desconhecida');
  certo.equal(erro(FASE.replaceAll('\n', '\n    ')), '', 'o recuo do código virou letra desconhecida');
  certo.match(erro('#\t#', { blocos: '#' }), /coluna 2: letra "\\t"/, 'o tab no meio do mapa não aparece no erro');

  // Os retângulos cobrem os mesmos blocos, uma vez cada, com o menor número de peças que a varredura acha.
  const coberto = new Map(), dentro = paredes.filter((r) => r.x >= 0 && r.x < mapa.largura); for (const r of dentro) for (let y = r.y; y < r.y + r.a; y += 16) for (let x = r.x; x < r.x + r.l; x += 16) coberto.set(`${x / 16},${y / 16}`, (coberto.get(`${x / 16},${y / 16}`) ?? 0) + 1);
  for (let cy = 0; cy < 6; cy++) for (let cx = 0; cx < 22; cx++) certo.equal(coberto.get(`${cx},${cy}`) ?? 0, mapa.solido(cx, cy) ? 1 : 0, `os retângulos erraram o bloco ${cx},${cy}`);
  certo.ok(dentro.every((r) => r.x + r.l <= mapa.largura && r.y + r.a <= mapa.altura), 'um retângulo saiu do mapa');
  certo.equal(dentro.length, 4, 'os blocos vizinhos não viraram um retângulo só'); certo.deepEqual(paredes.filter((r) => !dentro.includes(r)), [-16, 352].map((x) => ({ x, y: -96, l: 16, a: 288 })), 'faltou a parede de um dos lados do mapa, ou quem pula alto passa por cima dela');

  const fileira = () => Array.from({ length: 22 }, (_, cx) => mapa.letra(cx, 5)).join(''); certo.equal(fileira(), '#######..##..#########');
  mapa.trocar(9, 5, '.'); certo.equal(fileira(), '#######...#..#########', 'trocar um bloco mexeu no vizinho, ou não mexeu nele');
  const tijolo = (solidos) => juntarParedes(lerMapa('..\n#B', { blocos: '#B', solidos })).slice(2).map((r) => r.l); certo.deepEqual([tijolo('#B'), tijolo('#')], [[32], [16]], 'a letra em solidos não virou parede');

  const eu = fileURLToPath(import.meta.url), rodar = (texto) => spawnSync(process.execPath, [eu, '-', '--blocos', '#^', '--objetos', 'P=heroi,F=fim,o=moeda'], { input: texto, encoding: 'utf8' });
  certo.equal(rodar(FASE).status, 0); certo.equal(rodar(FASE.replace('^^', '^x')).status, 1, 'o comando saiu com código 0 em um mapa com erro');
  console.log(`ok: ${mapa.colunas} x ${mapa.linhas}, ${paredes.length} paredes, ${mapa.objetos.length} objetos, e os erros com linha e coluna`);
}

if (globalThis.process?.argv[1]?.endsWith('mapa.mjs')) {
  const args = process.argv.slice(2), op = (k, padrao) => (args.includes(k) ? args[args.indexOf(k) + 1] : padrao);
  if (args.includes('--teste')) await testar().catch((e) => { console.error(`FALHOU: ${e.message.split("\n")[0]}`); process.exit(1); });
  else if (!args.length || args[0].startsWith('--')) console.log("node mapa.mjs fase.txt [--blocos '#^' --objetos 'P=heroi,F=fim,o=moeda']  |  --teste");
  else try {
    const { readFileSync } = await import('node:fs');                                               // aqui, e não no topo: assim o navegador também abre este arquivo
    const mapa = lerMapa(readFileSync(args[0] === '-' ? 0 : args[0], 'utf8'), { blocos: op('--blocos', '#^'), objetos: Object.fromEntries(op('--objetos', 'P=heroi,F=fim,o=moeda').split(',').map((x) => x.split('='))) });
    console.log(`${mapa.colunas} x ${mapa.linhas} blocos, ${mapa.objetos.length} objetos`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
