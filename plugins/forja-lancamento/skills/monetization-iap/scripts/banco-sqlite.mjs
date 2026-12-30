#!/usr/bin/env node
// O banco do LivroDeCompras em um arquivo SQLite, sem instalar nada. Precisa do Node 22.13 ou mais novo (node:sqlite).
// Uso: import { BancoSqlite } from './banco-sqlite.mjs'; new BancoSqlite('compras.db')      node banco-sqlite.mjs --teste
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { DatabaseSync } = await import('node:sqlite').catch(() => ({}));

// trecho: tabelas
const TABELAS = `
CREATE TABLE IF NOT EXISTS compras (
  token         TEXT PRIMARY KEY,           -- "google:..." ou "apple:...": é a chave única que impede a entrega dupla
  conta         TEXT,
  estado        TEXT NOT NULL,
  vez           INTEGER NOT NULL,           -- ordem da consulta à loja; resposta com vez menor é velha
  itens         TEXT NOT NULL,              -- JSON: { produto: { tipo, entregue, da } }
  consumir      INTEGER NOT NULL,
  confirmada    INTEGER NOT NULL,
  confirmarAte  INTEGER,                    -- ms; na Google, 3 dias depois do pagamento
  ate           INTEGER NOT NULL,           -- ms; fim do período pago da assinatura
  substituida   INTEGER NOT NULL,
  teste         INTEGER NOT NULL,           -- compra de teste: fora da receita
  desde         INTEGER NOT NULL            -- ms; depois de 60 dias em aberto, a revisão desiste
);
CREATE INDEX IF NOT EXISTS compras_conta ON compras (conta);
CREATE INDEX IF NOT EXISTS compras_estado ON compras (estado, ate);
CREATE TABLE IF NOT EXISTS linhas (         -- só se acrescenta: a soma é o saldo, e o histórico explica qualquer reclamação
  id      INTEGER PRIMARY KEY,
  conta   TEXT NOT NULL,
  moeda   TEXT NOT NULL,
  quanto  INTEGER NOT NULL,                 -- negativo no gasto e no reembolso
  token   TEXT REFERENCES compras (token) DEFERRABLE INITIALLY DEFERRED,
  pedido  TEXT UNIQUE,                      -- gasto:conta:id do toque no botão, ou premio:id que veio de fora
  em      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS linhas_conta ON linhas (conta, moeda);
CREATE TABLE IF NOT EXISTS avisos (id TEXT PRIMARY KEY, em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS anuladas (token TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS contador (n INTEGER NOT NULL);
INSERT INTO contador SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM contador);`;
// fim: tabelas

const COLUNAS = ['token', 'conta', 'estado', 'vez', 'itens', 'consumir', 'confirmada', 'confirmarAte', 'ate', 'substituida', 'teste', 'desde'], BOOL = ['consumir', 'confirmada', 'substituida', 'teste'];
const abrir = (l) => l && { ...l, itens: JSON.parse(l.itens), ...Object.fromEntries(BOOL.map((b) => [b, Boolean(l[b])])) };
const fechar = (c) => COLUNAS.map((k) => (k === 'itens' ? JSON.stringify(c.itens) : BOOL.includes(k) ? Number(Boolean(c[k])) : c[k] ?? null));

