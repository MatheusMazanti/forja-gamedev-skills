// O laço do jogo com a entrada e o personagem de character-controller. É a página que scripts/navegador.mjs --teste joga com eventos de verdade.
import { Entrada, TELA_DE_TOQUE } from '../scripts/entrada.mjs';
import { passo, novoPersonagem, moverEmBlocos } from '../../character-controller/scripts/plataforma.mjs';

const BLOCOS = [{ x: -1e6, y: 0, l: 2e6, a: 50 }];
let pausado = false, pulou = false;
const abrirPausa = () => { pausado = true; };
/** No lugar do desenho, o que o teste lê. */
const desenhar = (p) => { window.jogo.pulos += p.pulando && !pulou; pulou = p.pulando; };

// trecho: laco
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
// fim: laco

window.jogo = { entrada, jogador, pulos: 0, get pausado() { return pausado; }, continuar() { pausado = false; } };
