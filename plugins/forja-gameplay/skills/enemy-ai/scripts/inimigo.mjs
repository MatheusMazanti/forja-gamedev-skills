#!/usr/bin/env node
// Inimigo com percepção que acumula, máquina de estados e vez de atacar compartilhada pelo grupo.   Uso: node inimigo.mjs --teste

/** Limita quantos atacam juntos. Sem isso, cinco inimigos batem no mesmo quadro. */
export class Vez {
  constructor(n = 2, validade = 0.5) { Object.assign(this, { n, validade, donos: new Map() }); }  // dono -> { quem espera: segundos sem ver o dono agir }
  pedir(q, dt = 1 / 60) {
    if (this.donos.has(q)) return true;
    // Um dono apagado da cena não avisa ninguém. Se ele parou de agir enquanto outro espera, a vez volta para a fila.
    for (const [dono, espera] of this.donos) { espera.set(q, (espera.get(q) ?? 0) + dt); if (espera.get(q) > this.validade) this.donos.delete(dono); }
    if (this.donos.size >= this.n) return false;
    this.donos.set(q, new Map()); return true;
  }
  /** O dono avisa que segue agindo. Devolve false se a vez já não é dele. */
  renovar(q) { this.donos.get(q)?.clear(); return this.donos.has(q); }
  soltar(q) { this.donos.delete(q); }
}

export const AJUSTE = { visao: 12, cone: Math.cos((55 * Math.PI) / 180), perto: 2.5, tempoNotar: 0.6, memoria: 3, alcance: 1.8, arco: Math.cos((60 * Math.PI) / 180), aviso: 0.45, golpe: 0.15, descanso: 0.9, andar: 1.5, correr: 4 };
const NO_ATAQUE = ['aviso', 'golpe', 'descanso'];

