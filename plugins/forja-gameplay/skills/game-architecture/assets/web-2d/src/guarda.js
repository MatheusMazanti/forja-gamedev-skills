// Recorde e opções no localStorage. Cópia fiel da skill save-system (references/web.md), que explica e testa: mude lá primeiro.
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
