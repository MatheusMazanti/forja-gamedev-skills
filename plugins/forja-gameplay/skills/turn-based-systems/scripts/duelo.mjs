#!/usr/bin/env node
// Cartas contra um inimigo só, com a intenção à vista: a versão pequena do turnos.mjs, sem mapa, reação nem desfazer. Copie o trecho "duelo" para o jogo.
//   node duelo.mjs --exemplo > dados.json              os dados de uma corrida de 5 lutas
//   node duelo.mjs dados.json                          confere os dados
//   node duelo.mjs dados.json --robos 500 > medido.json  três robôs jogam a corrida; quem lê a saída é o sequencia.py, da skill difficulty-balance
//   node duelo.mjs --teste

// trecho: duelo
/** As regras e o estado (e) de uma luta, sem tela. O estado é JSON puro: salvar é gravar e, e prever é jogar em uma cópia. */
export class Duelo {
  constructor(dados, estado) { Object.assign(this, { dados, e: estado, fatos: [], mudo: false, batidas: [] }); }
  /** Da segunda luta em diante, passe a vida que sobrou e o baralho de agora. */
  static novo(dados, inimigo, semente, { vida = dados.heroi.vida, baralho = dados.heroi.baralho } = {}) {
    const corpo = (max, tem) => ({ vida: tem, max, bloqueio: 0, energia: 0, ...Object.fromEntries(Object.keys(dados.estados).map((nome) => [nome, 0])) }), dele = dados.inimigos[inimigo].vida;
    const d = new Duelo(dados, { inimigo, sorte: semente >>> 0, turno: 0, fim: '', cartas: [...baralho], compra: [], mao: [], descarte: [], exilio: [], plano: 0, intencao: '', heroi: corpo(dados.heroi.vida, vida), monstro: corpo(dele, dele) });
    d.e.compra = d.embaralhar([...baralho.keys()]); // cartas[n] é o nome da cópia n, e as pilhas guardam o n: duas iguais não se confundem
    d.planejar();
    d.abrirTurno();
    return d;
  }
  copia() { const d = new Duelo(this.dados, structuredClone(this.e)); d.mudo = true; return d; }

  /** '' ou o motivo, para a tela explicar. n é o número da cópia, e não o lugar dela na mão. */
  pode(n) { return this.e.fim ? 'fim' : !this.e.mao.includes(n) ? 'mao' : this.carta(n).custo > this.e.heroi.energia ? 'energia' : ''; }
  carta(n) { return this.dados.acoes[this.e.cartas[n]]; }
  jogar(n) {
    const { e } = this, motivo = this.pode(n), carta = this.carta(n);
    if (motivo) return motivo;
    e.heroi.energia -= carta.custo;
    e.mao = e.mao.filter((x) => x !== n);
    this.contar('jogou', { carta: n });
    this.efeitos(carta, 'heroi', 'monstro');
    e[carta.exila ? 'exilio' : 'descarte'].push(n); // só depois do efeito: senão "compre 1" traria a própria carta
    this.contar('guardou', { carta: n });
    return '';
  }
  passar() {
    const { e } = this;
    if (e.fim) return;
    e.descarte.push(...e.mao);
    e.mao = [];
    this.contar('largou');
    this.fimDaVez('heroi');
    if (!e.fim) this.vezDoMonstro();
    if (!e.fim) this.abrirTurno();
  }

  // trecho: intencao
  /** Decide a próxima jogada do inimigo e guarda o NOME dela. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora. */
  planejar() {
    const { e } = this, { plano } = this.dados.inimigos[e.inimigo], opcoes = [plano[e.plano % plano.length]].flat(); // o plano roda em ordem; uma lista dentro dele é sorteio
    e.plano++;
    e.intencao = opcoes[opcoes.length > 1 ? this.sortear() % opcoes.length : 0];
    this.contar('planejou', { acao: e.intencao });
  }
  /** Faz o que anunciou. Sem intenção (atordoado, por exemplo: e.intencao = ''), perde a vez. */
  vezDoMonstro() {
    const { e } = this, acao = e.intencao;
    e.monstro.bloqueio = 0;
    e.intencao = '';
    this.batidas = [];
    this.contar('agiu', { acao });
    if (acao) this.efeitos(this.dados.acoes[acao], 'monstro', 'heroi');
    if (!e.fim) this.fimDaVez('monstro');
    if (!e.fim) this.planejar();
  }
  /** Para desenhar em cima do inimigo: { acao, golpes: [7, 7], perde: 9, cai: false }. golpes é o número do ícone; perde, a vida que sai se o herói passar agora, já com o bloqueio dele.
   *  É a vez do inimigo de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. */
  anuncio() {
    const { heroi, fim, intencao: acao } = this.e, d = this.copia();
    if (fim || !acao) return null;
    d.e.heroi.vida += 9999; // senão, o golpe que mata esconderia os seguintes
    d.passar();
    const perde = Math.min(heroi.vida, heroi.vida + 9999 - d.e.heroi.vida);
    return { acao, golpes: d.batidas, perde, cai: perde === heroi.vida };
  }
  // fim: intencao