export class Inimigo {
  constructor(x, z, vez, a = AJUSTE) { Object.assign(this, { x, z, dx: 1, dz: 0, vez, a, estado: 'patrulha', t: 0, alerta: 0, semVer: 0, ultimo: null, tonto: 0, acertou: 0, eventos: [] }); }
  /** Toda troca de estado passa por aqui: sair do ataque, por qualquer motivo, devolve a vez. */
  mudar(e) { this.estado = e; this.t = 0; this.eventos.push(e); if (!NO_ATAQUE.includes(e)) this.vez.soltar(this); }
  morrer() { if (this.estado !== 'morto') this.mudar('morto'); }
  /** Levou dano de {x,z}: conta como ver quem bateu, a qualquer distância. Não interrompe o golpe dele. */
  ferir(de) { if (this.estado === 'morto') return; this.ultimo = { x: de.x, z: de.z }; this.semVer = 0; this.alerta = 1; if (this.estado === 'patrulha' || this.estado === 'procurar') this.mudar('perseguir'); }
  atordoar(segundos) { if (this.estado !== 'morto') { this.tonto = segundos; this.mudar('atordoado'); } }  // interrompe o golpe
  olhar(p) { const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz); if (d > 1e-3) { this.dx = dx / d; this.dz = dz / d; } return d; }
  /** O alvo está à frente, dentro de um arco? limite é o cosseno da metade do arco. */
  naFrente(p, limite) { const dx = p.x - this.x, dz = p.z - this.z; return dx * this.dx + dz * this.dz >= limite * Math.hypot(dx, dz); }
  ve(j, bloqueado) { const d = Math.hypot(j.x - this.x, j.z - this.z); return !bloqueado && d <= this.a.visao && (d < this.a.perto || this.naFrente(j, this.a.cone)); }
  ir(p, v, dt) { const d = this.olhar(p), s = Math.min(d, v * dt); if (d > 1e-3) { this.x += this.dx * s; this.z += this.dz * s; } return d; }
  /** j: jogador {x,z}; bloqueado: resultado do raycast de visão, feito pela engine. */
  passo(j, bloqueado, dt) {
    if (this.estado === 'morto') return;
    const a = this.a, d = Math.hypot(j.x - this.x, j.z - this.z), ve = this.ve(j, bloqueado); this.t += dt;
    if (!this.vez.renovar(this) && (this.estado === 'aviso' || this.estado === 'golpe')) this.mudar('perseguir');   // ficou sem passo() e a vez foi para outro: recomeça a fila
    // Notar leva tempo, e menos quando está perto: dá ao jogador a chance de recuar.
    this.alerta = Math.max(0, Math.min(1, this.alerta + (ve ? (dt / a.tempoNotar) * (d < a.visao / 2 ? 1.6 : 1) : -dt / 2)));
    if (ve) { this.ultimo = { x: j.x, z: j.z }; this.semVer = 0; } else this.semVer += dt;
    switch (this.estado) {
      case 'patrulha': if (this.alerta >= 1) this.mudar('perseguir'); break;
      case 'perseguir':
        if (this.semVer > a.memoria) { this.mudar('procurar'); break; }
        if (d <= a.alcance && ve) { this.olhar(j); if (this.vez.pedir(this, dt)) this.mudar('aviso'); } // vira antes do aviso; daqui até o fim do golpe a direção não muda
        else this.ir(this.ultimo, a.correr, dt); break;                           // persegue onde viu por último, não onde o jogador está
      case 'procurar': if (this.alerta >= 1 && ve) this.mudar('perseguir'); else if (this.ir(this.ultimo, a.andar, dt) < 0.2 && this.t > 4) this.mudar('patrulha'); break;
      case 'aviso': if (this.t >= a.aviso) this.mudar('golpe'); break;             // animação de preparo: o jogador lê e reage
      case 'golpe': if (this.t >= a.golpe) { if (!bloqueado && d <= a.alcance * 1.1 && this.naFrente(j, a.arco)) this.acertou++; this.mudar('descanso'); } break; // distância não basta: rolar para as costas salva
      case 'descanso': if (this.t >= a.descanso) this.mudar('perseguir'); break;   // janela para o jogador revidar
      case 'atordoado': if (this.t >= this.tonto) this.mudar(this.ultimo ? 'perseguir' : 'patrulha'); break;
    }
  }
}

// trecho: grupo
export function criarGrupo(postos, maximo = 2, ajuste = AJUSTE) {
  const vez = new Vez(maximo);                               // uma só para o grupo inteiro
  return postos.map(([x, z]) => new Inimigo(x, z, vez, ajuste));
}
export function quadro(grupo, jogador, engine, dt) {
  for (const i of grupo) {
    if (engine.vida(i) <= 0) i.morrer();                     // devolve a vez de atacar
    i.passo(jogador, engine.temParede(i, jogador), dt);      // a engine só faz o raio e desenha o estado
    if (i.estado === 'aviso') engine.animar(i, 'preparo');
  }
}
// fim: grupo

