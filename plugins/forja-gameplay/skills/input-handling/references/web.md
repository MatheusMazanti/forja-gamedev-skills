# Input handling no navegador

**Prova:** executado no Chromium 159, em `scripts/navegador.mjs --teste` (tecla, clique e dedo mandados pelo próprio navegador, com o jogo rodando), e em Node, em `scripts/entrada.mjs --teste` (a conta). O controle do teste é um objeto no formato que a página lê, porque o protocolo de teste do Chromium não tem como simular um.

## O código (testado em `scripts/navegador.mjs` e `scripts/entrada.mjs`)

Copie [scripts/entrada.mjs](../scripts/entrada.mjs), que não tem dependência. Tecla, botão do controle e dedo viram a mesma ação:

```js scripts/entrada.mjs#entrada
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
```

## Botões na tela (testado em `scripts/navegador.mjs`)

```js scripts/entrada.mjs#tela-de-toque
/** Metade esquerda anda, metade direita pula, pausa no canto. A faixa inteira responde; a seta é só o desenho. Fica por cima do canvas e por baixo dos menus. */
export const TELA_DE_TOQUE = `<style>
  #toque { position: fixed; inset: 0; display: none; grid-template-columns: 1fr 1fr 2fr; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  @media (any-pointer: coarse) { #toque { display: grid; } }   /* computador sem tela de toque não vê nada disto */
  #toque b { display: grid; place-content: end center; padding-bottom: max(24px, env(safe-area-inset-bottom)); font: 40px system-ui, sans-serif; color: rgb(255 255 255 / 0.6); }
  #toque .pausa { position: absolute; top: env(safe-area-inset-top); right: env(safe-area-inset-right); width: 64px; height: 64px; padding: 0; place-content: center; font-size: 24px; }
</style>
<div id="toque"><b data-acao="esquerda">←</b><b data-acao="direita">→</b><b data-acao="pular">↑</b><b data-acao="pausar" class="pausa">II</b></div>`;
```

- **Botão pequeno no lugar da meia tela:** mude só o CSS, com 48 px ou mais por botão. Cada elemento com `data-acao` é um botão, em qualquer lugar e de qualquer tamanho.
- **Jogo visto de cima:** troque as duas setas por um `<b data-acao="mover">` do tamanho das duas, e `lado()` por `direcao()`. O analógico nasce onde o dedo encosta, com 56 px até o máximo (ponto de partida).
- **Menu seu, em HTML, precisa de `z-index: 1`.** A área de toque entra por último na página: sem isso, ela cobre o menu, e no celular ninguém aperta Jogar. Os menus de `game-ui` e de `game-architecture` já têm.
- **Página:** ponha `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` no `<head>`, senão o celular encolhe tudo.

## No laço do jogo (testado em `scripts/navegador.mjs`)

Com o personagem de `character-controller`. `BLOCOS`, `pausado`, `abrirPausa` e `desenhar` são do seu jogo:

```js assets/laco.mjs#laco
document.body.insertAdjacentHTML('beforeend', TELA_DE_TOQUE);
const entrada = new Entrada().ligar(window).ligarToque(document.getElementById('toque'));
const jogador = novoPersonagem(60, -32), mover = moverEmBlocos(BLOCOS, 16, 32), DT = 1 / 60;
let sobra = 0, antes = performance.now();
function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  entrada.lerControle();                                    // sempre, com o jogo pausado ou não
  if (entrada.consumir('pausar')) abrirPausa();             // Esc, P, Start, o botão da tela, foco perdido e controle desligado chegam por aqui
  if (!pausado) for (sobra += dt; sobra >= DT; sobra -= DT) {
    // Em todo passo, sem olhar o chão: a memória do pulo é a do personagem, e quem espera o chão para perguntar perde o pulo da borda.
    passo(jogador, { direcao: entrada.lado(), apertou: entrada.consumir('pular'), segura: entrada.segura('pular'), baixo: entrada.segura('baixo') }, DT, mover);
    entrada.fimDoPasso();
  }
  desenhar(jogador);
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);
```

