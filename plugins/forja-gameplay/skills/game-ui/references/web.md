# Game UI na web

**Prova:** executado em Chromium, em `demo/demo.js` (HTML de verdade por cima do three.js 0.188, em três tamanhos de tela, e um roteiro com controle, teclado, mouse e toque), e em Node, em `scripts/menu.mjs --teste` (a lógica pura).

HTML por cima do canvas, e não texto dentro do WebGL: a letra fica nítida, o leitor de tela lê, o texto quebra sozinho e o navegador já traz foco e rolagem. Serve para three.js, Phaser, PixiJS e canvas puro.

| Arquivo | O que é |
|---|---|
| [scripts/menu.mjs](../scripts/menu.mjs) | pilha, vizinho do direcional, repetição, janela da lista, escala e opções, sem tocar na página |
| [demo/interface.js](../demo/interface.js) | folha de estilo, foco, controle, teclado, mouse, toque, pergunta e lista longa |

Leve os dois e acerte o `import` do segundo.

## Ligar na página

A cola entre os arquivos rodou à mão no Chromium 159 (30/12/2026), solta e dentro de um iframe sem armazenamento. Os testes automáticos não a cobrem, então conte como não executado aqui. Os dois `import`, `antes = performance.now()` e as funções do jogo são seus.

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<canvas id="jogo"></canvas>
<div class="interface" id="ui">
  <section class="tela" id="titulo" hidden><button data-fecha>Jogar</button><button data-abre="opcoes">Opções</button></section>
  <section class="tela" id="pausa" hidden><button data-fecha>Continuar</button><button data-abre="opcoes">Opções</button></section>
  <section class="tela" id="opcoes" hidden><label for="volume">Volume</label><input type="range" id="volume" min="0" max="100" step="5"><button role="switch" id="tremor">Tremor da tela</button><button data-volta>Voltar</button></section>
</div>
```

```js
document.head.append(Object.assign(document.createElement('style'), { textContent: ESTILO }));
const ui = new Interface(document.getElementById('ui')), tela = (id) => document.getElementById(id);
const opcoes = new Opcoes({ volume: [80, 0, 100], tremor: [true] });
ui.raiz.addEventListener('click', ({ target: { dataset: d } }) => {
  if (d.abre) ui.abrir(tela(d.abre), { aoCancelar: () => opcoes.salvar() });   // grava ao sair, por botão, B, Start ou Esc
  if ('volta' in d) ui.voltar();
  if ('fecha' in d) ui.fecharTudo();
});
opcoes.ouvir('volume', (v) => { mestre.gain.value = v / 100; tela('volume').value = v; });
tela('volume').addEventListener('input', (e) => opcoes.mudar('volume', +e.target.value));
opcoes.ouvir('tremor', (v) => { tela('tremor').ariaChecked = v; });             // o CSS desenha a bolinha cheia ou vazia
tela('tremor').addEventListener('click', () => opcoes.mudar('tremor', !opcoes.valores.tremor));
addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat && ui.pilha.livre) ui.abrir(tela('pausa')); });   // no controle, o mesmo com o botão 9 (Start), dentro de lerEntrada()
document.addEventListener('visibilitychange', () => { if (document.hidden) { opcoes.salvar(); if (!ui.pilha.topo) ui.abrir(tela('pausa')); } });
ui.abrir(tela('titulo'), { fixa: true, pausa: false });                        // B não fecha o título; "Jogar" fecha

function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  ui.quadro(dt);                                                // sempre, com o jogo pausado ou não
  if (!ui.pilha.pausado) passoDoJogo(dt, ui.pilha.livre ? lerEntrada() : PARADO);
  desenhar(); requestAnimationFrame(quadro);
}
```

`viewport-fit=cover` é obrigatório: sem ele, `env(safe-area-inset-*)` vale zero e o recorte do celular come o menu. A `<div class="interface">` só guarda telas; o HUD fica em outra.

## Folha de estilo (testado em `demo/demo.js`)

```js demo/interface.js#estilo
export const ESTILO = `
.interface { position: fixed; inset: 0; pointer-events: none; font: calc(22px * var(--u)) / 1.35 system-ui, sans-serif; color: var(--texto);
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
```

As cores moram nas variáveis do começo. `--u` é a unidade, calculada pela classe abaixo.

## Foco e aparelhos (testado em `demo/demo.js`)