  /** Para a carta na mão, antes de soltar: { tira, cai, perde }. tira é a vida que sai do inimigo; perde, o que ele tira do herói depois dela. */
  prever(n) {
    const d = this.copia();
    if (d.jogar(n)) return null;
    return { tira: this.e.monstro.vida - d.e.monstro.vida, cai: d.e.fim === 'heroi', perde: d.anuncio()?.perde ?? 0 };
  }
  /** O único lugar em que os estados mexem no golpe. Número que não muda nunca (força, armadura) entra aqui também. */
  dano(n, de, em) {
    let por = 100; // do dano, em porcentagem
    for (const [nome, { forca = 100, sofre = 100 }] of Object.entries(this.dados.estados)) {
      if (de[nome] > 0) por = Math.floor((por * forca) / 100);
      if (em[nome] > 0) por = Math.floor((por * sofre) / 100);
    }
    return Math.floor((n * por) / 100);
  }
  efeitos(acao, quem, outro) {
    const { e } = this;
    for (const { tipo, n, campo, em } of acao.faz) {
      if (e.fim) return;
      const alvo = acao.alvo === 'eu' || em === 'eu' ? quem : outro, u = e[alvo];
      if (tipo === 'golpe') this.ferir(alvo, this.dano(n, e[quem], u), quem);
      else if (tipo === 'comprar') this.comprar(n);
      else if (tipo === 'cura') { u.vida = Math.min(u.max, u.vida + n); this.contar('curou', { quem: alvo, n }); }
      else if (tipo === 'soma') { u[campo] = Math.max(0, u[campo] + n); this.contar('somou', { quem: alvo, campo, n }); }
      else throw new Error(`efeito que não existe: ${tipo}`);
    }
  }
  /** de vazio é veneno e afins, que passam pelo bloqueio. */
  ferir(alvo, n, de = '') {
    const u = this.e[alvo], seguro = de ? Math.min(u.bloqueio, n) : 0;
    u.bloqueio -= seguro;
    u.vida = Math.max(0, u.vida - n + seguro);
    if (de) this.batidas.push(n);
    if (!u.vida) this.e.fim = alvo === 'heroi' ? 'monstro' : 'heroi'; // quem venceu
    this.contar('dano', { quem: alvo, n: n - seguro, seguro });
  }
  abrirTurno() {
    const { e } = this, { energia, mao } = this.dados.heroi;
    e.turno++;
    e.heroi.bloqueio = 0;
    e.heroi.energia = energia;
    this.contar('turno');
    this.comprar(mao);
  }
  fimDaVez(quem) { // o único lugar em que a duração cai
    const u = this.e[quem], dores = [];
    for (const [nome, { dano }] of Object.entries(this.dados.estados)) if (u[nome] > 0) { u[nome]--; if (dano) dores.push(dano); }
    for (const n of dores) if (!this.e.fim) this.ferir(quem, n);
  }
  comprar(quantas) {
    const { e } = this;
    for (let i = 0; i < quantas && e.mao.length < 10; i++) {
      if (!e.compra.length) { e.compra = this.embaralhar(e.descarte); e.descarte = []; }
      if (!e.compra.length) return;
      e.mao.push(e.compra.pop());
      this.contar('comprou', { carta: e.mao.at(-1) });
    }
  }
  /** O sorteio (mulberry32) é um número dentro do estado: fechar e abrir não muda a próxima carta. */
  sortear() {
    const s = this.e.sorte = (this.e.sorte + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }
  embaralhar(lista) {
    const c = [...lista];
    for (let i = c.length - 1; i > 0; i--) { const k = this.sortear() % (i + 1); [c[i], c[k]] = [c[k], c[i]]; }
    return c;
  }
  contar(tipo, mais = {}) { if (!this.mudo) this.fatos.push({ tipo, ...mais, e: structuredClone(this.e) }); } // cada fato leva o estado daquele instante: a tela nunca lê o futuro
}
// fim: duelo

// trecho: tela
/** Toca um fato por vez. Chame quadro(dt) a cada desenho e desenhe visto, nunca duelo.e, que já está no fim da jogada. tocar(fato) começa a animação e devolve os segundos dela. */
export class Tela {
  constructor(duelo, tocar) { Object.assign(this, { duelo, tocar, falta: 0, visto: duelo.fatos[0]?.e ?? duelo.e }); }
  get ocupada() { return this.falta > 0 || this.duelo.fatos.length > 0; } // enquanto for true, não aceite clique
  quadro(dt) {
    this.falta -= dt;
    while (this.falta <= 0 && this.duelo.fatos.length) {
      const fato = this.duelo.fatos.shift();
      this.visto = fato.e;
      this.falta += this.tocar(fato) || 0; // sem o || 0, um fato que não devolve tempo trava a tela para sempre
    }
    this.falta = Math.max(0, this.falta);
  }
  /** O texto em cima do inimigo: "9", "4 x3", "9 (perde 4)", "se prepara". Vazio enquanto ele age. */
  get intencao() {
    const a = new Duelo(this.duelo.dados, this.visto).anuncio(), soma = a?.golpes.reduce((x, y) => x + y, 0);
    if (!a) return '';
    if (!a.golpes.length) return a.perde ? `se prepara (perde ${a.perde})` : 'se prepara';
    const iguais = a.golpes.every((n) => n === a.golpes[0]), numero = !iguais ? a.golpes.join(' + ') : a.golpes.length > 1 ? `${a.golpes[0]} x${a.golpes.length}` : `${soma}`;
    return numero + (a.cai ? ' (mata)' : a.perde === soma ? '' : ` (perde ${a.perde})`);
  }
}
// fim: tela

/** Uma corrida de cinco lutas. O demo/duelo.json é este mesmo objeto, para o Godot. */
export const EXEMPLO = {
  heroi: { vida: 50, energia: 3, mao: 5, baralho: ['golpe', 'golpe', 'golpe', 'golpe', 'escudo', 'escudo', 'escudo', 'escudo', 'frasco', 'expor'] },
  estados: { veneno: { dano: 3 }, fraco: { forca: 75 }, exposto: { sofre: 150 } },
  acoes: {
    golpe: { custo: 1, faz: [{ tipo: 'golpe', n: 6 }] },
    escudo: { custo: 1, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 5 }] },
    frasco: { custo: 1, faz: [{ tipo: 'soma', campo: 'fraco', n: 2 }, { tipo: 'soma', campo: 'veneno', n: 2 }] },
    expor: { custo: 2, faz: [{ tipo: 'golpe', n: 8 }, { tipo: 'soma', campo: 'exposto', n: 2 }] },
    investida: { custo: 1, faz: [{ tipo: 'golpe', n: 5 }, { tipo: 'soma', campo: 'bloqueio', n: 4, em: 'eu' }] },
    estudo: { custo: 0, alvo: 'eu', exila: true, faz: [{ tipo: 'comprar', n: 2 }] },
    rajada: { custo: 1, faz: [{ tipo: 'golpe', n: 3 }, { tipo: 'golpe', n: 3 }, { tipo: 'golpe', n: 3 }] },
    mordida: { faz: [{ tipo: 'golpe', n: 9 }] },
    bote: { faz: [{ tipo: 'golpe', n: 4 }, { tipo: 'golpe', n: 4 }, { tipo: 'golpe', n: 4 }] },
    uivo: { alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 9 }] },
    rasgo: { faz: [{ tipo: 'golpe', n: 6 }, { tipo: 'soma', campo: 'exposto', n: 2 }] },
    pancada: { faz: [{ tipo: 'golpe', n: 17 }] },
  },
  // plano: as jogadas em ordem, em roda. Uma lista dentro dele é sorteio; repetir o nome nela aumenta a chance.
  inimigos: {
    lobo: { vida: 38, plano: ['mordida', ['mordida', 'uivo'], 'rasgo'] },
    javali: { vida: 60, plano: ['uivo', 'pancada', ['mordida', 'rasgo']] },
    alcateia: { vida: 72, plano: ['bote', ['uivo', 'rasgo'], 'bote'] },
    urso: { vida: 84, plano: ['rasgo', 'pancada', ['uivo', 'mordida', 'mordida']] },
    velho: { vida: 70, plano: ['uivo', 'rasgo', 'bote', 'pancada'] },
  },
  corrida: [{ contra: 'lobo', cura: 10, premio: 'investida' }, { contra: 'javali', cura: 10, premio: 'rajada' }, { contra: 'alcateia', cura: 10, premio: 'estudo' }, { contra: 'urso', cura: 10, premio: 'investida' }, { contra: 'velho' }],
};

