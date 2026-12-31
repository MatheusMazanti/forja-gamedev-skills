// Liga a pilha de telas ao HTML que fica por cima do canvas: foco, controle, teclado, mouse, toque, escala e lista longa.
// A lógica pura está em ../scripts/menu.mjs, testada sem navegador. Aqui só entra o que precisa da página.
import { Pilha, Repetir, vizinho, janela, rolarAte, unidade } from '../scripts/menu.mjs';

// trecho: estilo
export const ESTILO = `
.interface { position: fixed; inset: 0; z-index: 1; pointer-events: none; font: calc(22px * var(--u)) / 1.35 system-ui, sans-serif; color: var(--texto);
  --painel: #1b2230; --botao: #2a3448; --sobre: #35425c; --texto: #f2f5fa; --foco: #ffc53d; --perigo: #a8323a;
  --topo: env(safe-area-inset-top, 0px); --base: env(safe-area-inset-bottom, 0px); --esq: env(safe-area-inset-left, 0px); --dir: env(safe-area-inset-right, 0px); }
.tela { --m: calc(24px * var(--u)); position: absolute; inset: 0; box-sizing: border-box; overflow-y: auto; pointer-events: auto;
  display: grid; justify-items: center; align-content: safe center; gap: calc(12px * var(--u)); /* sem o "safe", menu alto perde o topo e não rola até ele */
  padding: max(var(--m), var(--topo)) max(var(--m), var(--dir)) max(var(--m), var(--base)) max(var(--m), var(--esq)); }
.tela[hidden] { display: none; } /* o display: grid de cima venceria o atributo hidden */
.tela > *, .painel > * { box-sizing: border-box; width: 100%; max-width: calc(560px * var(--u)); margin: 0; }
.interface button { min-height: calc(48px * var(--u)); padding: calc(10px * var(--u)) calc(16px * var(--u)); border: 0; border-radius: calc(8px * var(--u));
  background: var(--botao); color: inherit; font: inherit; overflow-wrap: anywhere; touch-action: manipulation; user-select: none; }
.interface input[type="range"] { height: calc(48px * var(--u)); accent-color: var(--foco); }
.interface button.perigo { background: var(--perigo); }
.interface [role="switch"] { display: flex; justify-content: space-between; text-align: start; } /* liga e desliga: a bolinha cheia diz, e não só a cor */
.interface [role="switch"]::after { content: "○"; }
.interface [role="switch"][aria-checked="true"]::after { content: "●"; }
.interface[data-aparelho="mouse"] button:hover { background: var(--sobre); }
.interface button:active { transform: scale(0.98); }
.interface button:disabled { opacity: 0.45; }
.interface :focus { outline: none; }
.interface:is([data-aparelho="controle"], [data-aparelho="teclado"]) :focus { /* :focus-visible não aparece no controle depois de um clique */
  outline: calc(3px * var(--u)) solid var(--foco); outline-offset: calc(2px * var(--u)); box-shadow: 0 0 0 calc(7px * var(--u)) rgb(0 0 0 / 0.85); }
.veu { background: rgb(0 0 0 / 0.6); }
.painel { display: grid; gap: calc(12px * var(--u)); padding: var(--m); border-radius: calc(12px * var(--u)); background: var(--painel); }
.lista { overflow-y: auto; }
.lista > div > * { position: absolute; left: 0; right: 0; box-sizing: border-box; }
`;
// fim: estilo

// trecho: interface
const PAGINA = 8;                                                          // itens que L1, R1, Page Up e Page Down andam na lista
const DIRECOES = { cima: [0, -1], baixo: [0, 1], esquerda: [-1, 0], direita: [1, 0], sobe: [0, -PAGINA], desce: [0, PAGINA] };
/** Em iframe sem allow="gamepad", ou página sem https, a leitura lança erro ou não existe: o jogo segue sem controle. */
const daPagina = () => { try { return navigator.getGamepads(); } catch { return []; } };
/** No quadro de um portal, focar antes do primeiro gesto da pessoa dá aviso no console. Sem foco, Enter e A valem para o primeiro botão. */
export const podeFocar = () => [self === top, navigator.userActivation?.hasBeenActive].some(Boolean);
const SETAS = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', PageUp: 'sobe', PageDown: 'desce' };

