// Um jogo de brinquedo com telas.mjs e a entrada de input-handling. scripts/juntas.mjs --teste joga nele com eventos de verdade.
import { Telas, TELAS } from './telas.mjs';
import { Entrada, TELA_DE_TOQUE } from '../../input-handling/scripts/entrada.mjs';

const jogo = window.jogo = { partidas: 0, pulos: 0, passos: 0, soltos: 0, x: 0, fim: false, get tela() { return telas.aberta?.id ?? 'jogo'; }, get livre() { return telas.livre; } };   // os dois últimos são para o teste
const novaPartida = () => { jogo.partidas++; jogo.fim = false; };
const passoDoJogo = () => { jogo.passos++; jogo.pulos += entrada.consumir('pular'); jogo.soltos += !entrada.segura('pular'); jogo.x += entrada.lado(); };
const desenhar = () => {};

// trecho: jogo
document.body.insertAdjacentHTML('beforeend', TELA_DE_TOQUE + TELAS);
const telas = new Telas((nome, de) => { if (nome === 'jogo' && de !== 'pausa') novaPartida(); });
const entrada = new Entrada(7, { livre: () => telas.livre }).ligar(window).ligarToque(document.getElementById('toque'));   // com tela aberta, as teclas são dela
const DT = 1 / 60;
let sobra = 0, antes = performance.now();
function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  telas.quadro(); entrada.lerControle();                     // sempre, com tela aberta ou não
  if (entrada.consumir('pausar')) telas.ir('pausa');         // abra por aqui, e não em um keydown: o mesmo Esc fecharia a tela
  if (telas.livre) for (sobra += dt; sobra >= DT; sobra -= DT) { passoDoJogo(DT); entrada.fimDoPasso(); }   // e não !telas.aberta: com o Esc ainda preso, o pulo que estava no ar perderia o botão
  if (jogo.fim && !telas.aberta) telas.ir('fim');
  desenhar(); requestAnimationFrame(quadro);
}
telas.ir('titulo'); requestAnimationFrame(quadro);
// fim: jogo
