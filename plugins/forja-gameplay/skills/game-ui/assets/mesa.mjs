// Um jogo de cartas de brinquedo, jogado pela interface: mão, tabuleiro, prévia, passar a vez e pausa. scripts/mesa.mjs --teste joga nele com eventos de verdade.
import { ESTILO, Interface } from '../demo/interface.js';
import { ESTILO_DA_MAO, ligarMao } from './mao.mjs';

const NOMES = ['Golpe', 'Escudo', 'Cura', 'Fogo', 'Gelo', 'Raio', 'Vento', 'Pedra', 'Luz', 'Sombra'];
const jogo = window.jogo = { usadas: [], recusa: '', turnos: 0, get tela() { return ui.pilha.topo.tela.id; }, get pausado() { return ui.pilha.pausado; } };   // para o teste
/** A regra do seu jogo: devolve false quando a carta não pode sair agora. alvo: o que estava embaixo de onde a pessoa a soltou. */
const jogar = (id, alvo) => { if (jogo.recusa === id) { jogo.aoRecusar?.(); return false; } jogo.usadas.push(alvo ? `${id}>${alvo}` : id); return true; };
const oQueFaz = (id) => `${NOMES[id]}: ${+id + 3} de dano`, passarAVez = () => { jogo.turnos++; };

// trecho: mesa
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
// fim: mesa

for (let id = 0; id < 7; id++) comprar(id);
Object.assign(jogo, { comprar, limpar() { el('mao').replaceChildren(); jogo.usadas = []; } });