```js demo/interface.js#interface
const PAGINA = 8;                                                          // itens que L1, R1, Page Up e Page Down andam na lista
const DIRECOES = { cima: [0, -1], baixo: [0, 1], esquerda: [-1, 0], direita: [1, 0], sobe: [0, -PAGINA], desce: [0, PAGINA] };
/** Em iframe sem allow="gamepad", ou página sem https, a leitura lança erro ou não existe: o jogo segue sem controle. */
const daPagina = () => { try { return navigator.getGamepads(); } catch { return []; } };
const SETAS = { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita', PageUp: 'sobe', PageDown: 'desce' };

export class Interface {
  /** raiz: a <div class="interface"> irmã do canvas. O jogo escuta o clique no canvas, e não em window: assim o menu não atira. */
  constructor(raiz, { entrada = window, lerControles = daPagina, opcao = 1, fecham = ['Escape', 'Enter', 'NumpadEnter', 'Space'] } = {}) {
    Object.assign(this, { raiz, lerControles, opcao, fecham, aparelho: '', andou: 0, repetir: new Repetir(), antes: {}, teclas: new Set(), pilha: new Pilha(() => this.desenhar()) });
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
    const volta = topo.foco;
    (volta?.isConnected && !volta.disabled ? volta : this.botoes()[0])?.focus();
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
    if (this.fecham.includes(e.code)) this.teclas.add(e.code);             // só estas seguram o jogo: quem clica em Continuar com o W apertado já sai andando
    this.usar('teclado');
    if (!this.pilha.topo || e.target.matches?.('input[type="text"], textarea')) return;
    if (e.key in SETAS) { e.preventDefault(); this.andar(SETAS[e.key]); }  // senão a página rola junto
    if (e.key === 'Escape' && !e.repeat && !this.abriu) this.voltar();      // o Esc que abriu a pausa chega aqui também, e não pode fechá-la
    if (e.key === 'Enter' && e.repeat) return void e.preventDefault();     // senão, segurar Enter aperta o botão de novo a cada repetição
    if (e.key === 'Enter' && this.ativo?.matches(':not(button, input)')) this.ativo.click();
  }
  /** Chame em todo requestAnimationFrame, com o jogo pausado ou não: o navegador não avisa quando um botão do controle é apertado. */
  quadro(dt) {
    const controles = [...this.lerControles()].filter(Boolean), aperta = (n) => controles.some((c) => c.buttons[n]?.pressed), eixo = (n) => controles.reduce((s, c) => s + (c.axes[n] ?? 0), 0);
    const direcao = aperta(12) || eixo(1) < -0.5 ? 'cima' : aperta(13) || eixo(1) > 0.5 ? 'baixo' : aperta(14) || eixo(0) < -0.5 ? 'esquerda' : aperta(15) || eixo(0) > 0.5 ? 'direita' : aperta(4) ? 'sobe' : aperta(5) ? 'desce' : '';
    const agora = { a: aperta(0), b: aperta(1) || aperta(9) }, novo = (k) => agora[k] && !this.antes[k];   // B e Start voltam. Quem abre a pausa com Start é o jogo
    if (direcao || agora.a || agora.b) this.usar('controle');
    if (this.repetir.passo(direcao, dt) && this.pilha.topo) this.andar(direcao);
    if (this.pilha.topo && novo('a')) this.ativo?.click();
    else if (this.pilha.topo && novo('b')) this.voltar();
    this.antes = agora; this.abriu = false;
    this.pilha.quadro(agora.a || agora.b || this.teclas.size > 0);
  }
}
```

- `ui.abrir(el, { sobre, fixa, pausa: false })`. `ui.pilha.livre` diz se o jogo pode ler a entrada. Outra tecla sua fecha menu? Acrescente o `code` dela em `fecham`, no construtor: só essas precisam ser soltas antes de o jogo voltar. `ui.fecharTudo()` fecha até a tela fixa: use em "Jogar", em "Continuar" e antes de trocar de fase.
- `if (await ui.perguntar('Apagar o save 2? Não dá para desfazer.', 'Apagar')) apagar()`.
- O evento `aparelho`, na raiz, diz quando trocar os ícones de botão.
- Outro componente que anda por dentro (abas, mapa, grade) escuta `andar`, com a direção em `e.detail`, e chama `preventDefault()` quando usou o movimento. L1, R1, Page Up e Page Down chegam como 8 passos, e fora de quem escuta não fazem nada. A lista longa faz isso.

## Lista longa (testado em `demo/demo.js`)

```js demo/interface.js#lista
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
```

