#!/usr/bin/env node
// Loja de mentira: perde resposta, repete e some com aviso, deixa compra pendente, devolve dinheiro e desiste de compra não confirmada.
// Ponha no lugar da loja de verdade nos testes do seu servidor.   Uso: node loja-falsa.mjs --teste
import { pathToFileURL } from 'node:url';

const DIA = 864e5;
export const sorteio = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// trecho: loja-falsa
export class LojaFalsa {
  constructor({ semente = 1, prazo = 3 * DIA, perde = 0, repete = 0, some = 0 } = {}) {
    Object.assign(this, { prazo, perde, repete, some, agora: 0, rng: sorteio(semente), compras: new Map(), fila: [], marcadas: [] });
  }
  // --- o que a pessoa, o banco e o suporte fazem
  comprar({ produto, conta = null, pessoa = conta, quantidade = 1, pendente = false, teste = false, ate = null, substitui = null }) {
    const token = `tk${this.compras.size + 1}`;
    this.compras.set(token, { token, produto, conta, pessoa, quantidade, devolvidas: 0, situacao: pendente ? 'pendente' : 'paga', pagaEm: pendente ? null : this.agora, confirmada: false, consumida: false, teste, ate, substitui });
    this.avisar(token); return token;
  }
  pagar(token) { this.mudar(token, 'pendente', { situacao: 'paga', pagaEm: this.agora }); }
  cancelar(token) { this.mudar(token, 'pendente', { situacao: 'desfeita', devolvidas: this.ver(token).quantidade }); }
  devolver(token, quantas = Infinity) { const c = this.ver(token), devolvidas = Math.min(c.quantidade, c.devolvidas + quantas); this.mudar(token, 'paga', { devolvidas, situacao: devolvidas === c.quantidade ? 'desfeita' : 'paga', foiPaga: true }); }
  desfazerDevolucao(token) { if (this.ver(token).foiPaga) this.mudar(token, 'desfeita', { situacao: 'paga', devolvidas: 0 }); }
  renovar(token, ate) { this.mudar(token, 'paga', { ate }); }
  /** O tempo passa, e a compra paga que ninguém confirmou volta para o cliente. */
  passar(ms) { this.agora += ms; for (const c of this.compras.values()) if (this.prazo && c.situacao === 'paga' && !c.confirmada && this.agora - c.pagaEm > this.prazo) this.devolver(c.token); }
  // --- o que o seu servidor chama
  async consultar(token) {
    this.rede('consultar', 'antes');
    const c = this.compras.get(token); if (!c) throw new Error('compra não existe');
    return { situacao: c.situacao, itens: [{ produto: c.produto, quantidade: c.quantidade - c.devolvidas }], conta: c.conta, confirmarAte: this.prazo && c.pagaEm !== null ? c.pagaEm + this.prazo : null, ate: c.ate, substitui: c.substitui, teste: c.teste, reconhecida: c.confirmada, consumida: c.consumida };
  }
  async confirmar(token, { consumir }) {
    this.rede('confirmar', 'antes');
    const c = this.ver(token); if (c.situacao !== 'paga') throw new Error('só dá para confirmar compra paga');
    c.confirmada = true; c.consumida ||= consumir;
    this.rede('confirmar', 'depois');               // a loja gravou, e a resposta se perdeu no caminho
  }
  /** O que mudou nas compras já conhecidas. Na Google é a lista de compras anuladas; na Apple, o histórico de avisos; na Steam, o relatório. */
  async *mudancas() { this.rede('mudancas', 'antes'); for (const c of this.compras.values()) if (c.mudou) yield c.token; }
  /** Entrega os avisos fora de ordem. O que o servidor recusar volta para a fila; alguns repetem, e alguns somem. */
  async entregarAvisos(receber) {
    const fila = this.fila.sort(() => this.rng() - 0.5); this.fila = [];
    for (const a of fila) {
      if (this.rng() < this.some) continue;
      try { await receber(a); if (this.rng() < this.repete) await receber(a); } catch { this.fila.push(a); }
    }
  }
  // --- o que o aparelho da pessoa vê, e o que o teste confere
  minhas(pessoa) { return [...this.compras.values()].filter((c) => c.pessoa === pessoa && c.situacao !== 'desfeita' && !c.consumida).map((c) => c.token); }
  podeComprar(produto, pessoa) { return !this.minhas(pessoa).some((t) => this.ver(t).produto === produto); }
  ver(token) { return this.compras.get(token); }
  situacao(token) { return this.ver(token).situacao; }
  confirmada(token) { return this.ver(token).confirmada; }
  valendo(token) { const c = this.ver(token); return c.situacao === 'paga' ? c.quantidade - c.devolvidas : 0; }
  /** falhar('confirmar', 'depois') derruba a próxima chamada; calma() conserta a rede. */
  falhar(chamada, quando = 'antes') { this.marcadas.push(`${chamada} ${quando}`); }
  calma() { Object.assign(this, { perde: 0, repete: 0, some: 0, marcadas: [] }); }
  rede(chamada, quando) {
    const i = this.marcadas.indexOf(`${chamada} ${quando}`); if (i >= 0) this.marcadas.splice(i, 1);
    if (i >= 0 || this.rng() < this.perde) throw new Error(`sem resposta da loja (${chamada}, ${quando})`);
  }
  avisar(token) { this.fila.push({ id: `av${++this.avisos || (this.avisos = 1)}`, token }); }
  mudar(token, de, novo) { const c = this.ver(token); if (c.situacao !== de) return; Object.assign(c, novo, { mudou: true }); this.avisar(token); }
}
// fim: loja-falsa

