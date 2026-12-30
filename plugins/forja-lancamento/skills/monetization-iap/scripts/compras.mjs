#!/usr/bin/env node
// Livro de compras do servidor: entrega uma vez, desfaz no reembolso e não perde compra quando a rede cai.   Uso: node compras.mjs --teste
import { pathToFileURL } from 'node:url';

const HORA = 3600e3, DIA = 24 * HORA;

export class LivroDeCompras {
  /**
   * loja:     { consultar(token), confirmar(token, { consumir, produtos }), async *mudancas() }   prontas em lojas.mjs
   * banco:    { proximo(), transacao(fn) }   pronto em banco-sqlite.mjs; erro dentro de fn desfaz tudo
   * catalogo: { gemas_100: { tipo: 'consumivel', da: { gemas: 100 } }, sem_anuncio: { tipo: 'permanente' }, vip: { tipo: 'assinatura' } }
   */
  constructor({ loja, banco, catalogo, agora = Date.now, aceitaTeste = () => true }) { Object.assign(this, { loja, banco, catalogo, agora, aceitaTeste }); }

  /** O jogo, o aviso e a revisão entram todos por aqui, com o token. Preço, produto e quantidade que o jogo mandar não contam. */
  async processar(token, sessao = null) {
    const vez = await this.banco.proximo();         // tirada antes da consulta: resposta velha que chega atrasada não vale
    const vista = await this.loja.consultar(token); // loja sem resposta lança erro aqui, e nada muda
    let compra = await this.banco.transacao((t) => this.acertar(t, vista.token ?? token, vista, vez, sessao)); // na Apple, cada renovação tem um id, e a assinatura é uma só
    if (!compra) return this.processar(token, sessao);
    if (compra.estado === 'entregue') {
      try { compra = await this.confirmar(compra); } catch { /* já está entregue: revisar() confirma depois */ }
    }
    return { ...compra, minha: sessao === null || compra.conta === sessao };
  }

  /** Leva a compra ao que a loja diz agora. Repetir não muda nada, e a ordem dos avisos não importa. */
  async acertar(t, token, vista, vez, sessao) {
    const c = (await t.ler(token)) ?? { token, conta: null, estado: 'nova', vez: 0, itens: {}, ate: 0, confirmada: false, substituida: false, desde: this.agora() };
    if (vez < c.vez) return null;                   // alguém consultou depois e já gravou: pergunte de novo
    const velha = vista.substitui ? await t.ler(vista.substitui) : null;
    Object.assign(c, { vez, confirmarAte: vista.confirmarAte ?? null, teste: Boolean(vista.teste) });
    c.conta ??= vista.conta ?? velha?.conta ?? sessao; // a conta gravada na compra manda; a sessão só serve quando a loja não sabe

    const quantos = {}; for (const i of vista.itens) quantos[i.produto] = (quantos[i.produto] ?? 0) + i.quantidade; // o mesmo produto pode vir em duas linhas
    const regra = (p) => c.itens[p] ?? this.catalogo[p]; // o que esta compra já anotou vale, mesmo que o produto tenha saído do catálogo
    const regras = Object.keys(quantos).map(regra), paga = vista.situacao === 'paga';
    c.consumir = regras.some((r) => r?.tipo === 'consumivel');
    c.confirmada ||= (c.consumir ? vista.consumida : vista.reconhecida) === true;
    if (paga && regras.includes(undefined)) c.estado = 'desconhecida'; // produto novo na loja e velho no servidor: não entregue nem confirme
    else if (paga && c.conta === null) c.estado = 'sem_dono';
    else if (paga && c.teste && !this.aceitaTeste(c.conta)) c.estado = 'recusada';
    else {
      for (const [produto, quantidade] of Object.entries(quantos)) {
        const r = regra(produto); if (!r) continue;
        const item = (c.itens[produto] ??= { tipo: r.tipo, entregue: 0, da: r.da ?? {} }); // guarda o que valia no dia: o reembolso tira o mesmo tanto
        const devido = paga && item.tipo !== 'assinatura' ? quantidade : 0; // com fração quando a Apple devolve só uma parte do dinheiro
        for (const [moeda, n] of Object.entries(item.da)) {
          const quanto = Math.round(n * devido) - Math.round(n * item.entregue);
          if (quanto) await t.lancar({ conta: c.conta, moeda, quanto, token, em: this.agora() });
        }
        item.entregue = devido;
      }
      if (velha && paga) await t.gravar({ ...velha, substituida: true, ate: 0 }); // troca de plano ainda não paga deixa a velha valendo
      c.ate = paga && !c.substituida ? vista.ate ?? 0 : 0;
      c.estado = vista.situacao === 'pendente' ? 'pendente' : !paga ? 'desfeita' : c.confirmada ? 'confirmada' : 'entregue';
    }
    await t.gravar(c);                              // compra e crédito na mesma transação: ou os dois, ou nenhum
    return c;
  }

