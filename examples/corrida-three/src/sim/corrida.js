// As regras da corrida. Não importa three, não lê relógio nem teclado: recebe comandos, anda um passo e deixa recados na fila de eventos.
import { andar, deriva, empurrar, limitar, novoCarro, velocidade } from './carro.js';
import { MURO, PISTA, giroCurto, piso, ponto, projetar } from './pista.js';
import { pilotar } from './pilotos.js';

export const PASSO = 1 / 120, VOLTAS = 3, LARGADA = 3; // LARGADA: segundos de contagem
export const LUZ = { angulo: 14, rapidez: 10, seco: 0.26, poca: 0.95, minimo: 0.12, segundos: 2.4 }; // o que carrega, quanto por segundo e quanto dura o impulso
const PARADO = { gas: 0, freio: 0, direcao: 0, mao: false };
const RIVAIS = [{ nome: 'Tonho', habilidade: 0.8 }, { nome: 'Zefa', habilidade: 0.86 }, { nome: 'Juca', habilidade: 0.92 }];

export function novaCorrida() {
  const vazio = { luz: 0, solta: 0, turbo: 0, preso: 0, agua: 0, deriva: 0, terra: false, solto: false, cruzou: null, chegou: null, desvio: 0 };
  const carros = [null, ...RIVAIS].map((quem, i) => { // o jogador larga por último, e o mais rápido na frente
    const vaga = 3 - i, [x, z, ang] = ponto(-9 - vaga * 8, vaga % 2 ? 2.6 : -2.6), p = projetar(x, z, PISTA.n - 5 - vaga * 4);
    return { ...novoCarro(), ...vazio, nome: null, ...quem, x, z, ang, i: p.i, s: p.s, lado: p.lado, andou: p.s - PISTA.total, voltas: [] };
  });
  return { tempo: -LARGADA, carros, eventos: [], traco: [], volta: null, fim: false }; // traco: a volta que está sendo gravada; volta: a melhor desta corrida
}
const dizer = (e, tipo, dados) => e.eventos.push({ tipo, ...dados });
export const voltaAtual = (c) => Math.min(VOLTAS, Math.max(1, Math.floor(c.andou / PISTA.total) + 1));
/** Tempo da volta em curso, contado de quando o carro cruzou a linha. */
export const relogio = (e, c = e.carros[0]) => (c.cruzou === null ? 0 : (c.chegou ?? e.tempo) - c.cruzou);
export function colocacao(e, c = e.carros[0]) {
  const naFrente = (o) => (o.chegou === null ? c.chegou === null && o.andou > c.andou : c.chegou === null || o.chegou < c.chegou);
  return 1 + e.carros.filter((o) => o !== c && naFrente(o)).length;
}

/** Um passo de 1/120 s. comandos: { gas, freio, direcao, mao } do jogador. */
export function passo(e, comandos) {
  const falta = Math.ceil(-e.tempo - 1e-9); e.tempo += PASSO;
  if (falta > 0) { // contagem
    const agora = Math.ceil(-e.tempo - 1e-9); if (agora !== falta || falta === LARGADA && e.tempo - PASSO <= -LARGADA) dizer(e, agora > 0 ? 'conta' : 'valendo', { falta: agora });
    if (agora > 0) return;
  }
  const [eu, ...outros] = e.carros;
  mover(e, eu, eu.chegou === null ? comandos : pilotar(eu, { habilidade: 0.6 }), true); // quem já chegou segue passeando
  outros.forEach((c, i) => {
    desviar(e, c, i); const ajuda = 1 + limitar((eu.andou - c.andou) / 100, 1) * (eu.andou > c.andou ? 0.08 : 0.14); // com 100 m de diferença: 14% mais lento para quem está na frente do jogador, 8% mais rápido para quem está atrás
    mover(e, c, pilotar(c, { habilidade: c.chegou === null ? c.habilidade * ajuda : 0.6, desvio: c.desvio }), false);
  });
  e.carros.forEach((a, i) => { for (const b of e.carros.slice(i + 1)) encostar(e, a, b); });
  gravar(e, eu);
}

