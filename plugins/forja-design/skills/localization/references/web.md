# Localization na web

**Prova:** executado em Node 22, em `scripts/idiomas.mjs --teste`: idioma inicial, plural em português, russo, árabe e japonês, ordem das variáveis, gênero, reserva, troca com a tela aberta, direção, número, moeda e data.

[scripts/idiomas.mjs](../scripts/idiomas.mjs) é um módulo sem dependência. Plural, número, data, moeda e ordem alfabética vêm do `Intl`, que todo navegador atual já traz. Serve para three.js, Phaser e canvas puro.

## Os arquivos

Um JSON por idioma, `textos/pt-BR.json`, com grupos à vontade:

```json
{
  "menu": { "jogar": "Jogar" },
  "loja": {
    "achou": "{quem} achou {item}",
    "moedas": { "=0": "Nenhuma moeda", "one": "{n} moeda", "other": "{n} moedas" },
    "pronta": { "por": "genero", "f": "{quem} está pronta", "other": "{quem} está pronto" }
  }
}
```

- **Plural:** as formas têm o nome do CLDR, e `=0` vence a regra. A variável que conta se chama sempre `n`. Só escreva "Uma moeda" em `one` se houver `=0`: em português e francês, o zero também cai ali.
- **Gênero, classe, tamanho:** `por` diz qual variável escolhe, e `other` é obrigatório. O gênero do objeto fica no arquivo do idioma: `T.t('loja.pronta', { quem: T.t('itens.espada.nome'), genero: T.t('itens.espada.genero') })`.
- **Número que não é quantidade** (ano, código da sala) vai como texto, `String(2026)`. Como número, sai "2.026".
- `one`, `two`, `few`, `many`, `other`, `zero` e `por` são nomes reservados: um grupo com um deles vira plural, e as outras chaves dele somem. O script acusa.

## O módulo (testado em `scripts/idiomas.mjs`)

```js scripts/idiomas.mjs#escolher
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
```

```js scripts/idiomas.mjs#idiomas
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
```

## Uso

Não executado aqui neste formato; as chamadas são as do teste.

```js
const TEM = ['pt-BR', 'en', 'ru', 'ar', 'ja'];
const T = new Idiomas({ reserva: 'pt-BR', carregar: async (i) => (await fetch(`textos/${i}.json`)).json() });
await T.trocar(TEM.includes(salvo) ? salvo : escolher(navigator.languages, TEM, 'en'));   // o salvo pode ser de um idioma que saiu do jogo
T.ouvir(() => { botaoJogar.textContent = T.t('menu.jogar'); placar.textContent = T.t('loja.moedas', { n: moedas }); });
```

Em HTML fixo, marque `<button data-t="menu.jogar">` e, em um só `ouvir`, percorra `document.querySelectorAll('[data-t]')`. Em Phaser, PixiJS e textura de canvas, o texto é uma imagem: refaça-a dentro de `ouvir`.

## Fonte

- Uma família por escrita, com `unicode-range` no `@font-face`: o navegador só baixa a japonesa quando aparece uma letra japonesa.
- Texto desenhado em canvas não espera a fonte. Antes do primeiro desenho, `await document.fonts.load('24px Principal', amostra)`, com uma amostra das letras do idioma. Sem isso, sai na fonte do sistema e não se corrige.
- Bitmap font e atlas SDF só têm as letras que você pôs: gere o conjunto com `python3 scripts/traducao.py letras`.

## Imagem e voz por idioma

O caminho também é um texto do arquivo: `"logo": "img/logo-pt.webp"`, lido com `T.t('logo')`. Voz e legenda usam a mesma chave, e cada uma o seu idioma: `voz/${idiomaDaVoz}/falas.lia_01.ogg` com `T.t('falas.lia_01')`.

## Da direita para a esquerda

`trocar()` põe `dir="rtl"` na página, e o navegador espelha flex, grid e texto. Falta a sua folha de estilo: troque `left` e `right` por `inset-inline-start` e `inset-inline-end`, `margin-left` por `margin-inline-start`, `text-align: left` por `start`. O canvas não espelha: o jogo decide pelo `T.direcao`.

## Conferir

- `python3 scripts/traducao.py conferir textos/`.
- `python3 scripts/traducao.py pseudo textos/pt-BR.json --saida textos/qps.json`, e abra o jogo com `await T.trocar('qps')`. Com `--rtl`, o texto falso também corre ao contrário.
- Ponha outro idioma no topo da lista do navegador e abra o jogo em janela anônima: ele começa nesse idioma.

## Só na web

- **Criar `Intl.NumberFormat` a cada quadro** pesa no placar. O módulo guarda um por idioma e opção.
- **`toUpperCase()` com o idioma errado:** em turco, "i" vira "İ". Use `text-transform: uppercase`, que segue o `lang` da página.
- **Portal que embute o jogo em um iframe** pode passar o idioma na URL. Se ele passa, isso vence `navigator.languages`.
- **Metade da tela em cada idioma** aparece quando a troca acontece antes de o arquivo chegar. `trocar()` carrega primeiro e avisa depois. Se o arquivo não vier, ela fica no idioma de agora: guarde `T.idioma` nas opções, e não o que a pessoa pediu.
