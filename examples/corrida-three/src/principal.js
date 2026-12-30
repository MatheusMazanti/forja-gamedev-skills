// Liga as partes: entrada → simulação em passo fixo → recados → som, partículas e telas. Nenhuma regra da corrida mora aqui.
import { PassoFixo } from './laco.js';
import { PASSO, fantasmaEm, novaCorrida, passo, rebocar, relogio } from './sim/corrida.js';
import { pilotarDerrapando } from './sim/pilotos.js';
import { giroCurto } from './sim/pista.js';
import { Cena } from './visual/cena.js';
import { Automatica } from './visual/imagem.js';
import { Entrada } from './entrada.js';
import { Som } from './som.js';
import { Telas } from './telas.js';
import { IDIOMAS, TEXTOS, escolherIdioma } from './textos.js';
import { comTracado, gravar, ler } from './guarda.js';

const opcoes = ler(), CAMPOS = ['x', 'z', 'ang', 'vx', 'vz', 'giro', 'esterco', 'deriva', 'agua', 'luz'];
if (!IDIOMAS.includes(opcoes.idioma)) opcoes.idioma = escolherIdioma(navigator.languages);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) opcoes.calmo = true;
if (matchMedia('(pointer: coarse)').matches) document.body.dataset.aparelho = 'toque';

const som = new Som(), telas = new Telas(opcoes, agir), entrada = new Entrada(pedir); entrada.aparelho = document.body.dataset.aparelho;
let cena; try { cena = new Cena(document.getElementById('tela')); } catch (erro) { console.error(erro); document.querySelector('#titulo .acoes').textContent = telas.t('semWebgl'); document.body.dataset.modo = 'titulo'; throw erro; }
const fraco = matchMedia('(pointer: coarse)').matches, automatica = new Automatica(fraco ? 0 : 1, (n) => cena.qualidade(n)), NIVEL = { baixa: 0, media: 1, alta: 2 };

let modo = 'titulo', e = novaCorrida(), antes = guardar(), comandos = {}, girou = 0, juntou = false, espera = 0;
function guardar() { return e.carros.map((c) => CAMPOS.reduce((o, k) => { o[k] = c[k]; return o; }, {})); }
const laco = new PassoFixo(() => { antes = guardar(); passo(e, comandos); }, (alfa) => desenhar(alfa), PASSO);

function comecar() { e = novaCorrida(); antes = guardar(); laco.acumulado = 0; espera = 0; cena.cortar(e.carros[0]); }
function mudar(m) { modo = m; telas.modo(m); som.parar(m === 'pausa'); }
function pedir(acao) {
  if (acao === 'pausa') { if (modo === 'correndo') mudar('pausa'); else if (modo === 'pausa') mudar('correndo'); }
  if (acao === 'saiu' && modo === 'correndo') mudar('pausa');
  if (acao === 'guincho' && modo === 'correndo' && e.tempo > 0 && !e.fim) { rebocar(e); antes = guardar(); cena.cortar(e.carros[0]); }
  if (modo !== 'correndo' && (acao === 'cima' || acao === 'baixo')) telas.focar(acao === 'cima' ? -1 : 1);
  if (modo !== 'correndo' && acao === 'confirma') document.activeElement?.click?.();
}
function agir(acao) {
  som.ligar(); som.sentir({ tipo: 'botao' });
  if (acao === 'pausa') pedir('pausa'); if (acao === 'continuar') mudar('correndo'); if (acao === 'inicio') { comecar(); mudar('titulo'); }
  if (acao === 'correr' || acao === 'recomecar') { comecar(); mudar('correndo'); }
  if (acao in opcoes) { opcoes[acao] = acao === 'imagem' ? { auto: 'baixa', baixa: 'media', media: 'alta', alta: 'auto' }[opcoes.imagem] : acao === 'idioma' ? (opcoes.idioma === 'pt' ? 'en' : 'pt') : !opcoes[acao]; aplicar(acao); gravar(opcoes); telas.traduzir(); }
}
function ensinar() {
  const botao = { toque: telas.t('derrapar'), controle: 'A' }[entrada.aparelho] ?? (opcoes.idioma === 'pt' ? 'Espaço' : 'Space');
  if (modo === 'correndo' && !juntou) telas.aviso(`${telas.t('dica').replace('{botao}', `<em>${botao}</em>`)}<small>${telas.t('dica2')}</small>`, 6500);
}
function aplicar(qual) {
  som.volume('geral', +opcoes.som); som.volume('musica', +opcoes.musica); cena.calmo = opcoes.calmo;
  if (qual === 'imagem') cena.qualidade(NIVEL[opcoes.imagem] ?? automatica.nivel);
}
function escutar(ev) {
  cena.sentir(ev); som.sentir(ev);
  if (ev.tipo === 'conta') telas.conta(ev.falta); if (ev.tipo === 'valendo') { telas.conta(telas.t('valendo')); if (!juntou) setTimeout(ensinar, 1000); }
  if (ev.tipo === 'turbo' && ev.eu) juntou = true;
  if (ev.tipo === 'batida' && ev.eu && ev.perdeu > 0.15) telas.aviso(telas.t('perdeu'), 1300);
  if (ev.tipo === 'reboque' && ev.eu) { telas.aviso(telas.t('reboque'), 1300); antes = guardar(); cena.cortar(e.carros[0]); }
  if (ev.tipo === 'volta') { telas.volta(ev, opcoes.volta); if (!opcoes.volta || ev.tempo < opcoes.volta.tempo) { opcoes.volta = comTracado(e.volta); gravar(opcoes); } }
}

