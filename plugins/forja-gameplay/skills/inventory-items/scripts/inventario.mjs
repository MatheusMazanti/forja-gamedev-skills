#!/usr/bin/env node
// Inventário sem tela: bolsa, transação que acontece inteira ou não acontece, equipamento, uso, craft, loja, loot com garantia, save e servidor.
// Uso: node inventario.mjs --teste
//      node inventario.mjs --exemplo > itens.json      catálogo, receitas e tabelas de loot de exemplo
//      node inventario.mjs itens.json                  confere os seus dados: id que não existe, craft que imprime dinheiro, chance real com garantia

// trecho: bolsa
const inteiro = (n) => Number.isSafeInteger(n) && n > 0;

/** Mochila, baú, chão, loja e corpo são todos Bolsa. Uma vaga é null ou { id, n }; o exemplar único leva também uid e dados. */
export class Bolsa {
  /** vagas: quantas, ou a lista de encaixes do corpo: ['arma', 'anel', 'anel']. */
  constructor(catalogo, vagas = 20, pesoMaximo = Infinity) {
    this.encaixes = Array.isArray(vagas) ? vagas : null;
    Object.assign(this, { catalogo, pesoMaximo, vagas: Array(this.encaixes?.length ?? vagas).fill(null), moedas: 0, recusa: null });
  }
  get peso() { return this.vagas.reduce((s, p) => s + (p ? p.n * this.catalogo[p.id].peso : 0), 0); }
  quantos(id) { return this.vagas.reduce((s, p) => s + (p?.id === id ? p.n : 0), 0); }
  existe(v) { return Number.isInteger(v) && v >= 0 && v < this.vagas.length; }
  ver(v) { return this.existe(v) ? this.vagas[v] : null; } // a vaga vem da tela ou da rede: pode ser -1, 99 ou "length"
  /** Guarda o primeiro motivo. A transação olha isto no fim, então ninguém precisa conferir a resposta de cada passo. */
  negar(motivo) { this.recusa ??= motivo; }
  copia() { return Object.assign(Object.create(Bolsa.prototype), this, { vagas: structuredClone(this.vagas), recusa: null }); }

  tirarDa(v, n = this.ver(v)?.n) {
    const p = this.ver(v);
    if (!p || !inteiro(n) || n > p.n) return this.negar('quantidade'); // -5 "tirado" vira 5 itens de graça
    this.vagas[v] = n === p.n ? null : { ...p, n: p.n - n };
    return { ...p, n };
  }
  /** Tira por id, da última vaga para a primeira. Exemplar único só sai se a pessoa escolheu: o uid dele vem em uids. */
  tirar(id, n, uids = []) {
    if (!inteiro(n)) return this.negar('quantidade');
    let falta = n, motivo = 'falta';
    for (let v = this.vagas.length - 1; v >= 0 && falta; v--) {
      const p = this.vagas[v];
      if (p?.id !== id) continue;
      if (p.uid !== undefined && !uids.includes(p.uid)) motivo = 'escolha'; // tem, e a tela precisa perguntar qual
      else falta -= this.tirarDa(v, Math.min(falta, p.n)).n;
    }
    if (falta) this.negar(motivo);
    return { id, n };
  }
  /** Quanto da pilha cabe na vaga v: 0 quando o encaixe é outro ou o item é diferente. */
  espaco(v, p) {
    const def = this.catalogo[p.id], aqui = this.vagas[v];
    if (!def || !this.existe(v) || (this.encaixes && def.encaixe !== this.encaixes[v])) return 0;
    if (aqui && (aqui.id !== p.id || aqui.uid !== undefined || p.uid !== undefined)) return 0;
    return def.pilha - (aqui?.n ?? 0);
  }
  /** Põe a pilha inteira, ou recusa. Sem vaga marcada, completa as pilhas que já existem antes de abrir outra. */
  por(p, vaga) {
    if (!p) return; // veio de um tirar recusado
    if (!inteiro(p.n)) return this.negar('quantidade');
    if (!this.catalogo[p.id]) return this.negar('item'); // receita, sobra ou prêmio com o id errado: recusa tudo, em vez de levar os ingredientes e não dar nada
    let falta = p.n;
    const todas = vaga === undefined ? [...this.vagas.keys()] : [vaga];
    for (const v of [...todas.filter((x) => this.vagas[x]), ...todas.filter((x) => !this.vagas[x])]) {
      const n = Math.min(falta, this.espaco(v, p));
      if (n > 0) { this.vagas[v] = { ...p, n: (this.vagas[v]?.n ?? 0) + n }; falta -= n; }
    }
    if (falta) this.negar('cheia');
  }
}

/** Muda uma ou mais bolsas de uma vez. fazer() mexe em rascunhos; uma recusa ou um erro no meio joga todos fora. */
export function transacao(bolsas, fazer) {
  const rascunhos = new Map(bolsas.map((b) => [b, b.copia()])); // a mesma bolsa nos dois lados vira um rascunho só, senão trocar consigo mesmo duplica
  fazer(...bolsas.map((b) => rascunhos.get(b)));
  for (const [b, r] of rascunhos) {
    if (r.recusa) return { ok: false, motivo: r.recusa };
    if (r.moedas < 0) return { ok: false, motivo: 'moedas' };
    if (r.peso > b.pesoMaximo && r.peso > b.peso) return { ok: false, motivo: 'pesada' }; // quem já está acima do limite ainda pode tirar coisas
  }
  for (const [b, r] of rascunhos) Object.assign(b, { vagas: r.vagas, moedas: r.moedas });
  return { ok: true };
}
// fim: bolsa

// trecho: mover
/** Arrastar e soltar: vaga vazia recebe, pilha igual completa, item diferente troca. n menor que a pilha divide. */
export function mover(de, v, para, w, n = de.ver(v)?.n) {
  return transacao([de, para], (a, b) => {
    const p = a.tirarDa(v, n), outro = b.ver(w);
    if (!p || !b.existe(w)) return b.negar('quantidade');
    if (outro && outro.id === p.id && outro.uid === undefined && p.uid === undefined) { // completa a pilha, e o que não cabe fica onde estava
      const cabe = Math.min(p.n, b.espaco(w, p));
      if (!cabe) return b.negar('cheia');
      b.por({ ...p, n: cabe }, w);
      if (cabe < p.n) a.por({ ...p, n: p.n - cabe }, v);
    } else if (outro) {
      if (a.vagas[v]) return a.negar('ocupada'); // só a pilha inteira troca de lugar
      b.vagas[w] = null;
      a.por(outro, v);
      b.por(p, w);
    } else b.por(p, w);
  });
}
/** Leva o que couber e deixa o resto: baú, chão, corpo do inimigo. Devolve quantos foram. */
export function pegar(de, v, para) {
  const p = de.ver(v);
  if (!p) return 0;
  let cabe = Math.min(p.n, para.vagas.reduce((s, _, w) => s + para.espaco(w, p), 0));
  const cada = para.catalogo[p.id].peso;
  if (cada) cabe = Math.min(cabe, Math.max(0, Math.floor((para.pesoMaximo - para.peso) / cada)));
  return cabe && transacao([de, para], (a, b) => b.por(a.tirarDa(v, cabe))).ok ? cabe : 0;
}
export const arrumar = (bolsa) => transacao([bolsa], (b) => {
  const tudo = b.vagas.filter(Boolean).sort((x, y) => x.id < y.id ? -1 : x.id > y.id ? 1 : y.n - x.n);
  b.vagas.fill(null);
  for (const p of tudo) b.por(p);
});
// fim: mover