**Duas memórias do botão:** a do pulo é a de `character-controller` (`memoria`, 0,12 s); `consumir()` ali só entrega o aperto. Use os 7 passos daqui no que ele não faz: `if (podeAtacar && entrada.consumir('atacar')) atacar()`. Medido: 6 passos antes de pousar, um pulo; 9 passos antes, nenhum. Quem pergunta só no chão perde o pulo dado 3 passos depois da borda.

## Quem segura cada tecla

| Tela | Dono | O que acontece |
|---|---|---|
| Jogo | `Entrada` | segura as teclas de `ACOES`: a página não rola, e o aperto vira ação |
| Menu aberto, até soltar o botão que o fechou | o menu | Espaço, Enter, setas e Esc são dele. A `Entrada` anota o que está apertado e não cria ação |
| Campo de texto | o campo | a letra vai para ele |

Quem decide é `livre()`. Sem dizer nada, a `Entrada` olha se o foco está em um botão ou campo. Com `game-ui`, passe `{ livre: () => ui.pilha.livre }`, ou `telas.livre` na versão mínima. No jogo pronto de `game-architecture`, é `() => telas.aberta === 'jogo'`. O teste das duas juntas é o `scripts/juntas.mjs` de lá.

## Testar o seu jogo com dois dedos

[scripts/navegador.mjs](../scripts/navegador.mjs) abre o Chrome instalado e manda o toque de verdade, sem pacote nenhum. Exemplo não executado aqui, porque depende do seu jogo:

```js
import { abrir } from './navegador.mjs';
const p = await abrir('http://localhost:8080', { largura: 390, altura: 844 });
await p.dedos([1, 150, 600]);                    // o dedo 1 encosta: [número, x, y]
await p.dedos([1, 150, 600], [2, 300, 600]);     // o dedo 2 encosta sem o 1 sair
await p.tela(844, 390);                          // gira; p.cancelarDedos() imita a ligação que chega
console.log(await p.ler('meuJogo.x'), p.erros); await p.fechar();
```

## Só no navegador

- **`preventDefault` no Espaço mata o botão do menu.** Medido: com o foco em Jogar e outro código segurando o Espaço, zero cliques. Segure só durante o jogo.
- **O aperto que fecha o menu vira pulo.** O jogo parado não conta passos, então o aperto guardado não envelhece. É `livre()` que o recusa.
- **Botão do HUD clicado com o mouse fica com o foco,** e o Espaço passa a ser dele. Faça-o com `data-acao`, ou passe um `livre()` seu.
- **`touch-action: none` na área de toque.** Sem isso, o dedo que sobe vira rolagem, o navegador manda `pointercancel` e o personagem para no meio da corrida.
- **O segundo dedo não gera `click`.** Botão que precisa responder com outro dedo na tela, como o de pausa, escuta `pointerdown`. Aqui, basta o `data-acao`; no seu HUD, `botao.addEventListener('pointerdown', …)`. Medido: `click` não veio nem depois de os dois dedos saírem.
- **Lugar do botão guardado no começo do jogo** fica errado quando a tela gira. Pergunte a cada evento, como em `embaixo()`.
- **Guardar o objeto do controle.** `getGamepads()` devolve uma cópia do momento: peça a lista a cada quadro. Ela vem vazia até alguém apertar um botão, e lança erro em iframe sem `allow="gamepad"`.
- **Número do botão só vale com `mapping === 'standard'`:** 0 a 3 são baixo, direita, esquerda e cima; 4 a 7, os de cima do controle; 8 e 9, Select e Start; 12 a 15, o direcional. Sem esse nome, os números mudam de aparelho para aparelho: ofereça remapeamento.
- **Olhar só a tecla segurada perde toque.** Medido no Chromium com 20 toques de um quadro, física a 30 por segundo e tela a 60: `consumir()` viu 20, e olhar só a tecla segurada viu 10.
- **Ctrl+W fecha a aba** e nenhum código impede. Não use Ctrl em ação.

A lista de botões, a cópia do momento e a lista vazia estão na [especificação Gamepad do W3C](https://github.com/w3c/gamepad), aberta em 30/12/2026.