export class Interface {
  /** raiz: a <div class="interface"> irmã do canvas. O jogo escuta o clique no canvas, e não em window: assim o menu não atira. */
  constructor(raiz, { entrada = window, lerControles = daPagina, opcao = 1, fecham = ['Escape', 'Enter', 'NumpadEnter', 'Space'] } = {}) {
    Object.assign(this, { raiz, lerControles, opcao, fecham, aparelho: '', andou: 0, repetir: new Repetir(), antes: {}, teclas: new Set(), doJogo: new Set(), pilha: new Pilha(() => this.desenhar()) });
    entrada.addEventListener('keydown', (e) => this.tecla(e));
    entrada.addEventListener('keyup', (e) => this.teclas.delete(e.code));
    entrada.addEventListener('blur', () => this.teclas.clear());
    raiz.addEventListener('pointermove', (e) => {
      const quanto = Math.abs(e.movementX) + Math.abs(e.movementY);
      if (!quanto || (this.andou += quanto) < 8) return;                   // a tela mudou embaixo do mouse parado, ou a mesa tremeu
      this.usar(e.pointerType === 'touch' ? 'toque' : 'mouse');
      e.target.closest('button')?.focus({ preventScroll: true });          // um destaque só: o foco acompanha o mouse
    });
    raiz.addEventListener('pointerdown', (e) => this.usar(e.pointerType === 'touch' ? 'toque' : 'mouse'));
    new ResizeObserver(() => this.medir()).observe(raiz);
    this.medir();
    this.usar('teclado');
  }
  medir() { this.raiz.style.setProperty('--u', unidade(this.raiz.clientWidth, this.raiz.clientHeight, this.opcao)); }
  usar(qual) {
    if (qual !== 'mouse') this.andou = 0;
    if (qual === this.aparelho) return;
    this.aparelho = this.raiz.dataset.aparelho = qual;                     // o CSS decide o anel; o jogo troca os ícones de botão
    this.raiz.style.cursor = qual === 'controle' ? 'none' : '';
    this.raiz.dispatchEvent(new CustomEvent('aparelho', { detail: qual }));
  }
  get ativo() { const a = document.activeElement; return this.pilha.topo?.tela.contains(a) ? a : null; }

