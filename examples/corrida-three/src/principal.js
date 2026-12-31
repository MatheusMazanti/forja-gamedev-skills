// Liga as partes: entrada → simulação em passo fixo → recados → som, partículas e telas. Nenhuma regra da corrida mora aqui.
import { PassoFixo } from './laco.js';
import { PASSO, fantasmaEm, novaCorrida, passo, rebocar, relogio } from './sim/corrida.js';
import { pilotarDerrapando } from './sim/pilotos.js';
import { Cena } from './visual/cena.js';
import { Automatica } from './visual/automatica.js';
import { Entrada } from './entrada.js';
import { Som } from './som.js';
import { Telas } from './telas.js';
import { IDIOMAS, escolherIdioma } from './textos.js';
import { IMAGENS, comTracado, gravar, ler } from './guarda.js';

const opcoes = ler(), CAMPOS = ['x', 'z', 'ang', 'vx', 'vz', 'giro', 'esterco', 'deriva', 'agua', 'luz'];
if (!IDIOMAS.includes(opcoes.idioma)) opcoes.idioma = escolherIdioma(navigator.languages);
if (matchMedia('(pointer: coarse)').matches) document.body.dataset.aparelho = 'toque';

const som = new Som(), telas = new Telas(opcoes, agir), entrada = new Entrada(pedir);
entrada.aparelho = document.body.dataset.aparelho;
let cena;
await new Promise((pronto) => requestAnimationFrame(() => setTimeout(pronto))); // o título aparece antes de a serra ser montada, e não uma página vazia
try { cena = new Cena(document.getElementById('tela')); } catch (erro) { // sem WebGL 2: diz o motivo no lugar da página preta
  document.querySelector('#titulo .acoes').textContent = telas.t('semWebgl'); document.querySelector('#titulo .opcoes').remove(); document.body.dataset.modo = 'titulo'; throw erro;
}
const NIVEL = { baixa: 0, media: 1, alta: 2 }, automatica = new Automatica(entrada.aparelho === 'toque' ? 0 : 1, 2, (n) => cena.qualidade(n));

let modo = 'titulo', e = novaCorrida(), antes = guardar(), comandos = {}, girou = 0, juntou = false, avisou = false, espera = 0, quadroDt = 0;
const laco = new PassoFixo(() => { antes = guardar(); passo(e, comandos); }, desenhar, PASSO);

/** O estado de cada carro antes do passo: é com ele que o desenho faz a mistura. */
function guardar() { return e.carros.map((c) => Object.fromEntries(CAMPOS.map((k) => [k, c[k]]))); }
function comecar() { e = novaCorrida(); antes = guardar(); laco.acumulado = espera = 0; avisou = false; cena.cortar(); }
function mudar(m) { modo = m; telas.modo(m); }

/** O que vem do teclado, do controle e da janela. */
function pedir(acao) {
  if (!cena) return;
  if (acao === 'aparelho') telas.ajuda();
  if (acao === 'saiu' || acao === 'voltou') som.parar(acao === 'saiu'); // com a janela atrás de outra, silêncio
  if (modo === 'correndo') {
    if (['pausa', 'saiu', 'parou'].includes(acao)) mudar('pausa');
    if (acao === 'guincho' && e.tempo > 0 && !e.fim) rebocar(e);
  } else {
    if (acao === 'pausa' && modo === 'pausa') mudar('correndo');
    if (acao === 'cima' || acao === 'baixo') telas.focar(acao === 'cima' ? -1 : 1);
    if (acao === 'confirma') document.activeElement?.click?.();
  }
}
/** O que vem dos botões da página, pelo data-acao. */
function agir(acao) {
  if (!cena) return;
  som.ligar(); som.sentir({ tipo: 'botao' });
  if (acao === 'pausa') pedir('pausa');
  if (acao === 'continuar') mudar('correndo');
  if (acao === 'inicio') { comecar(); mudar('titulo'); }
  if (acao === 'correr' || acao === 'recomecar') { comecar(); mudar('correndo'); }
  if (!(acao in opcoes)) return;
  if (acao === 'imagem') opcoes.imagem = IMAGENS[(IMAGENS.indexOf(opcoes.imagem) + 1) % IMAGENS.length];
  else if (acao === 'idioma') opcoes.idioma = opcoes.idioma === 'pt' ? 'en' : 'pt';
  else opcoes[acao] = !opcoes[acao];
  aplicar(acao); gravar(opcoes); telas.traduzir();
}
function aplicar(qual) {
  som.volume('geral', +opcoes.som); som.volume('musica', +opcoes.musica); cena.calmo = opcoes.calmo;
  if (qual === 'imagem') cena.qualidade(NIVEL[opcoes.imagem] ?? automatica.nivel);
}
function ensinar() { // uma dica por corrida, e só até a pessoa conseguir uma vez
  if (juntou || avisou || e.tempo < 1) return; avisou = true;
  const botao = { toque: telas.t('derrapar'), controle: 'A' }[entrada.aparelho] ?? telas.t('espaco');
  telas.aviso(`${telas.t('dica').replace('{botao}', `<em>${botao}</em>`)}<small>${telas.t('dica2')}</small>`, 6500);
}