function mover(e, c, comando, jogador) {
  const chao = piso(c.s, c.lado), cmd = { ...PARADO, ...comando, turbo: c.turbo > 0 };
  if (cmd.freio > 0.1 && c.vx < 0.6 && !cmd.gas) { cmd.gas = -0.5 * cmd.freio; cmd.freio = 0; } // parado, o freio vira ré
  // só o freio de mão solta a traseira, até a pessoa endireitar: no teclado o gás e o volante são sempre tudo
  if (!cmd.mao && Math.abs(c.deriva) < 12) cmd.gas *= 1 - 0.6 * Math.abs(cmd.direcao) * Math.min(1, Math.abs(c.vx) / 18);
  c.solto = cmd.mao || (c.solto && Math.abs(c.deriva) > 9); cmd.firme = !c.solto;
  andar(c, cmd, chao.segura, PASSO);
  if (chao.freia) { const perde = Math.max(0, 1 - (chao.freia * PASSO) / Math.max(1, Math.hypot(c.vx, c.vz))); c.vx *= perde; c.vz *= perde; }
  if (chao.agua > 0.5 && c.agua <= 0.5 && Math.abs(c.vx) > 8) dizer(e, 'poca', { eu: jogador, x: c.x, z: c.z });
  Object.assign(c, { agua: chao.agua, terra: chao.terra, deriva: deriva(c) });
  andarNaPista(e, c, jogador); carregar(e, c, jogador); socorrer(e, c, cmd, jogador);
}

/** Luz: derrapar carrega, na poça carrega quase quatro vezes mais, endireitar gasta em impulso. Bater apaga tudo. */
function carregar(e, c, jogador) {
  const angulo = Math.abs(c.deriva), v = Math.hypot(c.vx, c.vz);
  c.turbo = Math.max(0, c.turbo - PASSO);
  if (c.terra) { c.luz = Math.max(0, c.luz - PASSO * 0.8); return; }
  if (angulo > LUZ.angulo && v > LUZ.rapidez && c.vx > 0) {
    const antes = c.luz; c.solta = 0;
    c.luz = Math.min(1, c.luz + PASSO * (LUZ.seco + (LUZ.poca - LUZ.seco) * c.agua) * Math.min(1, 0.5 + (angulo - LUZ.angulo) / 24));
    if (jogador && antes < 1 && c.luz >= 1) dizer(e, 'cheia');
  } else if (c.luz > 0 && angulo < 9 && (c.solta += PASSO) > 0.1) {
    if (c.luz >= LUZ.minimo) { c.turbo = Math.max(c.turbo, c.luz * LUZ.segundos); dizer(e, 'turbo', { eu: jogador, forca: c.luz }); }
    c.luz = c.solta = 0;
  }
}

function andarNaPista(e, c, jogador) {
  let p = projetar(c.x, c.z, c.i);
  const limite = MURO - 1 - 1.1 * Math.abs(Math.sin(c.ang - p.ang)), fora = Math.abs(p.lado) - limite;
  if (fora > 0) { // proteção: devolve para dentro, tira o que ia contra ela e raspa o resto
    const l = Math.sign(p.lado), nx = -Math.sin(p.ang) * l, nz = Math.cos(p.ang) * l, [mx, mz] = velocidade(c), contra = mx * nx + mz * nz;
    c.x -= nx * fora; c.z -= nz * fora;
    if (contra > 0) {
      const tx = mx - nx * contra, tz = mz - nz * contra, sobra = Math.max(0, 1 - (contra * 0.7 + 14 * PASSO) / Math.max(1, Math.hypot(tx, tz)));
      empurrar(c, tx * sobra - nx * contra * 0.25, tz * sobra - nz * contra * 0.25);
      c.giro += limitar(giroCurto(p.ang - c.ang), 0.5) * Math.min(1, contra * 0.15) - c.giro * Math.min(1, contra * 0.05); // ajuda a voltar para a pista
      if (contra > 2.5) { dizer(e, 'batida', { eu: jogador, forca: Math.min(1, contra / 14), perdeu: c.luz, x: c.x + nx, z: c.z + nz }); c.luz = c.turbo = 0; }
    }
    p = projetar(c.x, c.z, p.i);
  }
  const andou = giroCurto(((p.s - c.s) / PISTA.total) * 2 * Math.PI) * PISTA.total / (2 * Math.PI), antes = c.andou; // de ré, volta atrás: ninguém ganha volta assim
  Object.assign(c, { i: p.i, s: p.s, lado: p.lado, andou: c.andou + andou });
  const feitas = Math.floor(c.andou / PISTA.total);
  if (feitas <= Math.floor(antes / PISTA.total) || feitas < c.voltas.length + (c.cruzou === null ? 0 : 1) || c.chegou !== null) return;
  const quando = e.tempo - (PASSO * (c.andou - feitas * PISTA.total)) / Math.max(1e-6, andou); // o instante exato em que cruzou, entre dois passos
  if (c.cruzou !== null) { c.voltas.push(quando - c.cruzou); if (jogador) fecharVolta(e, c); }
  c.cruzou = quando;
  if (c.voltas.length === VOLTAS) { c.chegou = quando; dizer(e, 'chegou', { eu: jogador, lugar: colocacao(e, c) }); if (jogador) e.fim = true; }
}