/** Erros de digitação nos dados, antes de a luta quebrar na mão de alguém. */
export function conferir(d) {
  const faltam = ['heroi', 'estados', 'acoes', 'inimigos', 'corrida'].filter((k) => !d?.[k]);
  if (faltam.length) return [`falta no arquivo: ${faltam.join(', ')} (veja --exemplo)`];
  const erros = [], diz = (c, onde, o) => { if (!c) erros.push(`${onde}: ${o}`); }, inteiro = (n, min = 0) => Number.isInteger(n) && n >= min, campos = ['bloqueio', 'energia', ...Object.keys(d.estados)];
  for (const [nome, a] of Object.entries(d.acoes)) {
    diz(a.faz?.length, `ação ${nome}`, "falta 'faz'");
    for (const x of a.faz ?? []) {
      diz(['golpe', 'soma', 'cura', 'comprar'].includes(x.tipo), `ação ${nome}`, `efeito '${x.tipo}' não existe`);
      diz([undefined, 'eu'].includes(x.em) && (x.tipo !== 'cura' || a.alvo === 'eu' || x.em === 'eu'), `ação ${nome}`, `${x.tipo} cai no outro lado: use "em": "eu"`);
      diz(x.tipo === 'soma' ? campos.includes(x.campo) && Number.isInteger(x.n) : inteiro(x.n, 1), `ação ${nome}`, `${x.tipo} com n ${x.n}${x.tipo === 'soma' ? ` no campo '${x.campo}'` : ''}`);
    }
  }
  const { vida, energia, mao, baralho = [] } = d.heroi;
  diz(inteiro(vida, 1) && inteiro(energia, 1) && inteiro(mao, 1) && baralho.length, 'heroi', 'vida, energia, mao e baralho não podem faltar');
  for (const c of [...baralho, ...d.corrida.flatMap((l) => l.premio ?? [])]) diz(inteiro(d.acoes[c]?.custo), 'baralho', `a carta '${c}' não existe, ou não tem custo`);
  for (const [nome, i] of Object.entries(d.inimigos)) {
    diz(inteiro(i.vida, 1) && i.plano?.length && i.plano.every((p) => p.length), `inimigo ${nome}`, 'falta vida ou plano, ou há uma lista vazia no plano');
    for (const a of (i.plano ?? []).flat()) diz(d.acoes[a] && !d.acoes[a].faz?.some((x) => x.tipo === 'comprar'), `inimigo ${nome}`, `a jogada '${a}' não existe, ou compra carta`);
  }
  for (const l of d.corrida) diz(d.inimigos[l.contra], 'corrida', `o inimigo '${l.contra}' não existe`);
  return erros;
}

