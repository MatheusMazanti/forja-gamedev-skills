// O laço de um jogo de corrida: entrada, carro, muro, volta e rival. É a página que scripts/volante.mjs --teste dirige com tecla e dedo de verdade.
// trecho: laco
import { Entrada } from '../../input-handling/scripts/entrada.mjs';
import { DIRIGIR, TELA_DE_VOLANTE, Volante } from '../scripts/volante.mjs';
import { PADRAO, passo, comandar, deriva, noMundo } from '../scripts/carro.mjs';
import { EXEMPLO, preparar, largar, avancar, parede, noPiso, pilotar, desencalhar } from '../scripts/pista.mjs';
import { baterNoMuro, baterCarros } from '../scripts/batida.mjs';

let pausado = false;
document.body.insertAdjacentHTML('beforeend', TELA_DE_VOLANTE);
const area = document.getElementById('toque'), entrada = new Entrada(7, { acoes: DIRIGIR }).ligar(window).ligarToque(area), volante = new Volante(entrada).ligarToque(area);
const pista = preparar(EXEMPLO), carro = largar(pista, 0, -2.5), rival = largar(pista, 10, 2.5), DT = 1 / 60;
let sobra = 0, antes = performance.now();

function andar(c, comandos) {                                 // o mesmo caminho para gente e para o rival
  const p = noPiso(pista, c.i, PADRAO);                       // a aderência do piso onde ele está
  passo(c, comandar(c, comandos, p), p, DT);
  faisca(baterNoMuro(c, parede(pista, c)));                   // 2,5 m além do asfalto
  avancar(pista, c);                                          // c.andou ÷ pista.total é a volta, e serve para a colocação
}
function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  entrada.lerControle();
  if (entrada.consumir('pausar')) abrirPausa();               // Esc, Start, foco perdido e controle desligado
  const comandos = volante.ler(dt);                           // por quadro, e não por passo: é gente
  if (!pausado) for (sobra += dt; sobra >= DT; sobra -= DT) {
    andar(carro, comandos);
    andar(rival, pilotar(rival, pista, noPiso(pista, rival.i, PADRAO), { habilidade: 0.9 }));
    desencalhar(rival, pista, DT);                            // de frente para o muro, ele não sabe dar ré
    faisca(baterCarros(carro, rival));                        // depois que todos andaram, um par de cada vez
    entrada.fimDoPasso();
  }
  desenhar(carro, rival, noMundo(carro), Math.abs(deriva(carro)) > 15); // a câmera quer a velocidade nos eixos do mundo; pneu e fumaça, a derrapagem
  requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);
// fim: laco

// No lugar do que é do jogo:
let batidas = 0;
const abrirPausa = () => { pausado = true; };
const faisca = (forca) => { if (forca > 2) batidas++; };
const desenhar = (carro, rival, camera, derrapando) => { Object.assign(jogo, { camera, derrapando }); };
const jogo = window.jogo = { entrada, volante, carro, rival, pista, get batidas() { return batidas; }, get pausado() { return pausado; } };