function testar() {
  const falhas = []; try { conferir((c, m) => { if (!c) falhas.push(m); }); } catch (e) { falhas.push(`quebrou no meio: ${e.message}`); }
  if (falhas.length) { console.error([...new Set(falhas)].map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: percepção gradual, costas e parede respeitadas, golpe com aviso e direção, no máximo 2 atacando, e a vez volta quando um deles morre, some, para ou fica atordoado');
}
function conferir(certo) {
  const dt = 1 / 60, perto = (v, alvo, folga, m) => certo(Math.abs(v - alvo) <= folga, `${m}: ${v.toFixed(2)}, esperado ${alvo}`), rodar = (i, j, s, b = false) => { for (let k = 0; k < s * 60; k++) i.passo(j, b, dt); };
  const ate = (i, j, estado) => { for (let k = 0; k < 600 && i.estado !== estado; k++) i.passo(j, false, dt); certo(i.estado === estado, `não chegou a ${estado}`); };
  let i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 10, z: 0 }, 0.3); certo(i.estado === 'patrulha', 'notou instantaneamente');
  rodar(i, { x: 10, z: 0 }, 0.6); certo(i.estado !== 'patrulha', 'não notou o jogador à frente');
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: -8, z: 0 }, 3); certo(i.estado === 'patrulha', 'viu pelas costas');
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 8, z: 0 }, 5, true); certo(i.estado === 'patrulha', 'viu através da parede');
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 6, z: 0 }, 1); rodar(i, { x: 6, z: 9 }, 12, true); certo(i.eventos.includes('procurar') && i.estado === 'patrulha' && Math.abs(i.z) < 1, `deveria procurar onde viu e desistir: ${i.eventos}`);
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 3, z: 0 }, 6); certo(i.acertou > 1, 'nunca acerta parado'); certo(i.eventos.every((e, k) => e !== 'golpe' || i.eventos[k - 1] === 'aviso'), 'golpe sem aviso');

  // O golpe tem direção: quem rola para as costas durante o aviso escapa, e quem fica parado nas costas leva o próximo.
  i = new Inimigo(0, 0, new Vez()); ate(i, { x: 1.5, z: 0 }, 'aviso'); ate(i, { x: -1.5, z: 0 }, 'descanso'); certo(i.acertou === 0, 'rolar para as costas durante o aviso não evitou o golpe');
  ate(i, { x: -1.5, z: 0 }, 'aviso'); ate(i, { x: -1.5, z: 0 }, 'descanso'); certo(i.acertou === 1, 'não se virou para quem ficou nas costas');
  for (const graus of [58, 62, 135]) { // o arco tem 120°, 60 para cada lado
    const r = (graus * Math.PI) / 180; i = new Inimigo(0, 0, new Vez()); ate(i, { x: 1.5, z: 0 }, 'aviso'); ate(i, { x: 1.5 * Math.cos(r), z: 1.5 * Math.sin(r) }, 'descanso');
    certo(i.acertou === (graus < 60 ? 1 : 0), `sair ${graus} graus para o lado durante o aviso deu ${i.acertou} acerto`);
  }
  i = new Inimigo(0, 0, new Vez()); ate(i, { x: 1.5, z: 0 }, 'golpe'); rodar(i, { x: 1.5, z: 0 }, 0.3, true); certo(i.acertou === 0, 'o golpe atravessou a parede');

  const fila = (n) => criarGrupo(Array.from({ length: n }, (_, k) => [0, (k - (n - 1) / 2) * 0.4])), alvo = { x: 2, z: 0 }, atacando = (g) => g.filter((x) => ['aviso', 'golpe'].includes(x.estado)).length;
  const mortos = new Set(), engine = { vida: (x) => (mortos.has(x) ? 0 : 1), temParede: () => false, animar() {} };
  let grupo = fila(6), max = 0; for (let k = 0; k < 900; k++) { quadro(grupo, alvo, engine, dt); max = Math.max(max, atacando(grupo)); }
  certo(max === 2, `${max} atacaram juntos`); certo(grupo.filter((g) => g.acertou).length >= 3, 'a vez não circula no grupo');

  // Quatro de seis morrem durante o aviso. A vez volta no mesmo passo e os dois que sobram seguem batendo.
  grupo = fila(6); let espera = 0, piorEspera = 0;
  for (let k = 0; k < 1200; k++) {
    const vitima = mortos.size < 4 && grupo.find((g) => g.estado === 'aviso' && !mortos.has(g)); if (vitima) mortos.add(vitima);
    quadro(grupo, alvo, engine, dt); if (mortos.size) { espera = atacando(grupo) ? 0 : espera + dt; if (mortos.size < 4) piorEspera = Math.max(piorEspera, espera); }
  }
  certo(mortos.size === 4 && piorEspera < 0.1, `a morte no aviso não devolveu a vez: ${piorEspera.toFixed(2)} s sem ninguém atacar`);
  certo(grupo.every((g) => mortos.has(g) ? g.estado === 'morto' && !g.acertou : g.acertou > 3), 'os vivos pararam de atacar, ou um morto acertou');
  // Aqui os inimigos somem da lista sem chamar morrer(), como um nó apagado da cena.
  grupo = fila(6); for (let k = 0, sumiram = 0; k < 1200; k++) { if (sumiram < 4 && grupo.some((g) => g.estado === 'aviso')) { grupo = grupo.filter((g) => g.estado !== 'aviso'); sumiram = 6 - grupo.length; } quadro(grupo, alvo, engine, dt); }
  certo(grupo.length === 2 && grupo.every((g) => g.acertou > 3), `o grupo parou de atacar depois que inimigos sumiram da lista: ${grupo.map((g) => g.acertou)}`);
  // Dois param no meio do aviso (fora da tela, congelados), a vez deles vence e vai para outros. Ao voltar, não podem seguir o golpe sem ela.
  grupo = fila(4); for (let k = 0; k < 600 && atacando(grupo) < 2; k++) quadro(grupo, alvo, engine, dt);
  const parados = grupo.filter((g) => g.estado === 'aviso'), ativos = grupo.filter((g) => !parados.includes(g)); for (let k = 0; k < 60; k++) quadro(ativos, alvo, engine, dt);
  max = 0; for (let k = 0; k < 300; k++) { quadro(grupo, alvo, engine, dt); max = Math.max(max, atacando(grupo)); }
  certo(parados.length === 2 && max === 2, `quem parou no meio do aviso voltou batendo sem a vez: ${max} atacaram juntos`);
  i = new Inimigo(0, 0, new Vez(1)); ate(i, { x: 1.5, z: 0 }, 'aviso'); i.atordoar(1); rodar(i, { x: 1.5, z: 0 }, 0.9); certo(i.acertou === 0 && i.vez.donos.size === 0, 'atordoar não interrompeu o golpe'); rodar(i, { x: 1.5, z: 0 }, 1.5); certo(i.acertou === 1, 'não voltou do atordoamento');
  // Levar dano conta como ver quem bateu: ele reage fora do cone, procura no lugar do tiro e desiste.
  i = new Inimigo(0, 0, new Vez()); i.ferir({ x: -8, z: 0 }); certo(i.estado === 'perseguir', 'levou um tiro pelas costas e não reagiu'); rodar(i, { x: -8, z: 20 }, 3.5); certo(i.estado === 'procurar' && Math.hypot(i.x + 8, i.z) < 0.1, 'não foi ao lugar de onde veio o tiro'); rodar(i, { x: -8, z: 20 }, 4); certo(i.estado === 'patrulha', 'não desistiu de quem atirou e sumiu');
  i = new Inimigo(0, 0, new Vez()); i.ferir({ x: -8, z: 0 }); i.atordoar(1); rodar(i, { x: -8, z: 0 }, 1.1); certo(i.estado === 'perseguir', 'o golpe forte pelas costas o devolveu à patrulha');
  i = new Inimigo(0, 0, new Vez()); ate(i, { x: 1.5, z: 0 }, 'aviso'); i.ferir({ x: 1.5, z: 0 }); certo(i.estado === 'aviso', 'um dano comum interrompeu o golpe dele'); i.morrer(); i.ferir({ x: 1.5, z: 0 }); certo(i.estado === 'morto', 'o dano ressuscitou o morto');

  // Os números de AJUSTE, com o inimigo longe da origem. Quanto leva para notar, de longe e de perto:
  const X = 7, Z = -4, em = (dx, dz) => ({ x: X + dx, z: Z + dz }), aqui = (vez = new Vez()) => new Inimigo(X, Z, vez), graus = (d, a) => em(d * Math.cos((a * Math.PI) / 180), d * Math.sin((a * Math.PI) / 180));
  const demora = (x, onde, sair) => { let s = 0; for (; s < 20 && x.estado !== sair; s += dt) x.passo(onde, false, dt); return s; };
  perto(demora(aqui(), em(10, 0), 'perseguir'), 0.6, 0.02, 'segundos para notar a 10 m'); perto(demora(aqui(), em(5, 0), 'perseguir'), 0.38, 0.02, 'segundos para notar a 5 m');
  const viu = (onde) => { const x = aqui(); rodar(x, onde, 1); return x.estado !== 'patrulha'; }; certo(viu(graus(6, 50)) && viu(graus(6, -50)) && !viu(graus(6, 60)) && !viu(graus(6, -60)), 'o cone de visão não tem 110°');
  certo(viu(em(11.9, 0)) && !viu(em(12.1, 0)), 'a visão não vai até 12 m'); certo(viu(em(-2, 0)), 'não percebeu quem estava a 2 m, nas costas');
  i = aqui(); rodar(i, em(10, 0), 0.5); rodar(i, em(10, 0), 0.4, true); certo(i.estado === 'patrulha' && i.alerta > 0.5, 'o medidor de percepção não desce devagar'); rodar(i, em(10, 0), 0.3); certo(i.estado === 'perseguir', 'o medidor de percepção recomeçou do zero');
  // Perseguição: corre a 4 m/s até onde viu por último, espera 3 s sem ver, procura por 4 s e desiste.
  i = aqui(); rodar(i, em(11, -4), 1); const d0 = Math.hypot(i.x - X - 11, i.z - Z + 4); rodar(i, em(11, -4), 1); perto(d0 - Math.hypot(i.x - X - 11, i.z - Z + 4), 4, 0.05, 'velocidade ao perseguir'); certo(i.z < Z - 0.5, 'não andou no eixo z');
  i = aqui(); rodar(i, em(6, 0), 1); const quando = {}; for (let s = 0; s < 12; s += dt) { i.passo(em(6, 9), true, dt); quando[i.estado] ??= s; } perto(quando.procurar, 3, 0.05, 'segundos até parar de perseguir quem sumiu'); perto(quando.patrulha - quando.procurar, 4, 0.05, 'segundos de procura');
  perto(i.x, X + 6, 0.05, 'terminou onde viu o jogador por último, em x'); perto(i.z, Z, 0.05, 'terminou onde viu o jogador por último, em z');
  i = aqui(); rodar(i, em(6, 0), 1); for (let k = 0; k < 3; k++) { rodar(i, em(6, 0), 2, true); rodar(i, em(6, 0), 0.1); } certo(!i.eventos.includes('procurar'), 'desistiu de quem ele viu há menos de 3 s');
  i = aqui(); rodar(i, em(6, 0), 1); rodar(i, em(6, 9), 4, true); certo(i.estado === 'procurar', 'não procurou'); rodar(i, em(11, 0), 0.2); certo(i.estado === 'procurar', 'achou o jogador de novo sem precisar notar'); rodar(i, em(11, 0), 0.5); certo(i.estado === 'perseguir', 'viu o jogador durante a procura e não foi atrás');
  // O golpe: 0,45 s de aviso, 0,15 s de golpe e 0,9 s de descanso. Recuar durante o aviso também salva.
  i = aqui(); demora(i, em(1.5, 0), 'aviso'); perto(demora(i, em(1.5, 0), 'golpe'), 0.45, 0.02, 'segundos de aviso'); perto(demora(i, em(1.5, 0), 'descanso'), 0.15, 0.02, 'segundos de golpe'); perto(demora(i, em(1.5, 0), 'perseguir'), 0.9, 0.02, 'segundos de descanso');
  for (const [d, leva] of [[1.9, 1], [2.1, 0]]) { i = aqui(); demora(i, em(1.7, 0), 'aviso'); demora(i, em(d, 0), 'descanso'); certo(i.acertou === leva, `a ${d} m, o golpe deu ${i.acertou} acerto`); }
  certo((i = aqui(), rodar(i, em(1.9, 0), 0.8), i.x > X), 'atacou de longe, sem chegar no alcance de 1,8 m');
  for (const [v, parte] of [[2, 1], [3, 0]]) { i = aqui(); for (let k = 0; k < 3600; k++) i.passo(graus(1.5, ((v / 1.5) * k * dt * 180) / Math.PI), false, dt); const golpes = i.eventos.filter((e) => e === 'golpe').length; certo(golpes > 30 && i.acertou === parte * golpes, `com o jogador em círculo a ${v} m/s, acertou ${i.acertou} de ${golpes} golpes`); }
  // A vez de quem parou de agir vence em 0,5 s. Com passo() raro, ela vence no meio do golpe, e a validade precisa ser maior.
  const so = new Vez(1), [p1, p2] = [aqui(so), aqui(so)]; certo(so.pedir(p1) === true && so.pedir(p1) === true && so.pedir(p2) === false, 'pedir() não respondeu quem tem a vez');
  const vez = new Vez(1), dono = aqui(vez), outro = new Inimigo(X, Z + 0.4, vez); for (let k = 0; k < 60 && dono.estado !== 'aviso'; k++) { dono.passo(em(1.5, 0), false, dt); outro.passo(em(1.5, 0), false, dt); } rodar(outro, em(1.5, 0), 0.4); certo(outro.estado === 'perseguir', 'tomou a vez de quem ainda estava agindo'); perto(0.4 + demora(outro, em(1.5, 0), 'aviso'), 0.5, 0.05, 'segundos até a vez de quem sumiu vencer');
  for (const [validade, acerta] of [[0.5, false], [1, true]]) { const v = new Vez(2, validade), g = Array.from({ length: 6 }, (_, k) => new Inimigo(X, Z + k * 0.3, v, { ...AJUSTE, visao: 15 })); for (let k = 0; k < 100; k++) for (const x of g) x.passo(em(1.4, 0.75), false, 0.6); certo(g.every((x) => x.acertou > 0) === acerta, `com passo de 0,6 s e validade de ${validade} s, acertos: ${g.map((x) => x.acertou)}`); }
  // quadro() leva à percepção a parede que a engine viu, entre este inimigo e este jogador. E o grupo enxerga até 12 m, ou o que o ajuste pedir.
  const vigiar = (x, parede, ajuste) => { const [g] = criarGrupo([[X, Z]], 2, ajuste), j = em(x, 0); for (let k = 0; k < 300; k++) quadro([g], j, { vida: () => 1, temParede: (de, para) => parede && de === g && para === j, animar() {} }, dt); return g; };
  const tapado = vigiar(1.5, true); certo(tapado.estado === 'patrulha' && !tapado.eventos.length && !tapado.acertou, `no grupo, a parede não escondeu o jogador: ${tapado.eventos}`); certo(vigiar(1.5, false).acertou > 1, 'no grupo, sem parede, o inimigo não atacou');
  certo(vigiar(11.9, false).eventos.length && !vigiar(12.1, false).eventos.length, 'o grupo não enxerga até 12 m'); certo(vigiar(14.9, false, { ...AJUSTE, visao: 15 }).eventos.length, 'o grupo não usou o ajuste pedido');
  // quadro(): a engine recebe o preparo em todos os quadros do aviso, e só neles.
  let preparos = 0, avisos = 0; const um = criarGrupo([[X, Z]]); for (let k = 0; k < 300; k++) { quadro(um, em(1.5, 0), { vida: () => 1, temParede: () => false, animar(_, nome) { preparos += nome === 'preparo'; } }, dt); avisos += um[0].estado === 'aviso'; } certo(preparos === avisos && avisos > 50, `a engine animou o preparo em ${preparos} quadros, e o aviso teve ${avisos}`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('inimigo.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node inimigo.mjs --teste');
}
