#!/usr/bin/env node
// Recorde, opções e fases abertas no localStorage do navegador. Copie o trecho "guarda" para o jogo.   Uso: node guarda.mjs --teste

// trecho: guarda
/**
 * O jogo lê e muda sempre "dados", que tem todos os campos e existe até com o armazenamento bloqueado.
 * campos: { recorde: [0, (v) => v >= 0], musica: [true] }. O valor de quem começa e, se quiser, a condição que o valor salvo precisa cumprir.
 * degraus: { 2: (d) => { ... } } leva um save da versão 1 para a 2. Acrescente degraus, e nunca edite um publicado.
 * caixa é função: com o armazenamento bloqueado, só escrever "localStorage" já lança erro.
 */
export class Guarda {
  constructor(chave, versao, campos, degraus = {}, caixa = () => localStorage) {
    Object.assign(this, { chave, versao, campos, degraus, caixa });
    this.dados = this.conferir({});
    this.ler();
  }
  /** Põe em "estado" o que achou: novo, pronto, corrompido, bloqueado ou versao-nova. */
  ler() {
    const lidos = [this.abrir(this.chave), this.abrir(`${this.chave}.bak`)];
    const achado = ['versao-nova', 'pronto', 'bloqueado', 'corrompido', 'novo'].map((e) => lidos.find((l) => l.estado === e)).find(Boolean);
    this.visto = lidos[0].texto;
    this.estado = achado.estado;
    if (achado.dados || achado.estado === 'novo') this.dados = this.conferir(achado.dados ?? {});   // novo: outra aba apagou o save, e esta não pode trazê-lo de volta
  }
  /** Muda os dados e grava. Devolve gravado, cheio, bloqueado ou versao-nova. Nos três últimos, a mudança só vale até fechar a página: avise. */
  mudar(fn) {
    if (this.abrir(this.chave).texto !== this.visto) this.ler();      // outra aba gravou: sem isto, esta apagaria o recorde de lá
    const antes = structuredClone(this.dados);
    fn(this.dados);
    this.dados = this.conferir(this.dados, antes);                    // um NaN que escapou do jogo não apaga o recorde
    if (this.estado === 'versao-nova' || this.estado === 'bloqueado') return this.estado;
    const por = (chave, texto) => { try { this.caixa().setItem(chave, texto); return true; } catch { return false; } };
    const novo = JSON.stringify({ versao: this.versao, dados: this.dados }), velho = this.abrir(this.chave), copia = `${this.chave}.bak`;
    if (velho.estado === 'pronto' && velho.texto !== novo) por(copia, velho.texto);   // a cópia nunca recebe um save estragado
    if (!por(this.chave, novo)) {                                     // sem espaço, setItem deixa o save anterior inteiro
      this.caixa().removeItem(copia);                                 // a cópia cede o lugar dela
      if (!por(this.chave, novo)) return 'cheio';
    }
    this.visto = novo; this.estado = 'pronto';
    return 'gravado';
  }
  /** Apaga o save e a cópia, e volta aos valores de quem começa. Só com removeItem na chave, a cópia traz o save de volta. Devolve apagado, bloqueado ou versao-nova, que não é apagado. */
  apagar() {
    this.ler();
    if (this.estado !== 'versao-nova') this.dados = this.conferir({});
    if (['versao-nova', 'bloqueado'].includes(this.estado)) return this.estado;
    for (const chave of [`${this.chave}.bak`, this.chave]) this.caixa().removeItem(chave);   // a cópia primeiro: se a página fecha no meio, sobra o save de agora
    this.ler();
    return 'apagado';
  }
  abrir(chave) {
    let texto;
    try { texto = this.caixa().getItem(chave); } catch { return { estado: 'bloqueado' }; }
    if (texto === null) return { estado: 'novo', texto };
    try {
      let { versao, dados } = JSON.parse(texto);
      if (versao > this.versao) return { estado: 'versao-nova', texto };
      if (!(versao >= 1) || !dados || typeof dados !== 'object') return { estado: 'corrompido', texto };
      while (versao < this.versao) dados = this.degraus[++versao]?.(dados) ?? dados;
      return { estado: 'pronto', texto, dados };
    } catch { return { estado: 'corrompido', texto }; }
  }
  /** Fica só com os campos conhecidos, do tipo certo e que cumprem a condição. No lugar do que não serve, entra o valor da reserva. */
  conferir(dados, reserva) {
    const tipo = (v) => typeof v === 'number' && !Number.isFinite(v) ? 'quebrado' : v === null ? 'nada' : Array.isArray(v) ? 'lista' : typeof v;
    return Object.fromEntries(Object.entries(this.campos).map(([k, [padrao, serve = () => true]]) =>
      [k, tipo(dados[k]) === tipo(padrao) && serve(dados[k]) ? dados[k] : structuredClone(reserva ? reserva[k] : padrao)]));
  }
}
// fim: guarda