export class BancoSqlite {
  constructor(arquivo) {
    const db = this.db = new DatabaseSync(arquivo), usar = (sql) => db.prepare(sql);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;'); // FULL: gravado é gravado, mesmo se faltar luz
    db.exec(TABELAS);
    this.fila = Promise.resolve();
    this.vez = usar('UPDATE contador SET n = n + 1 RETURNING n');
    const q = {
      ler: usar('SELECT * FROM compras WHERE token = ?'), gravar: usar(`INSERT OR REPLACE INTO compras (${COLUNAS}) VALUES (${COLUNAS.map(() => '?')})`),
      lancar: usar('INSERT INTO linhas (conta, moeda, quanto, token, pedido, em) VALUES (?, ?, ?, ?, ?, ?)'), saldo: usar('SELECT COALESCE(SUM(quanto), 0) AS s FROM linhas WHERE conta = ? AND moeda = ?'),
      abertas: usar(`SELECT token FROM compras WHERE (estado IN ('pendente', 'entregue', 'sem_dono', 'desconhecida') AND desde > ?1 - ${60 * 864e5}) OR (ate > 0 AND ate < ?1 AND ate > ?1 - ${60 * 864e5})`),
      semConfirmar: usar("SELECT token FROM compras WHERE estado IN ('entregue', 'sem_dono', 'desconhecida') AND confirmarAte < ?"), daConta: usar('SELECT * FROM compras WHERE conta = ?'),
      pedido: usar('SELECT conta, moeda, quanto FROM linhas WHERE pedido = ?'), aviso: usar('SELECT 1 FROM avisos WHERE id = ?'), marcar: usar('INSERT OR IGNORE INTO avisos (id, em) VALUES (?, ?)'),
      anulada: usar('SELECT 1 FROM anuladas WHERE token = ?'), anular: usar('INSERT OR IGNORE INTO anuladas (token) VALUES (?)'),
    };
    this.t = {
      ler: (token) => abrir(q.ler.get(token) ?? null), gravar: (c) => { q.gravar.run(...fechar(c)); }, lancar: (l) => { q.lancar.run(l.conta, l.moeda, l.quanto, l.token ?? null, l.pedido ?? null, l.em); },
      abertas: (agora) => q.abertas.all(agora).map((l) => l.token), semConfirmar: (ate) => q.semConfirmar.all(ate).map((l) => l.token), daConta: (conta) => q.daConta.all(conta).map(abrir),
      saldo: (conta, moeda) => q.saldo.get(conta, moeda).s, pedido: (id) => q.pedido.get(id) ?? null, avisoVisto: (id) => Boolean(q.aviso.get(id)), marcarAviso: (id, em) => { q.marcar.run(id, em); },
    };
    this.anuladas = { has: (token) => Boolean(q.anulada.get(token)), add: (token) => { q.anular.run(token); } }; // para lojaGoogle e avisoDaGoogle
  }
  proximo() { return this.transacao(() => this.vez.get().n); } // pela fila: dentro da transação de outro, um ROLLBACK repetiria o número
  /** Uma por vez: a conexão é uma só. fn não deve esperar a rede aqui dentro. */
  transacao(fn) {
    const r = this.fila.then(async () => {
      this.db.exec('BEGIN IMMEDIATE');
      try { const saida = await fn(this.t); this.db.exec('COMMIT'); return saida; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    });
    this.fila = r.catch(() => {});
    return r;
  }
  fechar() { this.db.close(); }
}

async function teste() {
  if (!DatabaseSync) { console.log('PULOU: node:sqlite só existe no Node 22.13 ou mais novo'); return; }
  const { provar, LivroDeCompras } = await import('./compras.mjs'), { LojaFalsa } = await import('./loja-falsa.mjs');
  const { compras, erros } = await provar(() => new BancoSqlite(':memory:'), 25);
  // O processo morre depois de entregar e antes de confirmar. Outro processo abre o mesmo arquivo e termina.
  const pasta = mkdtempSync(join(tmpdir(), 'forja-compras-')), arquivo = join(pasta, 'compras.db'), loja = new LojaFalsa(), catalogo = { gemas_100: { tipo: 'consumivel', da: { gemas: 100 } } }, agora = () => loja.agora;
  const token = loja.comprar({ produto: 'gemas_100', conta: 'ana' }), antes = new BancoSqlite(arquivo); loja.falhar('confirmar');
  await new LivroDeCompras({ loja, banco: antes, catalogo, agora }).processar(token); const vez = await antes.proximo(); antes.anuladas.add('x'); antes.fechar();
  const depois = new BancoSqlite(arquivo), livro = new LivroDeCompras({ loja, banco: depois, catalogo, agora }); await livro.revisar();
  if (!loja.confirmada(token) || (await livro.saldo('ana', 'gemas')) !== 100) erros.push('reabriu o arquivo, e a compra entregue não foi confirmada uma vez só');
  if (!((await depois.proximo()) > vez) || !depois.anuladas.has('x')) erros.push('a ordem das consultas ou a lista de anuladas voltou ao zero');
  // O que o banco garante sozinho, mesmo com um erro no código de cima.
  const lanca = (p) => p.then(() => false, () => true), linha = { conta: 'bia', moeda: 'gemas', quanto: 5, pedido: 'p1', em: 0 };
  await lanca(depois.transacao((t) => { t.lancar({ ...linha, pedido: 'p0' }); throw new Error('caiu'); })); if (await livro.saldo('bia', 'gemas')) erros.push('um erro no meio da transação deixou metade gravada');
  await depois.transacao((t) => t.lancar(linha)); if (!(await lanca(depois.transacao((t) => t.lancar(linha))))) erros.push('o mesmo pedido entrou duas vezes na tabela');
  const largada = loja.comprar({ produto: 'gemas_100', conta: 'ana', pendente: true }); await livro.processar(largada); loja.passar(61 * 864e5);
  if ((await depois.transacao((t) => t.abertas(loja.agora))).length) erros.push('a revisão nunca desiste da compra abandonada');
  depois.fechar(); rmSync(pasta, { recursive: true, force: true });
  if (erros.length) { console.error(erros.map((e) => `FALHOU ${e}`).join('\n')); process.exit(1); }
  console.log(`OK: as mesmas provas de compras.mjs em SQLite (${compras} compras no caos), e o arquivo reaberto termina o que faltou`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--teste')) await teste();
  else console.log("Módulo do servidor: import { BancoSqlite } from './banco-sqlite.mjs'. Com --teste, roda as provas de compras.mjs em SQLite.");
}
