// As regras do jogo. Não sabe que existe tela, som, teclado ou relógio: por isso o teste joga a fase inteira em um segundo.
import { BLOCO, CAO, INIMIGOS, TONTO, SUMIDO, FOLGA_DO_PISAO } from './ajustes.js';
import { novoPersonagem, andar, quicar } from './personagem.js';
import { tocaBloco, plataformaSob } from './mapa.js';

export function novaPartida(mapa, inicio = mapa.inicio) {
  const volta = { x: inicio.x, y: inicio.y - CAO.corpo };
  return {
    tempo: 0, valendo: false,             // o cronômetro só anda depois do primeiro botão
    noite: false,                         // a regra do jogo: cada pulo troca este valor
    fim: false, sumido: 0, sustos: 0, moedas: 0, volta,
    cao: { ...novoPersonagem(volta.x, volta.y), lado: 1 },
    pegas: mapa.moedas.map(() => false), acesos: mapa.postes.map(() => false),
    inimigos: mapa.inimigos.map((i) => ({ ...i, tonto: 0 })),
    eventos: [],                          // só cresce aqui; quem desenha esvazia, uma vez por quadro
  };
}
const avisar = (e, tipo, dados) => e.eventos.push({ tipo, ...dados });

/** Avança um passo. entrada: { direcao: -1 a 1, apertou, segura }. */
export function passo(e, mapa, entrada, dt) {
  if (e.fim) return void assentar(e, mapa, dt);
  if (entrada.direcao || entrada.apertou) e.valendo = true;
  if (e.valendo) e.tempo += dt;
  mexerInimigos(e, dt);
  if (e.sumido > 0) { e.sumido -= dt; if (e.sumido <= 0) voltarAoPoste(e); return; }
  mexerCao(e, mapa, entrada, dt);
  encostarNosInimigos(e);
  pegarMoedas(e, mapa);
  acenderPostes(e, mapa);
  conferirPerigo(e, mapa);
  if (e.cao.x > mapa.fim.x) { e.fim = true; avisar(e, 'fim', { x: mapa.fim.x, y: mapa.fim.y }); }
}

const PARADO = { direcao: 0, apertou: false, segura: false };
function assentar(e, mapa, dt) { andar(e.cao, PARADO, dt, colidir(mapa, e.noite), CAO); }

function mexerCao(e, mapa, entrada, dt) {
  const p = e.cao, pisava = p.noChao, vinhaPulando = p.pulando, vy = p.vy;
  if (entrada.direcao) p.lado = Math.sign(entrada.direcao);
  p.queda = vy; p.pes = p.y + CAO.corpo;  // como vinha antes da batida: o pisão pergunta por isto
  andar(p, entrada, dt, colidir(mapa, e.noite), CAO);
  if (p.pulando && (pisava || !vinhaPulando)) { avisar(e, 'pulou', { x: p.x, y: p.y }); virar(e); }
  if (p.noChao && !pisava) avisar(e, 'pousou', { forca: vy / CAO.quedaMaxima });
}

/** Dia vira noite, noite vira dia. As plataformas de sol e de lua leem e.noite, então não há mais nada a trocar. */
function virar(e) {
  e.noite = !e.noite;
  avisar(e, 'virou', { noite: e.noite, x: e.cao.x + CAO.largura / 2, y: e.cao.y + CAO.corpo / 2 });
}

const QUINA = 7; // unidades que a cabeça pode raspar em uma quina e ainda passar
const colidir = (mapa, noite) => (p, dx, dy) => {
  const { largura: l, corpo: a } = CAO, bateu = { chao: false, teto: false }, pes = p.y + a;
  p.x += dx;
  if (dx && tocaBloco(mapa, p.x, p.y, l, a)) { p.x = dx > 0 ? Math.floor((p.x + l) / BLOCO) * BLOCO - l : Math.ceil(p.x / BLOCO) * BLOCO; p.vx = 0; }
  p.y += dy;
  const cheio = tocaBloco(mapa, p.x, p.y, l, a);
  if (dy < 0 && cheio) {
    for (const lado of [-1, 1]) for (let d = 1; d <= QUINA; d++) if (!tocaBloco(mapa, p.x + lado * d, p.y, l, a)) { p.x += lado * d; return bateu; }
    p.y = Math.ceil(p.y / BLOCO) * BLOCO; bateu.teto = true;
  } else if (dy > 0) {
    const chao = cheio ? Math.floor((p.y + a) / BLOCO) * BLOCO : plataformaSob(mapa, noite, p.x, l, pes, p.y + a);
    if (chao !== null) { p.y = chao - a; bateu.chao = true; }
  }
  return bateu;
};