// trecho: uso
export const CAMPOS = { recorde: [0, (v) => v >= 0], musica: [true], idioma: ['pt', (v) => ['pt', 'en'].includes(v)] };
export const MOTIVOS = {
  cheio: 'O navegador está sem espaço. O recorde vale até fechar a página.',
  bloqueado: 'Este site não deixa guardar nada. O recorde vale até fechar a página.',
  'versao-nova': 'O jogo foi atualizado. Recarregue a página para guardar o recorde.',
};
/** No fim da partida. guarda: new Guarda('nome-do-jogo', 1, CAMPOS), criada uma vez, na abertura. */
export function guardarRecorde(guarda, pontos, avisar) {
  const motivo = MOTIVOS[guarda.mudar((d) => { d.recorde = Math.max(d.recorde, pontos); })];
  if (motivo) avisar(motivo);
  return guarda.dados.recorde;
}
// fim: uso

/** Um localStorage de mentira. "limite" é em caracteres, somando chave e valor, como no navegador. */
function caixaFalsa(limite = Infinity, itens = {}) {
  const usado = () => Object.entries(itens).reduce((n, [k, v]) => n + k.length + v.length, 0);
  return { itens, getItem: (k) => itens[k] ?? null, removeItem(k) { delete itens[k]; },
    setItem(k, v) { if (usado() - (k in itens ? k.length + itens[k].length : 0) + k.length + v.length > limite) throw new DOMException('cheio', 'QuotaExceededError'); itens[k] = v; } };
}