function desenhar(alfa) {
  for (const ev of e.eventos.splice(0)) escutar(ev); // a fila é esvaziada uma vez por quadro, depois de todos os passos
  const mistura = e.carros.map((c, i) => { const a = antes[i], m = { ...c }; for (const k of CAMPOS) m[k] = a[k] + (c[k] - a[k]) * alfa; m.freio = !i && comandos.freio > 0; return m; }), eu = mistura[0], agora = Math.max(0, relogio(e) - PASSO * (1 - alfa));
  const vulto = eu.cruzou !== null && eu.chegou === null ? fantasmaEm(opcoes.volta, agora) : null;
  if (modo === 'titulo') girou += quadroDt * (opcoes.calmo ? 0 : 0.07);
  cena.quadro(mistura, vulto, quadroDt, { parado: modo !== 'correndo', orbita: modo === 'titulo' ? -0.62 + Math.sin(girou) * 0.34 : null });
  if (modo === 'correndo' || modo === 'pausa') telas.painel(e, vulto, opcoes.volta);
  const rival = mistura.slice(1).map((c) => ({ longe: Math.hypot(c.x - eu.x, c.z - eu.z), v: Math.hypot(c.vx, c.vz), lado: Math.sin(giroCurto(Math.atan2(c.z - eu.z, c.x - eu.x) - eu.ang)) * 0.7 })).sort((a, b) => a.longe - b.longe)[0];
  som.quadro(eu, comandos.gas ?? 0, rival, modo === 'correndo');
}

let ultimo, quadroDt = 0;
/** Um quadro com o tempo dado, em segundos. O laço de baixo usa o relógio; o teste chama direto. */
function quadro(dt, mandar) {
  const lido = entrada.ler(dt); comandos = modo === 'correndo' && !e.fim ? mandar ?? lido : { gas: 0, freio: 0, direcao: 0, mao: false }; quadroDt = modo === 'pausa' ? 0 : dt;
  if (modo === 'correndo' || modo === 'fim') laco.quadro(dt); else laco.desenhar(1);
  if (e.fim && modo === 'correndo' && (espera += dt) > 1.6) { telas.resultado(e, opcoes.volta); mudar('fim'); }
}
addEventListener('resize', () => cena.qualidade(cena.nivel));
document.getElementById('tela').addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); if (modo === 'correndo') mudar('pausa'); });
entrada.ligarToque(document.getElementById('tela'), document.getElementById('volante'), { freio: document.getElementById('freio'), mao: document.getElementById('mao') });
cena.qualidade(NIVEL[opcoes.imagem] ?? automatica.nivel); aplicar(); comecar(); mudar('titulo');

if (import.meta.env?.MODE === 'teste') { // só no build de teste: o publicado sai sem este bloco
  window.__jogo = { cena, telas, entrada, som, opcoes, TEXTOS, agir, quadro, estado: () => ({ modo, e, nivel: cena.nivel }), bot(n, dt = 1 / 30, desenha = 2) { const { imagem } = cena; for (let i = 0; i < n; i++) { if (i < n - desenha) imagem.desenhar = () => {}; else delete imagem.desenhar; quadro(dt, pilotarDerrapando(e.carros[0])); } } };
} else cena.renderer.setAnimationLoop((t) => { const ms = t - (ultimo ?? t); ultimo = t; quadro(Math.min(0.25, ms / 1000)); if (opcoes.imagem === 'auto') automatica.quadro(ms); });
