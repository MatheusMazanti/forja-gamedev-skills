# Save system no navegador

**Prova:** executado em Node, em `scripts/guarda.mjs --teste`, e no Chromium 159, em `demo/demo.js`: quadro que bloqueia, save cortado, campo mexido, versão antiga, falta de espaço e duas abas, com o `localStorage` de verdade.

Para recorde, opções e fases abertas de jogo pequeno. Copie o bloco `Guarda` inteiro; ele não depende de nada.

![Seis aberturas do jogo: três telas pretas e três recordes errados; com a classe, as seis certas](../demo/antes-depois.jpg)

## Usar (testado em `scripts/guarda.mjs`)

```js scripts/guarda.mjs#uso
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
```

- **Um campo por linha em `CAMPOS`:** o valor de quem começa, que também diz o tipo, e a condição que o valor salvo precisa cumprir. Campo errado volta sozinho ao começo; os outros ficam.
- **Leia de `guarda.dados`.** Ele existe sempre, até com o armazenamento bloqueado. Mude só dentro de `guarda.mudar((d) => { ... })`.
- **Grave no fim da partida e a cada opção trocada,** nunca por quadro: `localStorage` trava a página enquanto grava. Se há progresso no meio da partida, grave também em `visibilitychange`, quando `document.hidden`. No celular, a página some sem outro aviso.
- **O motivo que não é `gravado` aparece na tela uma vez por visita.** O jogo segue.
- **Para recomeçar, `guarda.apagar()`.** `localStorage.removeItem` só na chave principal não apaga: a cópia, em `.bak`, traz o save de volta. A outra aba aberta também recomeça. Se uma corrida acaba e o recorde fica, use duas: `new Guarda('jogo', ...)` e `new Guarda('jogo-corrida', ...)`.
- **A chave leva o nome do jogo.** Todos os jogos servidos pelo mesmo domínio dividem o mesmo espaço, como em `usuario.github.io/jogo-a` e `/jogo-b`.

## A classe (testada em `scripts/guarda.mjs`)

```js scripts/guarda.mjs#guarda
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
```

O que muda em relação à ordem do `SKILL.md`:

- **Não há arquivo temporário.** `setItem` troca o valor inteiro ou lança erro e deixa o anterior como estava, o que a demo confere com o espaço cheio.
- **Não há soma.** O texto cortado não passa no `JSON.parse`, e cada campo é conferido. Um número trocado por outro válido passa: quem abre as ferramentas do navegador edita o recorde, com soma ou sem.
- **A versão mais nova aparece de outro jeito:** uma aba esquecida aberta com o jogo antigo, ou um arquivo velho no cache.

## Para mudar o formato

Suba a versão e acrescente um degrau: `new Guarda('meu-jogo', 2, CAMPOS, { 2: (d) => ({ ...d, recorde: d.pontos }) })`. Campo que saiu de `CAMPOS` some sozinho. Guarde um save de cada versão publicada e teste os degraus com eles.

## Limites

- Cabem 5.242.880 caracteres por origem, somando chaves e valores, com acento ou sem (medido no Chromium 159 em 30/12/2026).
- O navegador pode apagar tudo: a pessoa limpa os dados, a janela anônima fecha, ou o sistema precisa de espaço. Para jogo de muitas horas, ofereça copiar o save como texto e colar de volta.
- Save grande, com mapa ou imagem, vai para `IndexedDB`, com `navigator.storage.persist()` para pedir que ele não seja apagado. Não executado aqui.
- Opções que já usam a classe `Opcoes` da `game-ui` ficam nela, em outra chave.

Jogo de Unity ou de Godot exportado para a web usa a referência da própria engine.