`altura` é em unidades, como a do botão: em 3440×1440, 48 viram 96 pixels, e a lista se refaz quando a janela muda. `preencher(linha, i, marcado)` roda a cada rolagem. Comprou, vendeu ou filtrou? `lista.mudar(itens.length)`: ela aguenta zero. O estilo da linha marcada sai de `[aria-selected="true"]`. O elemento da lista precisa de altura (`height`, ou uma linha `1fr` da grade).

**Mochila em grade:** `colunas: 5`. Para mudar um item de lugar, `escolher` guarda a casa no primeiro A e troca com a do segundo: pega, anda, solta. Serve a controle, dedo e mouse, e dispensa o arrastar.

## A lógica (testado em `scripts/menu.mjs`)

```js scripts/menu.mjs#pilha
/** Pilha de telas. Pausa, foco e trava do jogo saem daqui, e não de cada tela. aoMudar(camadas) desenha. */
export class Pilha {
  constructor(aoMudar = () => {}) { Object.assign(this, { camadas: [], livre: true, aoMudar }); }
  get topo() { return this.camadas.at(-1); }
  get pausado() { return this.camadas.some((c) => c.pausa); }            // nenhuma tela mexe na pausa sozinha
  get visiveis() { return this.camadas.slice(this.camadas.findLastIndex((c) => !c.sobre)); }
  abrir(tela, { sobre = false, fixa = false, pausa = true, foco = null, aoCancelar } = {}) {
    if (this.topo) this.topo.foco = foco;                                  // de onde a pessoa saiu
    this.camadas.push({ tela, sobre, fixa, pausa, foco: null, aoCancelar });
    this.livre = false;
    this.aoMudar(this);
  }
  voltar(confirmou = false) {
    if (!this.topo || this.topo.fixa) return;
    const c = this.camadas.pop();
    this.aoMudar(this);
    if (!confirmou) c.aoCancelar?.();
  }
  /** "Jogar" no título (fecha até a tela fixa), "Continuar" na pausa e troca de fase. Pergunta aberta conta como cancelada. */
  fecharTudo() {
    const fechadas = this.camadas.splice(0);
    if (fechadas.length) this.aoMudar(this);
    for (const c of fechadas) c.aoCancelar?.();
  }
  /** A cada quadro. O jogo só lê a entrada com livre em true: o B que fechou o menu precisa ser solto antes. */
  quadro(botaoApertado) { if (!this.camadas.length && !botaoApertado) this.livre = true; }
}
```

```js scripts/menu.mjs#vizinho
/** Para onde o direcional leva o foco. caixas: o getBoundingClientRect() de cada botão. Devolve o índice, ou o próprio quando não há nada daquele lado. */
export function vizinho(caixas, atual, [dx, dy]) {
  const a = caixas[atual];
  if (!a) return caixas.length ? 0 : -1;                                   // o foco se perdeu: volta ao primeiro
  let melhor = atual, menor = Infinity;
  caixas.forEach((b, i) => {
    const vx = b.x + b.width / 2 - a.x - a.width / 2, vy = b.y + b.height / 2 - a.y - a.height / 2;
    const frente = vx * dx + vy * dy;
    if (i === atual || frente <= 1) return;
    // Distância de lado entre as bordas, e não entre os centros: botão largo embaixo de coluna estreita continua sendo "embaixo".
    const lado = dx ? Math.max(0, Math.abs(vy) - (a.height + b.height) / 2) : Math.max(0, Math.abs(vx) - (a.width + b.width) / 2);
    const custo = frente + lado * 3;
    if (custo < menor) { menor = custo; melhor = i; }
  });
  return melhor;
}
```

```js scripts/menu.mjs#repetir
/** Segurar o direcional: anda uma vez, espera 0,4 s e repete 10 vezes por segundo. */
export class Repetir {
  constructor(atraso = 0.4, cada = 0.1) { Object.assign(this, { atraso, cada, direcao: '', espera: 0 }); }
  passo(direcao, dt) {
    if (direcao !== this.direcao) { this.direcao = direcao; this.espera = this.atraso; return !!direcao; }
    this.espera -= dt;
    if (!direcao || this.espera > 0) return false;
    this.espera += this.cada;
    return true;
  }
}
```

```js scripts/menu.mjs#janela
/** Quais linhas de uma lista longa existem na página. Todas têm a mesma altura. */
export function janela(total, altura, rolagem, visivel, folga = 2) {
  const de = Math.max(0, Math.floor(rolagem / altura) - folga);
  return { de, ate: Math.min(total, Math.ceil((rolagem + visivel) / altura) + folga), inteira: total * altura };
}
/** Rolagem que deixa o item i inteiro à vista, mexendo o mínimo. */
export const rolarAte = (i, altura, rolagem, visivel) => Math.min(i * altura, Math.max(rolagem, (i + 1) * altura - visivel));
```

