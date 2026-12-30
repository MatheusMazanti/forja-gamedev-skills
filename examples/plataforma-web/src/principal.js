// Liga as partes: entrada → simulação em passo fixo → eventos → som, faíscas e telas. As regras estão em sim.js, e nenhuma aqui.
import { PASSO } from './ajustes.js';
import { FASE } from './fase.js';
import { lerFase } from './mapa.js';
import { novaPartida, passo } from './sim.js';
import { Cena } from './cena.js';
import { Dicas } from './dicas.js';
import { Entrada, ANDAR } from './entrada.js';
import { Som } from './som.js';
import { Telas } from './telas.js';
import { IDIOMAS, escolherIdioma } from './textos.js';
import { ler, gravar } from './guarda.js';

const PARADO = { direcao: 0, apertou: false, segura: false };
const LIMITE = 5;                                  // passos por quadro: depois de uma travada, o jogo atrasa em vez de saltar

const mapa = lerFase(FASE), cena = new Cena(document.getElementById('tela'), mapa), som = new Som(), dicas = new Dicas();
const opcoes = ler({ suave: matchMedia('(prefers-reduced-motion: reduce)').matches });
if (!IDIOMAS.includes(opcoes.idioma)) opcoes.idioma = escolherIdioma(navigator.languages);

let modo = 'titulo', e, antes, sobra = 0, relogioAntes = 0, solto = true, esperaFinal = 0;

const guardar = () => ({ x: e.cao.x, y: e.cao.y, inimigos: e.inimigos.map((i) => [i.x, i.alto ?? 0]) });
function comecar() {
  e = novaPartida(mapa); antes = guardar(); sobra = esperaFinal = 0;
  cena.zerar(); cena.camera.cortar(e.cao); dicas.zerar(); som.hora(false);
}
function jogar() { modo = 'jogando'; solto = false; telas.fechar(); som.abaixar(false); }
function pausar(soPausar = false) {
  if (modo === 'jogando') { modo = 'pausa'; telas.abrir('pausa'); som.abaixar(true); } else if (modo === 'pausa' && !soPausar) jogar();
}
function escolher(acao) {
  som.ligar(); som.sentir({ tipo: 'botao' });
  if (acao === 'pausar') return pausar();
  if (acao === 'recomecar') comecar();
  jogar();
}
function aplicar() { cena.suave = opcoes.suave; som.volume('musica', +opcoes.musica); som.volume('efeitos', +opcoes.efeitos); }
function terminar() {
  const recorde = !opcoes.melhor || e.tempo < opcoes.melhor;
  if (recorde) opcoes.melhor = e.tempo;
  gravar(opcoes); modo = 'fim'; som.abaixar(true);
  telas.final({ tempo: e.tempo, melhor: opcoes.melhor, recorde, moedas: e.moedas, total: mapa.moedas.length, sustos: e.sustos });
}

const telas = new Telas(opcoes, { aoEscolher: escolher, aoMudar() { aplicar(); gravar(opcoes); } });
const entrada = new Entrada({
  andar: document.getElementById('andar'), pular: document.getElementById('pular'), aoPausar: pausar,
  aoTrocarAparelho(qual) { document.body.dataset.aparelho = qual; },
});
for (const gesto of ['pointerup', 'keydown']) addEventListener(gesto, () => som.ligar());
addEventListener('keydown', (ev) => { if (modo === 'titulo' && ANDAR.includes(ev.code)) jogar(); });   // apertou a seta no título: já quer jogar
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(true); som.calar(document.hidden); });
addEventListener('blur', () => pausar(true));
new ResizeObserver(() => { cena.medir(); if (e) cena.camera.cortar(e.cao); }).observe(cena.tela);

/** Um passo da simulação. Só o jogo aberto recebe os botões, e só depois que a pessoa soltar o que fechou o menu. */
function simular() {
  const lida = entrada.intencao();
  if (!solto) lida.apertou = lida.segura = false;
  if (!entrada.pulando) solto = true;
  antes = guardar();
  passo(e, mapa, modo === 'jogando' ? lida : PARADO, PASSO);
}
function avisar(eventos) {
  for (const ev of eventos) {
    cena.sentir(ev); som.sentir(ev); dicas.sentir(ev);
    if (ev.tipo === 'voltou') antes = guardar();                       // sem isto, a interpolação risca o cão pela tela
    if (ev.tipo === 'fim') esperaFinal = 1.6;
  }
}
function quadro(agora) {
  const dt = Math.min(0.25, (agora - relogioAntes) / 1000); relogioAntes = agora;
  const menu = entrada.lerControle();
  if (telas.aberta) { if (menu.vertical) telas.andar(menu.vertical); if (menu.confirma) telas.confirmar(); if (menu.volta) pausar(); }
  if (modo !== 'pausa') {
    cena.pausa -= dt;
    sobra += cena.pausa > 0 ? dt * 0.05 : dt;                          // o tempo segura um instante no pisão e no susto
    for (let n = 0; sobra >= PASSO - 1e-9 && n < LIMITE; n++) { simular(); sobra -= PASSO; }
    if (sobra >= PASSO) sobra = 0;
    avisar(e.eventos.splice(0));                                       // uma vez por quadro, depois de todos os passos
    if (esperaFinal > 0 && (esperaFinal -= dt) <= 0) terminar();
  }
  cena.quadro(e, antes, Math.max(0, sobra / PASSO), modo === 'pausa' ? 0 : dt);
  if (modo === 'jogando') dicas.pintar(cena, e, entrada.aparelho, dt);
  telas.placar(e.moedas, e.tempo);
  requestAnimationFrame(quadro);
}

cena.medir(); comecar(); aplicar(); telas.abrir('titulo');
if (matchMedia('(pointer: coarse)').matches) entrada.usar('toque');
if (new URLSearchParams(location.search).has('teste')) {                // só com ?teste no endereço: testar-navegador.mjs lê e adianta a partida por aqui
  window.__jogo = {
    estado: () => e, modo: () => modo, som, cena,
    adiantar(entradas) {
      comecar(); for (const i of entradas) { passo(e, mapa, i, PASSO); cena.camera.quadro(e.cao, PASSO); }
      e.eventos.length = 0; dicas.pulou = true; antes = guardar();
    },
  };
}
requestAnimationFrame((agora) => { relogioAntes = agora; quadro(agora); });
