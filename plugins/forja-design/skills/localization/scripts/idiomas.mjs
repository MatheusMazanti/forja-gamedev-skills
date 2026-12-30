#!/usr/bin/env node
// Textos do jogo em vários idiomas na web: plural, variável, gênero, número, data, reserva e troca sem recarregar. Só Intl, sem biblioteca.   Uso: node idiomas.mjs --teste

// trecho: escolher
const CASA = { es: 'ES', pt: 'BR', en: 'US' };                             // quem está fora destas regiões lê melhor a outra versão: es-419 no México, pt-PT em Angola, en-GB na Austrália
/** Que idioma usar na primeira vez. preferidos: navigator.languages. Devolve um dos disponiveis. */
export function escolher(preferidos, disponiveis, reserva) {
  const completo = (x) => { try { return new Intl.Locale(x.replace('_', '-')).maximize(); } catch { return null; } };   // zh-TW vira zh-Hant-TW; pt vira pt-Latn-BR
  for (const p of preferidos.map(completo)) {
    if (!p) continue;
    const mesma = disponiveis.filter((d) => { const c = completo(d); return c.language === p.language && c.script === p.script; });   // chinês tradicional não vira simplificado
    if (mesma.length) return mesma.find((d) => completo(d).region === p.region) ?? mesma.find((d) => completo(d).region !== CASA[p.language]) ?? mesma[0];
  }
  return reserva;
}
// fim: escolher

// trecho: idiomas
export class Idiomas {
  /** carregar(idioma) devolve o JSON do idioma, já lido. Reserva: o idioma de origem, que tem todas as chaves. */
  constructor({ carregar, reserva, avisar = console.warn }) { Object.assign(this, { carregar, reserva, avisar, textos: {}, ouvintes: new Set(), intl: new Map() }); }

  /** Se o arquivo do idioma não vier, avisa e fica no idioma de agora, ou na reserva. Guarde T.idioma nas opções, e não o que foi pedido. */
  async trocar(pedido) {
    this.pedido = pedido;
    const buscar = async (i) => { this.textos[i] ??= achatar(await this.carregar(i)); };
    await buscar(this.reserva);                                             // sem ela não há o que mostrar: este erro sobe
    let idioma = pedido;
    try { await buscar(pedido); } catch (e) { this.avisar(`${pedido}: ${e.message}`); idioma = this.idioma ?? this.reserva; }
    if (this.pedido !== pedido) return;                                     // clicaram em outro enquanto este carregava
    this.idioma = idioma;                                                   // só depois de carregar: a tela nunca mostra metade de cada
    this.direcao = ['Arab', 'Hebr'].includes(new Intl.Locale(idioma).maximize().script) ? 'rtl' : 'ltr';
    if (globalThis.document) Object.assign(document.documentElement, { lang: idioma, dir: this.direcao });   // vira a página, escolhe a fonte e a hifenização
    for (const fn of this.ouvintes) fn();
  }
  /** Tudo que escreve texto na tela se registra aqui e se refaz na troca. Devolve a função que cancela. */
  ouvir(fn) { this.ouvintes.add(fn); if (this.idioma) fn(); return () => this.ouvintes.delete(fn); }

  t(chave, v = {}) {
    const i = [this.idioma, this.reserva].find((x) => chave in (this.textos[x] ?? {}));
    if (!i) { this.avisar(`sem texto: ${chave}`); return `⟦${chave}⟧`; }     // aparece na tela: quem testa vê, e nada quebra
    if (i !== this.idioma) this.avisar(`${this.idioma} sem ${chave}`);
    let texto = this.textos[i][chave];
    if (texto.por) texto = texto[v[texto.por]] ?? texto.other;               // gênero, classe, qualquer escolha que mude a frase
    else if (typeof texto === 'object') texto = texto[`=${v.n}`] ?? texto[this.de('PluralRules', i).select(v.n)] ?? texto.other;
    return texto.replace(/\{(\w+)\}/g, (tudo, nome) => {
      if (!(nome in v)) { this.avisar(`${chave}: falta a variável ${nome}`); return tudo; }
      if (typeof v[nome] === 'number') return this.de('NumberFormat', i).format(v[nome]);
      return this.direcao === 'rtl' ? `\u2068${v[nome]}\u2069` : `${v[nome]}`;   // isola o nome em outra escrita, senão "Lia (2)" embaralha no meio do árabe
    });
  }
  numero(n, opcoes) { return this.de('NumberFormat', this.idioma, opcoes).format(n); }
  moeda(valor, codigo) { return this.numero(valor, { style: 'currency', currency: codigo }); }   // a moeda é da loja, e não do idioma
  data(quando, opcoes = { dateStyle: 'medium' }) { return this.de('DateTimeFormat', this.idioma, opcoes).format(quando); }
  ordenar(lista) { return [...lista].sort(this.de('Collator', this.idioma).compare); }
  /** Criar um Intl é caro, e usar é barato: guarda um por idioma e opção. */
  de(tipo, idioma, opcoes) {
    const k = tipo + idioma + JSON.stringify(opcoes);
    if (!this.intl.has(k)) this.intl.set(k, new Intl[tipo](idioma, opcoes));
    return this.intl.get(k);
  }
}

