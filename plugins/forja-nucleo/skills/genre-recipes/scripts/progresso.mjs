#!/usr/bin/env node
// Confere se o jogador pode ficar preso. Explora todo estado possível de um mundo com portas, habilidades e chaves,
// ou de uma árvore de receitas, e serve de base para o resolvedor de um puzzle (importe explorar e becos).
// Uso:
//   node progresso.mjs mundo.json            lugares, habilidades, becos sem saída (sai com 1 se houver)
//   node progresso.mjs receitas.json         ordem das receitas, segundos do zero até cada item, receita impossível
//   node progresso.mjs --exemplo mundo       imprime um mundo.json     --exemplo receitas   imprime um receitas.json
//   node progresso.mjs --teste
//
// mundo.json: { "inicio", "fim", "portas": [{ "de", "para", "precisa"?, "chave"?, "so_ida"?, "atalho"? }],
//               "itens": { "garra": "poço" }, "chaves": { "ferro": ["mina"] }, "volta": "vila" }
//   precisa: "garra", "garra + salto" (as duas) ou "salto | garra + corrida" (qualquer lado do |).
//   chave: gasta uma chave na primeira vez.  so_ida: queda sem volta.  atalho: só abre pelo lado "de", e depois fica aberto.
//   volta: lugar para onde o menu sempre leva (opcional).
// receitas.json: { "dia": 600, "meta": ["fogueira"], "itens": { "pedra": { "segundos": 6, "precisa": "picareta" } } }
//   dia: segundos de luz até a primeira noite.  gasta: ingredientes consumidos.  da: quantos saem de cada vez.
//   precisa: ferramenta ou bancada que a pessoa tem e não gasta, com + e | como nas portas. Entre alternativas, vale a mais rápida.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MUNDO = {
  inicio: 'vila', fim: 'trono',
  portas: [
    { de: 'vila', para: 'floresta' }, { de: 'floresta', para: 'poço', so_ida: true }, { de: 'poço', para: 'floresta', precisa: 'garra' },
    { de: 'vila', para: 'telhado', precisa: 'garra' }, { de: 'telhado', para: 'sótão', precisa: 'garra' }, { de: 'floresta', para: 'abismo', precisa: 'salto' },
    { de: 'vila', para: 'cripta', chave: 'ferro' }, { de: 'abismo', para: 'trono', precisa: 'salto + garra' }, { de: 'cripta', para: 'poço', atalho: true }],
  itens: { garra: 'poço', salto: 'sótão' }, chaves: { ferro: ['telhado'] } };

export const RECEITAS = {
  dia: 600, meta: ['machado', 'fogueira', 'abrigo'],
  itens: {
    madeira: { segundos: 4 }, fibra: { segundos: 3 }, pedra: { segundos: 6, precisa: 'picareta' },
    bancada: { gasta: { madeira: 8 }, segundos: 2 }, corda: { gasta: { fibra: 3 }, segundos: 1 },
    picareta: { gasta: { madeira: 5, corda: 1 }, segundos: 3, precisa: 'bancada' }, machado: { gasta: { madeira: 3, pedra: 4, corda: 1 }, segundos: 3, precisa: 'bancada' },
    fogueira: { gasta: { madeira: 6, pedra: 5 }, segundos: 2 }, abrigo: { gasta: { madeira: 20, corda: 4 }, segundos: 10 } } };

// ---------- o explorador: serve para qualquer jogo cujo estado cabe em JSON ----------
/** Visita todo estado alcançável, do mais perto ao mais longe. jogadas(estado) devolve [[nome, estadoNovo], ...] e não altera o que recebe. */
export function explorar(inicial, jogadas, limite = 300000) {
  const nos = new Map([[JSON.stringify(inicial), { estado: inicial, de: null, jogada: null, passos: 0, volta: [] }]]);
  for (const [chave, no] of nos) for (const [jogada, estado] of jogadas(no.estado)) { // o Map cresce enquanto é lido: é uma busca em largura
    const k = JSON.stringify(estado);
    if (!nos.has(k)) {
      if (nos.size >= limite) throw new Error(`mais de ${limite} estados: tire do arquivo o que não abre nem fecha nada, ou confira por região`);
      nos.set(k, { estado, de: chave, jogada, passos: no.passos + 1, volta: [] });
    }
    nos.get(k).volta.push(chave);
  }
  return nos;
}