  async confirmar({ token, consumir, itens }) {
    await this.loja.confirmar(token, { consumir, produtos: Object.keys(itens) });
    return this.banco.transacao(async (t) => {
      const c = await t.ler(token); c.confirmada = true;
      if (c.estado === 'entregue') c.estado = 'confirmada';
      await t.gravar(c);
      return c;
    });
  }

  /** Aviso da loja: só diz qual compra consultar. Responda 200 depois que isto terminar; com erro, responda 500 e a loja repete. */
  async aviso(aviso) {
    if (!aviso) return 'ignorado';                  // avisoDaGoogle e avisoDaApple devolvem null no aviso que não é de compra
    const { id, token } = aviso;
    if (await this.banco.transacao((t) => t.avisoVisto(id))) return 'repetido';
    await this.processar(token);
    await this.banco.transacao((t) => t.marcarAviso(id, this.agora())); // marcar antes perderia a compra se o servidor caísse no meio
    return 'feito';
  }

  /** De hora em hora: termina o que ficou no meio e acha o reembolso e a renovação cujo aviso se perdeu. */
  async revisar() {
    const agora = this.agora(), tokens = new Set(await this.banco.transacao((t) => t.abertas(agora))), falhas = [];
    try { for await (const token of this.loja.mudancas()) tokens.add(token); } catch (e) { falhas.push(`lista de mudanças: ${e.message}`); }
    for (const token of tokens) try { await this.processar(token); } catch (e) { falhas.push(`${token}: ${e.message}`); }
    const emRisco = await this.banco.transacao((t) => t.semConfirmar(agora + DIA));
    return { falhas, emRisco };                      // emRisco: falta menos de 1 dia para a loja devolver o dinheiro sozinha. Avise uma pessoa
  }

  async saldo(conta, moeda) { return this.banco.transacao((t) => t.saldo(conta, moeda)); }

  /** pedido é um id criado no toque do botão: repetir o mesmo pedido não gasta nem entrega duas vezes. ganha: { espada: 1 }, gravado junto e lido com saldo(conta, 'espada'). */
  async gastar(conta, moeda, quanto, pedido, ganha = {}) {
    const id = `gasto:${conta}:${pedido}`;           // o pedido vem do aparelho: não pode esbarrar no de outra conta nem no de um prêmio
    return this.banco.transacao(async (t) => {
      const feito = await t.pedido(id); if (feito) return feito.conta === conta && feito.moeda === moeda && feito.quanto === -quanto; // o id de uma compra barata não paga a cara
      if (!(quanto > 0) || (await t.saldo(conta, moeda)) < quanto) return false; // saldo negativo de reembolso também cai aqui
      await t.lancar({ conta, moeda, quanto: -quanto, pedido: id, em: this.agora() });
      for (const [item, n] of Object.entries(ganha)) await t.lancar({ conta, moeda: item, quanto: n, em: this.agora() });
      return true;
    });
  }

  /** Prêmio de anúncio ou código de brinde. pedido é o id que veio de fora (o transaction_id do anúncio, o código): vale uma vez. */
  async premiar(conta, moeda, quanto, pedido) {
    return this.banco.transacao(async (t) => {
      const id = `premio:${pedido}`; if (!(await t.pedido(id))) await t.lancar({ conta, moeda, quanto, pedido: id, em: this.agora() });
    });
  }

