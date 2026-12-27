#!/usr/bin/env node
// Previsão no cliente e reconciliação com o servidor, com latência, variação e perda simuladas.
// Uso: node rede.mjs --medir [--ping 120] [--perda 0.1]   |   node rede.mjs --teste

/** A MESMA função roda no cliente e no servidor. Qualquer diferença entre as duas vira tremor. */
export function mover(e, entrada, dt) { const v = e.v + (entrada * 8 - e.v) * Math.min(1, 10 * dt); let x = e.x + v * dt; if (x > e.parede) x = e.parede; return { ...e, v, x }; }

export class Cliente {
  constructor(estado) { this.estado = estado; this.pendentes = []; this.seq = 0; this.maiorCorrecao = 0; }
  entrar(entrada, dt) { const c = { seq: ++this.seq, entrada, dt }; this.pendentes.push(c); this.estado = mover(this.estado, entrada, dt); return c; } // responde já
  receber({ seq, estado }) { // parte do estado oficial (mantendo o que só o cliente acredita sobre o mundo) e refaz o que falta confirmar
    this.pendentes = this.pendentes.filter((c) => c.seq > seq);
    let e = { ...estado, parede: this.estado.parede }; for (const c of this.pendentes) e = mover(e, c.entrada, c.dt);
    this.maiorCorrecao = Math.max(this.maiorCorrecao, Math.abs(e.x - this.estado.x)); this.estado = e;
  }
}
export class Servidor {
  constructor(estado) { this.estado = estado; this.ultimo = 0; }
  receber(lote) { for (const c of lote) if (c.seq === this.ultimo + 1 && Math.abs(c.entrada) <= 1 && c.dt <= 0.05) { this.estado = mover(this.estado, c.entrada, c.dt); this.ultimo = c.seq; } } // ignora repetido e entrada impossível
}

export function simular({ ping = 100, variacao = 20, perda = 0.05, previsao = true, segundos = 10, semente = 1, paredeSurpresa = Infinity } = {}) {
  let s = semente; const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296, dt = 1 / 60;
  const ini = { x: 0, v: 0, parede: Infinity }, cli = new Cliente(ini), srv = new Servidor({ ...ini, parede: paredeSurpresa }), ida = [], volta = []; let resposta = null, visto = 0;
  const enviar = (fila, t, m) => { if (r() >= perda) fila.push([t + (ping / 2 + r() * variacao) / 1000, m]); };
  for (let q = 0; q < segundos * 60; q++) {
    const t = q * dt, entrada = Math.floor(t) % 2 === 0 ? 1 : -1, x0 = cli.estado.x; cli.entrar(entrada, dt);
    enviar(ida, t, cli.pendentes.slice(-30));                       // manda também as entradas não confirmadas: perda de pacote não vira buraco
    for (const [k, m] of ida.filter(([k]) => k <= t)) srv.receber(m); for (let i = ida.length - 1; i >= 0; i--) if (ida[i][0] <= t) ida.splice(i, 1);
    if (q % 3 === 0) enviar(volta, t, { seq: srv.ultimo, estado: srv.estado });
    let novo = null; for (let i = volta.length - 1; i >= 0; i--) if (volta[i][0] <= t) { const m = volta.splice(i, 1)[0][1]; if (!novo || m.seq > novo.seq) novo = m; }
    if (novo && novo.seq >= visto) { visto = novo.seq; cli.receber(novo); }
    const mostrado = previsao ? cli.estado.x : (novo?.estado.x ?? 0); if (resposta === null && Math.abs(mostrado) > 1e-6 && (previsao ? cli.estado.x !== x0 : true)) resposta = t * 1000 + dt * 1000;
  }
  return { respostaMs: resposta, correcao: cli.maiorCorrecao, atraso: cli.seq - srv.ultimo, final: Math.abs(cli.estado.x - srv.estado.x) };
}
function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  const com = simular({ ping: 150, perda: 0.1 }), sem = simular({ ping: 150, perda: 0.1, previsao: false });
  certo(com.respostaMs < 20, `com previsão demorou ${com.respostaMs} ms`); certo(sem.respostaMs > 140, `sem previsão deveria sentir o ping: ${sem.respostaMs}`);
  certo(com.correcao < 1e-9, `correção sem motivo: ${com.correcao}`); certo(com.atraso < 30, 'o servidor parou de receber');
  const parede = simular({ ping: 150, perda: 0, paredeSurpresa: 3 }); certo(parede.correcao > 0.2, 'a parede que só o servidor conhece deveria corrigir o cliente');
  const s = new Servidor({ x: 0, v: 0, parede: Infinity }); s.receber([{ seq: 1, entrada: 50, dt: 1 / 60 }]); certo(s.ultimo === 0, 'aceitou entrada trapaceada');
  console.log('ok');
}
const a = process.argv.slice(2), num = (k, p) => (a.includes(`--${k}`) ? Number(a[a.indexOf(`--${k}`) + 1]) : p);
if (a.includes('--teste')) testar();
else if (a.includes('--medir')) { const o = { ping: num('ping', 120), perda: num('perda', 0.05) }; for (const previsao of [false, true]) { const r = simular({ ...o, previsao }); console.log(`${previsao ? 'com' : 'sem'} previsão: resposta ao comando em ${r.respostaMs.toFixed(0)} ms, maior correção ${r.correcao.toFixed(3)} m`); } }
else if (process.argv[1]?.endsWith('rede.mjs')) console.log('node rede.mjs --medir [--ping 120] [--perda 0.1] | --teste');