/** Três jogadores de mentira. Recebem o duelo e devolvem a carta, ou -1 para passar. */
export const ROBOS = {
  simples: (d) => d.e.mao.find((n) => !d.pode(n)) ?? -1, // gasta a energia na ordem em que as cartas vieram, sem olhar a intenção
  medio: (d) => pensar(d, 1), // olha a intenção, uma carta por vez
  bom: (d) => pensar(d, 3), // planeja o turno, três cartas à frente
};
function pensar(d, fundo) {
  const c = d.copia();
  c.e.compra = c.embaralhar(c.e.compra); // ele sabe o que tem no baralho, e não a ordem
  return melhor(c, fundo)[1];
}
function melhor(d, fundo) {
  let saida = [nota(d), -1]; const vistas = new Set();
  for (const n of d.e.mao) {
    if (d.pode(n) || vistas.has(d.e.cartas[n])) continue;
    vistas.add(d.e.cartas[n]);
    const c = d.copia(); c.jogar(n);
    const x = fundo > 1 && !c.e.fim ? melhor(c, fundo - 1)[0] : nota(c);
    if (x > saida[0]) saida = [x, n];
  }
  return saida;
}
/** Como a luta fica depois da resposta do inimigo. Vida do herói pesa mais, porque ela não volta inteira para a luta seguinte. */
function nota(d) {
  const c = d.copia(); c.passar();
  const { heroi, monstro, fim } = c.e, estados = Object.keys(d.dados.estados).reduce((s, k) => s + monstro[k] - heroi[k], 0);
  return fim === 'monstro' ? -1000 - monstro.vida : 1.4 * heroi.vida - monstro.vida + 2 * estados + (fim ? 1000 : 0);
}
/** A corrida inteira. Devolve a vida no fim de cada luta: [44, 31, 0] morreu na terceira. */
export function correr(dados, semente, robo) {
  let { vida, baralho } = dados.heroi; const vidas = [];
  for (const [k, { contra, cura = 0, premio }] of dados.corrida.entries()) {
    const d = Duelo.novo(dados, contra, semente * 101 + k, { vida, baralho });
    for (d.mudo = true; !d.e.fim;) {
      if (d.e.turno > 60) throw new Error(`${contra}, semente ${semente}: 60 turnos e ninguém caiu`);
      const n = robo(d);
      if (n < 0) d.passar(); else d.jogar(n);
    }
    vidas.push(d.e.heroi.vida);
    if (d.e.fim === 'monstro') break;
    vida = Math.min(dados.heroi.vida, d.e.heroi.vida + cura);
    if (premio) baralho = [...baralho, premio];
  }
  return vidas;
}
/** O que o sequencia.py, da difficulty-balance, lê com --medido: a vida no fim de cada luta, por robô. */
export const medir = (dados, vezes) => ({ vida: dados.heroi.vida, lutas: dados.corrida.map(({ contra, cura = 0 }) => ({ nome: contra, cura })),
  corridas: Object.fromEntries(Object.entries(ROBOS).map(([nome, robo]) => [nome, Array.from({ length: vezes }, (_, k) => correr(dados, k + 1, robo))])) });

/** Uma linha por carta e por inimigo: o arquivo é para editar à mão. */
const escrever = (d) => `{\n${Object.entries(d).map(([k, v]) => ` "${k}": ${['acoes', 'inimigos'].includes(k) ? `{\n${Object.entries(v).map(([nome, x]) => `  "${nome}": ${JSON.stringify(x)}`).join(',\n')}\n }` : JSON.stringify(v)}`).join(',\n')}\n}`;