/** Os estados de onde nenhuma sequência de jogadas chega a um estado em que fim(estado) é verdadeiro. */
export function becos(nos, fim) {
  const salvos = new Set([...nos].filter(([, n]) => fim(n.estado)).map(([k]) => k));
  for (const k of salvos) for (const v of nos.get(k).volta) salvos.add(v);
  return [...nos].filter(([k]) => !salvos.has(k)).map(([, n]) => n);
}

/** As jogadas do começo até este estado, pelo caminho mais curto. */
export function caminho(nos, no) {
  const c = [];
  for (; no.de !== null; no = nos.get(no.de)) c.unshift(no.jogada);
  return c;
}

// ---------- puzzle: a mesma busca resolve a fase ----------
// trecho: fase
/** Fase em texto: @ jogador, # parede, $ caixa, o buraco, > saída. A caixa tapa o buraco. regras.empurra = false desliga a mecânica nova. */
export function lerFase(texto, regras = { empurra: true }) {
  const mapa = texto.trim().split('\n'), onde = (c) => mapa.flatMap((l, y) => [...l].flatMap((v, x) => (v === c ? [`${x},${y}`] : [])));
  const [saida] = onde('>'), inicial = { eu: onde('@')[0], caixas: onde('$'), buracos: onde('o') };
  const jogadas = (e) => Object.entries({ cima: [0, -1], baixo: [0, 1], esquerda: [-1, 0], direita: [1, 0] }).flatMap(([nome, [dx, dy]]) => {
    const [x, y] = e.eu.split(',').map(Number), a = `${x + dx},${y + dy}`, b = `${x + 2 * dx},${y + 2 * dy}`;
    const parede = (p) => { const [i, j] = p.split(','); return (mapa[j]?.[i] ?? '#') === '#'; };
    if (parede(a) || e.buracos.includes(a)) return [];
    if (!e.caixas.includes(a)) return [[nome, { ...e, eu: a }]];
    if (!regras.empurra || parede(b) || e.caixas.includes(b)) return [];
    const outras = e.caixas.filter((c) => c !== a), tapou = e.buracos.includes(b);
    return [[nome, { eu: a, caixas: tapou ? outras : [...outras, b].sort(), buracos: e.buracos.filter((c) => c !== b) }]];
  });
  return { inicial, jogadas, fim: (e) => e.eu === saida };
}

/** resolve: jogadas da solução mais curta, ou null. becos: em quantos dos estados a pessoa já perdeu sem saber. */
export function avaliarFase({ inicial, jogadas, fim }) {
  const nos = explorar(inicial, (e) => (fim(e) ? [] : jogadas(e))), venceu = [...nos.values()].find((n) => fim(n.estado));
  return { resolve: venceu ? caminho(nos, venceu) : null, estados: nos.size, becos: becos(nos, fim).length };
}
// fim: fase

// ---------- mundo com habilidades ----------
const alternativas = (precisa) => (precisa ? precisa.split('|').map((x) => x.split('+').map((y) => y.trim())) : [[]]);
const mais = (lista, x) => [...lista, x].sort();