// trecho: equipar
/** O corpo é uma Bolsa com encaixes. Procura um vazio; se não há, troca com o primeiro. */
export function equipar(mochila, v, corpo) {
  const encaixe = mochila.catalogo[mochila.ver(v)?.id]?.encaixe;
  const vagas = [...corpo.vagas.keys()].filter((w) => encaixe && corpo.encaixes[w] === encaixe);
  if (!vagas.length) return { ok: false, motivo: 'encaixe' };
  return mover(mochila, v, corpo, vagas.find((w) => !corpo.vagas[w]) ?? vagas[0]);
}
/** Sempre do zero: (base + somas) × (1 + porcentos). Somar ao vestir e subtrair ao tirar acumula erro. "dano%" é porcentagem. */
export function atributos(base, corpo) {
  const soma = { ...base }, porcento = {};
  for (const p of corpo.vagas) {
    if (!p || p.dados?.dur === 0) continue; // quebrado não vale nada
    for (const lista of [corpo.catalogo[p.id].atributos, p.dados?.sorteio])
      for (const [nome, x] of Object.entries(lista ?? {})) {
        const [onde, chave] = nome.endsWith('%') ? [porcento, nome.slice(0, -1)] : [soma, nome];
        onde[chave] = (onde[chave] ?? 0) + x;
      }
  }
  return Object.fromEntries(Object.entries(soma).map(([k, x]) => [k, Math.round(x * (100 + (porcento[k] ?? 0)) / 100)]));
}
// fim: equipar

// trecho: usar
/** efeitos: { cura: { serve: (alvo, x) => …, faz: (alvo, x) => … } }. O item só guarda o nome do efeito e o número. */
export function usar(bolsa, v, alvo, efeitos) {
  const def = bolsa.catalogo[bolsa.ver(v)?.id], uso = Object.entries(def?.uso ?? {});
  if (!uso.some(([nome, x]) => efeitos[nome].serve(alvo, x))) return { ok: false, motivo: 'sem-efeito' }; // vida cheia não gasta poção
  const r = transacao([bolsa], (b) => {
    b.tirarDa(v, 1);
    if (def.sobra) b.por({ id: def.sobra, n: 1 }); // a garrafa vazia
  });
  if (r.ok) for (const [nome, x] of uso) efeitos[nome].faz(alvo, x);
  return r;
}
/** Item novo no mundo. Só aqui nasce uid: o contador (mundo.uid) fica no save e nunca volta. No baú, passe a sorte dele: senão recarregar troca os atributos da espada. */
export function criar(mundo, catalogo, id, n = 1, sorte = mundo.sorte) {
  const def = catalogo[id];
  if (!def?.unico) return [{ id, n }]; // id que não existe segue adiante, e o por() recusa a transação
  const rolar = ([min, max]) => min + Math.floor(sorte.proximo() * (max - min + 1));
  return Array.from({ length: n }, () => {
    const sorteio = Object.fromEntries(Object.entries(def.sorteio ?? {}).map(([nome, faixa]) => [nome, rolar(faixa)]));
    return { id, n: 1, uid: mundo.uid++, dados: { dur: def.dur ?? 1, sorteio } };
  });
}
/** uids: os exemplares únicos que a pessoa escolheu gastar. */
export const fabricar = (bolsa, receita, mundo, vezes = 1, uids = []) => transacao([bolsa], (b) => {
  if (!inteiro(vezes) || vezes > 999) return b.negar('quantidade'); // sem teto, pedir um bilhão de arcos trava o servidor criando arcos
  for (const [id, n] of Object.entries(receita.gasta)) b.tirar(id, n * vezes, uids); // tira antes de pôr: a vaga que abre conta
  for (const [id, n] of Object.entries(receita.da)) for (const p of criar(mundo, b.catalogo, id, n * vezes)) b.por(p);
});
/** O pagar() da dialogue-quests: tira o que a missão leva e põe o prêmio de uma vez, ou devolve false sem mexer em nada. */
export const premiar = (bolsa, mundo, uids = []) => ({ leva = {}, da = {}, moedas = 0 }) => transacao([bolsa], (b) => {
  for (const [id, n] of Object.entries(leva)) b.tirar(id, n, uids);
  for (const [id, n] of Object.entries(da)) for (const p of criar(mundo, b.catalogo, id, n)) b.por(p);
  b.moedas += moedas;
}).ok;
// fim: usar

// trecho: loja
export const precoDeVenda = (def, fracao = 0.5) => Math.floor(def.preco * fracao); // por unidade: vender de um em um rende o mesmo que tudo junto
/** A loja é uma Bolsa com estoque e moedas. */
export const comprar = (cliente, loja, v, n = 1) => transacao([cliente, loja], (c, l) => {
  const p = l.tirarDa(v, n);
  if (!p) return;
  const total = l.catalogo[p.id].preco * n;
  if (!total) return c.negar('sem-preco'); // esqueceram o preço: não sai de graça
  c.moedas -= total;
  l.moedas += total;
  c.por(p);
});
export const vender = (cliente, loja, v, n = 1) => transacao([cliente, loja], (c, l) => {
  const p = c.tirarDa(v, n);
  if (!p) return;
  const total = precoDeVenda(c.catalogo[p.id]) * n;
  if (!total) return c.negar('sem-preco'); // item de missão tem preço 0
  c.moedas += total;
  l.moedas -= total;
  l.por(p);
});
// fim: loja

// trecho: loot
/** O estado é um número só: vai para o save, e o próximo sorteio continua de onde parou. */
export class Sorte {
  constructor(semente) { this.s = semente >>> 0; }
  proximo() { // mulberry32, de 0 a menos de 1
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
/** Uma sorte por baú: sorteDe(semente do mundo, 'bau:12'). Recarregar o save não muda o que tem dentro. */
export const sorteDe = (semente, chave) => new Sorte([...`${semente}|${chave}`].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619), 2166136261));

/** tabela: { id, vezes, itens: [{ id, peso, n: [1, 3] }, { peso: 40 }], garantia: { id, em: 50 } }. Linha sem id é "nada".
 *  secas: quantas vezes seguidas a garantia não saiu, por tabela. Fica no save do jogador. */
export function sortear(tabela, sorte, secas = {}) {
  const total = tabela.itens.reduce((s, x) => s + x.peso, 0), g = tabela.garantia, saida = [];
  for (let k = 0; k < (tabela.vezes ?? 1); k++) {
    let r = sorte.proximo() * total, x = tabela.itens.find((i) => (r -= i.peso) < 0);
    if (g) {
      const seca = (secas[tabela.id] ?? 0) + 1;
      if (seca >= g.em) x = tabela.itens.find((i) => i.id === g.id);
      secas[tabela.id] = x.id === g.id ? 0 : seca; // saiu, por sorte ou por garantia: recomeça a conta
    }
    const [min, max] = x.n ?? [1, 1];
    if (x.id) saida.push({ id: x.id, n: min + Math.floor(sorte.proximo() * (max - min + 1)) });
  }
  return saida;
}
/** Com garantia na tentativa N, a chance de verdade é maior que a do peso: p ÷ (1 − (1 − p)^N). */
export const chanceReal = (p, em) => p / (1 - (1 - p) ** em);
// fim: loot

// trecho: salvar
export const salvar = (bolsa) => ({ moedas: bolsa.moedas, vagas: structuredClone(bolsa.vagas) }); // versão, soma e troca de arquivo são da save-system

/** Enche a bolsa vazia com o que foi salvo. mundo: o mesmo de criar(). apelidos: { id_antigo: 'id_novo' }. uids: o mesmo Map para todas as bolsas do save.
 *  O que não entra volta em sobra, e nunca some: item que saiu do jogo, pilha que ficou menor, mochila que encolheu. */