async function testar() {
  const { default: certo } = await import('node:assert/strict');
  const abrir = (caixa, versao = 1, campos = CAMPOS, degraus) => new Guarda('jogo', versao, campos, degraus, () => caixa);
  const texto = (versao, dados) => JSON.stringify({ versao, dados }), avisos = [], avisar = (t) => avisos.push(t);

  const caixa = caixaFalsa(), g = abrir(caixa);
  certo.deepEqual([g.estado, g.dados], ['novo', { recorde: 0, musica: true, idioma: 'pt' }], 'quem abre pela primeira vez não recebeu os valores de quem começa');
  certo.deepEqual(caixa.itens, {}, 'só abrir o jogo já gravou');
  certo.equal(guardarRecorde(g, 120, avisar), 120); certo.equal(guardarRecorde(g, 80, avisar), 120, 'uma partida pior baixou o recorde');
  g.mudar((d) => { d.musica = false; });
  certo.deepEqual(abrir(caixa).dados, { recorde: 120, musica: false, idioma: 'pt' }, 'o recorde não voltou depois de fechar e abrir');
  certo.deepEqual(avisos, [], 'avisou sem motivo');
  g.mudar((d) => { d.recorde = 0 / 0; }); certo.equal(abrir(caixa).dados.recorde, 120, 'um NaN do jogo apagou o recorde');

  // Save estragado: volta à cópia, e a cópia boa não é trocada pelo estragado.
  guardarRecorde(g, 300, avisar); caixa.itens.jogo = caixa.itens.jogo.slice(0, 20);
  const r = abrir(caixa); certo.deepEqual([r.estado, r.dados.recorde], ['pronto', 120], 'com o save cortado, não voltou à cópia');
  r.mudar((d) => { d.idioma = 'en'; }); certo.ok(caixa.itens['jogo.bak'].includes('"recorde":120'), 'o save estragado foi para o lugar da cópia');
  for (const ruim of ['', '7', 'null', '{"versao":1}', '{"versao":1,"dados":null}', '{"dados":{"recorde":5}}']) certo.equal(abrir(caixaFalsa(Infinity, { jogo: ruim })).estado, 'corrompido', `"${ruim}" deveria ser um save estragado`);
  // Campo mexido à mão: só ele volta ao começo.
  const mexido = abrir(caixaFalsa(Infinity, { jogo: '{"versao":1,"dados":{"recorde":"999","musica":false,"idioma":"xx","vidas":9}}' }));
  certo.deepEqual(mexido.dados, { recorde: 0, musica: false, idioma: 'pt' }, 'um campo do tipo errado, fora da condição ou desconhecido chegou ao jogo');
  certo.deepEqual(abrir(caixaFalsa(Infinity, { jogo: texto(1, { fases: null }) }), 1, { fases: [[]] }).dados, { fases: [] }, 'null no lugar de uma lista chegou ao jogo');

  // Versões.
  const degraus = { 2: (d) => { d.moedas = d.ouro; delete d.ouro; }, 3: (d) => ({ ...d, fases: d.passou ? ['1'] : [] }) }, campos = { moedas: [0], fases: [[]] };
  certo.deepEqual(abrir(caixaFalsa(Infinity, { jogo: texto(1, { ouro: 7, passou: true }) }), 3, campos, degraus).dados, { moedas: 7, fases: ['1'] }, 'o save da versão 1 não subiu os dois degraus');
  certo.deepEqual(abrir(caixaFalsa(Infinity, { jogo: texto(2, { moedas: 5 }) }), 3, campos, degraus).dados, { moedas: 5, fases: [] }, 'o save da versão 2 repetiu o degrau 2');
  for (const onde of ['jogo', 'jogo.bak']) {
    const novo = caixaFalsa(Infinity, { [onde]: texto(2, { recorde: 900 }) }), antes = { ...novo.itens }, velho = abrir(novo);
    guardarRecorde(velho, 5, avisar); guardarRecorde(velho, 6, avisar);
    certo.deepEqual(novo.itens, antes, 'o jogo antigo gravou por cima de um save de versão mais nova');
    certo.deepEqual(avisos.splice(0), [MOTIVOS['versao-nova'], MOTIVOS['versao-nova']], 'recusou calado o save de versão mais nova');
  }

  // Duas abas: a segunda bateu o recorde, a primeira só mudou a música.
  const dividida = caixaFalsa(), a = abrir(dividida), b = abrir(dividida);
  guardarRecorde(b, 900, avisar); a.mudar((d) => { d.musica = false; });
  certo.deepEqual(abrir(dividida).dados, { recorde: 900, musica: false, idioma: 'pt' }, 'uma aba apagou o recorde da outra');

  // Apagar: nem a cópia, nem a outra aba, nem a página fechada no meio trazem o save antigo de volta.
  certo.equal(a.apagar(), 'apagado'); certo.deepEqual([dividida.itens, a.dados.recorde, a.estado, abrir(dividida).estado], [{}, 0, 'novo', 'novo'], 'o save apagado voltou pela cópia');
  b.mudar((d) => { d.idioma = 'en'; }); certo.equal(abrir(dividida).dados.recorde, 0, 'a outra aba trouxe de volta o save apagado');
  const meio = caixaFalsa(), m = abrir(meio), tirar = meio.removeItem; for (const n of [10, 20]) guardarRecorde(m, n, avisar);
  meio.removeItem = (k) => { tirar(k); throw new Error('a página fechou'); }; certo.throws(() => m.apagar()); certo.equal(abrir(meio).dados.recorde, 20, 'a página fechou no meio de apagar, e abriu o save antigo');
  const doFuturo = caixaFalsa(Infinity, { jogo: texto(2, { recorde: 900 }) }); certo.deepEqual([abrir(doFuturo).apagar(), 'jogo' in doFuturo.itens], ['versao-nova', true], 'apagou um save de versão mais nova');
  const aberta = caixaFalsa(), esquecida = abrir(aberta); aberta.itens.jogo = texto(2, { recorde: 900 }); certo.deepEqual([esquecida.apagar(), 'jogo' in aberta.itens], ['versao-nova', true], 'a aba esquecida apagou o save que o jogo atualizado gravou depois');

  // Sem dizer a caixa, ela é o localStorage da página.
  Object.defineProperty(globalThis, 'localStorage', { value: caixaFalsa(), configurable: true });
  new Guarda('jogo', 1, CAMPOS).mudar((d) => { d.recorde = 33; }); certo.equal(new Guarda('jogo', 1, CAMPOS).dados.recorde, 33, 'sem outra caixa, não usou o localStorage');

  // Bloqueado: em iframe com sandbox, escrever "localStorage" lança erro; em alguns WebView, ele é null.
  for (const semCaixa of [() => { throw new DOMException('negado', 'SecurityError'); }, () => null]) {
    const preso = new Guarda('jogo', 1, CAMPOS, {}, semCaixa);
    certo.deepEqual([preso.estado, guardarRecorde(preso, 50, avisar), guardarRecorde(preso, 20, avisar)], ['bloqueado', 50, 50], 'com o armazenamento bloqueado, o recorde não valeu durante a visita');
    certo.deepEqual(avisos.splice(0), [MOTIVOS.bloqueado, MOTIVOS.bloqueado], 'não avisou que o armazenamento está bloqueado');
    certo.deepEqual([preso.apagar(), preso.dados.recorde], ['bloqueado', 0], 'com o armazenamento bloqueado, apagar não voltou ao começo');
  }

  // Sem espaço: primeiro a cópia cede o lugar; se nem assim couber, o save anterior fica inteiro e o recorde vale na memória.
  const lista = { recorde: [0], fases: [[]] }, justa = caixaFalsa(150), j = abrir(justa, 1, lista);
  for (const n of [1, 2]) j.mudar((d) => { d.recorde = n; });
  certo.ok('jogo.bak' in justa.itens); certo.equal(j.mudar((d) => { d.fases = Array(30).fill(1); }), 'gravado', 'a cópia não cedeu o lugar quando faltou espaço');
  certo.ok(!('jogo.bak' in justa.itens));
  const inteiro = justa.itens.jogo;
  certo.equal(j.mudar((d) => { d.recorde = 9; d.fases = Array(90).fill(1); }), 'cheio', 'não disse que faltou espaço');
  certo.equal(justa.itens.jogo, inteiro, 'a gravação que não coube estragou o save anterior');
  const cheia = abrir(caixaFalsa(60, { jogo: texto(1, { recorde: 7 }) }), 1, lista); for (const n of [90, 80]) cheia.mudar((d) => { d.recorde = 500; d.fases = Array(n).fill(1); });
  cheia.mudar((d) => { d.fases = Array(70).fill(2); }); certo.equal(cheia.dados.recorde, 500, 'sem espaço desde a abertura, a mudança seguinte perdeu o recorde da visita');
  j.mudar((d) => { d.fases = [1]; }); certo.equal(abrir(justa, 1, lista).dados.recorde, 9, 'o recorde que não coube se perdeu antes de fechar a página');
  console.log('ok: recorde, cópia, campo mexido, versões, duas abas, bloqueado e sem espaço');
}
if (globalThis.process?.argv[1]?.endsWith('guarda.mjs')) {
  if (process.argv.includes('--teste')) await testar().catch((e) => { console.error(`FALHOU: ${e.message.split("\n")[0]}`); process.exit(1); }); else console.log('node guarda.mjs --teste   (o jogo importa a classe Guarda deste arquivo)');
}
