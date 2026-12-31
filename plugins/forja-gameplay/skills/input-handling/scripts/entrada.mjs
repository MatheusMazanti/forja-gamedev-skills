#!/usr/bin/env node
// Teclado, controle e toque na tela viram ações, para jogo com passo fixo: aperto curto não se perde, e um aperto vale uma ação.
// Uso: node entrada.mjs --teste confere a conta em Node. Os eventos de verdade estão em navegador.mjs --teste.

// trecho: entrada
/** De onde vem cada ação: tecla (event.code) ou Pad + número do botão do controle (0 é o de baixo, A ou ✕; 9 é o Start).
 *  Isto é um jogo de lado. Visto de cima? ArrowUp, KeyW e Pad12 viram 'cima'. */
export const ACOES = {
  ArrowLeft: 'esquerda', KeyA: 'esquerda', Pad14: 'esquerda', ArrowRight: 'direita', KeyD: 'direita', Pad15: 'direita', ArrowDown: 'baixo', KeyS: 'baixo', Pad13: 'baixo',
  Space: 'pular', ArrowUp: 'pular', KeyW: 'pular', Pad0: 'pular', Escape: 'pausar', KeyP: 'pausar', Pad9: 'pausar',
};
const semMenu = () => !document.activeElement?.matches('button, input, select, textarea, a[href]');