  /** Permanente comprado, ou assinatura em dia. Cancelar a renovação não corta: quem manda é o fim do período pago. */
  async tem(conta, produto) {
    const compras = await this.banco.transacao((t) => t.daConta(conta));
    return compras.some((c) => produto in c.itens && (c.itens[produto].entregue > 0 || c.ate > this.agora()));
  }
}

const POR_FAZER = ['pendente', 'entregue', 'sem_dono', 'desconhecida'], SEM_CONFIRMAR = POR_FAZER.slice(1);

/** Só para teste: some quando o processo fecha. As funções de t são as mesmas de banco-sqlite.mjs. */
export class BancoNaMemoria {
  constructor() { this.dados = { compras: new Map(), linhas: [], avisos: new Set() }; this.vez = 0; this.fila = Promise.resolve(); }
  proximo() { return ++this.vez; }
  transacao(fn) {
    const r = this.fila.then(async () => {
      const d = structuredClone(this.dados), todas = () => [...d.compras.values()];
      const saida = await fn({
        ler: (token) => structuredClone(d.compras.get(token) ?? null), gravar: (c) => { d.compras.set(c.token, structuredClone(c)); }, lancar: (l) => { d.linhas.push(l); },
        abertas: (agora) => todas().filter((c) => (POR_FAZER.includes(c.estado) && c.desde > agora - 60 * DIA) || (c.ate > 0 && c.ate < agora && c.ate > agora - 60 * DIA)).map((c) => c.token), // depois de 60 dias, desiste de perguntar
        semConfirmar: (ate) => todas().filter((c) => SEM_CONFIRMAR.includes(c.estado) && c.confirmarAte && c.confirmarAte < ate).map((c) => c.token),
        daConta: (conta) => todas().filter((c) => c.conta === conta), saldo: (conta, moeda) => d.linhas.reduce((s, l) => s + (l.conta === conta && l.moeda === moeda ? l.quanto : 0), 0),
        pedido: (id) => d.linhas.find((l) => l.pedido === id) ?? null, avisoVisto: (id) => d.avisos.has(id), marcarAviso: (id) => { d.avisos.add(id); },
      });
      this.dados = d;                               // erro no meio não chega aqui, e a cópia é jogada fora
      return saida;
    });
    this.fila = r.catch(() => {});                  // uma transação por vez
    return r;
  }
}

