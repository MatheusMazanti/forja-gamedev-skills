# Inventory and items na web

**Prova:** executado em Node, em `scripts/inventario.mjs --teste`: cada regra uma a uma, 200 mil sorteios de loot e 30 mil operações sorteadas com censo antes e depois.

Um módulo sem dependência, para o navegador e para o servidor em Node. Copie [scripts/inventario.mjs](../scripts/inventario.mjs), ou leve só os blocos. O estado é JSON puro: vagas, moedas, `mundo.uid`, a conta de tentativas secas e o número da sorte.

As operações devolvem `{ ok }` ou `{ ok: false, motivo }`. Fora de uma transação, só leia `vagas`.

## Bolsa e transação

```js scripts/inventario.mjs#bolsa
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
```

`transacao` serve para qualquer troca. Entre dois jogadores, por exemplo: `transacao([ana, rui], (a, r) => { const x = a.tirarDa(3), y = r.tirarDa(0); r.por(x); a.por(y); })`. Os dois saem antes de entrar, e a troca funciona até com as mochilas cheias. Cada operação copia as bolsas envolvidas: é barato por clique, e não serve para rodar a cada quadro.

## Mover, pegar e arrumar

```js scripts/inventario.mjs#mover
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
```

## Vestir

`new Bolsa(catalogo, ['arma', 'corpo', 'anel', 'anel'])` cria o corpo.

```js scripts/inventario.mjs#equipar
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
```

Gastar durabilidade não é mover: mude `corpo.vagas[0].dados.dur` direto e refaça os atributos.

## Usar, criar e fabricar

`mundo` é `{ uid, sorte }`, e o contador `uid` vai para o save.

```js scripts/inventario.mjs#usar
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
```

## Loja

```js scripts/inventario.mjs#loja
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
```

## Loot

```js scripts/inventario.mjs#loot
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
```

O que sai da tabela é só `{ id, n }`. Para encher um baú, use a mesma sorte nos dois passos: `sorte = sorteDe(semente, 'bau:12')`, sorteie com ela e passe cada linha por `criar(mundo, catalogo, id, n, sorte)`, que dá `uid` e atributos à espada. Faça isso uma vez, em uma bolsa com vagas de sobra, e guarde a bolsa do baú no save.

## Salvar e carregar

```js scripts/inventario.mjs#salvar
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
```

Carregue o corpo e a mochila com o mesmo `uids`. Junte o que sobrou dos dois com a lista que já estava no save, passe tudo por `devolver(mochila, lista, mundo, apelidos)`, grave o que continuar fora e avise a pessoa.

## Servidor

```js scripts/inventario.mjs#servidor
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
```

Depois de um `ok`, mande as duas bolsas para quem as está vendo. Depois de `mudou`, mande para quem pediu. No cliente, deixe o ícone apagado até a resposta chegar, em vez de prever. Compra e craft seguem o mesmo caminho: um pedido com `seq`, e a conta feita aqui. A loja nunca passa em `mexe`, porque `mover()` não cobra: com ela ali, um pedido forjado esvazia a prateleira de graça. Quem está na loja manda o pedido de compra, que chama `comprar()`. O canal precisa ser confiável e em ordem, como o WebSocket.

## Só na web

- **`structuredClone`** falha com função ou elemento da página dentro de `dados`. Guarde ali só números, textos e listas.
- **Duas abas abertas** gravam o mesmo save e duplicam itens. Use `navigator.locks` ou avise que o jogo já está aberto.
- **Chave de objeto vinda da rede:** `bolsas['constructor']` existe em todo objeto. É por isso que o servidor usa `Object.hasOwn`.
