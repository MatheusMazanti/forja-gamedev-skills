// Título, pausa e final, em HTML por cima do jogo. Uma tela aberta por vez; ela sempre tem um botão com foco (skill game-ui).
import { falar, t, relogio, IDIOMAS } from './textos.js';

const $ = (id) => document.getElementById(id);

export class Telas {
  /** aoEscolher(acao): 'jogar', 'continuar', 'recomecar' ou 'pausar'. aoMudar(opcoes): alguém mexeu em uma opção. */
  constructor(opcoes, { aoEscolher, aoMudar }) {
    Object.assign(this, { opcoes, aoMudar, aberta: null, mostrado: {} });
    document.querySelector('#hud button').addEventListener('pointerdown', () => aoEscolher('pausar')); // com um dedo já na tela, o navegador não manda o clique do segundo
    document.addEventListener('click', ({ target }) => {
      const { acao, opcao } = target.closest('button')?.dataset ?? {};
      if (acao) aoEscolher(acao);
      if (opcao) this.trocar(opcao);
    });
    addEventListener('keydown', (e) => {
      if (!this.aberta) return;
      if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) this.confirmar(); } // o clique é nosso: o do navegador repete com a tecla presa e some quando o foco sai
      const lado = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code], anda = lado ?? { ArrowUp: -1, ArrowDown: 1, Tab: e.shiftKey ? -1 : 1 }[e.code];
      if (!anda || e.repeat) return;
      e.preventDefault();
      if (lado && this.aberta.id === 'titulo' && !document.activeElement.dataset.opcao) aoEscolher('jogar'); else this.andar(anda);  // apertou para o lado no título: já quer jogar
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
    if (self === top || navigator.userActivation?.hasBeenActive) this.botoes[0].focus({ preventScroll: true }); // no quadro de outro site, focar antes do primeiro gesto dá erro no console
    document.body.dataset.tela = nome;
  }
  fechar() {
    if (this.aberta) this.aberta.hidden = true;
    this.aberta = null; document.body.dataset.tela = 'jogo';
    document.activeElement?.blur();                                    // senão o Espaço, no jogo, aperta o botão escondido
  }
  get botoes() { return [...this.aberta.querySelectorAll('button')].filter((b) => b.offsetParent); }
  andar(quanto) { const bs = this.botoes, i = bs.indexOf(document.activeElement); bs[(i + quanto + bs.length) % bs.length].focus(); }
  /** Clicar no cenário tira o foco do botão. Aí vale o primeiro, que é o de seguir adiante. */
  confirmar() { if (this.aberta.inert) return; const bs = this.botoes; (bs.find((b) => b === document.activeElement) ?? bs[0]).click(); }

  /** Durante o jogo: só moedas e tempo. Escreve na página apenas quando o texto muda. */
  placar(moedas, tempo) {
    const novo = { moedas: String(moedas), relogio: relogio(tempo) };
    for (const k in novo) if (novo[k] !== this.mostrado[k]) $(k).textContent = this.mostrado[k] = novo[k];
  }
  /** Quem chega em casa pulando não pode apertar "de novo" sem ver o resultado: a tela só responde depois de um instante. */
  final(resultado) {
    this.resultado = resultado; this.contar(); this.abrir('fim');
    this.aberta.inert = true; setTimeout(() => { this.aberta.inert = false; this.botoes[0].focus(); }, 700);
  }
  contar() {
    const { tempo, melhor, recorde, moedas, total, sustos } = this.resultado;
    $('r-tempo').textContent = relogio(tempo); $('r-melhor').textContent = relogio(melhor);
    $('r-moedas').textContent = `${moedas} / ${total}`; $('r-sustos').textContent = sustos;
    $('r-recorde').hidden = !recorde;
  }
}