const acaso = (s) => () => (s = (s * 16807) % 2147483647); // sorteio do teste, separado da sorte do jogo e igual no Godot
/** Um comando ao acaso: uma carta que dá para jogar, ou passar. */
export const qualquer = (d, sorteia) => { const pode = [...d.e.mao.filter((n) => !d.pode(n)), -1]; return pode[sorteia() % pode.length]; };
/** 400 comandos ao acaso nas lutas da corrida, com o estado em texto na conta: o mesmo número sai no Godot. */
export function passeio(dados, semente, comandos = 400) {
  const sorteia = acaso(semente); let lutas = 0, conta = 2166136261;
  const outra = () => Duelo.novo(dados, dados.corrida[lutas % dados.corrida.length].contra, semente + 1000 * lutas++);
  let d = outra();
  for (let i = 0; i < comandos; i++) {
    const n = qualquer(d, sorteia);
    if (n < 0) d.passar(); else d.jogar(n);
    for (const letra of JSON.stringify([d.e, d.anuncio()])) conta = Math.imul(conta ^ letra.charCodeAt(0), 16777619) >>> 0;
    if (d.e.fim) d = outra();
  }
  return `${lutas} ${conta}`;
}
const OURO = '17 3522384698';

async function testar() {
  const { default: certo } = await import('node:assert/strict'), { readFileSync, existsSync } = await import('node:fs'), { fileURLToPath } = await import('node:url');
  const aqui = (caminho) => fileURLToPath(new URL(caminho, import.meta.url)), foto = (d) => JSON.stringify(d.e), mudar = (f) => { const c = structuredClone(EXEMPLO); f(c); return c; };
  /** Uma luta com a mão e o plano que o teste quer. */
  const armar = (mao, plano, ajuste = () => {}) => {
    const d = Duelo.novo(mudar((c) => { c.heroi.baralho = [...mao, ...Array(10).fill('escudo')]; c.inimigos.lobo.plano = plano; ajuste(c); }), 'lobo', 1);
    Object.assign(d.e, { compra: [...d.e.cartas.keys()].slice(mao.length), mao: [...mao.keys()], descarte: [] });
    return d;
  };

  // O jogo muda, e o número muda junto, sem o inimigo trocar de jogada.
  let d = armar(['frasco', 'escudo', 'golpe'], ['bote']);
  certo.deepEqual(d.anuncio(), { acao: 'bote', golpes: [4, 4, 4], perde: 12, cai: false });
  d.jogar(0); certo.deepEqual(d.anuncio().golpes, [3, 3, 3], 'fraco não baixou o número do ícone');
  d.jogar(1); certo.deepEqual([d.anuncio().golpes, d.anuncio().perde], [[3, 3, 3], 4], 'o bloqueio mudou o golpe, e não só a vida que sai');
  d = armar(['golpe'], ['rasgo', 'mordida']); d.passar(); certo.deepEqual(d.anuncio().golpes, [13], 'exposto por 2 turnos: o ícone deveria contar com ele no golpe seguinte');
  d.e.heroi.exposto = 1; certo.deepEqual(d.anuncio().golpes, [9], 'exposto acaba no fim do turno do herói, antes do golpe: o ícone não pode contar com ele');
  d.e.heroi.vida = 3; certo.deepEqual([d.anuncio().perde, d.anuncio().cai], [3, true]);
  d = armar(['golpe'], ['bote']); d.e.heroi.vida = 5; certo.deepEqual(d.anuncio(), { acao: 'bote', golpes: [4, 4, 4], perde: 5, cai: true }, 'o golpe que mata escondeu os seguintes');
  d = armar(['golpe'], ['mordida']); d.e.intencao = ''; const vida = d.e.heroi.vida; certo.equal(d.anuncio(), null); d.passar(); certo.deepEqual([d.e.heroi.vida, d.e.intencao], [vida, 'mordida'], 'atordoado, deveria perder a vez e planejar de novo');
  d = armar(['golpe'], ['uivo', ['mordida', 'rasgo'], 'bote']); const ditas = []; for (let k = 0; k < 30; k++) { d.e.heroi.vida = 50; ditas.push(d.e.intencao); d.passar(); }
  certo.ok(ditas.every((a, k) => [['uivo'], ['mordida', 'rasgo'], ['bote']][k % 3].includes(a)) && new Set(ditas).size === 4, `o plano saiu da ordem, ou não sorteou: ${ditas}`);
  d = armar(['golpe'], ['uivo']); d.passar(); certo.equal(d.e.monstro.bloqueio, 9); d.passar(); certo.equal(d.e.monstro.bloqueio, 9, 'o bloqueio do inimigo deveria durar só até a vez dele');

  // A intenção. O número do ícone, a vida que sai e o nome da jogada, nas lutas da corrida com cartas ao acaso.
  const sorteia = acaso(7); let turnos = 0;
  for (let s = 0; s < 40; s++) {
    d = Duelo.novo(EXEMPLO, EXEMPLO.corrida[s % 5].contra, s);
    while (!d.e.fim) {
      const n = qualquer(d, sorteia), antes = foto(d), dito = d.anuncio(), prevista = n < 0 ? null : d.prever(n);
      certo.equal(foto(d), antes, 'anuncio() ou prever() mexeu na luta, ou gastou a sorte dela');
      certo.ok(dito.acao, 'o inimigo ficou sem intenção à vista');
      const { heroi, monstro, intencao } = structuredClone(d.e);
      if (n < 0) {
        d.passar(); turnos++;
        certo.deepEqual([heroi.vida - d.e.heroi.vida, d.fatos.findLast((f) => f.tipo === 'agiu')?.acao], [dito.perde, intencao], 'o inimigo não fez o que anunciou');
        if (!d.e.fim) certo.deepEqual(d.batidas, dito.golpes, 'o golpe saiu diferente do número do ícone');
      } else {
        certo.equal(d.jogar(n), '');
        certo.ok(d.e.intencao === intencao, 'o inimigo trocou de ideia por causa de uma carta');
        certo.deepEqual([monstro.vida - d.e.monstro.vida, d.e.fim === 'heroi', d.anuncio()?.perde ?? 0], [prevista.tira, prevista.cai, prevista.perde], 'a carta não fez o que a prévia prometeu');
      }
      const copias = [...d.e.compra, ...d.e.mao, ...d.e.descarte, ...d.e.exilio].sort((a, b) => a - b).join();
      certo.equal(copias, [...d.e.cartas.keys()].join(), 'uma carta sumiu, ou está em duas pilhas');
      certo.ok(d.e.heroi.energia >= 0 && d.e.mao.length <= 10 && d.e.heroi.bloqueio >= 0 && d.e.monstro.vida >= 0, 'número fora do limite');
      if (s % 2) d = new Duelo(EXEMPLO, JSON.parse(foto(d))); // salvou e abriu no meio
    }
  }
  certo.ok(turnos > 150, `só ${turnos} turnos jogados`);

  // Os mesmos dados no motor grande: com os mesmos comandos, a luta é a mesma, sorteio por sorteio.
  const grande = aqui('turnos.mjs');
  if (existsSync(grande)) {
    const { Mesa, conferirDados } = await import('./turnos.mjs'), { heroi, estados, acoes, inimigos } = EXEMPLO;
    const golpes = (a) => ({ custo: 0, ...a, faz: a.faz.map((x) => (x.tipo === 'golpe' ? { tipo: 'golpe', chance: 100, dano: [x.n, x.n] } : x)) });
    for (let s = 0; s < 25; s++) {
      const nome = EXEMPLO.corrida[s % 5].contra, joga = acaso(s + 1), p = Duelo.novo(EXEMPLO, nome, s);
      const dados = { versao: 1, iniciativa: 'lados', lados: ['heroi', 'monstro'], estados, acoes: Object.fromEntries(Object.entries(acoes).map(([k, a]) => [k, golpes(a)])),
        tipos: { heroi: { vida: heroi.vida, vel: 1, energia: heroi.energia, mao: heroi.mao, acoes: [], baralho: heroi.baralho }, bicho: { vida: inimigos[nome].vida, vel: 1, energia: 0, acoes: [...new Set(inimigos[nome].plano.flat())], plano: inimigos[nome].plano } },
        unidades: [{ id: 'h', tipo: 'heroi', lado: 'heroi' }, { id: 'm', tipo: 'bicho', lado: 'monstro' }] };
      certo.deepEqual(conferirDados(dados), []);
      const g = Mesa.nova(dados, s);
      for (let k = 0; k < 80 && !p.e.fim; k++) {
        const { h, m } = g.e.unidades, dito = p.anuncio(), dela = g.anuncio('m');
        certo.deepEqual([m.intencao, dela.previsto.h?.max ?? 0, dela.bruto.h?.max ?? 0], [p.e.intencao, dito.perde, dito.golpes.reduce((a, b) => a + b, 0)], 'a intenção no motor grande é outra');
        certo.deepEqual([h.vida, h.bloqueio, h.energia, h.mao, h.compra, h.descarte, m.vida, m.bloqueio, m.veneno, g.e.sorte], [p.e.heroi.vida, p.e.heroi.bloqueio, p.e.heroi.energia, p.e.mao, p.e.compra, p.e.descarte, p.e.monstro.vida, p.e.monstro.bloqueio, p.e.monstro.veneno, p.e.sorte], 'a mesma luta no motor grande deu outro estado');
        const n = qualquer(p, joga);
        if (n >= 0) { p.jogar(n); g.fazer({ tipo: 'agir', quem: 'h', carta: n, alvo: g.dados.acoes[p.e.cartas[n]].alvo === 'eu' ? '' : 'm' }); continue; }
        p.passar(); g.fazer({ tipo: 'passar', quem: 'h' });
        while (!g.e.fim && g.anunciado()) g.fazer(g.anunciado());
      }
      certo.equal(g.e.fim, p.e.fim, 'a mesma luta acabou diferente no motor grande');
    }
  }

  // Cartas.
  d = armar(['estudo', 'investida', 'expor'], ['uivo']); certo.equal(d.jogar(9), 'mao'); certo.equal(d.jogar(0), ''); certo.deepEqual([d.e.mao.length, d.e.exilio, d.e.mao.includes(0)], [4, [0], false], 'a carta que compra comprou ela mesma, ou não foi para o exílio');
  d.jogar(1); certo.deepEqual([d.e.heroi.bloqueio, d.e.monstro.vida], [4, 33], "o efeito em 'eu' não caiu em quem jogou"); d.jogar(2); certo.deepEqual([d.e.monstro.vida, d.e.monstro.exposto, d.e.descarte], [25, 2, [1, 2]]); certo.equal(d.jogar(d.e.mao[0]), 'energia');
  d = armar(['frasco'], ['uivo']); d.jogar(0); d.passar(); certo.deepEqual([d.e.monstro.vida, d.e.monstro.veneno], [35, 1], 'o veneno passa pelo bloqueio e cai em 1 por vez');
  d = Duelo.novo(EXEMPLO, 'lobo', 3, { vida: 12, baralho: ['golpe', 'golpe'] }); certo.deepEqual([d.e.heroi.vida, d.e.heroi.max, d.e.mao.length], [12, 50, 2], 'a vida que sobrou da luta anterior não entrou nesta');
  d = armar(['cha', 'golpe'], ['mordida'], (c) => { c.acoes.cha = { custo: 1, alvo: 'eu', faz: [{ tipo: 'cura', n: 8 }] }; }); d.e.heroi.vida = 40; d.jogar(0); const curado = d.e.heroi.vida; d.e.heroi.vida = 45; d.e.mao.push(0); d.jogar(0); certo.deepEqual([curado, d.e.heroi.vida, d.prever(0)], [48, 50, null], 'a cura passou da vida máxima, ou a prévia aceitou carta fora da mão');
  d.e.monstro.vida = 6; certo.equal(d.prever(1).cai, true); d.jogar(1); certo.deepEqual([d.e.fim, d.pode(d.e.mao[0]), d.anuncio()], ['heroi', 'fim', null], 'a luta acabou, e ainda dá para jogar');
  d = armar(['golpe'], ['uivo'], (c) => { c.acoes.golpe.faz[0].tipo = 'gope'; }); certo.throws(() => d.jogar(0), /efeito que não existe: gope/);
  d = Duelo.novo(EXEMPLO, 'lobo', 3, { vida: 12, baralho: ['golpe', 'golpe'] });
  certo.ok(d.fatos.every((f) => f.e) && d.fatos.at(-1).e !== d.e && d.fatos[0].e.mao.length === 0, 'o fato não leva o estado daquele instante');

  // A tela: um fato por vez, com o estado daquele instante, e o texto da intenção.
  d = armar(['frasco', 'escudo', 'golpe'], ['bote']); d.fatos = []; const tela = new Tela(d, (f) => (f.tipo === 'dano' ? 0.3 : undefined)); certo.equal(tela.intencao, '4 x3');
  d.jogar(0); tela.quadro(0.01); certo.equal(tela.intencao, '3 x3', 'a tela travou em um fato sem tempo, ou não mostrou o fraco'); d.jogar(1); tela.quadro(0.01); certo.equal(tela.intencao, '3 x3 (perde 4)'); d.passar();
  tela.quadro(0.01); certo.deepEqual([tela.visto.heroi.vida, d.e.heroi.vida, tela.ocupada, tela.intencao], [50, 46, true, ''], 'a tela pulou para o fim da jogada'); for (let k = 0; k < 90; k++) tela.quadro(0.02); certo.deepEqual([tela.visto, tela.ocupada, tela.intencao], [d.e, false, '3 x3'], 'a tela não chegou ao fim da jogada');
  d = armar(['investida', 'expor'], ['rasgo']); d.fatos = []; d.jogar(0); d.jogar(1); d.passar();
  certo.equal(d.fatos.map((f) => f.tipo).join(' '), `jogou dano somou guardou jogou dano somou guardou largou agiu dano somou planejou turno${' comprou'.repeat(5)}`, 'faltou um fato, ou ele saiu fora de ordem: a tela não conta o que aconteceu');
  d = armar(['golpe', 'escudo'], ['uivo']); d.fatos = []; const parada = new Tela(d, (f) => ({ dano: 0.3, guardou: 0.2 })[f.tipo]), andar = (s) => { for (let k = 0; k < s * 50; k++) parada.quadro(0.02); return parada.ocupada; };
  d.e.monstro.vida = 1; andar(10); d.jogar(0); // a pessoa pensou dez segundos: esse tempo não pode acelerar a jogada
  certo.deepEqual([andar(0.1), andar(0.3), andar(0.2), parada.visto.fim], [true, true, false, 'heroi'], 'a tela correu, ou aceitou clique antes de a última animação acabar');
  const acabada = foto(d); d.passar(); certo.equal(foto(d), acabada, 'com a luta acabada, passar a vez ainda mexeu nela');
  d = Duelo.novo(EXEMPLO, 'lobo', 3); certo.deepEqual([new Tela(d, () => 0).visto.mao.length, d.e.mao.length], [0, 5], 'a tela abriu com a primeira mão já na mesa');
  for (const [plano, muda, diz] of [['uivo', () => {}, 'se prepara'], ['mordida', () => {}, '9'], ['mordida', (e) => { e.heroi.vida = 9; }, '9 (mata)'], ['uivo', (e) => { e.heroi.veneno = 1; }, 'se prepara (perde 3)'], ['misto', () => {}, '9 + 4']]) { d = armar(['golpe'], [plano], (c) => { c.acoes.misto = { faz: [9, 4].map((n) => ({ tipo: 'golpe', n })) }; }); muda(d.e); d.fatos = []; certo.equal(new Tela(d, () => 0).intencao, diz); }

  // Os dados, e os robôs.
  certo.deepEqual(conferir(EXEMPLO), []);
  for (const [estraga, diz] of [[(c) => { c.inimigos.lobo.plano = ['voar']; }, "a jogada 'voar' não existe"], [(c) => { c.heroi.baralho.push('mordida'); }, "a carta 'mordida' não existe, ou não tem custo"], [(c) => { c.acoes.golpe.faz[0].tipo = 'gope'; }, "efeito 'gope' não existe"], [(c) => { c.acoes.escudo.faz[0].campo = 'blokeio'; }, "no campo 'blokeio'"], [(c) => { c.acoes.golpe.faz.push({ tipo: 'cura', n: 3 }); }, 'cura cai no outro lado'], [(c) => { c.acoes.investida.faz[1].em = 'heroi'; }, 'soma cai no outro lado'], [(c) => { c.inimigos.lobo.plano.push([]); }, 'uma lista vazia no plano'], [(c) => { delete c.corrida; }, 'falta no arquivo: corrida']]) certo.ok(conferir(mudar(estraga)).join().includes(diz), `os dados errados passaram: ${diz}`);
  const { corridas } = medir(EXEMPLO, 200), ficha = aqui('../references/cartas-contra-um.md'), vence = {}, por = (a, b) => { const n = (100 * a) / b, r = Math.round(n); return r - n === 0.5 ? r - (r % 2) : r; }; // 94,5 vira 94, como na tabela do sequencia.py
  for (const [robo, v] of Object.entries(corridas)) {
    const venceu = (k) => v.filter((x) => x[k] > 0).length, chegou = (k) => v.filter((x) => x.length > k).length; vence[robo] = por(venceu(4), 200);
    const linha = `| ${vence[robo]}% | ${[0, 1, 2, 3, 4].map((k) => por(venceu(k), chegou(k))).join(', ')}% |`;
    if (existsSync(ficha)) certo.ok(readFileSync(ficha, 'utf8').includes(linha), `a ficha não traz o que o robô ${robo} faz: ${linha}`);
  }
  certo.ok(vence.simples * 3 < vence.medio && vence.medio * 1.4 < vence.bom, `quem olha a intenção deveria vencer mais, e quem planeja, mais ainda: ${JSON.stringify(vence)}`);
  certo.equal(passeio(EXEMPLO, 7), OURO, 'os comandos de sempre deram outra luta: mudou a regra? O Godot tem de mudar junto');
  const { spawnSync } = await import('node:child_process'), linha = (...a) => spawnSync(process.execPath, [aqui('duelo.mjs'), ...a], { encoding: 'utf8' });
  const falta = linha('nao.json'); certo.ok(falta.status === 1 && falta.stderr.includes('ERRO  nao.json'), 'a linha de comando não explicou o arquivo que falta');
  const json = aqui('../demo/duelo.json'); if (existsSync(json)) { certo.deepEqual(JSON.parse(readFileSync(json, 'utf8')), EXEMPLO, 'o demo/duelo.json não é o EXEMPLO'); certo.equal(JSON.parse(linha(json, '--robos', '3').stdout).corridas.bom.length, 3, '--robos não jogou as corridas pedidas'); }
  console.log(`ok: em ${turnos} turnos, o inimigo fez o que anunciou, com o número do ícone; e a luta é a mesma do turnos.mjs`);
}

if (globalThis.process?.argv[1]?.endsWith('duelo.mjs')) { // no navegador não existe process
  const [arquivo, op, vezes] = process.argv.slice(2);
  if (arquivo === '--teste') await testar().catch((e) => { console.error(`FALHOU: ${e.message.split('\n')[0]}`); process.exit(1); });
  else if (arquivo === '--exemplo') console.log(escrever(EXEMPLO));
  else if (arquivo && !arquivo.startsWith('--')) {
    const { readFileSync } = await import('node:fs'); let dados, erros;
    try { dados = JSON.parse(readFileSync(arquivo, 'utf8')); erros = conferir(dados); } catch (e) { erros = [`${arquivo}: ${e.message}`]; }
    if (erros.length) { console.error(erros.map((e) => `ERRO  ${e}`).join('\n')); process.exit(1); }
    console.log(op === '--robos' ? JSON.stringify(medir(dados, Number(vezes) || 500)) : 'dados certos');
  } else console.log('node duelo.mjs --teste | --exemplo | dados.json [--robos 500]');
}
