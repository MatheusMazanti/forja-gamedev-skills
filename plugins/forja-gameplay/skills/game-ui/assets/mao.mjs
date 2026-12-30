// Mão de cartas e tabuleiro: a tela de jogo que se joga pela interface, em uma tela de demo/interface.js. scripts/mesa.mjs --teste joga nela com eventos de verdade.
import { podeFocar } from '../demo/interface.js';

// trecho: mao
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
// fim: mao