```js scripts/menu.mjs#unidade
/** Pixels de CSS por unidade da interface. No celular é 1 (o CSS já vem em pontos); no monitor, o desenho de 1280x720 cresce até encostar. */
export function unidade(largura, altura, opcao = 1) {
  const maior = Math.max(largura, altura), menor = Math.min(largura, altura);
  return Math.min(Math.max(1, Math.min(maior / 1280, menor / 720)) * opcao, menor / 320);   // a opção "interface grande" não expulsa botões
}
```

```js scripts/menu.mjs#opcoes
/** Opções que valem na hora, sobrevivem ao fechar e aguentam arquivo velho. regras: { volume: [80, 0, 100], tremor: [true] } */
export class Opcoes {
  /** guarda é uma função: com o armazenamento bloqueado, só escrever "localStorage" já lança erro. */
  constructor(regras, guarda = () => localStorage, chave = 'opcoes') {
    Object.assign(this, { regras, guarda, chave, ouvintes: {}, valores: {} });
    let lido = {};
    try { lido = JSON.parse(guarda().getItem(chave)) ?? {}; } catch { /* armazenamento bloqueado no iframe do portal, ou texto estragado: padrões */ }
    for (const k in regras) this.valores[k] = this.aceitar(k, lido[k]);
  }
  aceitar(k, v) {
    const [padrao, min, max] = this.regras[k];
    if (typeof v !== typeof padrao || Number.isNaN(v)) return padrao;
    return min === undefined ? v : Math.min(max, Math.max(min, v));
  }
  ouvir(k, fn) { this.ouvintes[k] = fn; fn(this.valores[k]); }              // aplica já o valor salvo, antes da primeira tela
  mudar(k, v) { this.valores[k] = this.aceitar(k, v); this.ouvintes[k]?.(this.valores[k]); }
  salvar() { try { this.guarda().setItem(this.chave, JSON.stringify(this.valores)); return true; } catch { return false; } } // ao fechar a tela e em visibilitychange
}
```

## Conferir

- Nas ferramentas do navegador, ligue o modo de aparelho em 390×844 e em 844×390.
- `document.querySelectorAll('.lista [role=option]').length` com mil itens: até 20.
- Com uma pergunta aberta, aperte Tab várias vezes: o foco não chega à tela de baixo.

## Só na web

- **`:focus-visible` some no controle.** Medido no Chromium 159: depois de um clique em um botão, `focus()` chamado por código não acende `:focus-visible`. Por isso o anel depende de `data-aparelho`, que esta classe mantém.
- **`display: grid` na tela vence o atributo `hidden`,** e o menu fechado continua aparecendo. A linha `.tela[hidden]` corrige.
- **O clique no menu também atira,** se o jogo escuta `pointerdown` em `window`. Escute no canvas.
- **Tecla que nunca é solta.** O macOS não avisa que a letra subiu se o Cmd estava apertado (conhecimento; não medido). Quem espera *todas* as teclas subirem trava o jogo: espere só as que fecham menu.
- **Barra em página `dir="rtl"`:** o máximo fica à esquerda. `stepUp()` na seta da direita move o marcador para o lado contrário; `andar()` cuida disso.
- **Esc com o mouse preso** só solta o mouse; a tecla pode nem chegar à página. Abra a pausa em `pointerlockchange`, quando `document.pointerLockElement` virar nulo (conhecimento; não medido).
- **O navegador não avisa quando um botão do controle é apertado.** É preciso ler `navigator.getGamepads()` em cada quadro, e ele só aparece depois do primeiro aperto.
- **Botão com `disabled` não recebe foco,** e a pessoa não descobre o motivo. Para explicar ("Faltam 30 moedas"), use `aria-disabled="true"`, com o mesmo visual, e ignore o clique. Deixe `disabled` para o pedido que está em andamento.
- **Armazenamento bloqueado lança erro só de escrever `localStorage`,** antes de qualquer `getItem`. É comum em jogo embutido em portal. Por isso `Opcoes` recebe uma função.
- **`<select>` não abre pelo controle.** Use uma lista de botões, ou um botão que passa ao próximo valor.
- **Tela cheia e som pedidos pelo controle** podem ser recusados, porque o navegador exige um gesto na página. Trate a promessa recusada e peça um clique ou toque.
- **`100vh` no celular** inclui a barra do navegador. Com `position: fixed; inset: 0`, como aqui, o tamanho é o que se vê.