/** Os recados da simulação viram som, partícula e texto. */
const RECADOS = {
  conta: (ev) => telas.conta(ev.falta),
  valendo: () => telas.conta(telas.t('valendo')),
  turbo(ev) { if (ev.eu) juntou = true; },
  batida(ev) { if (ev.eu && ev.perdeu > 0.15) telas.aviso(telas.t('perdeu'), 1300); },
  reboque(ev) { antes = guardar(); if (ev.eu) { telas.aviso(telas.t('reboque'), 1300); cena.cortar(); } }, // corte: sem isto, a mistura riscaria o carro pela tela
  chegou() { if (modo === 'fim') telas.resultado(e, opcoes.volta); }, // os outros vão chegando, e a tabela se completa
  volta(ev) {
    telas.volta(ev, opcoes.volta);
    if (!opcoes.volta || ev.tempo < opcoes.volta.tempo) { opcoes.volta = comTracado(e.volta); gravar(opcoes); }
  },
};

/** alfa: quanto do próximo passo já passou, de 0 a 1. */
function desenhar(alfa) {
  for (const ev of e.eventos.splice(0)) { cena.sentir(ev); som.sentir(ev); RECADOS[ev.tipo]?.(ev); } // a fila é esvaziada uma vez por quadro, depois de todos os passos
  const carros = e.carros.map((c, i) => ({ ...c, ...Object.fromEntries(CAMPOS.map((k) => [k, antes[i][k] + (c[k] - antes[i][k]) * alfa])) })), eu = carros[0];
  eu.freio = comandos.freio > 0;
  const correndo = modo === 'correndo', vulto = eu.cruzou !== null && eu.chegou === null ? fantasmaEm(opcoes.volta, Math.max(0, relogio(e) - PASSO * (1 - alfa))) : null;
  if (modo === 'titulo' && !opcoes.calmo) girou += quadroDt * 0.07;
  cena.quadro(carros, vulto, quadroDt, { parado: !correndo, orbita: modo === 'titulo' ? -0.62 + Math.sin(girou) * 0.34 : null });
  if (correndo) { telas.painel(e, vulto, opcoes.volta); ensinar(); }
  const perto = carros.slice(1).map((c) => ({ c, longe: Math.hypot(c.x - eu.x, c.z - eu.z) })).sort((a, b) => a.longe - b.longe)[0], { c } = perto;
  som.quadro(eu, comandos.gas ?? 0, { longe: perto.longe, v: Math.hypot(c.vx, c.vz), lado: Math.sin(Math.atan2(c.z - eu.z, c.x - eu.x) - eu.ang) * 0.7 }, correndo);
}

/** Um quadro com o tempo dado, em segundos. O laço de baixo usa o relógio; o teste chama direto, com o piloto no lugar da pessoa. */
function quadro(dt, piloto) {
  const lido = piloto ?? entrada.ler(dt);
  comandos = modo === 'correndo' && !e.fim ? lido : { gas: 0, freio: 0, direcao: 0, mao: false }; quadroDt = modo === 'pausa' ? 0 : dt;
  if (modo === 'correndo' || modo === 'fim') laco.quadro(dt); else desenhar(1);
  if (e.fim && modo === 'correndo' && (espera += dt) > 1.6) { telas.resultado(e, opcoes.volta); mudar('fim'); }
}
const tela = document.getElementById('tela'), botao = (id) => document.getElementById(id);
addEventListener('resize', () => cena.qualidade(cena.nivel));
tela.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); pedir('parou'); });
tela.addEventListener('webglcontextrestored', () => cena.repintar());
entrada.ligarToque(tela, botao('volante'), { freio: botao('freio'), mao: botao('mao') });
cena.qualidade(NIVEL[opcoes.imagem] ?? automatica.nivel); aplicar(); comecar(); mudar('titulo');

if (import.meta.env?.MODE === 'teste') { // só no build de teste: o publicado sai sem este bloco
  window.__jogo = {
    cena, telas, entrada, som, opcoes, agir, quadro, estado: () => ({ modo, e, nivel: cena.nivel }),
    bot(n, dt = 1 / 30, desenhados = 2) { // o robô joga n quadros, e só os últimos vão para a tela
      for (let i = 0; i < n; i++) { if (i < n - desenhados) cena.imagem.desenhar = () => {}; else delete cena.imagem.desenhar; quadro(dt, pilotarDerrapando(e.carros[0])); }
    },
  };
} else {
  let ultimo;
  cena.renderer.setAnimationLoop((t) => {
    const ms = t - (ultimo ?? t); ultimo = t; quadro(Math.min(0.25, ms / 1000));
    if (opcoes.imagem === 'auto') automatica.quadro(ms);
  });
}
