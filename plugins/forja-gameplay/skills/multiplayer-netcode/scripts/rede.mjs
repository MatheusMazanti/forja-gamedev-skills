#!/usr/bin/env node
// Previsão no cliente e reconciliação com o servidor, com latência, variação, perda e queda de rede simuladas.
// Uso: node rede.mjs --medir [--ping 120] [--perda 0.1] [--queda 2]   |   node rede.mjs --teste

export const PASSO = 1 / 60;      // um comando vale sempre um passo; o cliente não manda duração
export const REENVIO = 30;        // comandos pendentes repetidos em cada pacote: 0,5 s
export const FOLGA = 0.6;         // segundos de comando atrasado que o servidor aceita de uma vez: os 0,5 s do reenvio e 0,1 s para a variação da rede

/** A MESMA função roda no cliente e no servidor. Qualquer diferença entre as duas vira tremor. */
export function mover(e, entrada) { const v = e.v + (entrada * 8 - e.v) * Math.min(1, 10 * PASSO); let x = e.x + v * PASSO; if (x > e.parede) x = e.parede; return { ...e, v, x }; }

export class Cliente {
  constructor(estado) { this.estado = estado; this.pendentes = []; this.seq = 0; this.maiorCorrecao = 0; }
  entrar(entrada) { const c = { seq: ++this.seq, entrada }; this.pendentes.push(c); this.estado = mover(this.estado, entrada); return c; } // responde já
  pacote() { return this.pendentes.slice(-REENVIO); }               // repete o que não foi confirmado: perda de pacote não vira buraco
  receber({ seq, estado }) { // parte do estado oficial (mantendo o que só o cliente acredita sobre o mundo) e refaz o que falta confirmar
    this.pendentes = this.pendentes.filter((c) => c.seq > seq);
    let e = { ...estado, parede: this.estado.parede }; for (const c of this.pendentes) e = mover(e, c.entrada);
    this.maiorCorrecao = Math.max(this.maiorCorrecao, Math.abs(e.x - this.estado.x)); this.estado = e;
  }
}

// trecho: servidor
export class Servidor {
  /** relogio devolve segundos e é o do próprio servidor. Nunca use tempo informado pelo cliente. */
  constructor(estado, relogio = () => performance.now() / 1000) { Object.assign(this, { estado, relogio, ultimo: 0, visto: relogio(), credito: FOLGA }); }
  receber(lote) {
    if (!Array.isArray(lote)) return;                                        // pacote inválido não derruba o servidor
    const agora = this.relogio(); this.credito = Math.min(FOLGA, this.credito + (agora - this.visto)); this.visto = agora;
    for (const c of lote.slice(-REENVIO)) {
      if (!Number.isSafeInteger(c?.seq) || c.seq <= this.ultimo) continue;   // repetido
      this.ultimo = c.seq;                                                   // confirma mesmo com buraco ou recusa, senão o cliente nunca é corrigido
      if (typeof c.entrada !== 'number' || !(Math.abs(c.entrada) <= 1)) continue; // assim também recusa NaN
      if (!(this.credito >= PASSO)) continue;                                // um segundo de jogo por segundo real; com relógio quebrado (NaN), nada anda
      this.credito -= PASSO; this.estado = mover(this.estado, c.entrada);
    }
  }
}
// fim: servidor

const VAIVEM = (t) => (Math.floor(t) % 2 === 0 ? 1 : -1);
/** queda: [início, fim] em segundos, sem nenhum pacote nos dois sentidos. O jogador solta o controle no último segundo, para comparar as duas pontas paradas. */
export function simular({ ping = 100, variacao = 20, perda = 0.05, previsao = true, segundos = 10, semente = 1, paredeSurpresa = Infinity, queda = [0, 0], controle = VAIVEM } = {}) {
  let s = semente, agora = 0; const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296;
  const ini = { x: 0, v: 0, parede: Infinity }, cli = new Cliente(ini), srv = new Servidor({ ...ini, parede: paredeSurpresa }, () => agora), ida = [], volta = []; let resposta = null, visto = 0, voltou = null;
  const enviar = (fila, t, m) => { if (r() >= perda && !(t >= queda[0] && t < queda[1])) fila.push([t + (ping / 2 + r() * variacao) / 1000, m]); };
  for (let q = 0; q < segundos * 60; q++) {
    const t = (agora = q * PASSO), entrada = t < segundos - 1 ? controle(t) : 0, x0 = cli.estado.x; cli.entrar(entrada);
    enviar(ida, t, cli.pacote());
    for (const [k, m] of ida.filter(([k]) => k <= t)) srv.receber(m); for (let i = ida.length - 1; i >= 0; i--) if (ida[i][0] <= t) ida.splice(i, 1);
    if (q % 3 === 0) enviar(volta, t, { seq: srv.ultimo, estado: srv.estado });
    let novo = null; for (let i = volta.length - 1; i >= 0; i--) if (volta[i][0] <= t) { const m = volta.splice(i, 1)[0][1]; if (!novo || m.seq > novo.seq) novo = m; }
    if (novo && novo.seq >= visto) { visto = novo.seq; cli.receber(novo); }
    if (voltou === null && t >= queda[1] && cli.seq - srv.ultimo < REENVIO) voltou = t - queda[1];
    const mostrado = previsao ? cli.estado.x : (novo?.estado.x ?? 0); if (resposta === null && Math.abs(mostrado) > 1e-6 && (previsao ? cli.estado.x !== x0 : true)) resposta = t * 1000 + PASSO * 1000;
  }
  return { respostaMs: resposta, correcao: cli.maiorCorrecao, atraso: cli.seq - srv.ultimo, voltouMs: voltou === null ? Infinity : voltou * 1000, final: Math.abs(cli.estado.x - srv.estado.x) };
}

