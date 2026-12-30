// Título, pausa e final, em HTML por cima do jogo. Uma tela aberta por vez; ela sempre tem um botão com foco (skill game-ui).
import { falar, t, relogio, IDIOMAS } from './textos.js';

const $ = (id) => document.getElementById(id);

export class Telas {
  /** aoEscolher(acao): 'jogar', 'continuar', 'recomecar' ou 'pausar'. aoMudar(opcoes): alguém mexeu em uma opção. */
  constructor(opcoes, { aoEscolher, aoMudar }) {
    Object.assign(this, { opcoes, aoMudar, aberta: null, mostrado: {} });
    document.addEventListener('click', ({ target }) => {
      const { acao, opcao } = target.closest('button')?.dataset ?? {};
      if (acao) aoEscolher(acao);
      if (opcao) this.trocar(opcao);
    });
    addEventListener('keydown', (e) => {
      if (!this.aberta || e.repeat) return;
      if (e.code === 'Space') this.confirmar();                        // entrada.js segura o Espaço, para a página não rolar
      if (!['ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) return;
      e.preventDefault(); this.andar(e.code === 'ArrowUp' || e.shiftKey ? -1 : 1);
    });
    this.escrever();
  }
  trocar(opcao) {
    const o = this.opcoes;
    if (opcao === 'idioma') o.idioma = IDIOMAS[(IDIOMAS.indexOf(o.idioma) + 1) % IDIOMAS.length]; else o[opcao] = !o[opcao];
    this.escrever(); this.aoMudar(o);
  }
  escrever() {
    falar(this.opcoes.idioma);
    for (const b of document.querySelectorAll('[role="switch"]')) b.ariaChecked = this.opcoes[b.dataset.opcao];
    $('seu-melhor').textContent = this.opcoes.melhor ? t('seu_melhor', { tempo: relogio(this.opcoes.melhor) }) : '';
    if (this.resultado) this.contar();
  }

  abrir(nome) {
    this.fechar();
    this.aberta = $(nome); this.aberta.hidden = false;
    if (nome !== 'fim') this.aberta.querySelector('.painel').append($('opcoes'));   // as opções moram no título ou na pausa
    this.botoes[0].focus({ preventScroll: true });
    document.body.dataset.tela = nome;
  }
  fechar() {
    if (this.aberta) this.aberta.hidden = true;
    this.aberta = null; document.body.dataset.tela = 'jogo';
    document.activeElement?.blur();                                    // senão o Espaço, no jogo, aperta o botão escondido
  }
  get botoes() { return [...this.aberta.querySelectorAll('button')].filter((b) => b.offsetParent); }
  andar(quanto) { const bs = this.botoes, i = bs.indexOf(document.activeElement); bs[(i + quanto + bs.length) % bs.length].focus(); }
  confirmar() { document.activeElement?.click?.(); }

  /** Durante o jogo: só moedas e tempo. Escreve na página apenas quando o texto muda. */
  placar(moedas, tempo) {
    const novo = { moedas: String(moedas), relogio: relogio(tempo) };
    for (const k in novo) if (novo[k] !== this.mostrado[k]) $(k).textContent = this.mostrado[k] = novo[k];
  }
  final(resultado) { this.resultado = resultado; this.contar(); this.abrir('fim'); }
  contar() {
    const { tempo, melhor, recorde, moedas, total, sustos } = this.resultado;
    $('r-tempo').textContent = relogio(tempo); $('r-melhor').textContent = relogio(melhor);
    $('r-moedas').textContent = `${moedas} / ${total}`; $('r-sustos').textContent = sustos;
    $('r-recorde').hidden = !recorde;
  }
}