export function regrasDoMundo(m) {
  const itens = Object.entries(m.itens ?? {}).map(([nome, v]) => ({ nome, em: v.em ?? v, precisa: v.precisa }));
  const chaves = Object.entries(m.chaves ?? {}).flatMap(([tipo, lugares]) => lugares.map((em, i) => ({ id: `${tipo} ${i + 1}`, tipo, em })));
  const pode = (e, precisa) => alternativas(precisa).some((todas) => todas.every((x) => e.tem.includes(x)));
  const jogadas = (e) => {
    const s = [];
    for (const i of itens) if (i.em === e.em && !e.tem.includes(i.nome) && pode(e, i.precisa)) s.push([`pega ${i.nome}`, { ...e, tem: mais(e.tem, i.nome) }]);
    for (const c of chaves) if (c.em === e.em && !e.pegas.includes(c.id)) s.push([`pega chave ${c.id}`, { ...e, pegas: mais(e.pegas, c.id) }]);
    m.portas.forEach((p, n) => {
      const ida = p.de === e.em, aberta = e.abertas.includes(n);
      if ((!ida && p.para !== e.em) || (!ida && (p.so_ida || (p.atalho && !aberta))) || !pode(e, p.precisa)) return;
      if (p.chave && !aberta && chaves.filter((c) => c.tipo === p.chave && e.pegas.includes(c.id)).length <= e.abertas.filter((k) => m.portas[k].chave === p.chave).length) return;
      const abre = (p.chave || p.atalho) && !aberta;
      s.push([ida ? p.para : p.de, { ...e, em: ida ? p.para : p.de, abertas: abre ? mais(e.abertas, n) : e.abertas }]);
    });
    if (m.volta && e.em !== m.volta) s.push([`volta para ${m.volta}`, { ...e, em: m.volta }]);
    return s;
  };
  return { itens, inicial: { em: m.inicio, tem: [], pegas: [], abertas: [] }, jogadas, fim: (e) => e.em === m.fim };
}

export function conferirMundo(m) {
  const { itens, inicial, jogadas, fim } = regrasDoMundo(m), erros = [], avisos = [];
  const lugares = [...new Set([m.inicio, m.fim, ...m.portas.flatMap((p) => [p.de, p.para])])], nomes = new Set(itens.map((i) => i.nome));
  for (const i of itens) if (!lugares.includes(i.em)) erros.push(`'${i.nome}' está em '${i.em}', que nenhuma porta liga`);
  for (const x of new Set([...m.portas, ...itens].flatMap((p) => alternativas(p.precisa).flat()))) if (!nomes.has(x)) erros.push(`uma porta pede '${x}', que não existe em "itens"`);
  const nos = explorar(inicial, jogadas), todos = [...nos.values()], rota = (n) => [m.inicio, ...caminho(nos, n)].join(' → ');
  for (const l of lugares) if (!todos.some((n) => n.estado.em === l)) erros.push(`'${l}' nunca é alcançado`);
  const presos = todos.some((n) => fim(n.estado)) ? becos(nos, fim) : [];
  for (const em of new Set(presos.map((n) => n.estado.em))) {
    const n = presos.find((x) => x.estado.em === em);
    if (n.de === null || !presos.includes(nos.get(n.de))) erros.push(`beco sem saída em '${em}': ${rota(n)}`); // só onde a pessoa se prende, e não cada passo depois
  }
  const habilidades = itens.map(({ nome }) => {
    const com = todos.filter((n) => n.estado.tem.includes(nome)), antes = new Set(todos.filter((n) => !n.estado.tem.includes(nome)).map((n) => n.estado.em));
    const portas = m.portas.filter((p) => alternativas(p.precisa).flat().includes(nome)), vistas = portas.filter((p) => antes.has(p.de) || (antes.has(p.para) && !p.so_ida && !p.atalho)).length;
    if (!com.length) erros.push(`'${nome}' nunca pode ser pego`);
    else {
      const perdido = becos(nos, (e) => e.tem.includes(nome)).find((n) => !presos.includes(n));
      if (perdido) avisos.push(`'${nome}' pode ficar para trás para sempre: ${rota(perdido)}`);
      if (portas.length && !vistas) avisos.push(`'${nome}' só abre portas que a pessoa ainda não viu: é chave de corredor, e não motivo para voltar`);
    }
    const depende = com.length ? itens.map((i) => i.nome).filter((x) => x !== nome && com.every((n) => n.estado.tem.includes(x))) : [];
    return { nome, passos: Math.min(...com.map((n) => n.passos)), portas: portas.length, vistas, depende };
  }).sort((a, b) => a.passos - b.passos);
  return { erros, avisos, lugares: lugares.length, estados: nos.size, habilidades };
}