export class Entrada {
  /** livre(): true quando a entrada é do jogo, e não de um menu. Sozinha, ela olha se o foco está em um botão. Com a game-ui, passe () => ui.pilha.livre. */
  constructor(guardar = 7, { acoes = ACOES, livre = semMenu } = {}) {   // 7 passos são 0,12 s a 60 por segundo
    Object.assign(this, { guardar, acoes, livre, agora: 0, seguradas: new Map(), apertos: new Map(), alavanca: {}, vetor: [0, 0], aparelho: 'teclado' });
  }
  ligar(janela) {
    janela.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !(e.code in this.acoes)) return;   // Ctrl+S, F5 e Tab continuam do navegador
      if (this.livre()) e.preventDefault();                                        // senão a página rola. Com menu aberto, não: o Espaço é do botão
      if (!e.repeat) this.apertar(e.code);
    });
    janela.addEventListener('keyup', (e) => this.seguradas.delete(e.code));
    const sair = () => {
      this.seguradas.clear(); this.apertos.clear();                                // senão o personagem anda sozinho ao voltar
      if (this.livre()) this.apertos.set('pausar', this.agora);
    };
    for (const [alvo, evento] of [[janela, 'blur'], [document, 'visibilitychange'], [janela, 'gamepaddisconnected']]) alvo.addEventListener(evento, sair);
    return this;
  }
  /** fonte: a tecla, o botão ou o dedo. O que aperta com o menu aberto fica segurado, mas não vira ação quando ele fecha. */
  apertar(fonte, acao = this.acoes[fonte] ?? fonte) {
    this.seguradas.set(fonte, acao);
    this.aparelho = fonte.startsWith('Pad') ? 'controle' : fonte.startsWith('dedo') ? 'toque' : 'teclado';   // para trocar os ícones
    if (this.livre()) this.apertos.set(acao, this.agora);
  }

  /** area: cobre o jogo e tem um elemento com data-acao por botão. O dedo vale pelo que está embaixo dele agora: pode escorregar, e a tela pode girar. */
  ligarToque(area) {
    const nome = (e) => `dedo${e.pointerId}`, embaixo = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-acao]')?.dataset.acao ?? '';
    const por = (e) => { const acao = embaixo(e); if (acao !== this.seguradas.get(nome(e))) this.apertar(nome(e), acao); };
    area.addEventListener('pointerdown', (e) => {
      e.preventDefault(); area.setPointerCapture(e.pointerId); por(e);             // capturado: levantar o dedo fora da área também avisa
      if (embaixo(e) === 'mover') this.alavanca = { dedo: nome(e), x: e.clientX, y: e.clientY, vetor: [0, 0] };   // o analógico nasce onde o dedo encosta
    });
    area.addEventListener('pointermove', (e) => {
      const v = this.alavanca;
      if (v.dedo === nome(e)) v.vetor = analogico({ axes: [(e.clientX - v.x) / 56, (e.clientY - v.y) / 56] });   // 56 px do centro é o máximo
      else if (this.seguradas.has(nome(e))) por(e);
    });
    for (const fim of ['pointerup', 'pointercancel']) area.addEventListener(fim, (e) => this.seguradas.delete(nome(e)));   // cancel: chamada, gesto do sistema, rolagem
    return this;
  }

  /** Uma vez por quadro, antes dos passos: o navegador não avisa quando um botão do controle é apertado. Pergunta a lista toda vez, e quem conecta depois entra. */
  lerControle() {
    let todos = [];
    try { todos = [...navigator.getGamepads()].filter(Boolean); } catch { /* iframe sem allow="gamepad": segue sem controle */ }
    const bons = todos.filter((g) => g.mapping === 'standard'), lidos = bons.length ? bons : todos;   // volante e pedal também entram na lista
    for (let n = 0; n < 17; n++) {
      const botao = `Pad${n}`;
      if (!lidos.some((g) => g.buttons[n]?.pressed)) this.seguradas.delete(botao); else if (!this.seguradas.has(botao)) this.apertar(botao);
    }
    this.vetor = lidos.map(analogico).find(([x, y]) => x || y) ?? [0, 0];
    if (this.vetor[0] || this.vetor[1]) this.aparelho = 'controle';
  }

  segura(acao) { return this.livre() && [...this.seguradas.values()].includes(acao); }
  /** Jogo de lado: de -1 a 1. Segurar baixo não deixa a corrida mais lenta, como faria a diagonal. */
  lado() { return Number(this.segura('direita')) - Number(this.segura('esquerda')) || this.direcao()[0]; }
  /** Jogo visto de cima: [x, y], de -1 a 1, com y para baixo. Teclas e direcional, depois o dedo, depois o analógico. */
  direcao() {
    const s = (a) => Number(this.segura(a)), x = s('direita') - s('esquerda'), y = s('baixo') - s('cima'), m = Math.hypot(x, y);
    if (m || !this.livre()) return [x / (m || 1), y / (m || 1)];
    return this.seguradas.has(this.alavanca.dedo) ? this.alavanca.vetor : this.vetor;
  }
  /** cod: a ação. Pergunte só quando ela puder acontecer: responder "sim" gasta o aperto. */
  consumir(cod) {
    const sim = this.agora - (this.apertos.get(cod) ?? -Infinity) < this.guardar;
    if (sim) this.apertos.delete(cod);
    return sim;
  }
  fimDoPasso() { this.agora++; }
}

export function analogico(g) {                                // g: um item de navigator.getGamepads()
  const [x = 0, y = 0] = g.axes, m = Math.hypot(x, y), k = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.8) / m;
  return [x * k, y * k];
}
// fim: entrada