async function teste() {
  const erros = [], ver = (ok, msg) => { if (!ok) erros.push(msg); };
  const loja = new LojaFalsa(), tk = loja.comprar({ produto: 'gemas', conta: 'ana' });
  loja.passar(2.9 * DIA); ver(loja.situacao(tk) === 'paga', 'devolveu antes do prazo'); loja.passar(0.2 * DIA); ver(loja.situacao(tk) === 'desfeita', 'compra sem confirmação deveria voltar em 3 dias');
  const p = loja.comprar({ produto: 'gemas', conta: 'ana', pendente: true }); loja.passar(10 * DIA); loja.pagar(p); loja.passar(DIA); ver(loja.situacao(p) === 'paga', 'o prazo da compra pendente conta a partir do pagamento');
  loja.falhar('confirmar', 'depois'); let caiu = false; try { await loja.confirmar(p, { consumir: false }); } catch { caiu = true; }
  ver(caiu && loja.confirmada(p), 'resposta perdida depois de gravar: a loja sabe, e quem chamou não');
  ver(!loja.podeComprar('gemas', 'ana'), 'confirmar sem consumir deveria travar a próxima compra'); await loja.confirmar(p, { consumir: true }); ver(loja.podeComprar('gemas', 'ana'), 'consumir deveria liberar a próxima compra');
  loja.repete = 1; const vistos = []; let recusar = true; await loja.entregarAvisos(async (a) => { if (recusar) { recusar = false; throw new Error('500'); } vistos.push(a.id); }); await loja.entregarAvisos(async (a) => { vistos.push(a.id); });
  ver(new Set(vistos).size === 4 && vistos.length === 8, `aviso recusado deveria voltar, e cada um chegar duas vezes: ${vistos}`);
  loja.devolver(p); loja.desfazerDevolucao(p); ver(loja.situacao(p) === 'paga', 'devolução desfeita deveria voltar a valer');
  if (erros.length) { console.error(erros.map((e) => `FALHOU ${e}`).join('\n')); process.exit(1); }
  console.log('OK: a loja de mentira perde, repete, devolve no prazo e desfaz');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--teste')) await teste();
  else console.log('Módulo de teste: import { LojaFalsa } from "./loja-falsa.mjs". Veja compras.mjs --teste.');
}