// ---------- árvore de receitas ----------
export function conferirReceitas(r) {
  const erros = [], avisos = [], camadas = [], lista = Object.entries(r.itens), tem = new Set(), escolha = {};
  const precisaDe = (i) => [...alternativas(i.precisa).flat(), ...Object.keys(i.gasta ?? {})], semIsto = (nomes) => nomes.filter((x) => !tem.has(x));
  const servem = (i) => alternativas(i.precisa).filter((todas) => !semIsto(todas).length);
  for (const [nome, i] of lista) for (const x of precisaDe(i)) if (!r.itens[x]) erros.push(`'${nome}' pede '${x}', que não existe`);
  /** Segundos para ter tudo isto saindo de mãos vazias. A ferramenta é feita uma vez só, e o que sobra de uma fornada fica. */
  const doZero = (alvos) => {
    let tempo = 0; const bolsa = {}, feitas = new Set();
    const ter = (n) => { if (!feitas.has(n)) { feitas.add(n); gastar(n, 1); } };
    const gastar = (n, qtd) => {
      const i = r.itens[n], falta = Math.max(0, qtd - (bolsa[n] ?? 0)), vezes = Math.ceil(falta / (i.da ?? 1));
      if (vezes) { escolha[n].forEach(ter); for (const [g, q] of Object.entries(i.gasta ?? {})) gastar(g, q * vezes); tempo += (i.segundos ?? 0) * vezes; }
      bolsa[n] = (bolsa[n] ?? 0) + vezes * (i.da ?? 1) - qtd;
    };
    alvos.forEach(ter);
    return tempo;
  };
  for (;;) { // a escolha é feita com o que já dá para ter: assim uma ferramenta nunca depende dela mesma
    const novos = lista.filter(([n, i]) => !tem.has(n) && servem(i).length && !semIsto(Object.keys(i.gasta ?? {})).length).map(([n]) => n);
    if (!novos.length) break;
    for (const n of novos) escolha[n] = servem(r.itens[n]).sort((a, b) => doZero(a) - doZero(b))[0];
    novos.forEach((n) => tem.add(n)); camadas.push(novos);
  }
  const aspas = (nomes) => nomes.map((x) => `'${x}'`).join(' e ');
  for (const [nome, i] of lista) if (!tem.has(nome)) erros.push(`'${nome}' nunca pode ser feito: falta ${[servem(i).length ? '' : alternativas(i.precisa).map((t) => aspas(semIsto(t))).join(' ou '), aspas(semIsto(Object.keys(i.gasta ?? {})))].filter(Boolean).join(' e ')}`);
  const segundos = Object.fromEntries([...tem].map((n) => [n, doZero([n])]));
  const usados = new Set([...lista.flatMap(([, i]) => precisaDe(i)), ...(r.meta ?? [])]);
  for (const [nome, i] of lista) if (!i.gasta && !usados.has(nome)) avisos.push(`'${nome}' se coleta e nenhuma receita usa`);
  let meta = null;
  if (r.meta?.every((n) => tem.has(n))) {
    meta = doZero(r.meta);
    const parte = meta / r.dia;
    if (parte > 0.7) avisos.push(`a meta da primeira noite toma ${(parte * 100).toFixed(0)}% do dia: não sobra tempo para explorar nem errar`);
    if (parte < 0.25) avisos.push(`a meta da primeira noite toma só ${(parte * 100).toFixed(0)}% do dia: a noite não assusta`);
  }
  return { erros, avisos, camadas, segundos, meta };
}