// trecho: tela-de-toque
/** Metade esquerda anda, metade direita pula, pausa no canto. A faixa inteira responde; a seta é só o desenho. Fica por cima do canvas e por baixo dos menus. */
export const TELA_DE_TOQUE = `<style>
  #toque { position: fixed; inset: 0; display: none; grid-template-columns: 1fr 1fr 2fr; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  @media (any-pointer: coarse) { #toque { display: grid; } }   /* computador sem tela de toque não vê nada disto */
  #toque b { display: grid; place-content: end center; padding-bottom: max(24px, env(safe-area-inset-bottom)); font: 40px system-ui, sans-serif; color: rgb(255 255 255 / 0.6); }
  #toque .pausa { position: absolute; top: env(safe-area-inset-top); right: env(safe-area-inset-right); width: 64px; height: 64px; padding: 0; place-content: center; font-size: 24px; }
</style>
<div id="toque"><b data-acao="esquerda">←</b><b data-acao="direita">→</b><b data-acao="pular">↑</b><b data-acao="pausar" class="pausa">II</b></div>`;
// fim: tela-de-toque

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, janela = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { activeElement: null });   // sem página: ninguém tem o foco
  const tecla = (tipo, code = 'Space', repeat = false) => janela.dispatchEvent(Object.assign(new Event(tipo), { code, repeat }));
  const entrada = new Entrada().ligar(janela);
  /** Conta as ações de alguns passos; o personagem só pode agir a partir do passo `livre`. */
  const passos = (n, livre = 0) => { let acoes = 0; for (let k = 0; k < n; k++) { if (k >= livre && entrada.consumir('pular')) acoes++; entrada.fimDoPasso(); } return acoes; };
  let n = 0; tecla('keydown'); n = passos(20); certo(n === 1, `um aperto valeu ${n} ações`);
  tecla('keydown', 'Space', true); certo(passos(20) === 0, 'segurar a tecla repetiu a ação'); tecla('keyup');
  tecla('keydown'); tecla('keyup'); n = passos(20, 6); certo(n === 1, `o toque curto, 6 passos antes de poder agir, valeu ${n} ações`);
  certo(entrada.seguradas.size === 0, 'soltar a tecla não a tirou das seguradas');
  tecla('keydown'); tecla('keyup'); certo(passos(20, 7) === 0, 'o aperto de 7 passos antes não pode valer');
  tecla('keydown'); tecla('keydown', 'KeyD'); janela.dispatchEvent(new Event('blur')); certo(entrada.seguradas.size === 0 && passos(5) === 0, 'perder o foco deixou tecla presa');
  for (const com of ['ctrlKey', 'metaKey', 'altKey']) { const atalho = Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyA', [com]: true }); janela.dispatchEvent(atalho); certo(!atalho.defaultPrevented && !entrada.seguradas.size, `o atalho Ctrl+A do navegador virou ação do jogo (${com})`); }
  const perto = ([x, y], a, b) => Math.hypot(x - a, y - b) < 1e-9, ler = (...axes) => analogico({ axes });
  certo(perto(ler(0.12, 0), 0, 0) && perto(ler(0.6, 0), 0.5, 0) && perto(ler(0, -1), 0, -1), 'zona morta ou reescala errada');
  certo(Math.abs(Math.hypot(...ler(1, 1)) - 1) < 1e-9, 'a diagonal ficou mais rápida');
  // Jogo visto de cima: as quatro direções, a diagonal no mesmo tamanho, e o analógico quando não há tecla.
  const deCima = new Entrada(7, { acoes: { ...ACOES, ArrowUp: 'cima' } }).ligar(janela);
  for (const [tecla2, x, y] of [['ArrowUp', 0, -1], ['ArrowDown', 0, 1], ['ArrowLeft', -1, 0], ['ArrowRight', 1, 0]]) { tecla('keydown', tecla2); certo(perto(deCima.direcao(), x, y), `${tecla2} levou para ${deCima.direcao()}`); tecla('keyup', tecla2); }
  tecla('keydown', 'ArrowUp'); tecla('keydown', 'ArrowRight'); certo(perto(deCima.direcao(), Math.SQRT1_2, -Math.SQRT1_2), `subir e ir para a direita deu ${deCima.direcao()}`); tecla('keyup', 'ArrowUp'); tecla('keyup', 'ArrowRight');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [null, { mapping: 'standard', buttons: [], axes: [0, -1] }] }, configurable: true }); deCima.lerControle();
  certo(perto(deCima.direcao(), 0, -1) && deCima.aparelho === 'controle', 'o analógico para cima não moveu, ou não trocou os ícones para os do controle');
  console.log('ok: um aperto vale uma ação, toque curto não se perde, foco e diagonal conferidos');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('entrada.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node entrada.mjs --teste');
}