export function carregar(salvo, bolsa, mundo, apelidos = {}, uids = new Map()) {
  const sobra = [], resto = [];
  const caber = (p, v) => {
    const r = bolsa.copia();
    r.por(p, v);
    if (!r.recusa) bolsa.vagas = r.vagas; // sem conferir o peso: baixar o limite em uma atualização não tira nada de ninguém
    return !r.recusa;
  };
  bolsa.moedas = salvo.moedas;
  mundo.uid ??= 1; // o contador não veio no save: sobe para depois de cada uid que aparecer, senão o próximo item repete um número
  salvo.vagas.forEach((vaga, v) => {
    if (!vaga) return;
    const p = structuredClone(vaga), id = apelidos[p.id] ?? p.id, def = bolsa.catalogo[id]; // cópia: gastar a espada não pode mudar o save guardado
    if (p.uid !== undefined) {
      if (uids.get(p.uid) === id) return console.warn(`o save tinha duas vezes o mesmo exemplar (${id}, uid ${p.uid}): ficou um só`); // cópia de quem achou uma falha
      mundo.uid = Math.max(mundo.uid, p.uid + 1);
      const repetido = uids.has(p.uid);
      if (repetido) p.uid = mundo.uid++; // dois itens diferentes com o mesmo número: os dois ficam
      uids.set(p.uid, repetido ? null : id);
    }
    if (!def) return sobra.push(p); // guarde no save como veio: se o item voltar ao jogo, volta para o jogador
    const n = Math.min(p.n, def.pilha);
    if (!caber({ ...p, id, n }, v)) resto.push({ ...p, id });
    else if (n < p.n) resto.push({ ...p, id, n: p.n - n });
  });
  for (const p of resto) { // só depois de cada um ter ocupado a própria vaga
    let falta = p.n;
    for (let n; falta && caber({ ...p, n: (n = Math.min(falta, bolsa.catalogo[p.id].pilha)) }); falta -= n);
    if (falta) sobra.push({ ...p, n: falta });
  }
  return sobra;
}
/** A cada carga, tente de novo o que estava fora: o espaço abriu, o item voltou ao jogo ou ganhou apelido. Devolve o que continua fora. */
export const devolver = (bolsa, sobra, mundo, apelidos) => carregar({ moedas: bolsa.moedas, vagas: sobra }, bolsa, mundo, apelidos);
// fim: salvar

// trecho: servidor
/** Roda no servidor. O cliente manda a intenção, nunca o resultado: { seq, de, v, para, w, n, item }. */
export class Servidor {
  /** bolsas: { 'mochila:ana': Bolsa, 'bau:12': Bolsa }. mexe(quem, nome): pode tirar e pôr de graça? A mochila dele e o baú aberto e perto.
   *  A loja, nunca: ver não basta, e mover() não cobra. */
  constructor(bolsas, mexe) { Object.assign(this, { bolsas, mexe, vistos: new Map() }); }
  conectar(quem) { this.vistos.delete(quem); } // sessão nova: a contagem seq recomeça
  atender(quem, pedido) {
    const antes = this.vistos.get(quem);
    if (!inteiro(pedido?.seq)) return { ok: false, motivo: 'pedido' };
    if (antes && pedido.seq <= antes.seq) return pedido.seq === antes.seq ? antes.resposta : { ok: false, motivo: 'repetido' }; // o reenvio recebe a mesma resposta, sem fazer de novo
    const resposta = this.fazer(quem, pedido);
    this.vistos.set(quem, { seq: pedido.seq, resposta });
    return resposta;
  }
  fazer(quem, { de, v, para, w, n, item }) {
    if (![de, para].every((x) => Object.hasOwn(this.bolsas, x) && this.mexe(quem, x))) return { ok: false, motivo: 'alcance' };
    const p = this.bolsas[de].ver(v);
    if (!p || (p.uid ?? p.id) !== item) return { ok: false, motivo: 'mudou' }; // outra pessoa pegou antes, e a tela de quem pediu estava velha
    return mover(this.bolsas[de], v, this.bolsas[para], w, n);
  }
}
// fim: servidor

export const EXEMPLO = {
  itens: {
    madeira: { nome: 'Madeira', pilha: 99, peso: 2, preco: 2 },
    corda: { nome: 'Corda', pilha: 20, peso: 1, preco: 5 },
    garrafa: { nome: 'Garrafa vazia', pilha: 20, peso: 1, preco: 1 },
    pocao: { nome: 'Poção', pilha: 10, peso: 2, preco: 30, uso: { cura: 40 }, sobra: 'garrafa' },
    carta: { nome: 'Carta lacrada', pilha: 1, peso: 0, preco: 0 },
    espada: { nome: 'Espada', pilha: 1, peso: 12, preco: 120, encaixe: 'arma', unico: true, dur: 100, atributos: { dano: 10 }, sorteio: { dano: [0, 5] } },
    anel: { nome: 'Anel', pilha: 1, peso: 1, preco: 200, encaixe: 'anel', unico: true, atributos: { 'dano%': 10 } },
    arco: { nome: 'Arco', pilha: 1, peso: 8, preco: 25, encaixe: 'arma', unico: true, dur: 60, atributos: { dano: 7 }, sorteio: { dano: [0, 3] } },
  },
  receitas: { arco: { gasta: { madeira: 5, corda: 2 }, da: { arco: 1 } } },
  tabelas: { bau: { id: 'bau', vezes: 2, itens: [{ id: 'madeira', peso: 50, n: [3, 8] }, { id: 'pocao', peso: 20, n: [1, 2] }, { peso: 28 }, { id: 'espada', peso: 2 }], garantia: { id: 'espada', em: 50 } } },
};

