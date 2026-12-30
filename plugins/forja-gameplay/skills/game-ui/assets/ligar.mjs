// O mesmo jogo de brinquedo com a versão completa: pilha de telas, opções e a entrada de input-handling. scripts/juntas.mjs --teste joga nele.
import { ESTILO, Interface } from '../demo/interface.js';
import { Opcoes } from '../scripts/menu.mjs';
import { Entrada, TELA_DE_TOQUE } from '../../input-handling/scripts/entrada.mjs';

const jogo = window.jogo = { partidas: 0, pulos: 0, passos: 0, soltos: 0, x: 0, volume: 0, fim: false, get tela() { return ui.pilha.topo?.tela.id ?? 'jogo'; }, get livre() { return ui.pilha.livre; } };   // os dois últimos são para o teste
const passoDoJogo = () => { jogo.passos++; jogo.pulos += entrada.consumir('pular'); jogo.soltos += !entrada.segura('pular'); jogo.x += entrada.lado(); };
const novaPartida = () => { jogo.partidas++; jogo.fim = false; }, desenhar = () => {}, volumeGeral = (v) => { jogo.volume = v; };

// trecho: ligar
const MENUS = `<div class="interface" id="ui">
  <section class="tela" id="titulo" hidden><button data-comeca>Jogar</button><button data-abre="opcoes">Opções</button></section>
  <section class="tela" id="pausa" hidden><button data-fecha>Continuar</button><button data-abre="opcoes">Opções</button></section>
  <section class="tela" id="opcoes" hidden><label for="volume">Volume</label><input type="range" id="volume" min="0" max="100" step="5"><button role="switch" id="tremor">Tremor da tela</button><button data-volta>Voltar</button></section>
  <section class="tela" id="fim" hidden><button data-comeca>De novo</button></section>
</div>`;
document.head.append(Object.assign(document.createElement('style'), { textContent: ESTILO }));
document.body.insertAdjacentHTML('beforeend', TELA_DE_TOQUE + MENUS);
const tela = (id) => document.getElementById(id), ui = new Interface(tela('ui'));
const entrada = new Entrada(7, { livre: () => ui.pilha.livre }).ligar(window).ligarToque(tela('toque'));   // com menu aberto, as teclas são dele
const opcoes = new Opcoes({ volume: [80, 0, 100], tremor: [true] });
ui.raiz.addEventListener('click', ({ target: { dataset: d } }) => {
  if (d.abre) ui.abrir(tela(d.abre), { aoCancelar: () => opcoes.salvar() });       // grava ao sair, por botão, B, Start ou Esc
  if ('volta' in d) ui.voltar();
  if ('comeca' in d) novaPartida();
  if ('comeca' in d || 'fecha' in d) ui.fecharTudo();
});
opcoes.ouvir('volume', (v) => { volumeGeral(v / 100); tela('volume').value = v; });
tela('volume').addEventListener('input', (e) => opcoes.mudar('volume', +e.target.value));
opcoes.ouvir('tremor', (v) => { tela('tremor').ariaChecked = v; });                // o CSS desenha a bolinha cheia ou vazia
tela('tremor').addEventListener('click', () => opcoes.mudar('tremor', !opcoes.valores.tremor));
document.addEventListener('visibilitychange', () => opcoes.salvar());
ui.abrir(tela('titulo'), { fixa: true, pausa: false });                            // B não fecha o título; "Jogar" fecha

const DT = 1 / 60;
let antes = performance.now(), sobra = 0;
function quadro(agora) {
  const dt = Math.min(0.1, (agora - antes) / 1000); antes = agora;
  ui.quadro(dt); entrada.lerControle();                                            // sempre, com o jogo pausado ou não
  if (entrada.consumir('pausar')) ui.abrir(tela('pausa'));                         // Esc, P, Start, o botão da tela, foco perdido e controle desligado
  if (!ui.pilha.pausado) for (sobra += dt; sobra >= DT; sobra -= DT) { passoDoJogo(DT); entrada.fimDoPasso(); }
  if (jogo.fim && !ui.pilha.topo) ui.abrir(tela('fim'), { fixa: true, espera: 0.7 });   // abriu sozinha: sem a espera, o último pulo aperta "De novo"
  desenhar(); requestAnimationFrame(quadro);
}
requestAnimationFrame(quadro);
// fim: ligar