// ---------- linha de comando ----------
export function relatorio(dados) {
  const faltam = (dados.portas ? ['inicio', 'fim'] : dados.meta ? ['itens', 'dia'] : ['itens']).filter((c) => dados[c] === undefined); if (faltam.length) throw new Error(`falta "${faltam.join('", "')}" no arquivo: compare com o que sai de --exemplo`);
  const s = [], r = dados.portas ? conferirMundo(dados) : conferirReceitas(dados);
  if (dados.portas) {
    s.push(`${r.lugares} lugares, ${r.estados} estados possíveis`);
    for (const h of r.habilidades) s.push(`${h.nome}: ${h.portas} porta(s), ${h.vistas} vista(s) antes de ter${h.depende.length ? `; só depois de ${h.depende.join(', ')}` : ''}`);
  } else {
    r.camadas.forEach((c, i) => s.push(`camada ${i + 1}: ${c.map((n) => `${n} (${r.segundos[n]} s)`).join(', ')}`));
    if (r.meta !== null) s.push(`meta: ${dados.meta.join(' + ')} em ${r.meta} s, ou ${((r.meta / dados.dia) * 100).toFixed(0)}% do dia de ${dados.dia} s`);
  }
  s.push(...r.erros.map((x) => `ERRO  ${x}`), ...r.avisos.map((x) => `AVISO ${x}`));
  return { texto: s.join('\n'), codigo: r.erros.length ? 1 : 0 };
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, copia = (x) => JSON.parse(JSON.stringify(x));
  const errosDe = (muda) => { const m = copia(MUNDO); muda(m); return conferirMundo(m); }, tem = (lista, t) => lista.some((x) => x.includes(t));
  // Mundo: o exemplo está certo, e cada defeito plantado aparece.
  let r = conferirMundo(MUNDO);
  certo(!r.erros.length, `acusou erro no mundo certo: ${r.erros}`);
  certo(r.habilidades[0].nome === 'garra' && r.habilidades[0].portas === 4 && r.habilidades[0].vistas === 2, `contou mal as portas da garra: ${JSON.stringify(r.habilidades[0])}`);
  certo(r.habilidades[1].depende.join() === 'garra', 'não viu que o salto só vem depois da garra');
  r = errosDe((m) => { m.itens.garra = 'telhado'; });
  certo(tem(r.erros, "'telhado' nunca é alcançado") && tem(r.erros, "'garra' nunca pode ser pego"), 'a garra atrás da porta que pede a garra passou por alcançável');
  // A queda no poço: sem a garra lá embaixo, quem cai não sai. Pegar a garra é escolha: passar sem pegar também conta.
  r = errosDe((m) => { m.itens.garra = 'floresta'; });
  certo(tem(r.erros, "beco sem saída em 'poço': vila → floresta → poço"), `a queda sem volta passou sem aviso: ${r.erros}`);
  certo(r.erros.length === 1, `repetiu o mesmo beco: ${r.erros}`);
  certo(!errosDe((m) => { m.itens.garra = 'floresta'; m.volta = 'vila'; }).erros.length, 'com volta pelo menu, a queda não prende ninguém');
  // Chave que se gasta na porta errada: duas portas, uma chave, e o prêmio que falta está atrás de uma delas.
  const cofre = { inicio: 'sala', fim: 'fim', portas: [{ de: 'sala', para: 'armário', chave: 'ouro' }, { de: 'sala', para: 'fim', chave: 'ouro' }], chaves: { ouro: ['sala'] } };
  certo(tem(conferirMundo(cofre).erros, "beco sem saída em 'armário'"), 'a chave gasta na porta errada passou sem aviso');
  certo(!conferirMundo({ ...cofre, chaves: { ouro: ['sala', 'armário'] } }).erros.length, 'com a segunda chave no armário, ninguém fica preso');
  // Atalho só abre por dentro, e o que ficou atrás de uma queda é dito como perdível.
  const casa = { inicio: 'a', fim: 'c', portas: [{ de: 'b', para: 'a', atalho: true }, { de: 'a', para: 'c' }] };
  certo(tem(conferirMundo(casa).erros, "'b' nunca é alcançado"), 'o atalho abriu pelo lado de fora');
  const daCasa = regrasDoMundo(casa).jogadas, [, saiu] = daCasa({ em: 'b', tem: [], pegas: [], abertas: [] }).find(([n]) => n === 'a');
  certo(daCasa(saiu).some(([n]) => n === 'b'), 'o atalho não ficou aberto depois de usado');
  r = conferirMundo({ inicio: 'a', fim: 'c', portas: [{ de: 'a', para: 'c', so_ida: true }], itens: { anel: 'a' } });
  certo(!r.erros.length && tem(r.avisos, "'anel' pode ficar para trás"), 'item perdível passou sem aviso');
  r = conferirMundo({ inicio: 'a', fim: 'd', portas: [{ de: 'a', para: 'b' }, { de: 'b', para: 'c', precisa: 'luz' }, { de: 'c', para: 'd', precisa: 'remo' }], itens: { luz: 'a', remo: 'c' } });
  certo(tem(r.avisos, "'remo' só abre portas que a pessoa ainda não viu") === false && r.habilidades.find((h) => h.nome === 'remo').vistas === 1, 'a porta ao lado do item conta como vista');
  r = conferirMundo({ inicio: 'a', fim: 'd', portas: [{ de: 'a', para: 'b' }, { de: 'c', para: 'd', precisa: 'luz' }, { de: 'b', para: 'c', precisa: 'luz' }], itens: { luz: 'a' } });
  certo(r.habilidades[0].portas === 2 && r.habilidades[0].vistas === 1, 'contou como vista uma porta que só aparece depois da habilidade');
  r = conferirMundo({ inicio: 'a', fim: 'c', portas: [{ de: 'a', para: 'b', so_ida: true }, { de: 'b', para: 'c' }, { de: 'c', para: 'x', precisa: 'fim' }], itens: { fim: { em: 'a', precisa: 'nada | nada + fim' } } });
  certo(tem(r.erros, "pede 'nada'"), 'requisito escrito errado passou sem aviso');
  let cheio = false; try { explorar({ n: 0 }, (e) => [['soma', { n: e.n + 1 }]], 100); } catch { cheio = true; } certo(cheio, 'estado que cresce para sempre não parou no limite');
  // Receitas: ordem, tempo do zero feito à mão, ciclo e meta do dia.
  r = conferirReceitas(RECEITAS);
  certo(!r.erros.length && !r.avisos.length, `acusou algo nas receitas certas: ${r.erros} ${r.avisos}`);
  certo(r.segundos.corda === 10 && r.segundos.bancada === 34 && r.segundos.picareta === 34 + 20 + 10 + 3, `o tempo do zero não bate com a conta feita à mão: ${JSON.stringify(r.segundos)}`);
  certo(r.meta < r.segundos.machado + r.segundos.fogueira + r.segundos.abrigo - 60, 'a meta cobrou a bancada e a picareta mais de uma vez');
  const ciclo = copia(RECEITAS); ciclo.itens.picareta.gasta.pedra = 1;
  certo(tem(conferirReceitas(ciclo).erros, "'picareta' nunca pode ser feito: falta 'pedra'"), 'a picareta que precisa de pedra que precisa de picareta passou por possível');
  const duas = copia(RECEITAS); duas.itens.pedra.precisa = 'picareta | marreta'; duas.itens.marreta = { gasta: { madeira: 20 }, segundos: 5, precisa: 'bancada' };
  certo(conferirReceitas(duas).segundos.pedra === r.segundos.pedra, 'entre duas ferramentas, não contou a mais rápida');
  duas.itens.picareta.gasta.pedra = 1;
  certo(!conferirReceitas(duas).erros.length && conferirReceitas(duas).segundos.pedra === 34 + 80 + 5 + 6, `recusou a pedra que dá para tirar com a marreta: ${conferirReceitas(duas).erros}`);
  delete duas.itens.marreta.segundos; duas.itens.marreta.gasta = { pedra: 1 };
  certo(tem(conferirReceitas(duas).erros, "'pedra' nunca pode ser feito: falta 'picareta' ou 'marreta'"), 'não disse as duas ferramentas que faltam');
  let sem = ''; try { relatorio({ meta: ['x'], itens: {} }); } catch (x) { sem = x.message; } certo(sem.startsWith('falta "dia" no arquivo'), `arquivo pela metade sem dizer o que falta: ${sem}`);
  const tabua = { dia: 10, meta: ['tábua'], itens: { tora: { segundos: 4 }, tábua: { gasta: { tora: 1 }, da: 4, segundos: 1 }, mesa: { gasta: { tábua: 6 } } } };
  certo(conferirReceitas(tabua).segundos.mesa === 10, 'a fornada de 4 tábuas não foi contada: 6 tábuas pedem 2 toras');
  certo(tem(conferirReceitas({ ...RECEITAS, dia: 300 }).avisos, 'não sobra tempo') && tem(conferirReceitas({ ...RECEITAS, dia: 3000 }).avisos, 'não assusta'), 'meta fora da medida passou sem aviso');
  certo(tem(conferirReceitas({ itens: { ...RECEITAS.itens, barro: { segundos: 2 } } }).avisos, "'barro' se coleta"), 'material sem uso passou sem aviso');
  // Puzzle: a solução é a mais curta, os becos existem, e a fase que se resolve sem a mecânica nova é descoberta.
  const ensina = '#######\n#@ $o>#\n#  ####\n#######', enfeite = '#######\n#@ $o>#\n#     #\n#######';
  const a = avaliarFase(lerFase(ensina)); certo(a.resolve?.join(' ') === 'direita direita direita direita', `solução errada: ${a.resolve}`);
  certo(avaliarFase(lerFase(ensina, { empurra: false })).resolve === null, 'resolveu sem a mecânica uma fase que depende dela');
  certo(avaliarFase(lerFase(enfeite, { empurra: false })).resolve?.length === 6, 'não achou a volta por baixo na fase que não ensina');
  const canto = avaliarFase(lerFase('######\n#    #\n# $  #\n#@ o>#\n######')); certo(canto.resolve && canto.becos > 0 && canto.becos < canto.estados, `não contou os becos: ${JSON.stringify(canto)}`);
  certo(avaliarFase(lerFase('@ >')).resolve?.length === 2, 'a borda do texto não vale como parede');
  // Os números que as fichas citam saem daqui.
  const ficha = (nome) => { const f = fileURLToPath(new URL(`../references/${nome}.md`, import.meta.url)); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
  for (const [nome, dados] of [['plataforma-e-metroidvania', { ...copia(MUNDO), itens: { ...MUNDO.itens, garra: 'floresta' } }], ['sobrevivencia-e-craft', RECEITAS]]) {
    const texto = ficha(nome), saida = relatorio(dados).texto; if (texto !== null) certo(texto.includes(saida), `a ficha ${nome} não traz a saída do script:\n${saida}`);
  }
  console.log('ok: becos, chaves gastas, atalhos, item perdível, receitas em ciclo e fase que se resolve sem a mecânica nova');
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('progresso.mjs')) {
  const [op, qual] = argv.slice(2);
  if (op === '--teste') testar();
  else if (op === '--exemplo') console.log(JSON.stringify(qual === 'receitas' ? RECEITAS : MUNDO, null, 1));
  else if (!op || op === '--help') console.log('node progresso.mjs mundo.json | receitas.json | --exemplo mundo | --exemplo receitas | --teste');
  else { let r; try { r = relatorio(JSON.parse(readFileSync(op, 'utf8'))); } catch (e) { r = { texto: `ERRO  ${e.message}`, codigo: 1 }; } console.log(r.texto); process.exitCode = r.codigo; }
}
