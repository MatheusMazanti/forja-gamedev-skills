# Mão de cartas e tabuleiro na web

**Prova:** executado no Chromium 159, em `scripts/mesa.mjs --teste`: uma mão jogada com dedo, mouse, teclado e controle, deitada em 844×390 e em pé em 390×844.

Precisa da versão completa dos menus ([web-completa.md](web-completa.md)), que traz foco, setas, controle e a pausa por cima. Copie também [assets/mao.mjs](../assets/mao.mjs) e acerte os `import`.

| Aparelho | Ver a carta | Usar | Desistir |
|---|---|---|---|
| mouse | passar por cima | clique, ou arrastar para fora da mão | soltar em cima da mão |
| dedo | um toque, ou escorregar de lado | outro toque, ou arrastar para fora da mão | soltar em cima da mão |
| controle e teclado | direcional ou setas | A, Enter ou Espaço | – |

## A mesa (testado em `scripts/mesa.mjs`)

`jogar`, `oQueFaz`, `passarAVez` e `NOMES` são do seu jogo. `jogar` devolve falso quando a carta não pode sair, e ela volta sozinha para a mão:

```js assets/mesa.mjs#mesa
document.head.append(Object.assign(document.createElement('style'), { textContent: `${ESTILO}${ESTILO_DA_MAO}
.mesa { align-content: stretch; overflow: hidden; grid-template: "previa passar" auto "alvos alvos" 1fr "mao mao" auto / 1fr auto; }
.tela.mesa > * { max-width: none; } .mesa .mao { grid-area: mao; } #previa { grid-area: previa; } #alvos { grid-area: alvos; justify-self: center; width: auto; }
.mesa #passar { grid-area: passar; width: auto; }                       /* a prévia fica em cima: embaixo, o dedo e a carta marcada a cobrem */
.folha { padding: 12px; border-radius: 10px; background: #f2e8d0; color: #2a2018; text-align: start; box-shadow: 0 2px 10px rgb(0 0 0 / 0.5); }` }));
document.body.insertAdjacentHTML('beforeend', `<div class="interface" id="ui">
  <section class="tela mesa" id="mesa" hidden><div class="mao" id="mao"></div><button id="passar">Passar a vez</button><p id="previa"></p><div id="alvos"><button data-alvo="lobo">Lobo</button></div></section>
  <section class="tela" id="pausa" hidden><button data-volta>Continuar</button></section>
</div>`);
const el = (id) => document.getElementById(id), ui = new Interface(el('ui'));
ligarMao(el('mao'), {
  vazia: el('passar'),
  mostrar(carta) { el('previa').textContent = oQueFaz(carta.dataset.carta); },     // sem isto, no toque ninguém sabe o que a carta faz antes de usar
  usar(carta, ponto) {
    const alvo = ponto && document.elementsFromPoint(...ponto).find((x) => x.dataset.alvo)?.dataset.alvo;
    if (jogar(carta.dataset.carta, alvo)) carta.remove();                          // a que voa até o alvo é uma cópia, fora da mão: botão que ainda anima aceita o segundo toque
  },
});
const comprar = (id) => el('mao').insertAdjacentHTML('beforeend', `<button data-carta="${id}" aria-label="${oQueFaz(id)}"><div class="folha">${NOMES[id]}</div></button>`);
el('passar').addEventListener('click', passarAVez);
el('pausa').addEventListener('click', ({ target }) => { if ('volta' in target.dataset) ui.voltar(); });   // e não fecharTudo(), que fecharia a mesa
ui.abrir(el('mesa'), { fixa: true, pausa: false, aoPedirPausa: () => ui.abrir(el('pausa')) });            // a mesa é a tela de baixo da pilha: foco, setas, repetição e controle já vêm dela
let antes = performance.now();
requestAnimationFrame(function quadro(agora) { ui.quadro(Math.min(0.1, (agora - antes) / 1000)); antes = agora; requestAnimationFrame(quadro); });
```

- **A mão vem primeiro no HTML,** e a grade a põe embaixo: o foco nasce no primeiro botão da página, e o controle já começa na carta.
- **A prévia fica em cima, e não embaixo:** ali o dedo e a carta marcada a cobrem.
- **Comprar carta** é pôr um `<button data-carta>` na caixa. A mão se arruma sozinha, também quando a tela gira.
- **Carta que precisa de alvo, sem arrastar:** se `ponto` for nulo e houver mais de um alvo, guarde a carta e leve o foco ao primeiro `data-alvo`. O clique nele completa a jogada, com qualquer aparelho.

## A mão (testado em `scripts/mesa.mjs`)

```js assets/mao.mjs#mao
export const ESTILO_DA_MAO = `
.mao { position: relative; isolation: isolate; }
.mao, .tabuleiro { touch-action: none; }                            /* senão arrastar vira rolagem, e o navegador cancela o dedo */
.interface .mao button { position: absolute; bottom: 0; min-height: 0; padding: 0; background: none; }
.interface :is(.mao, .tabuleiro) button:active { transform: none; } /* a casa não se mexe */
.interface .mao button:focus { outline: none; box-shadow: none; }
.folha { position: absolute; bottom: 0; left: 50%; box-sizing: border-box; width: calc(156px * var(--u)); height: calc(216px * var(--u)); pointer-events: none;
  transform-origin: 50% 100%; transform: translate(calc(-50% + var(--x, 0px)), var(--y, 0px)) scale(var(--k, 1)); transition: transform 0.12s; }
.mao button:focus .folha { z-index: 1; --k: 1.05; }                 /* a marcada volta ao tamanho em que foi desenhada, por cima das vizinhas */
.mao .leva .folha { transition: none; }
.interface:is([data-aparelho="controle"], [data-aparelho="teclado"]) .mao button:focus .folha { outline: calc(3px * var(--u)) solid var(--foco); outline-offset: calc(2px * var(--u)); }
`;

/** Onde fica cada carta, em pixels. A mão toma no máximo 40% da altura da tela, e as cartas se cobrem quando não cabem na largura.
 *  desenho: a carta no tamanho em que foi desenhada, que é o da marcada. */
export function leque(quantas, largura, tela, desenho) {
  const k = Math.min(1, tela * 0.4 / desenho[1]), w = desenho[0] * k, passo = Math.min(w * 1.05, (largura - w) / Math.max(1, quantas - 1));
  return { k, largura: w, altura: desenho[1] * k, passo, de: (largura - w - passo * (quantas - 1)) / 2 };
}

/** Liga a mão (ou o tabuleiro) a mouse, dedo, controle e teclado.
 *  caixa: <div class="mao"> com um <button data-carta="id"><div class="folha">…</div></button> por carta. O botão é a casa, que fica parada: se subisse junto com a folha, o mouse ficaria embaixo dela, ela desceria, e a tela piscaria.
 *  mostrar(carta): a marcada mudou. Escreva o que ela vai fazer.
 *  usar(carta, ponto): a pessoa confirmou. ponto é onde soltou, [x, y], ou null com clique, segundo toque, A e Enter. Valeu? Tire o botão da caixa na hora. Não valeu? Não faça nada, e a carta volta.
 *  vazia: o botão que fica com o foco quando a mão acaba. tabuleiro: os botões são casas ou peças, no lugar que o seu CSS der, e o arrasto vale para qualquer lado. */
export function ligarMao(caixa, { mostrar, usar, vazia, tabuleiro = false }) {
  const cartas = () => [...caixa.querySelectorAll('[data-carta]')], marcar = (carta) => carta.focus({ preventScroll: true });
  let lugar = 0, vista = null, dedo = null;                                // vista: a carta que o primeiro toque mostrou
  const arrumar = () => {
    if (tabuleiro) return;
    const u = parseFloat(getComputedStyle(caixa).getPropertyValue('--u')), lista = cartas(), l = leque(lista.length, caixa.clientWidth, caixa.closest('.tela').clientHeight, [156 * u, 216 * u]);
    caixa.style.height = `${l.altura}px`;
    lista.forEach((c, i) => { c.style.cssText = `left: ${l.de + l.passo * i}px; width: ${l.largura}px; height: ${l.altura}px; --k: ${l.k}`; });
  };
  new ResizeObserver(arrumar).observe(caixa.closest('.tela'));
  let velhas = [];
  new MutationObserver(() => {
    arrumar();
    const lista = cartas(), nova = document.activeElement === vazia && !lista.some((c) => velhas.includes(c)); velhas = lista;
    if (!nova && document.activeElement !== document.body || !podeFocar()) return;   // a carta que saiu levou o foco: ele passa para a que ficou no lugar dela, e não para a primeira
    (lista[nova ? 0 : Math.min(lugar, lista.length - 1)] ?? vazia).focus({ preventScroll: true });   // nova: a mão inteira veio agora, e quem passou a vez está no botão: o segundo A passaria de novo
  }).observe(caixa, { childList: true });
  caixa.addEventListener('focusin', (e) => { lugar = cartas().indexOf(e.target); mostrar(e.target); });
  caixa.addEventListener('focusout', () => { vista = null; });
  caixa.addEventListener('click', (e) => { const carta = e.target.closest('[data-carta]'); if (carta && !e.detail) usar(carta, null); });   // A, Enter e Espaço. O clique de mouse e dedo é resolvido em pointerup

  caixa.addEventListener('pointerdown', (e) => {
    const carta = e.target.closest('[data-carta]');
    if (!carta || !e.isPrimary || e.button) return;                        // segundo dedo e botão direito não pegam carta
    dedo = { id: e.pointerId, carta, x: e.clientX, y: e.clientY, leva: false, passou: false };
    e.preventDefault();                                                    // senão, depois do toque, o navegador imita um clique e devolve o foco à carta que acabou de pedir um alvo
    caixa.setPointerCapture(e.pointerId); marcar(carta);
  });
  caixa.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo?.id) return;
    const dx = e.clientX - dedo.x, dy = e.clientY - dedo.y;
    if (!dedo.leva && (tabuleiro ? Math.hypot(dx, dy) > 12 : dy < -12 && -dy > Math.abs(dx))) { dedo.leva = true; dedo.carta.classList.add('leva'); }   // 12 px: o dedo treme
    if (dedo.leva) { dedo.carta.style.setProperty('--x', `${dx}px`); dedo.carta.style.setProperty('--y', `${dy}px`); return; }
    const outra = tabuleiro ? dedo.carta : cartas().findLast((c) => c.getBoundingClientRect().left <= e.clientX) ?? dedo.carta;
    if (outra !== dedo.carta) { Object.assign(dedo, { carta: outra, x: e.clientX, passou: true }); marcar(outra); }   // escorregar de lado passa de carta em carta: a faixa à vista pode ser mais fina que o dedo
  });
  const soltar = (e) => {
    if (e.pointerId !== dedo?.id) return;
    const { carta, leva, passou } = dedo; dedo = null;
    carta.classList.remove('leva'); carta.style.removeProperty('--x'); carta.style.removeProperty('--y');
    const fora = tabuleiro ? !dentro(carta, e) : e.clientY < caixa.getBoundingClientRect().top;
    if (e.type === 'pointercancel' || leva && !fora) return;               // o sistema tomou o dedo, ou a pessoa desistiu e soltou em cima da mão
    if (leva) usar(carta, [e.clientX, e.clientY]);
    else if (e.pointerType === 'touch' && (passou || vista !== carta)) vista = carta;   // dedo não passa por cima: o primeiro toque mostra, e o segundo confirma
    else if (!passou) usar(carta, null);
  };
  const dentro = (el, e) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  caixa.addEventListener('pointerup', soltar); caixa.addEventListener('pointercancel', soltar);
}
```

- **Outro tamanho de carta:** troque o 156 e o 216 nos dois lugares, no CSS e em `arrumar`.
- **Tabuleiro:** `<div class="tabuleiro">`, com um `<button data-carta="c3">` por casa, no lugar que o seu CSS der, e `ligarMao(caixa, { tabuleiro: true, … })`. Um toque mostra o lance, o segundo joga, e arrastar uma casa até outra chama `usar(casa, ponto)`.

## Só na web

- **O foco no botão que saiu da página vai para `<body>`,** sem evento nenhum. É por isso que a mão observa a caixa, e não o `blur`.
- **`touch-action: none` na mão.** Sem isso, arrastar a carta para cima rola a página, e o navegador manda `pointercancel`.
- **O clique que vem depois do toque** cai no que estiver embaixo do dedo, e a carta usada já saiu dali. O foco vem junto, e volta para a carta que acabou de pedir um alvo: `preventDefault()` no `pointerdown` impede. A mão resolve o dedo em `pointerup` e só aceita `click` com `detail` zero, que é o do teclado e o do controle.
- **`z-index` no botão marcado** cobre a vizinha, e o mouse pula cartas. Ponha na folha, com `pointer-events: none`.