function mexerInimigos(e, dt) {
  for (const i of e.inimigos) {
    if (i.tonto > 0) { i.tonto -= dt; if (i.tonto <= 0) avisar(e, 'acordou', { x: i.x, y: i.y }); }
    else i.t += dt;                       // a posição sai do relógio dele, que para enquanto está tonto
    const { velocidade, balanco } = INIMIGOS[i.tipo];
    if (balanco) { i.x = i.x0; i.alto = Math.sin(i.t * 2.6) * balanco; i.lado = -1; continue; }
    const pista = i.x1 - i.x0, k = (i.t * velocidade) % (2 * pista);
    i.x = i.x0 + (k < pista ? k : 2 * pista - k); i.alto = 0; i.lado = k < pista ? 1 : -1;
  }
}

function encostarNosInimigos(e) {
  const p = e.cao;
  for (const i of e.inimigos) {
    const { largura, altura } = INIMIGOS[i.tipo], y = i.y + i.alto;
    if (i.tonto > 0 || p.x >= i.x + largura || p.x + CAO.largura <= i.x || p.y >= y + altura || p.y + CAO.corpo <= y) continue;
    if (p.queda > 0 && p.pes <= y + FOLGA_DO_PISAO) {
      i.tonto = TONTO; quicar(p, CAO); avisar(e, 'pisou', { x: i.x + largura / 2, y, inimigo: i.tipo }); virar(e); // pisar também é pular
    } else assustar(e);
    return;
  }
}

function pegarMoedas(e, mapa) {
  const x = e.cao.x + CAO.largura / 2, y = e.cao.y + CAO.corpo / 2;
  mapa.moedas.forEach((m, k) => {
    if (e.pegas[k] || Math.abs(m.x - x) > 20 || Math.abs(m.y - y) > 20) return;
    e.pegas[k] = true; e.moedas++; avisar(e, 'moeda', { x: m.x, y: m.y });
  });
}

function acenderPostes(e, mapa) {
  mapa.postes.forEach((poste, k) => {
    if (e.acesos[k] || Math.abs(e.cao.x + CAO.largura / 2 - poste.x) > 16 || Math.abs(e.cao.y + CAO.corpo - poste.y) > 3 * BLOCO) return;
    e.acesos[k] = true; e.volta = { x: poste.x - CAO.largura / 2, y: poste.y - CAO.corpo }; avisar(e, 'poste', { x: poste.x, y: poste.y });
  });
}

function conferirPerigo(e, mapa) {
  const p = e.cao, l = CAO.largura, a = CAO.corpo;
  const caiu = p.y > chaoDaqui(mapa, p.x) + 5 * BLOCO;
  if (caiu || mapa.espinhos.some((s) => p.x < s.x + s.l && p.x + l > s.x && p.y < s.y + s.a && p.y + a > s.y)) assustar(e);
}
/** Altura do chão da sala em que x está: serve à queda e à câmera. */
export const chaoDaqui = (mapa, x) => (mapa.salas.find((s) => x < s.x1) ?? mapa.salas.at(-1)).chao;

function assustar(e) {
  if (e.sumido > 0) return;
  e.sumido = SUMIDO; e.sustos++; avisar(e, 'susto', { x: e.cao.x + CAO.largura / 2, y: e.cao.y + CAO.corpo / 2 });
}
function voltarAoPoste(e) {
  e.cao = { ...novoPersonagem(e.volta.x, e.volta.y), lado: 1 }; e.sumido = 0;
  if (e.noite) virar(e);                  // volta sempre de dia: assim cada poste começa a mesma pergunta
  avisar(e, 'voltou', { x: e.volta.x, y: e.volta.y });
}