  abrir(tela, modo = {}) {
    if (!tela.isConnected) this.raiz.append(tela);
    this.abriu = true;
    this.pilha.abrir(tela, { ...modo, foco: this.ativo });
  }
  voltar() { this.pilha.voltar(); }
  fecharTudo() { this.pilha.fecharTudo(); }
  /** Pergunta do que não tem volta. O foco nasce em Cancelar, B cancela, e o botão diz o verbo. Uso: if (await ui.perguntar('Apagar o save 2?', 'Apagar')) ... */
  perguntar(frase, verbo, cancelar = 'Cancelar') {
    return new Promise((responder) => {
      const tela = Object.assign(document.createElement('div'), { className: 'tela veu', innerHTML: '<div class="painel"><p></p><button></button><button class="perigo"></button></div>' });
      const [p, nao, sim] = tela.firstChild.children, fim = (resposta) => { tela.remove(); responder(resposta); };
      p.textContent = frase; nao.textContent = cancelar; sim.textContent = verbo;
      tela.setAttribute('role', 'alertdialog'); tela.setAttribute('aria-label', frase);
      nao.onclick = () => this.voltar();
      sim.onclick = () => { this.pilha.voltar(true); fim(true); };
      this.abrir(tela, { sobre: true, aoCancelar: () => fim(false) });
    });
  }
  desenhar() {
    const { visiveis, topo } = this.pilha;
    for (const el of this.raiz.children) {
      el.hidden = !visiveis.some((c) => c.tela === el);
      el.inert = topo?.tela !== el;                                        // a tela de baixo aparece, mas Tab, clique e leitor de tela não chegam nela
    }
    if (!topo) return void document.activeElement?.blur();                 // senão Espaço, no jogo, aperta o botão escondido
    if (topo.espera > 0) return void (topo.tela.inert = true);             // quadro() a acorda
    const volta = topo.foco, alvo = volta?.isConnected && !volta.disabled ? volta : this.botoes()[0];
    if (podeFocar()) alvo?.focus();
  }
  botoes() { return [...this.pilha.topo.tela.querySelectorAll('button, input, [tabindex="0"]')].filter((b) => !b.disabled && b.getClientRects().length); }
  andar(nome) {
    const direcao = DIRECOES[nome], a = this.ativo;
    if (a && !a.dispatchEvent(new CustomEvent('andar', { detail: direcao, cancelable: true }))) return;   // a lista longa anda por dentro
    if (Math.abs(direcao[1]) === PAGINA) return;                           // página é só de quem escuta "andar"
    if (a?.type === 'range' && direcao[0]) {
      const cresce = getComputedStyle(a).direction === 'rtl' ? -1 : 1;     // em árabe, o máximo da barra fica à esquerda
      if (direcao[0] === cresce) a.stepUp(); else a.stepDown();
      return void a.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const bs = this.botoes(), alvo = bs[vizinho(bs.map((b) => b.getBoundingClientRect()), bs.indexOf(a), direcao)];
    alvo?.focus();                                                         // focus() também rola até o botão
  }
  tecla(e) {
    if (this.pilha.topo && !e.repeat) {                                    // o que já estava preso antes do menu continua do jogo
      if (this.fecham.includes(e.code)) this.teclas.add(e.code);           // só estas seguram a volta: quem clica em Continuar com o W apertado já sai andando
    }
    this.usar('teclado');
    if (!this.pilha.topo || e.target.matches?.('input[type="text"], textarea')) return;
    if (this.pilha.topo.espera > 0) return void e.preventDefault();
    if ([' ', 'Enter'].includes(e.key) && !e.repeat && !this.ativo) { e.preventDefault(); return void this.botoes()[0]?.click(); }   // clicaram no fundo e o foco sumiu: vale o primeiro botão
    if (e.key in SETAS) { e.preventDefault(); this.andar(SETAS[e.key]); }  // senão a página rola junto
    if (e.key === 'Escape' && !e.repeat && !this.abriu) this.voltar();      // o Esc que abriu a pausa chega aqui também, e não pode fechá-la
    if (e.key === 'Enter' && e.repeat) return void e.preventDefault();     // senão, segurar Enter aperta o botão de novo a cada repetição
    if (e.key === 'Enter' && this.ativo?.matches(':not(button, input)')) this.ativo.click();
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) this.ativo?.click(); }   // com menu aberto, o Espaço é daqui: o clique do navegador some se o jogo também segurar a tecla
  }
  /** Chame em todo requestAnimationFrame, com o jogo pausado ou não: o navegador não avisa quando um botão do controle é apertado. */
  quadro(dt) {
    const controles = [...this.lerControles()].filter(Boolean), aperta = (n) => controles.some((c) => c.buttons[n]?.pressed), eixo = (n) => controles.reduce((s, c) => s + (c.axes[n] ?? 0), 0);
    const direcao = aperta(12) || eixo(1) < -0.5 ? 'cima' : aperta(13) || eixo(1) > 0.5 ? 'baixo' : aperta(14) || eixo(0) < -0.5 ? 'esquerda' : aperta(15) || eixo(0) > 0.5 ? 'direita' : aperta(4) ? 'sobe' : aperta(5) ? 'desce' : '';
    const [a, b, start] = [0, 1, 9].map((n) => {                           // o A do pulo, preso desde antes do menu, é do jogo: não aperta nada aqui, nem segura a volta
      if (!aperta(n)) this.doJogo.delete(n); else if (this.pilha.livre) this.doJogo.add(n);
      return aperta(n) && !this.doJogo.has(n);
    });
    const agora = { a, b: b || start }, novo = (k) => agora[k] && !this.antes[k], topo = this.pilha.topo;   // B e Start voltam. Quem abre a pausa com Start é o jogo
    if (direcao || [0, 1, 9].some(aperta)) this.usar('controle');
    const anda = this.repetir.passo(direcao, dt);
    if (topo?.espera > 0) { if ((topo.espera -= dt) <= 0) this.desenhar(); }
    else if (topo) {
      if (anda) this.andar(direcao);
      if (novo('a')) (this.ativo ?? this.botoes()[0])?.click(); else if (novo('b')) this.voltar();
    }
    this.antes = agora; this.abriu = false;
    this.pilha.quadro(agora.a || agora.b || this.teclas.size > 0);
  }
}
// fim: interface