function testar() {
  const falhas = []; try { conferir((c, m) => { if (!c) falhas.push(m); }); } catch (e) { falhas.push(`quebrou no meio: ${e.message}`); }
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: responde na hora, volta de queda de até 8 s, e comando demais, duração falsa ou entrada impossível não aceleram ninguém');
}
function conferir(certo) {
  const parado = () => ({ x: 0, v: 0, parede: Infinity }), perto = (v, alvo, folga, m) => certo(Math.abs(v - alvo) <= folga, `${m}: ${v.toFixed(1)}, esperado ${alvo}`);
  // Os números do texto: ping de 120 ms e 5% de perda. A resposta varia com a sorte da rede, então vale a mediana de 101 sementes.
  const mediana = (previsao) => Array.from({ length: 101 }, (_, k) => simular({ ping: 120, previsao, segundos: 2, semente: k + 1 }).respostaMs).sort((a, b) => a - b)[50];
  perto(mediana(true), 16.7, 0.1, 'com previsão, ms até o comando aparecer'); perto(mediana(false), 200, 10, 'sem previsão, ms até o comando aparecer');
  const caiu = (s) => simular({ ping: 120, segundos: s + 8, queda: [3, 3 + s], controle: () => 1 }), dois = caiu(2);
  perto(dois.voltouMs, 83, 1, 'depois da queda de 2 s, ms até obedecer'); perto(dois.correcao, 12.1, 0.2, 'depois da queda de 2 s, metros de correção'); certo(caiu(0.25).correcao < 1e-9, 'o reenvio não cobriu uma queda de 0,25 s');
  const com = simular({ ping: 150, perda: 0.1 }), sem = simular({ ping: 150, perda: 0.1, previsao: false });
  certo(com.respostaMs < 20, `com previsão demorou ${com.respostaMs} ms`); certo(sem.respostaMs > 140, `sem previsão deveria sentir o ping: ${sem.respostaMs}`);
  certo(com.correcao < 1e-9, `correção sem motivo: ${com.correcao}`); certo(com.atraso < REENVIO, 'o servidor parou de receber');
  const parede = simular({ ping: 150, perda: 0, paredeSurpresa: 3 }); certo(parede.correcao > 0.2, 'a parede que só o servidor conhece deveria corrigir o cliente');

  // Queda de rede: os comandos que não couberam no reenvio se perdem, o jogador é corrigido e o jogo continua.
  for (const s of [0.4, 0.5, 2, 8]) for (const perda of [0, 0.1]) {
    const q = simular({ ping: 150, perda, segundos: 16, queda: [3, 3 + s], controle: () => 1 });
    certo(q.atraso < REENVIO && q.final < 0.01, `o servidor não voltou a obedecer depois de uma queda de ${s} s: ${q.atraso} comandos parados, ${q.final.toFixed(1)} m de diferença`);
    certo(q.voltouMs < 400, `demorou ${q.voltouMs} ms para voltar da queda de ${s} s`); certo(q.correcao < 8 * s + 0.5, `correção de ${q.correcao} m, maior que o andado na queda`);
  }
  const depois = new Servidor({ x: 40, v: 0, parede: Infinity }), novo = new Cliente(depois.estado); novo.entrar(1); depois.receber(novo.pacote()); certo(depois.ultimo === 1 && depois.estado.x > 40, 'não aceitou quem reconectou');

  // Trapaça: o cliente escolhe o que mandar, então tudo aqui é hostil. A régua é um jogador honesto correndo 10 s.
  const comandos = (n, de, extra) => Array.from({ length: n }, (_, k) => ({ seq: de + k, entrada: 1, ...extra }));
  const correr = (porPasso, extra) => { let t = 0; const s = new Servidor(parado(), () => t); for (let q = 1; q <= 600; q++) { t = q * PASSO; s.receber(comandos(porPasso, q * porPasso, extra)); } return s.estado.x; };
  const honesto = correr(1); perto(honesto, 79.3, 0.1, 'em 10 s, metros do jogador honesto'); perto(correr(5), 84, 0.1, 'em 10 s, metros de quem manda 5 vezes mais');
  certo(correr(5) < honesto + 5, `mandar 5 vezes mais comandos acelerou o jogador: ${correr(5).toFixed(0)} m contra ${honesto.toFixed(0)} m`); // a folga de 0,6 s vale 4,8 m a 8 m/s
  // Silêncio não junta crédito: um minuto parado e depois uma rajada de 3.600 comandos no mesmo instante.
  { let t = 0; const s = new Servidor(parado(), () => t); s.receber(comandos(1, 1)); t = 60; for (let k = 1; k <= 120; k++) s.receber(comandos(30, k * 30));
    perto(s.estado.x, 4.1, 0.1, 'metros da rajada depois de um minuto parado'); certo(s.estado.x < 5, `ficar parado juntou crédito para uma rajada: ${s.estado.x.toFixed(1)} m de uma vez`); }
  // O relógio que vem pronto, com um performance.now() do teste que anda 50 ms, e um relógio que não devolve número.
  { const { now } = performance; let ms = 7000; performance.now = () => ms; const s = new Servidor(parado()); for (let k = 1; k <= 50; k++) { ms++; s.receber(comandos(30, k * 30)); } performance.now = now;
    certo(s.estado.x > 1 && s.estado.x < 5.4, `o relógio padrão não conta em segundos: ${s.estado.x.toFixed(1)} m em 50 ms`); }
  { const s = new Servidor(parado(), () => undefined); for (let k = 1; k <= 120; k++) s.receber(comandos(30, k * 30)); certo(s.estado.x === 0, `relógio quebrado liberou comandos sem limite: ${s.estado.x.toFixed(1)} m`); }
  for (const dt of [-1, -0.05, 0.05, NaN, Infinity]) certo(correr(1, { dt }) === honesto, `a duração mandada pelo cliente mudou o servidor: dt ${dt} levou a ${correr(1, { dt })} m`);
  for (const lote of [null, 'x', [null, 3], { length: 1 }]) { const s = new Servidor(parado()); s.receber(lote); certo(s.estado.x === 0, 'pacote inválido moveu o jogador'); }
  for (const entrada of [50, -1.01, NaN, Infinity, '1', null, undefined, {}]) {
    const s = new Servidor(parado()); s.receber([{ seq: 1, entrada }]); certo(s.estado.x === 0, `aceitou entrada impossível: ${entrada}`);
    s.receber([{ seq: 2, entrada: 1 }]); certo(s.estado.x > 0, `um comando recusado travou os seguintes: ${entrada}`);
  }
  // O cliente que só manda comando recusado precisa ser puxado de volta. Sem a confirmação, ele seguiria andando sozinho na própria tela.
  const s = new Servidor(parado()), solto = new Cliente(parado()); for (let k = 0; k < 60; k++) { solto.entrar(2); s.receber(solto.pacote()); solto.receber({ seq: s.ultimo, estado: s.estado }); }
  certo(solto.estado.x === 0, `o servidor recusou tudo e o cliente continuou andando na tela dele: ${solto.estado.x.toFixed(1)} m`);
}
const a = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
const num = (k, p) => (a.includes(`--${k}`) ? Number(a[a.indexOf(`--${k}`) + 1]) : p);
if (a[1]?.endsWith('rede.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (a.includes('--teste')) testar();
  else if (a.includes('--medir')) {
    const o = { ping: num('ping', 120), perda: num('perda', 0.05) }, s = num('queda', 0);
    for (const previsao of [false, true]) { const r = simular({ ...o, previsao }); console.log(`${previsao ? 'com' : 'sem'} previsão: resposta ao comando em ${r.respostaMs.toFixed(0)} ms, maior correção ${r.correcao.toFixed(3)} m`); }
    if (s) { const r = simular({ ...o, segundos: s + 8, queda: [3, 3 + s], controle: () => 1 }); console.log(`queda de ${s} s, correndo sem parar: o servidor volta a obedecer em ${r.voltouMs.toFixed(0)} ms, correção de ${r.correcao.toFixed(1)} m`); }
  } else console.log('node rede.mjs --medir [--ping 120] [--perda 0.1] [--queda 2] | --teste');
}