/** Confere os dados antes de o jogo abrir. Devolve { erros, notas }. */
export function conferirDados({ itens, receitas = {}, tabelas = {} }) {
  if (!itens || Array.isArray(itens)) return { erros: ["falta 'itens', no formato { itens: { madeira: {…} }, receitas, tabelas }: veja --exemplo"], notas: [] };
  const erros = [], notas = [], falta = (onde, ids) => { for (const id of ids) if (!itens[id]) erros.push(`${onde}: o item '${id}' não existe`); };
  for (const [id, d] of Object.entries(itens)) {
    if (!inteiro(d.pilha)) erros.push(`${id}: pilha precisa ser um inteiro a partir de 1`);
    if ((d.unico || d.encaixe) && d.pilha !== 1) erros.push(`${id}: item único ou de vestir precisa de pilha 1`);
    for (const k of ['peso', 'preco']) if (!Number.isSafeInteger(d[k]) || d[k] < 0) erros.push(`${id}: ${k} precisa ser inteiro, em gramas ou centavos se for o caso (0,1 + 0,2 não dá 0,3)`);
    if (d.sobra) falta(id, [d.sobra]);
  }
  const inteiras = Object.entries(receitas).filter(([, r]) => r?.gasta && r.da && [...Object.values(r.gasta), ...Object.values(r.da)].every(inteiro));
  for (const nome of Object.keys(receitas)) if (!inteiras.some(([x]) => x === nome)) erros.push(`receita ${nome}: precisa de 'gasta' e 'da', com quantidades inteiras a partir de 1`);
  for (const [nome, r] of inteiras) {
    falta(`receita ${nome}`, [...Object.keys(r.gasta), ...Object.keys(r.da)]);
    for (const id of Object.keys(r.gasta)) if (itens[id]?.unico) notas.push(`receita ${nome}: '${id}' é item único, e fabricar() recusa com 'escolha' até receber em uids o exemplar que a pessoa escolheu`);
  }
  // O jeito mais barato de ter cada item, comprando ou fabricando. Uma receita sozinha parece certa, e duas em seguida imprimem dinheiro. Usar também transforma: a poção vira garrafa.
  const venda = (id) => precoDeVenda(itens[id]), somar = (lista, valor) => Object.entries(lista).reduce((s, [id, n]) => s + n * valor(id), 0);
  const trocas = [...inteiras.map(([nome, r]) => [`receita ${nome}`, r]), ...Object.entries(itens).filter(([, d]) => d.sobra).map(([id, d]) => [`usar ${id}`, { gasta: { [id]: 1 }, da: { [d.sobra]: 1 } }])].filter(([, r]) => [...Object.keys(r.gasta), ...Object.keys(r.da)].every((id) => itens[id]));
  const baratear = (custo, rende) => { // repete até nenhuma troca baratear nada; em um círculo que multiplica, o custo não para de cair
    for (let volta = 0, baixou = true; baixou && volta < 10000; volta++) {
      baixou = false;
      for (const [, r] of trocas) for (const [id, n] of Object.entries(r.da)) {
        const novo = (somar(r.gasta, (x) => custo[x]) - somar(r.da, rende) + n * rende(id)) / n;
        if (novo < custo[id] - 1e-9 * Math.abs(novo)) { custo[id] = novo; baixou = true; }
      }
    }
    return custo;
  };
  const partindoDe = (valor) => Object.fromEntries(Object.entries(itens).map(([id, d]) => [id, valor(d)])), custo = baratear(partindoDe((d) => d.preco || Infinity), venda), gasto = (r) => somar(r.gasta, (id) => custo[id]); // preço 0 não se compra
  const doNada = Object.entries(baratear(partindoDe(() => 1), () => 0)).filter(([, x]) => x < 1e-6).map(([id]) => id); // sem olhar preço: dez pepitas viram uma barra, que vira onze pepitas
  if (doNada.length) erros.push(`receitas em círculo multiplicam itens, porque cada volta devolve mais do que gasta: ${doNada.join(', ')}`);
  for (const [nome, r] of trocas) if (somar(r.da, venda) > gasto(r)) erros.push(`${nome}: gasta o que sai por ${Math.round(100 * gasto(r)) / 100}, comprando ou fabricando, e o resultado vende por ${somar(r.da, venda)}: dinheiro infinito`);
  const donos = new Map();
  for (const [nome, t] of Object.entries(tabelas)) {
    if (!Array.isArray(t?.itens)) { erros.push(`tabela ${nome}: precisa da lista 'itens'`); continue; }
    if (t.garantia && !t.id) erros.push(`tabela ${nome}: falta 'id', e a conta de tentativas secas da garantia é guardada por ele`);
    if (t.id && donos.has(t.id)) erros.push(`tabela ${nome}: o id '${t.id}' já é da tabela ${donos.get(t.id)}, e a garantia de uma sairia pela conta da outra`);
    donos.set(t.id, nome);
    falta(`tabela ${nome}`, t.itens.filter((x) => x.id).map((x) => x.id));
    const total = t.itens.reduce((s, x) => s + x.peso, 0), g = t.garantia, raro = g && t.itens.find((x) => x.id === g.id);
    if (g && !raro) erros.push(`tabela ${nome}: a garantia '${g.id}' não está na tabela`);
    if (g && !inteiro(g.em)) erros.push(`tabela ${nome}: garantia precisa de 'em' a partir de 1`);
    for (const { id = 'nada', peso, n: [min, max] = [1, 1] } of t.itens) if (!inteiro(peso) || !inteiro(min) || !inteiro(max) || min > max) erros.push(`tabela ${nome}, linha ${id}: peso e quantidade precisam ser inteiros a partir de 1 (0,5% é peso 5 em 1000)`);
    if (raro) notas.push(`tabela ${nome}: ${g.id} tem ${(100 * raro.peso / total).toFixed(1)}% pelo peso e ${(100 * chanceReal(raro.peso / total, g.em)).toFixed(1)}% com a garantia em ${g.em}`);
  }
  return { erros, notas };
}