// trecho: lista
/** Mil itens com uma dúzia de elementos. el: <div class="lista" tabindex="0">, com altura definida. O foco é da lista; "marcado" é o item.
 *  altura: em unidades da interface, como o botão de 48. colunas: 5, por exemplo, faz a grade da mochila. */
export function listaLonga(el, { total, altura, colunas = 1, criar, preencher, escolher }) {
  const miolo = el.appendChild(document.createElement('div')), linhas = [];
  const fileira = (i) => Math.floor(i / colunas), rtl = () => getComputedStyle(el).direction === 'rtl';
  let marcado = 0, alto = 0;                                               // alto: a fileira em pixels, com a unidade de agora
  el.setAttribute('role', 'listbox');
  const medir = () => {
    const antes = alto; alto = altura * (parseFloat(getComputedStyle(el).getPropertyValue('--u')) || 1);
    miolo.style.cssText = `position: relative; height: calc(${Math.ceil(total / colunas) * altura}px * var(--u, 1))`;   // a barra de rolagem sabe o tamanho inteiro
    return alto !== antes;
  };
  const desenhar = () => {
    const { de, ate } = janela(Math.ceil(total / colunas), alto, el.scrollTop, el.clientHeight), primeiro = de * colunas, fim = Math.min(total, ate * colunas);
    while (linhas.length < fim - primeiro) linhas.push(miolo.appendChild(criar()));
    linhas.forEach((l, n) => {
      const i = primeiro + (((n - primeiro) % linhas.length) + linhas.length) % linhas.length;    // o item i mora sempre na linha i % linhas
      l.hidden = i >= fim;
      if (l.hidden) return;
      l.style.height = `${alto}px`; l.style.transform = `translateY(${fileira(i) * alto}px)`;
      l.style.width = `${100 / colunas}%`; l.style.insetInlineStart = `${(i % colunas) * 100 / colunas}%`;
      l.id = `${el.id}-${i}`; l.setAttribute('role', 'option'); l.setAttribute('aria-selected', i === marcado);
      preencher(l, i, i === marcado);
    });
    el.setAttribute('aria-activedescendant', `${el.id}-${marcado}`);
  };
  const marcar = (i) => { marcado = Math.max(0, Math.min(total - 1, i)); el.scrollTop = rolarAte(fileira(marcado), alto, el.scrollTop, el.clientHeight); desenhar(); };
  el.addEventListener('scroll', desenhar);
  el.addEventListener('andar', (e) => {
    const [dx, dy] = e.detail, i = Math.max(0, Math.min(total - 1, marcado + (rtl() ? -dx : dx) + dy * colunas)), mesma = fileira(i) === fileira(marcado);
    if (i !== marcado && mesma === !!dx) { e.preventDefault(); marcar(i); }                       // na ponta, o foco segue para o botão vizinho
  });
  el.addEventListener('click', (e) => {
    const r = miolo.getBoundingClientRect(), x = Math.floor((rtl() ? r.right - e.clientX : e.clientX - r.left) / r.width * colunas);
    const i = e.detail ? Math.floor((e.clientY - r.top) / alto) * colunas + x : marcado;          // o clique do controle vem com detail 0
    if (i >= 0 && i < total) { marcar(i); escolher(i); }                                         // fora disto: lista vazia, ou clique abaixo do último item
  });
  /** Comprou, vendeu, filtrou: chame com a nova quantidade. */
  const mudar = (quantos) => { total = quantos; medir(); marcar(marcado); };
  const olho = new ResizeObserver(() => { if (medir()) marcar(marcado); else desenhar(); });       // a unidade mudou: a altura do miolo muda junto, e avisa aqui
  olho.observe(el); olho.observe(miolo);
  medir(); desenhar();
  return { marcar, mudar, desenhar, get marcado() { return marcado; } };
}
// fim: lista