/** Encalhou ou ficou de costas: depois de 2 s, volta ao meio da pista. */
function socorrer(e, c, cmd, jogador) {
  const torto = Math.cos(c.ang - PISTA.ang[c.i]) < -0.2;
  c.preso = e.tempo > 1 && ((Math.hypot(c.vx, c.vz) < 1.5 && cmd.gas !== 0) || (torto && c.vx > 0)) ? c.preso + PASSO : 0;
  if (c.preso > 2) rebocar(e, c, jogador);
}
export function rebocar(e, c = e.carros[0], jogador = true) {
  const [x, z, ang] = ponto(c.s, 0); Object.assign(c, novoCarro(), { x, z, ang, luz: 0, turbo: 0, preso: 0, lado: 0 });
  dizer(e, 'reboque', { eu: jogador });
}

/** O adversário escolhe um lado quando há alguém devagar logo à frente. */
function desviar(e, c, i) {
  let quer = (i - 1) * 0.9;
  for (const o of e.carros) { const d = o.andou - c.andou; if (o !== c && d > 0 && d < 16 && Math.abs(o.lado - c.lado) < 2.4) quer = (o.lado > 0 ? -1 : 1) * 3.2; }
  c.desvio += limitar(quer - c.desvio, 3 * PASSO);
}
/** Lataria com lataria: cada carro são dois círculos, e o empurrão é dividido. */
function encostar(e, a, b) {
  if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) return;
  for (const p of [-1.1, 1.1]) for (const q of [-1.1, 1.1]) {
    const dx = b.x + Math.cos(b.ang) * q - a.x - Math.cos(a.ang) * p, dz = b.z + Math.sin(b.ang) * q - a.z - Math.sin(a.ang) * p, d = Math.hypot(dx, dz), entra = 1.9 - d;
    if (entra <= 0 || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, [ax, az] = velocidade(a), [bx, bz] = velocidade(b), junta = (ax - bx) * nx + (az - bz) * nz;
    a.x -= nx * entra / 2; a.z -= nz * entra / 2; b.x += nx * entra / 2; b.z += nz * entra / 2;
    if (junta <= 0) continue;
    const j = junta * 0.6; empurrar(a, ax - nx * j, az - nz * j); empurrar(b, bx + nx * j, bz + nz * j);
    if (junta > 1.5) dizer(e, 'toque', { eu: a === e.carros[0], forca: Math.min(1, junta / 10), x: a.x + dx / 2, z: a.z + dz / 2 });
  }
}

// --- Fantasma: posição a 10 por segundo, e não os botões. Assim ele sobrevive a um ajuste no carro.
const RITMO = 0.1, cm = (v) => Math.round(v * 100);
function gravar(e, c) {
  if (c.cruzou === null || c.chegou !== null) return;
  const atraso = relogio(e) - e.traco.length * RITMO; if (atraso < 0) return;
  // a hora certa cai entre dois passos: a 180 km/h, isso são 40 cm
  const [mx, mz] = velocidade(c); e.traco.push([cm(c.x - mx * atraso), cm(c.z - mz * atraso), cm(c.ang - c.giro * atraso)]);
}
function fecharVolta(e, c) {
  const tempo = c.voltas.at(-1), melhor = !e.volta || tempo < e.volta.tempo;
  if (melhor) e.volta = { tempo, traco: [...e.traco, [cm(c.x), cm(c.z), cm(c.ang)]] };
  e.traco = []; dizer(e, 'volta', { tempo, numero: c.voltas.length, melhor });
}
/** Onde o fantasma está t segundos depois da linha: { x, z, ang }, ou null se ele já chegou. */
export function fantasmaEm(volta, t) {
  if (!volta || t < 0 || t >= volta.tempo) return null;
  const ultimo = volta.traco.length - 2, i = Math.min(ultimo, Math.floor(t / RITMO)), dura = i === ultimo ? volta.tempo - i * RITMO : RITMO; // o último trecho é mais curto
  const [x, z, ang] = volta.traco[i].map((a, k) => (a + (volta.traco[i + 1][k] - a) * Math.min(1, (t - i * RITMO) / dura)) / 100);
  return { x, z, ang };
}