const FORMAS = /^(zero|one|two|few|many|other|por|=\d+)$/;
/** { loja: { moedas: { one, other } } } vira { 'loja.moedas': { one, other } }. */
function achatar(no, prefixo = '', saida = {}) {
  for (const [k, v] of Object.entries(no)) {
    if (typeof v === 'string' || Object.keys(v).some((x) => FORMAS.test(x))) saida[prefixo + k] = v;
    else achatar(v, `${prefixo}${k}.`, saida);
  }
  return saida;
}
// fim: idiomas

async function testar() {
  const { default: certo } = await import('node:assert/strict');
  const tem = ['pt-BR', 'en', 'zh-Hans', 'ar', 'es-419'], e = (...p) => escolher(p, tem, 'en');
  certo.deepEqual([e('pt-PT'), e('es-MX'), e('ar-EG'), e('de', 'pt'), e('ko')], ['pt-BR', 'es-419', 'ar', 'pt-BR', 'en'], 'o idioma inicial saiu errado');
  certo.equal(e('zh-TW'), 'en', 'chinês tradicional recebeu o texto simplificado');
  certo.equal(escolher(['zh-TW', 'zh-HK'], ['zh-Hans', 'zh-Hant'], 'en'), 'zh-Hant', 'não achou o chinês tradicional');
  const dois = (p) => escolher([p], ['en-US', 'es-ES', 'pt-BR', 'es-419', 'pt-PT', 'en-GB'], 'fr');
  certo.deepEqual(['es-MX', 'es-AR', 'es', 'pt-AO', 'pt', 'en-AU', 'en'].map(dois), ['es-419', 'es-419', 'es-ES', 'pt-PT', 'pt-BR', 'en-GB', 'en-US'], 'quem é do México recebeu o espanhol da Espanha, ou outra região vizinha errada');
  certo.deepEqual([e('_quebrado_', 'pt'), escolher(['en-GB'], ['en-US', 'en-GB'], 'pt')], ['pt-BR', 'en-GB'], 'código estranho derrubou a escolha, ou a região foi ignorada');

  const arquivos = {
    'pt-BR': { menu: { jogar: 'Jogar' }, loja: { moedas: { '=0': 'Nenhuma moeda', one: '{n} moeda', other: '{n} moedas' }, achou: '{quem} achou {item}', pronta: { por: 'genero', f: '{quem} está pronta', other: '{quem} está pronto' } } },
    ru: { menu: { jogar: 'Играть' }, loja: { moedas: { one: '{n} монета', few: '{n} монеты', many: '{n} монет', other: '{n} монеты' }, achou: '{item}: нашёл {quem}' } },
    ar: { loja: { moedas: { zero: 'لا عملات', one: 'عملة واحدة', two: 'عملتان', few: '{n} عملات', many: '{n} عملة', other: '{n} عملة' }, achou: '{quem} وجد {item}' } },
    ja: { loja: { moedas: { other: 'コイン{n}枚' } } },
  };
  const avisos = [], T = new Idiomas({ carregar: async (i) => { if (!arquivos[i]) throw new Error('404'); return arquivos[i]; }, reserva: 'pt-BR', avisar: (m) => avisos.push(m) });
  certo.equal(T.t('menu.jogar'), '⟦menu.jogar⟧', 'pedir texto antes de carregar derrubou o jogo');
  let botao = '', vezes = 0; const cancelar = T.ouvir(() => { botao = T.t('menu.jogar'); vezes++; });
  globalThis.document = { documentElement: {} };
  await T.trocar('klingon'); certo.ok(T.idioma === 'pt-BR' && botao === 'Jogar' && avisos.some((m) => m.includes('klingon: 404')), 'o idioma salvo que não existe mais deixou o jogo sem abrir');
  const moedas = (...ns) => ns.map((n) => T.t('loja.moedas', { n }));
  certo.deepEqual(moedas(0, 1, 2, 1234), ['Nenhuma moeda', '1 moeda', '2 moedas', '1.234 moedas'], 'plural ou milhar errado em português');
  certo.equal(moedas(1e6)[0], '1.000.000 moedas', 'um milhão pede a forma many, que não está no arquivo, e não caiu em other');
  certo.equal(new Intl.PluralRules('pt-BR').select(0), 'one', 'o zero em português mudou de forma: atualize o texto da skill');
  certo.deepEqual([T.t('loja.pronta', { quem: 'Lia', genero: 'f' }), T.t('loja.pronta', { quem: 'Robô', genero: 'n' })], ['Lia está pronta', 'Robô está pronto'], 'a concordância não seguiu a variável');
  certo.equal(T.moeda(1234.5, 'BRL').replace(/\s/g, ' '), 'R$ 1.234,50', 'moeda errada');
  certo.deepEqual(T.ordenar(['Zebra', 'Água', 'Abelha']), ['Abelha', 'Água', 'Zebra'], 'a lista foi ordenada por código, com o acento no fim');
  await T.trocar('ru');
  certo.equal(botao, 'Играть', 'o texto da tela não acompanhou a troca'); certo.equal(document.documentElement.lang, 'ru');
  certo.deepEqual(moedas(1, 3, 5, 21, 11), ['1 монета', '3 монеты', '5 монет', '21 монета', '11 монет'], 'plural errado em russo');
  certo.equal(T.t('loja.achou', { quem: 'Lia', item: 'chave' }), 'chave: нашёл Lia', 'a ordem das variáveis ficou presa');
  certo.equal(T.t('loja.pronta', { quem: 'Lia', genero: 'f' }), 'Lia está pronta', 'chave sem tradução não caiu na reserva'); certo.ok(avisos.some((m) => m.includes('ru sem loja.pronta')), 'a falta passou calada');
  await T.trocar('klingon'); certo.equal(T.idioma, 'ru', 'a rede caiu na troca e a tela mudou de idioma mesmo assim');
  await T.trocar('ar');
  certo.equal(document.documentElement.dir, 'rtl', 'o árabe não virou a página');
  certo.deepEqual([moedas(0, 1, 2)].flat(), ['لا عملات', 'عملة واحدة', 'عملتان'], 'plural errado em árabe'); certo.equal(new Set(moedas(3, 11, 100)).size, 3);
  certo.ok(T.t('loja.achou', { quem: 'Lia (2)', item: 'x' }).startsWith('\u2068Lia (2)\u2069'), 'o nome em outra escrita ficou solto no meio do árabe');
  await Promise.all([T.trocar('ja'), T.trocar('ar')]); certo.equal(T.idioma, 'ar', 'dois cliques seguidos ficaram no primeiro idioma');
  vezes = 0; cancelar(); await T.trocar('ja');
  T.ouvir(() => { vezes++; })(); certo.equal(vezes, 1, 'a tela aberta com o jogo em andamento nasceu sem texto'); vezes = 0;
  certo.deepEqual(moedas(1, 5), ['コイン1枚', 'コイン5枚'], 'plural errado em japonês'); certo.equal(vezes, 0, 'tela fechada continuou se redesenhando na troca');
  certo.equal(T.t('nao.existe'), '⟦nao.existe⟧', 'chave errada derrubou a tela, ou sumiu sem aviso'); certo.equal(T.t('loja.achou', { quem: 'A' }), 'A achou {item}', 'variável que falta quebrou a frase');
  const d = new Date(2026, 11, 30); certo.notEqual(T.data(d), (await T.trocar('pt-BR'), T.data(d)), 'a data não mudou com o idioma');
  const antes = T.intl.size; for (let k = 0; k < 100; k++) T.numero(k); certo.ok(T.intl.size <= antes + 1, 'criou um formatador por número');
  console.log('ok: idioma inicial, plural em 4 idiomas, ordem, gênero, reserva, troca, direção, número, moeda e data conferidos');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('idiomas.mjs')) {
  if (argv.includes('--teste')) await testar().catch((x) => { console.error(`${x.message}\nFALHOU: ${x.message.split('\n')[0]}`); process.exit(1); }); else console.log('node idiomas.mjs --teste');
}