/** Todas as provas, contra os bancos que criar() devolver: um vazio a cada chamada. Devolve { compras, erros }. banco-sqlite.mjs roda as mesmas. */
export async function provar(criar, rodadas = 60) {
  const { LojaFalsa, sorteio } = await import('./loja-falsa.mjs');
  await criar().transacao((t) => t.marcarAviso('de outra prova', 0));
  if (await criar().transacao((t) => t.avisoVisto('de outra prova'))) return { compras: 0, erros: ['criar() precisa devolver um banco vazio a cada chamada: os dados de uma prova apareceram na outra'] };
  const catalogo = { gemas_100: { tipo: 'consumivel', da: { gemas: 100 } }, sem_anuncio: { tipo: 'permanente' }, vip: { tipo: 'assinatura' }, vip_ano: { tipo: 'assinatura' } };
  const montar = (op) => {
    const loja = new LojaFalsa(op), banco = criar(), gravar = banco.transacao.bind(banco), queda = { em: 0 }; // queda.em = 2: o servidor morre no fim da segunda transação a partir de agora
    banco.transacao = (fn) => gravar(async (t) => { const r = await fn(t); if (queda.em && --queda.em === 0) throw new Error('o servidor caiu antes de gravar'); return r; });
    return { loja, queda, livro: new LivroDeCompras({ loja, banco, catalogo: { ...catalogo }, agora: () => loja.agora }) };
  };
  const erros = [], ver = (ok, msg) => { if (!ok) erros.push(msg); };
  const lanca = async (p) => { try { await p; return false; } catch { return true; } };

  { // o caminho normal, e a mesma compra chegando várias vezes, até ao mesmo tempo
    const { loja, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana', quantidade: 2 });
    const [r] = await Promise.all([livro.processar(token, 'ana'), livro.processar(token, 'ana'), livro.aviso({ id: 'a1', token })]); await livro.processar(token, 'ana');
    ver(r.minha && (await livro.processar(token, 'ana')).estado === 'confirmada', 'compra paga deveria terminar confirmada');
    ver((await livro.saldo('ana', 'gemas')) === 200, `a mesma compra foi entregue mais de uma vez: ${await livro.saldo('ana', 'gemas')}`);
    ver(loja.podeComprar('gemas_100', 'ana'), 'consumível confirmado e não consumido: não dá para comprar de novo');
  }
  { // pagamento em dinheiro: só entrega quando cai
    const { loja, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana', pendente: true });
    ver((await livro.processar(token, 'ana')).estado === 'pendente' && (await livro.saldo('ana', 'gemas')) === 0, 'entregou compra pendente');
    loja.passar(5 * DIA); loja.pagar(token); await livro.revisar();
    ver((await livro.saldo('ana', 'gemas')) === 100 && loja.situacao(token) === 'paga', 'a compra pendente que foi paga com o jogo fechado não chegou');
    const outra = loja.comprar({ produto: 'gemas_100', conta: 'ana', pendente: true }); await livro.processar(outra); loja.cancelar(outra); await livro.revisar();
    ver((await livro.saldo('ana', 'gemas')) === 100, 'pendente cancelada mexeu no saldo');
    const largada = loja.comprar({ produto: 'gemas_100', conta: 'ana', pendente: true }); await livro.processar(largada); let perguntas = 0; const consultar = loja.consultar.bind(loja); loja.consultar = (x) => { perguntas += x === largada; return consultar(x); };
    await livro.revisar(); loja.passar(61 * DIA); await livro.revisar(); ver(perguntas === 1, `a compra abandonada há 60 dias é consultada para sempre: ${perguntas}`);
  }
  { // a loja some, na consulta e na confirmação
    const { loja, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana' });
    loja.falhar('consultar'); ver(await lanca(livro.processar(token, 'ana')), 'consulta sem resposta deveria dar erro');
    loja.falhar('confirmar', 'antes'); ver((await livro.processar(token, 'ana')).estado === 'entregue', 'confirmação perdida não pode derrubar a entrega');
    loja.passar(2 * DIA + 2 * HORA); loja.falhar('confirmar', 'antes');
    ver((await livro.revisar()).emRisco.includes(token), 'faltando menos de 1 dia, a compra sem confirmação deveria aparecer em risco');
    loja.falhar('confirmar', 'depois'); await livro.revisar(); const r = await livro.revisar(); loja.passar(3 * DIA);
    ver(loja.situacao(token) === 'paga' && (await livro.saldo('ana', 'gemas')) === 100 && !r.emRisco.length, 'a loja devolveu o dinheiro porque ninguém confirmou em 3 dias');
    loja.falhar('consultar'); await lanca(livro.processar(token)); ver((await livro.saldo('ana', 'gemas')) === 100, 'loja fora do ar virou reembolso');
  }
  { // o servidor cai no meio da gravação, e depois a loja repete o aviso
    const { loja, queda, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana' });
    queda.em = 2; ver(await lanca(livro.aviso({ id: 'a1', token })), 'a queda deveria virar erro 500');
    ver((await livro.aviso({ id: 'a1', token })) === 'feito' && (await livro.saldo('ana', 'gemas')) === 100, 'aviso marcado como lido antes de a compra ser entregue');
    ver((await livro.aviso({ id: 'a1', token })) === 'repetido', 'aviso repetido foi processado de novo');
  }
  { // reembolso depois de gastar, reembolso parcial e reembolso desfeito
    const { loja, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana', quantidade: 3 }), gemas = () => livro.saldo('ana', 'gemas');
    await livro.processar(token, 'ana'); ver((await livro.gastar('ana', 'gemas', 250, 'p1')) && (await livro.gastar('ana', 'gemas', 250, 'p1')) && (await gemas()) === 50, 'pedido repetido gastou duas vezes');
    livro.catalogo.gemas_100 = { tipo: 'consumivel', da: { gemas: 500 } }; // o pacote mudou depois da compra
    loja.devolver(token, 1); await livro.processar(token); ver((await gemas()) === -50, `reembolso de 1 dos 3 pacotes deveria tirar 100: ${await gemas()}`);
    ver(!(await livro.gastar('ana', 'gemas', 1, 'p2')), 'gastou com saldo negativo');
    await livro.premiar('ana', 'gemas', 5, 'admob:1'); await livro.premiar('ana', 'gemas', 5, 'admob:1'); ver((await gemas()) === -45, 'o aviso repetido do anúncio pagou o prêmio duas vezes'); await livro.gastar('ana', 'gemas', -1, 'p3'); await livro.premiar('ana', 'gemas', -5, 'ajuste');
    loja.devolver(token); await livro.revisar(); await livro.revisar(); ver((await gemas()) === -250, `reembolso total sem aviso: ${await gemas()}`);
    loja.desfazerDevolucao(token); await livro.processar(token); ver((await gemas()) === 50, 'reembolso desfeito pela loja não devolveu as gemas');
  }
  { // o pedido de gasto nasce no aparelho: quem altera o jogo repete o id que quiser
    const { livro } = montar(); await livro.premiar('ana', 'gemas', 100, 'brinde:1'); await livro.gastar('ana', 'gemas', 1, 'p1');
    ver(!(await livro.gastar('ana', 'gemas', 900, 'p1')) && !(await livro.gastar('bia', 'gemas', 1, 'p1')) && (await livro.saldo('ana', 'gemas')) === 99, 'o pedido de uma compra barata pagou a cara, ou a de outra conta');
    await livro.gastar('ana', 'gemas', 1, 'admob:1'); await livro.premiar('ana', 'gemas', 5, 'admob:1'); ver((await livro.saldo('ana', 'gemas')) === 103, 'um gasto com o id do anúncio travou o prêmio');
    for (let i = 0; i < 2; i++) await livro.gastar('ana', 'gemas', 3, 'p2', { espada: 1 }); await livro.gastar('ana', 'gemas', 900, 'p4', { espada: 1 });
    ver((await livro.saldo('ana', 'espada')) === 1 && (await livro.saldo('ana', 'gemas')) === 100, 'o pedido repetido, ou sem saldo, entregou outro item');
  }
  { // o produto saiu do catálogo depois de vendido
    const { loja, livro } = montar(), dela = ['gemas_100', 'sem_anuncio', 'vip'].map((produto) => loja.comprar({ produto, conta: 'ana', ate: produto === 'vip' ? 30 * DIA : null }));
    for (const x of dela) await livro.processar(x); livro.catalogo = {}; loja.passar(DIA); const estados = []; for (const x of dela) estados.push((await livro.processar(x)).estado); loja.passar(DIA * 2.5);
    ver(estados.every((e) => e === 'confirmada') && !(await livro.revisar()).emRisco.length && (await livro.tem('ana', 'vip')), `a compra já entregue de um produto que saiu do catálogo virou problema: ${estados}`);
    loja.devolver(dela[0]); loja.devolver(dela[1]); await livro.revisar(); loja.passar(30 * DIA); await livro.revisar();
    ver((await livro.saldo('ana', 'gemas')) === 0 && !(await livro.tem('ana', 'sem_anuncio')) && !(await livro.tem('ana', 'vip')), 'o reembolso de um produto que saiu do catálogo não tirou nada');
  }
  { // o reembolso chega enquanto a loja recebe a confirmação, e a revisão conta o que falhou
    const { loja, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana' }), confirmar = loja.confirmar.bind(loja);
    loja.confirmar = async (...a) => { await confirmar(...a); loja.devolver(token); await livro.processar(token); }; ver((await livro.processar(token)).estado === 'desfeita', 'a confirmação atrasada escondeu o reembolso');
    loja.falhar('consultar'); ver((await livro.revisar()).falhas.some((f) => f.startsWith(token)), 'a revisão escondeu a compra que não conseguiu consultar');
    ver((await livro.aviso(null)) === 'ignorado', 'aviso que não é de compra derrubou o servidor');
  }
  { // resposta velha que chega depois da nova
    const { loja, livro } = montar(), token = loja.comprar({ produto: 'gemas_100', conta: 'ana' }), consultar = loja.consultar.bind(loja); let soltar, chegou; const naLoja = new Promise((s) => { chegou = s; });
    loja.consultar = async (x) => { const r = await consultar(x); chegou(); await new Promise((s) => { soltar = s; }); return r; };
    const lenta = livro.processar(token, 'ana'); await naLoja; loja.consultar = consultar;
    loja.devolver(token); await livro.processar(token); soltar(); await lenta;
    ver((await livro.saldo('ana', 'gemas')) === 0, 'a resposta atrasada, de antes do reembolso, entregou as gemas de novo');
  }
  { // de quem é a compra
    const { loja, livro } = montar(), dela = loja.comprar({ produto: 'sem_anuncio', conta: 'ana' }), solta = loja.comprar({ produto: 'gemas_100', conta: null });
    const r = await livro.processar(dela, 'bia'); ver(!r.minha && (await livro.tem('ana', 'sem_anuncio')) && !(await livro.tem('bia', 'sem_anuncio')), 'a compra de uma conta foi entregue a outra');
    ver((await livro.processar(solta)).estado === 'sem_dono' && loja.situacao(solta) === 'paga', 'compra sem conta deveria esperar o dono');
    await livro.processar(solta, 'bia'); await livro.processar(solta, 'ana'); ver((await livro.saldo('bia', 'gemas')) === 100 && (await livro.saldo('ana', 'gemas')) === 0, 'o mesmo comprovante valeu para duas contas');
    const outra = loja.comprar({ produto: 'sem_anuncio', conta: 'ana', pessoa: 'steam' }); await livro.processar(outra); loja.devolver(dela); await livro.processar(dela);
    ver(await livro.tem('ana', 'sem_anuncio'), 'comprou em duas lojas, devolveu em uma, e perdeu as duas'); loja.devolver(outra); await livro.processar(outra); ver(!(await livro.tem('ana', 'sem_anuncio')), 'reembolso não tirou o item permanente');
    const nova = loja.comprar({ produto: 'produto_novo', conta: 'ana' }); ver((await livro.processar(nova)).estado === 'desconhecida' && !loja.confirmada(nova), 'confirmou um produto que o servidor não conhece');
    livro.catalogo.produto_novo = { tipo: 'permanente' }; await livro.revisar(); ver((await livro.tem('ana', 'produto_novo')) && loja.confirmada(nova), 'o catálogo foi corrigido, e a compra que esperava não foi entregue');
    livro.aceitaTeste = (conta) => conta === 'revisor'; const teste = loja.comprar({ produto: 'gemas_100', conta: 'ana', teste: true }); ver((await livro.processar(teste)).estado === 'recusada' && (await livro.saldo('ana', 'gemas')) === 0, 'compra de teste entregou de verdade a quem não podia');
  }
  { // assinatura: cancelar não corta, renovar sem aviso não corta, trocar de plano não soma
    const { loja, livro } = montar(), mes = loja.comprar({ produto: 'vip', conta: 'ana', ate: 30 * DIA }); await livro.processar(mes);
    loja.passar(29 * DIA); ver(await livro.tem('ana', 'vip'), 'assinatura paga deveria valer até o fim do período');
    loja.passar(2 * DIA); ver(!(await livro.tem('ana', 'vip')), 'assinatura vencida continuou valendo');
    loja.renovar(mes, 60 * DIA); await livro.revisar(); ver(await livro.tem('ana', 'vip'), 'a renovação que o aviso não trouxe não foi achada');
    const ano = loja.comprar({ produto: 'vip_ano', conta: null, ate: 400 * DIA, substitui: mes }); await livro.processar(ano); await livro.processar(mes);
    ver((await livro.tem('ana', 'vip_ano')) && !(await livro.tem('ana', 'vip')), 'trocou de plano e ficou com os dois, ou perdeu o dono');
    loja.devolver(ano); await livro.processar(ano); ver(!(await livro.tem('ana', 'vip_ano')), 'assinatura devolvida continuou valendo');
    const velha = loja.comprar({ produto: 'vip', conta: 'bia', ate: 90 * DIA }), nova = loja.comprar({ produto: 'vip_ano', conta: 'bia', ate: 400 * DIA, substitui: velha, pendente: true }); await livro.processar(velha); await livro.processar(nova);
    ver((await livro.tem('bia', 'vip')) && !(await livro.tem('bia', 'vip_ano')), 'a troca de plano que ainda não foi paga cortou a assinatura velha');
    loja.cancelar(nova); await livro.processar(nova); await livro.processar(velha); ver(await livro.tem('bia', 'vip'), 'a troca de plano que venceu sem pagar cortou a assinatura velha');
  }

  // Caos: a loja perde respostas, repete, embaralha e some com avisos, e o servidor cai. No fim, o livro bate com a loja, conta por conta.
  let compras = 0;
  for (let semente = 1; semente <= rodadas; semente++) {
    const { loja, queda, livro } = montar({ semente, perde: 0.3, repete: 0.3, some: 0.2 }), rng = sorteio(semente * 7919), um = (l) => l[Math.floor(rng() * l.length)];
    const gente = ['ana', 'bia', 'caio'], gasto = Object.fromEntries(gente.map((g) => [g, 0])), todas = [];
    const abrir = (g) => Promise.all(loja.minhas(g).map((token) => livro.processar(token, g).catch(() => {}))); // o jogo manda tudo de uma vez
    for (let passo = 0; passo < 80; passo++) {
      const g = um(gente), d = rng();
      if (d < 0.25) todas.push(loja.comprar({ produto: um(['gemas_100', 'gemas_100', 'sem_anuncio']), pessoa: g, conta: rng() < 0.7 ? g : null, quantidade: 1 + Math.floor(rng() * 3), pendente: rng() < 0.3 }));
      else if (d < 0.35 && todas.length) um([(t) => loja.pagar(t), (t) => loja.cancelar(t)])(um(todas));
      else if (d < 0.45 && todas.length) um([(t) => loja.devolver(t), (t) => loja.devolver(t, 1), (t) => loja.desfazerDevolucao(t)])(um(todas));
      else if (d < 0.6) await abrir(g);
      else if (d < 0.75) await loja.entregarAvisos((a) => livro.aviso(a));
      else if (d < 0.85) { const n = 10 + Math.floor(rng() * 90); if (await livro.gastar(g, 'gemas', n, `${semente}-${passo}`)) gasto[g] += n; }
      else if (d < 0.9) { queda.em = 1 + Math.floor(rng() * 3); await abrir(g); queda.em = 0; }
      else { loja.passar(rng() * 20 * HORA); await livro.revisar(); }
    }
    loja.calma(); for (let i = 0; i < 2; i++) { for (const g of gente) await abrir(g); await loja.entregarAvisos((a) => livro.aviso(a)); await livro.revisar(); }
    for (const g of gente) {
      const dele = todas.filter((t) => loja.ver(t).pessoa === g), valem = (p) => dele.filter((t) => loja.ver(t).produto === p).reduce((s, t) => s + loja.valendo(t), 0), gemas = await livro.saldo(g, 'gemas');
      ver(gemas === valem('gemas_100') * 100 - gasto[g], `caos, semente ${semente}: ${g} tem ${gemas} gemas, e a loja diz ${valem('gemas_100') * 100 - gasto[g]}`);
      ver((await livro.tem(g, 'sem_anuncio')) === valem('sem_anuncio') > 0, `caos, semente ${semente}: o item permanente de ${g} não bate com a loja`);
    }
    compras += todas.length;
  }
  return { compras, erros: [...new Set(erros)].slice(0, 10) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--teste')) {
    const { compras, erros } = await provar(() => new BancoNaMemoria()), unico = new BancoNaMemoria();
    if (!(await provar(() => unico, 0).catch(() => ({ erros: [] }))).erros[0]?.startsWith('criar()')) erros.push('banco que não volta vazio precisa de um aviso claro');
    if (erros.length) { console.error(erros.map((e) => `FALHOU ${e}`).join('\n')); process.exit(1); }
    console.log(`OK: entrega única, reembolso, resposta perdida, prazo e assinatura; ${compras} compras em 60 rodadas de caos batem com a loja`);
  } else console.log('Módulo do servidor: import { LivroDeCompras } from "./compras.mjs". Com --teste, enfrenta a loja de mentira de loja-falsa.mjs.');
}