function testar() {
  const falhas = [];
  try { conferir((c, m) => { if (!c) falhas.push(m); }); } catch (e) { falhas.push(`quebrou no meio: ${e.stack.split("\n", 2).join("")}`); }
  if (falhas.length) { console.error([...new Set(falhas)].slice(0, 10).map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: em 30.000 operações sorteadas nada foi criado nem sumiu, e toda recusa deixou tudo como estava');
}

function conferir(certo) {
  const { itens, receitas, tabelas } = structuredClone(EXEMPLO), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const nova = (vagas = 4, peso, ...pilhas) => { const b = new Bolsa(itens, vagas, peso); pilhas.forEach((p, v) => { b.vagas[v] = p && { ...p }; }); return b; };
  const p = (id, n = 1, extra) => ({ id, n, ...extra }), mundo = { uid: 100, sorte: new Sorte(7) };

  let a = nova(4, undefined, p('madeira', 30)), b = nova(2); mover(a, 0, a, 0); mover(a, 0, a, 0, 10);
  certo(a.quantos('madeira') === 30, `soltar no mesmo lugar mudou a quantidade para ${a.quantos('madeira')}`);
  // Cada regra da tabela de arrastar e soltar.
  a = nova(4, undefined, p('madeira', 60), p('madeira', 70), p('corda', 5));
  certo(mover(a, 0, a, 3, 20).ok && igual(a.vagas.map((x) => x?.n), [40, 70, 5, 20]), 'dividir a pilha não deu 40 e 20');
  certo(mover(a, 0, a, 1).ok && igual(a.vagas.map((x) => x?.n), [11, 99, 5, 20]), `completar a pilha deveria deixar o resto onde estava: ${JSON.stringify(a.vagas)}`);
  certo(mover(a, 2, a, 3).ok && a.vagas[2].id === 'madeira' && a.vagas[3].id === 'corda', 'itens diferentes não trocaram de lugar');
  certo(mover(a, 0, a, 1).motivo === 'cheia', 'pilha cheia recebeu mais');
  certo(mover(a, 1, a, 3, 10).motivo === 'ocupada', 'meia pilha trocou de lugar com outro item');
  a = nova(4, undefined, p('madeira', 30));
  for (const [v, w, n] of [[0, 1, -5], [0, 1, 0], [0, 1, 1.5], [0, 1, NaN], [0, 1, 31], [0, 1, '3'], [0, 9, 1], [0, -1, 1], [0, 'length', 1], [9, 1, 1], ['length', 1, 1], [1, 2, undefined]]) {
    const antes = JSON.stringify(a.vagas), r = mover(a, v, a, w, n);
    certo(!r.ok && r.motivo && antes === JSON.stringify(a.vagas), `pedido torto (vaga ${v}, vaga ${w}, quantidade ${n}) mudou a mochila`);
  }
  certo(transacao([a], (x) => x.tirarDa(0, -5)).motivo === 'quantidade' && transacao([a], (x) => x.tirar('madeira', -5)).motivo === 'quantidade' && a.quantos('madeira') === 30, `jogar fora -5 deixou ${a.quantos('madeira')} madeiras, e eram 30`);
  certo(transacao([a, b], (x, y) => y.por(x.tirarDa(0, 500))).motivo === 'quantidade' && transacao([a], (x) => x.por(p('madeira', -5))).motivo === 'quantidade' && a.quantos('madeira') === 30, 'pôr quantidade torta, ou o que ninguém tirou');
  // Uma transação com duas bolsas: o segundo passo falha, e o primeiro volta.
  a = nova(2, undefined, p('madeira', 9)); b = nova(1, undefined, p('corda', 20));
  certo(!transacao([a, b], (x, y) => y.por(x.tirar('madeira', 5))).ok && a.quantos('madeira') === 9 && b.quantos('madeira') === 0, 'a mochila cheia do outro lado fez o item sumir');
  const ana = nova(1, undefined, p('madeira', 9)), rui = nova(1, undefined, p('corda', 3)); certo(transacao([ana, rui], (x, y) => { const m = x.tirarDa(0), c = y.tirarDa(0); y.por(m); x.por(c); }).ok && ana.quantos('corda') === 3 && rui.quantos('madeira') === 9, 'duas mochilas cheias não trocaram');
  let subiu = false; try { transacao([a], (x) => { x.tirar('madeira', 5); throw new Error('defeito'); }); } catch { subiu = true; }
  certo(subiu && a.quantos('madeira') === 9, 'um erro no meio da transação deixou a bolsa pela metade');
  // Peso: quem está acima do limite não põe mais, e ainda consegue tirar.
  a = nova(4, 20, p('madeira', 15)); b = nova(4, undefined, p('corda', 5));
  certo(mover(a, 0, b, 1, 1).ok, 'mochila acima do peso não deixa nem tirar'); certo(mover(b, 0, a, 1, 1).motivo === 'pesada', 'a mochila passou do peso');
  a = nova(4, 10); b = nova(1, undefined, p('madeira', 30)); certo(pegar(b, 0, a) === 5 && b.vagas[0].n === 25, 'pegar do chão não levou o que cabia no peso'); certo(pegar(b, 0, a) === 0, 'pegou sem ter espaço');
  a = nova(1); b = nova(2, undefined, p('corda', 5), p('corda', 20)); certo(pegar(b, 1, a) === 20 && pegar(b, 0, a) === 0, 'pegar do chão passou do espaço');
  a = nova(4, undefined, p('madeira', 50), p('corda', 3), p('madeira', 60)); arrumar(a); certo(igual(a.vagas, [p('corda', 3), p('madeira', 99), p('madeira', 11), null]), `arrumar não juntou as pilhas: ${JSON.stringify(a.vagas)}`);

  // Corpo: encaixe certo, troca e atributos refeitos do zero.
  const corpo = new Bolsa(itens, ['arma', 'anel', 'anel']), feita = (id, uid, dados) => p(id, 1, { uid, dados });
  a = nova(6, undefined, feita('espada', 1, { dur: 100, sorteio: { dano: 4 } }), feita('anel', 2), feita('anel', 3), feita('arco', 4, { dur: 60, sorteio: {} }), p('madeira', 9), feita('anel', 5));
  for (const v of [0, 1, 2]) equipar(a, v, corpo);
  certo(igual(corpo.vagas.map((x) => x?.uid), [1, 2, 3]), 'os dois anéis não foram para encaixes diferentes');
  certo(atributos({ dano: 1, vida: 50 }, corpo).dano === 18 && atributos({ vida: 50 }, corpo).vida === 50, `(1 + 10 + 4) × 1,2 deveria dar 18, deu ${atributos({ dano: 1 }, corpo).dano}`);
  certo(equipar(a, 3, corpo).ok && corpo.vagas[0].uid === 4 && a.vagas[3].uid === 1, 'vestir o arco não devolveu a espada'); certo(atributos({ dano: 1 }, corpo).dano === 10, 'sobrou atributo da espada que saiu');
  certo(equipar(a, 4, corpo).motivo === 'encaixe' && !mover(a, 4, corpo, 1).ok && !mover(a, 5, corpo, 0).ok, 'vestiu item no encaixe errado');
  corpo.vagas[0].dados.dur = 0; certo(atributos({ dano: 1 }, corpo).dano === 1, 'arma quebrada continuou somando dano');
  a = nova(4, undefined, feita('espada', 1), feita('espada', 2), p('madeira', 4), p('madeira', 4)); certo(!mover(a, 0, a, 1, 2).ok && mover(a, 0, a, 1).ok && igual(a.vagas.slice(0, 2).map((x) => x.uid), [2, 1]), 'duas espadas não trocaram de lugar, ou viraram uma pilha');
  certo(transacao([a], (x) => x.tirar('espada', 1)).motivo === 'escolha' && transacao([a], (x) => x.tirar('anel', 1)).motivo === 'falta', 'tirar por id levou o exemplar único'); certo(transacao([a], (x) => x.tirar('madeira', 6)).ok && a.vagas[2].n === 2 && !a.vagas[3], 'tirar por id não juntou as duas pilhas');

  const comum = new Bolsa({ ...itens, bone: { ...itens.anel, unico: false } }, ['anel']); comum.vagas[0] = p('bone'); certo(atributos({ dano: 10 }, comum).dano === 11, 'item de vestir comum, sem exemplar, não deu atributo nenhum');

  // Usar, fabricar, comprar e vender.
  const efeitos = { cura: { serve: (x) => x.vida < x.maxima, faz: (x, n) => { x.vida = Math.min(x.maxima, x.vida + n); } } }, heroi = { vida: 80, maxima: 100 };
  a = nova(2, undefined, p('pocao', 2), p('carta')); certo(usar(a, 0, heroi, efeitos).motivo === 'cheia' && heroi.vida === 80 && a.vagas[0].n === 2, 'sem vaga para a garrafa, a poção sumiu ou curou de graça');
  a.vagas[1] = null; certo(usar(a, 0, heroi, efeitos).ok && heroi.vida === 100 && a.vagas[0].n === 1 && a.vagas[1].id === 'garrafa', 'usar a poção não curou, não gastou uma ou não devolveu a garrafa');
  certo(usar(a, 0, heroi, efeitos).motivo === 'sem-efeito' && a.vagas[0].n === 1, 'gastou a poção com a vida cheia'); certo(!usar(a, 1, heroi, efeitos).ok && a.vagas[1].n === 1, 'usou um item que não tem uso');
  a = nova(2, undefined, p('madeira', 10), p('corda', 3)); certo(fabricar(a, receitas.arco, mundo, 2).motivo === 'falta' && a.quantos('madeira') === 10 && a.quantos('corda') === 3, 'craft sem ingrediente gastou a madeira');
  certo(fabricar(a, receitas.arco, mundo).motivo === 'cheia', 'craft sem vaga'); certo(fabricar(a, receitas.arco, mundo, 1000).motivo === 'quantidade', 'pedido de craft sem teto'); a.vagas[1].n = 2; certo(fabricar(a, receitas.arco, mundo).ok && a.vagas[1].id === 'arco' && a.vagas[1].uid >= 100 && a.vagas[1].dados.dur === 60, 'a vaga aberta pelo ingrediente não serviu para o resultado');
  const pagar = (b) => premiar(b, mundo)({ leva: { corda: 3 }, da: { espada: 1 }, moedas: 50 }); a = nova(1, undefined, p('corda', 5)); certo(!pagar(a) && a.vagas[0].n === 5 && a.moedas === 0, 'a mochila cheia pagou meia missão');
  a.vagas[0].n = 3; certo(pagar(a) && a.vagas[0].uid >= 100 && a.moedas === 50 && premiar(a, mundo)({}), 'o prêmio não entrou na vaga que a missão abriu');
  a = nova(2); b = nova(3, undefined, p('pocao', 5), p('madeira', 5)); a.moedas = 70; b.moedas = 10;
  certo(comprar(a, b, 0, 2).ok && a.moedas === 10 && b.moedas === 70, 'a compra não trocou as moedas'); certo(comprar(a, b, 0).motivo === 'moedas' && a.moedas === 10 && a.quantos('pocao') === 2, 'comprou sem ter moedas');
  certo(vender(a, b, 0, 2).ok && a.moedas === 40 && b.moedas === 40, 'a venda não pagou metade'); a.vagas[0] = p('carta'); certo(vender(a, b, 0).motivo === 'sem-preco', 'vendeu item de missão');
  a = nova(2, undefined, p('corda', 3)); b.moedas = 100; for (let k = 0; k < 3; k++) vender(a, b, 0); certo(a.moedas === 6, `vender três cordas de um em um rendeu ${a.moedas}, e não 6`);

  // Exemplar único como ingrediente, ou pedido por uma missão: só sai o que a pessoa escolheu.
  const melhora = { gasta: { espada: 1, madeira: 3 }, da: { anel: 1 } }; a = nova(3, undefined, feita('espada', 1), feita('espada', 2), p('madeira', 9)); certo(fabricar(a, melhora, mundo).motivo === 'escolha' && a.quantos('espada') === 2 && fabricar(a, melhora, mundo, 1, [1]).ok && a.quantos('espada') === 1 && a.vagas[1].uid === 2, 'o craft não gastou a espada escolhida');
  certo(!premiar(a, mundo)({ leva: { espada: 1 } }) && premiar(a, mundo, [2])({ leva: { espada: 1 } }) && !a.quantos('espada'), 'a missão não levou a espada escolhida');
  a = nova(2, undefined, p('madeira', 9), p('pocao', 2)); b = nova(1, undefined, p('carta', 1)); b.moedas = 0;
  certo(fabricar(a, { gasta: { madeira: 5 }, da: { arcoo: 1 } }, mundo).motivo === 'item' && !premiar(a, mundo)({ leva: { madeira: 5 }, da: { lantena: 1 } }) && a.quantos('madeira') === 9, 'receita ou prêmio com o id errado levou a madeira e não deu nada'); certo(comprar(a, b, 0).motivo === 'sem-preco' && b.vagas[0], 'item sem preço saiu de graça');

  // Loot: frequência igual ao peso, garantia, chance real e o mesmo baú ao recarregar.
  const conta = { nada: 0 }, semGarantia = { ...tabelas.bau, vezes: 1, garantia: null }, sorte = new Sorte(1), N = 200000;
  for (let k = 0; k < N; k++) { const [x] = sortear(semGarantia, sorte); conta[x?.id ?? 'nada'] = (conta[x?.id ?? 'nada'] ?? 0) + 1; }
  for (const [id, quer] of [['madeira', 0.5], ['pocao', 0.2], ['nada', 0.28], ['espada', 0.02]]) certo(Math.abs(conta[id] / N - quer) < 0.004, `${id} saiu em ${(100 * conta[id] / N).toFixed(1)}%, e o peso pede ${100 * quer}%`);
  let espadas = 0, seca = 0, pior = 0; const secas = {}, nos = new Set();
  for (let k = 0; k < N; k++) { const [x] = sortear({ ...tabelas.bau, vezes: undefined }, sorte, secas); if (x?.id === 'madeira') nos.add(x.n); if (x?.id === 'espada') { espadas++; seca = 0; } else pior = Math.max(pior, ++seca); }
  certo(pior === 49, `a garantia em 50 deixou passar ${pior} tentativas secas`); certo(Math.abs(espadas / N - chanceReal(0.02, 50)) < 0.0015 && Math.abs(chanceReal(0.02, 50) - 0.0315) < 0.0001, `chance real de ${(100 * espadas / N).toFixed(2)}%, a conta diz ${(100 * chanceReal(0.02, 50)).toFixed(2)}%`);
  certo(igual([...nos].sort(), [3, 4, 5, 6, 7, 8]), `quantidades de madeira fora de 3 a 8: ${[...nos]}`);
  const danos = new Set(Array.from({ length: 200 }, () => criar(mundo, itens, 'espada')[0].dados.sorteio.dano)); certo(igual([...danos].sort(), [0, 1, 2, 3, 4, 5]), `em 200 espadas, o atributo sorteado deveria passar por todos os valores de 0 a 5: ${[...danos]}`);
  const bau = (k, s = 42) => JSON.stringify(sortear(tabelas.bau, sorteDe(s, `bau:${k}`))), cem = Array.from({ length: 100 }, (_, k) => bau(k)); certo(cem.every((x, k) => x === bau(k)) && new Set(cem).size > 20 && cem.some((x, k) => x !== bau(k, 43)), 'o baú muda ao recarregar, ou todos os baús são iguais');
  const espada = (craftouAntes) => { const m = { uid: 5, sorte: new Sorte(3) }; if (craftouAntes) criar(m, itens, 'arco'); return criar(m, itens, 'espada', 1, sorteDe(42, 'bau:7'))[0].dados.sorteio.dano; }; certo(espada(false) === espada(true), 'fabricar algo antes de abrir o baú trocou os atributos da espada dele');
  const s1 = new Sorte(9); s1.proximo(); const s2 = new Sorte(s1.s); certo(s1.proximo() === s2.proximo(), 'o sorteio salvo não continua de onde parou');

  // Save em um jogo que mudou: item removido, renomeado, pilha menor, mochila menor, exemplar copiado.
  a = nova(6, undefined, p('madeira', 90), p('pocao', 7), p('corda', 20), feita('espada', 1, { dur: 33 }), feita('espada', 1, { dur: 33 }), p('carta')); a.moedas = 12;
  const novo = { ...itens, madeira: { ...itens.madeira, pilha: 40 }, cordel: itens.corda }; delete novo.pocao; delete novo.corda;
  const ditos = [], avisar = console.warn, mudo = (f) => { console.warn = (x) => ditos.push(x); try { return f(); } finally { console.warn = avisar; } }, outro = { uid: 1 };
  b = new Bolsa(novo, 5); let sobra = mudo(() => carregar(JSON.parse(JSON.stringify(salvar(a))), b, outro, { corda: 'cordel' })); certo(outro.uid === 2, `o contador de exemplares não subiu para depois do que já existe no save: ${outro.uid}`); certo(ditos.length === 1 && ditos[0].includes('espada, uid 1'), `a cópia descartada saiu calada: ${ditos}`);
  certo(b.quantos('madeira') + sobra.reduce((s, x) => s + (x.id === 'madeira' ? x.n : 0), 0) === 90 && b.vagas.every((x) => !x || x.n <= novo[x.id].pilha), 'mudar o tamanho da pilha perdeu madeira');
  certo(sobra.some((x) => x.id === 'pocao' && x.n === 7), 'item que não existe mais sumiu do save'); certo(b.quantos('cordel') === 20 && b.vagas[2].id === 'cordel', 'item renomeado se perdeu'); certo(b.quantos('espada') === 1 && b.vagas[3].dados.dur === 33, 'o exemplar copiado entrou duas vezes, ou perdeu a durabilidade');
  certo(b.quantos('carta') + sobra.filter((x) => x.id === 'carta').length === 1 && b.moedas === 12, 'a mochila menor engoliu a carta, ou as moedas');
  const cheia = nova(1, undefined, p('corda', 1)); sobra = [p('cura', 7), p('anel', 1, { uid: 8, dados: { dur: 5 } }), p('sumido', 3)]; sobra = devolver(cheia, sobra, outro, { cura: 'pocao' }); certo(sobra.length === 3, 'devolveu para uma mochila sem espaço'); const vazia = nova(3, undefined, p('corda', 1)); vazia.moedas = 9; sobra = devolver(vazia, sobra, outro, { cura: 'pocao' });
  certo(vazia.quantos('pocao') === 7 && vazia.vagas.some((x) => x?.uid === 8 && x.dados.dur === 5) && vazia.quantos('corda') === 1 && vazia.moedas === 9 && igual(sobra, [p('sumido', 3)]), `o que estava fora não voltou quando o espaço abriu e o item ganhou apelido: ${JSON.stringify([vazia.vagas, sobra])}`);
  const vistos = new Map(), um = nova(1), dois = nova(1), copia = salvar(nova(1, undefined, feita('anel', 8, { dur: 9 }))); mudo(() => { carregar(copia, um, outro, {}, vistos); carregar(copia, dois, outro, {}, vistos); }); certo(um.quantos('anel') === 1 && !dois.quantos('anel'), 'o anel copiado da mochila para o baú entrou duas vezes');
  um.vagas[0].dados.dur = 1; certo(copia.vagas[0].dados.dur === 9, 'gastar o item depois de carregar mudou o save guardado');
  // O contador não foi para o save: dois itens diferentes com o mesmo número. Os dois ficam, e cada um com o seu.
  const semConta = {}; a = nova(4); sobra = carregar({ moedas: 0, vagas: [feita('espada', 1), feita('arco', 1), feita('anel', 2), feita('arco', 2)] }, a, semConta); const numeros = a.vagas.map((x) => x?.uid);
  certo(a.quantos('espada') === 1 && a.quantos('arco') === 2 && a.quantos('anel') === 1 && new Set(numeros).size === 4 && semConta.uid === Math.max(...numeros) + 1, `dois itens diferentes com o mesmo uid: um sumiu na carga, ou o número continuou repetido: ${JSON.stringify([a.vagas, semConta])}`);
  a = nova(2, undefined, p('madeira', 60)); b = nova(2, 10); certo(!carregar(salvar(a), b, outro).length && b.quantos('madeira') === 60, 'o limite de peso novo tirou itens de um save antigo');

  // Servidor: reenvio, corrida pelo mesmo baú e pedido forjado.
  const mesa = { 'mochila:ana': nova(3), 'mochila:rui': nova(3, undefined, p('corda', 5)), 'bau:1': nova(2, undefined, feita('espada', 77), p('madeira', 10)), 'loja:1': nova(1, undefined, p('pocao', 5)) }, perto = new Set(['ana', 'rui']);
  const srv = new Servidor(mesa, (quem, nome) => nome === `mochila:${quem}` || (nome.startsWith('bau:') && perto.has(quem))), doBau = (seq, quem, extra) => srv.atender(quem, { seq, de: 'bau:1', v: 1, para: `mochila:${quem}`, w: 0, n: 4, item: 'madeira', ...extra });
  certo(doBau(1, 'ana').ok && doBau(1, 'ana').ok && mesa['mochila:ana'].quantos('madeira') === 4 && doBau(2, 'ana').ok && doBau(1, 'ana').motivo === 'repetido' && mesa['mochila:ana'].quantos('madeira') === 8, `o pacote reenviado foi atendido duas vezes: ${mesa['mochila:ana'].quantos('madeira')} madeiras`);
  certo(doBau(1, 'rui', { v: 0, w: 1, n: 1, item: 77 }).ok && doBau(3, 'ana', { v: 0, w: 1, n: 1, item: 77 }).motivo === 'mudou', 'dois jogadores levaram a mesma espada');
  srv.conectar('rui'); certo(doBau(1, 'rui', { de: 'mochila:rui', v: 0, w: 2, n: 1, item: 'corda' }).ok, 'quem reconectou não consegue mais mexer em nada');
  const antes = JSON.stringify(mesa); perto.delete('ana');
  for (const [k, [x, motivo]] of [[{ n: 1, w: 2 }, 'alcance'], [{ de: 'mochila:rui', v: 2, item: 'corda', n: 1, w: 2 }, 'alcance'], [{ de: 'loja:1', v: 0, w: 2, n: 5, item: 'pocao' }, 'alcance'], [{ de: 'constructor' }, 'alcance'], [{ para: '__proto__' }, 'alcance'], [{ de: 'mochila:ana', v: 0, w: 1, n: -5 }, 'quantidade'], [{ de: 'mochila:ana', v: 'length', item: undefined }, 'mudou']].entries())
    { const r = doBau(10 + k, 'ana', x); certo(r.motivo === motivo, `o servidor aceitou o pedido forjado ${JSON.stringify(x)}, ou recusou por ${r.motivo}`); }
  for (const x of [null, {}, { seq: NaN }, { seq: 1e99 }]) certo(!srv.atender('ana', x).ok, 'o servidor aceitou pedido sem número'); certo(antes === JSON.stringify(mesa), 'um pedido recusado mudou o mundo');

  // 30.000 operações sorteadas. O censo conta itens, exemplares e moedas de todas as bolsas; cada operação diz quanto ele deveria mudar.
  const feitas = {}, motivos = {};
  for (const semente of [1, 2, 3]) {
    const s = new Sorte(semente), ate = (n) => Math.floor(s.proximo() * n), jogo = { uid: 1, sorte: new Sorte(semente + 50) }, lista = Object.keys(itens);
    const m = new Bolsa(itens, 10, 260), t = [m, new Bolsa(itens, 6), new Bolsa(itens, ['arma', 'anel', 'anel']), new Bolsa(itens, 8)], loja = t[3]; m.moedas = loja.moedas = 300;
    const censo = () => { const c = { moedas: 0, uids: [] }; for (const x of t) { c.moedas += x.moedas; for (const q of x.vagas) if (q) { c[q.id] = (c[q.id] ?? 0) + q.n; if (q.uid !== undefined) c.uids.push(q.uid); } } return c; };
    const torto = () => [-3, 0, 0.5, NaN, 1e9, undefined][ate(6)], vaga = (x) => ate(20) ? ate(x.vagas.length) : [-1, 99, 'length'][ate(3)], quanto = (x, v) => ate(12) ? 1 + ate(x.ver(v)?.n ?? 1) : torto();
    const ocupada = (x) => { const vs = [...x.vagas.keys()].filter((v) => x.vagas[v]); return vs.length && ate(8) ? vs[ate(vs.length)] : vaga(x); }; // quase sempre uma vaga com item, senão pouca coisa acontece
    const ops = {
      mover: () => { const x = t[ate(3)], v = ocupada(x), y = t[ate(3)]; return [mover(x, v, y, vaga(y), ate(2) ? undefined : quanto(x, v)), {}]; },
      arrumar: () => [arrumar(t[ate(2)]), {}],
      equipar: () => [equipar(m, ocupada(m), t[2]), {}],
      pegar: () => { const v = ocupada(t[1]); return [{ ok: !!pegar(t[1], v, m), motivo: 'nada' }, {}]; },
      loot: () => { const [x] = sortear(tabelas.bau, jogo.sorte, jogo.secas ??= {}); if (!x) return [{ ok: false, motivo: 'nada' }, {}]; return [transacao([t[1]], (c) => criar(jogo, itens, x.id, x.n).forEach((q) => c.por(q))), { [x.id]: x.n }]; },
      fabricar: () => { const n = ate(9) ? 1 + ate(2) : [0, -1, 0.5, 2000][ate(4)]; return [fabricar(m, receitas.arco, jogo, n), { madeira: -5 * (n ?? 1), corda: -2 * (n ?? 1), arco: n ?? 1 }]; },
      comprar: () => { const v = ocupada(loja); return [comprar(m, loja, v, ate(9) ? 1 : quanto(loja, v)), {}]; },
      vender: () => { const v = ocupada(m); return [vender(m, loja, v, ate(9) ? 1 : quanto(m, v)), {}]; },
      usar: () => { const v = ocupada(m), id = m.ver(v)?.id; return [usar(m, v, { vida: ate(2) * 100, maxima: 100 }, efeitos), id === 'pocao' ? { pocao: -1, garrafa: 1 } : {}]; },
      salvar: () => { const k = ate(4), x = t[k], y = Object.assign(new Bolsa(itens, x.encaixes ?? x.vagas.length, x.pesoMaximo)); const resta = carregar(JSON.parse(JSON.stringify(salvar(x))), y, jogo); x.vagas = y.vagas; x.moedas = y.moedas; return [{ ok: !resta.length, motivo: 'sobra' }, {}]; },
      chegar: () => { const id = lista[ate(lista.length)], n = itens[id].unico ? 1 : 1 + ate(Math.min(12, itens[id].pilha)); return [transacao([loja], (l) => criar(jogo, itens, id, n).forEach((q) => l.por(q))), { [id]: n }]; },
      jogarFora: () => { const x = t[[0, 1, 3, 3][ate(4)]], v = ocupada(x), q = x.ver(v); return [transacao([x], (c) => c.tirarDa(v)), q ? { [q.id]: -q.n } : {}]; },
    }, nomes = Object.keys(ops);
    let bom = true; const vale = (c, m) => { if (!c) bom = false; certo(c, m); };
    for (let k = 0; k < 10000 && bom; k++) { // para na primeira operação errada: daí em diante, tudo está errado
      const nome = nomes[ate(nomes.length)], antes = censo(), foto = JSON.stringify(t), [r, muda] = ops[nome](), depois = censo(), onde = `semente ${semente}, operação ${k} (${nome})`;
      (r.ok ? feitas : motivos)[r.ok ? nome : r.motivo] = ((r.ok ? feitas : motivos)[r.ok ? nome : r.motivo] ?? 0) + 1;
      if (!r.ok) vale(foto === JSON.stringify(t), `${onde}: recusou por "${r.motivo}" e mesmo assim mudou alguma coisa`);
      for (const id of lista) vale((depois[id] ?? 0) - (antes[id] ?? 0) === (r.ok ? muda[id] ?? 0 : 0), `${onde}: ${id} foi de ${antes[id] ?? 0} para ${depois[id] ?? 0}, item criado ou perdido`);
      vale(depois.moedas === 600, `${onde}: as moedas do mundo viraram ${depois.moedas}`); vale(new Set(depois.uids).size === depois.uids.length, `${onde}: exemplar duplicado`);
      vale(t.every((x) => x.moedas >= 0 && x.recusa === null && x.vagas.every((q, v) => !q || (Number.isInteger(q.n) && q.n > 0 && q.n <= itens[q.id].pilha && (!x.encaixes || itens[q.id].encaixe === x.encaixes[v])))), `${onde}: vaga inválida`); vale(m.peso <= 260, `${onde}: passou do peso`);
    }
  }
  certo(Object.keys(feitas).length === 12 && Object.values(feitas).every((n) => n > 20), `alguma operação quase não aconteceu: ${JSON.stringify(feitas)}`); certo(['cheia', 'pesada', 'ocupada', 'quantidade', 'moedas', 'falta', 'encaixe', 'sem-efeito', 'sem-preco'].every((x) => motivos[x] > 20), `alguma recusa quase não aconteceu: ${JSON.stringify(motivos)}`);

  // Os dados.
  const doChefe = structuredClone(EXEMPLO); doChefe.receitas.trofeu = { gasta: { carta: 1 }, da: { anel: 1 } }; certo(!conferirDados(doChefe).erros.length, `ingrediente que não se compra não imprime dinheiro: ${conferirDados(doChefe).erros}`);
  certo(!conferirDados(EXEMPLO).erros.length && conferirDados(EXEMPLO).notas[0].includes('2.0% pelo peso e 3.1% com a garantia'), `o exemplo não passa na conferência: ${JSON.stringify(conferirDados(EXEMPLO))}`);
  for (const [estraga, quer] of [[(d) => { d.itens.arco.preco = 60; }, 'receita arco: gasta o que sai por 20'], [(d) => { d.itens.balista = { ...d.itens.arco, preco: 48 }; d.receitas.balista = { gasta: { arco: 1 }, da: { balista: 1 } }; }, 'receita balista: gasta o que sai por 20'], [(d) => { d.receitas.dobro = { gasta: { madeira: 2 }, da: { madeira: 3 } }; }, 'receita dobro'], [(d) => { d.itens.garrafa.preco = 80; }, 'usar pocao'],
    [(d) => { d.tabelas.bau.itens[0].peso = 0.5; }, 'linha madeira'], [(d) => { d.tabelas.bau.itens[1].n = [2, 1]; }, 'linha pocao'], [(d) => { d.tabelas.bau.garantia.em = 0; }, "de 'em'"], [(d) => { d.receitas.arco.gasta.pedra = 1; }, "'pedra' não existe"], [(d) => { d.itens.pocao.sobra = 'vidro'; }, "'vidro' não existe"], [(d) => { d.tabelas.bau.itens.pop(); }, 'não está na tabela'], [(d) => { d.tabelas.bau.itens[0].id = 'tora'; }, "'tora' não existe"],
    [(d) => { d.itens.espada.pilha = 5; }, 'precisa de pilha 1'], [(d) => { d.itens.corda.peso = 0.1; }, 'peso precisa ser inteiro'], [(d) => { d.itens.corda.pilha = 0; }, 'a partir de 1'],
    [(d) => { Object.assign(d.itens, { pepita: { pilha: 99, peso: 1, preco: 1 }, barra: { pilha: 99, peso: 1, preco: 10 } }); Object.assign(d.receitas, { funde: { gasta: { pepita: 100 }, da: { barra: 10 } }, corta: { gasta: { barra: 10 }, da: { pepita: 103 } } }); }, 'mais do que gasta: pepita, barra'],
    [(d) => { delete d.receitas.arco.gasta; }, "receita arco: precisa de 'gasta' e 'da'"], [(d) => { d.receitas.arco.da.arco = '1'; }, 'quantidades inteiras'], [(d) => { delete d.tabelas.bau.itens; }, "precisa da lista 'itens'"], [(d) => { delete d.itens; }, "falta 'itens'"],
    [(d) => { delete d.tabelas.bau.id; }, "tabela bau: falta 'id'"], [(d) => { d.tabelas.b2 = structuredClone(d.tabelas.bau); }, "o id 'bau' já é da tabela bau"]]) { const d = structuredClone(EXEMPLO); estraga(d); certo(conferirDados(d).erros.some((e) => e.includes(quer)), `a conferência dos dados não acusou: ${quer}`); }
  const fundicao = structuredClone(EXEMPLO); Object.assign(fundicao.itens, { pepita: { pilha: 99, peso: 1, preco: 0 }, barra: { pilha: 99, peso: 1, preco: 0 } }); fundicao.receitas = { funde: { gasta: { pepita: 10, madeira: 1 }, da: { barra: 1 } }, corta: { gasta: { barra: 1 }, da: { pepita: 11 } } }; certo(!conferirDados(fundicao).erros.length, `a volta que gasta madeira não multiplica nada do nada: ${conferirDados(fundicao).erros}`);
  certo(conferirDados({ itens, receitas: { melhora } }).notas.some((x) => x.includes("receita melhora: 'espada' é item único")), 'a conferência não avisou que o ingrediente único precisa de escolha');
  const cli = process.getBuiltinModule('node:child_process').spawnSync(process.execPath, [argv[1], 'nada.json'], { encoding: 'utf8' }); certo(cli.status === 1 && !cli.stderr && cli.stdout.startsWith('ERRO  nada.json: o arquivo não existe'), `arquivo que não existe deveria dar uma linha de erro: ${cli.stderr.slice(0, 200)}`);
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre. getBuiltinModule: o bundler não tropeça em node:fs
if (argv[1]?.endsWith('inventario.mjs')) {
  const arquivo = argv.slice(2).find((x) => !x.startsWith('--'));
  if (argv.includes('--teste')) testar();
  else if (argv.includes('--exemplo')) console.log(JSON.stringify(EXEMPLO, null, 1));
  else if (arquivo) {
    const { readFileSync } = process.getBuiltinModule('node:fs'); let dados, erros, notas = [];
    try { dados = JSON.parse(readFileSync(arquivo, 'utf8')) ?? {}; } catch (e) { erros = [`${arquivo}: ${e.code === 'ENOENT' ? 'o arquivo não existe' : e.message}`]; }
    if (dados) ({ erros, notas } = conferirDados(dados));
    console.log([...erros.map((e) => `ERRO  ${e}`), ...notas.map((e) => `NOTA  ${e}`), `${erros.length} erro(s)`].join('\n'));
    process.exitCode = erros.length ? 1 : 0;
  } else console.log('node inventario.mjs --teste | --exemplo | itens.json');
}
