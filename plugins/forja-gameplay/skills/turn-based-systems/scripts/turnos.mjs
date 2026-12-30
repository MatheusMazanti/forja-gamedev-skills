#!/usr/bin/env node
// Motor de turnos sem tela: tático em grade, RPG por turnos e cartas com o mesmo código. Sem dependência, no navegador e no Node.
//   node turnos.mjs --exemplo tatico > dados.json      os dados de um jogo pequeno: tatico, hex ou cartas
//   node turnos.mjs dados.json [--partidas 200]        confere os dados e joga a máquina contra ela mesma
//   node turnos.mjs --teste

const FORMAS = {
  quadrada: [[1, 0], [0, 1], [-1, 0], [0, -1]],
  diagonal: [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]],
  hex: [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], // em coordenada axial
};

/** O tabuleiro. Casa é um número: linha × largura + coluna. No hex, as linhas ímpares ficam meia casa para a direita. */
export class Grade {
  /** custo: um inteiro por casa, o preço de ENTRAR nela. 0 é parede: não passa e não deixa ver. */
  constructor({ forma = 'quadrada', largura, custo }) {
    Object.assign(this, { forma, largura, custo, altura: custo.length / largura });
    this.vizinhos = custo.map((_, c) => {
      const [q, r] = this.eixo(c);
      return FORMAS[forma].filter(([a, b]) => forma !== 'diagonal' || !a || !b || (this.livre(q + a, r) && this.livre(q, r + b))) // na diagonal, não corta quina de parede
        .map(([a, b]) => this.casa(q + a, r + b)).filter((v) => custo[v] > 0);
    });
  }
  eixo(c) { const y = Math.floor(c / this.largura), x = c % this.largura; return [this.forma === 'hex' ? x - (y - (y & 1)) / 2 : x, y]; }
  casa(q, r) {
    const x = this.forma === 'hex' ? q + (r - (r & 1)) / 2 : q;
    return x < 0 || x >= this.largura || r < 0 || r >= this.altura ? -1 : r * this.largura + x; // sem isto, sair pela direita entra na linha de baixo
  }
  livre(q, r) { return this.custo[this.casa(q, r)] > 0; }
  distancia(a, b) {
    const [q, r] = this.eixo(a), [s, t] = this.eixo(b), dq = Math.abs(s - q), dr = Math.abs(t - r);
    return this.forma === 'quadrada' ? dq + dr : this.forma === 'diagonal' ? Math.max(dq, dr) : (dq + dr + Math.abs(s - q + t - r)) / 2;
  }

  /** Até onde dá para ir com tantos pontos. Uma fila por custo, lida em ordem. O preço é da casa de chegada, então a primeira vez que uma casa aparece já é a mais barata. Se subir morro passar a custar mais que descer, compare os totais. */
  alcance(de, pontos, barra = () => false) {
    const custo = new Map([[de, 0]]), veio = new Map(), filas = [[de]];
    for (let g = 0; g <= pontos; g++) for (const c of filas[g] ?? []) {
      for (const v of this.vizinhos[c]) {
        const total = g + this.custo[v];
        if (total > pontos || custo.has(v) || barra(v)) continue;
        custo.set(v, total); veio.set(v, c); (filas[total] ??= []).push(v);
      }
    }
    return { custo, veio };
  }
  /** Do primeiro passo até o destino. */
  static caminho(veio, ate) { const casas = []; for (let c = ate; veio.has(c); c = veio.get(c)) casas.unshift(c); return casas; }

  /** a enxerga b? Cada ponto da linha sai da conta inteira, e não do ponto anterior: por isso a visão vale nos dois sentidos. Bem na divisa de duas casas, basta uma estar aberta. */
  ve(a, b) {
    const [q, r] = this.eixo(a), [s, t] = this.eixo(b), n = this.forma === 'hex' ? this.distancia(a, b) : Math.max(Math.abs(s - q), Math.abs(t - r));
    for (let i = 1; i < n; i++) {
      const lados = [1e-6, -1e-6].map((e) => this.maisPerto(q + ((s - q) * i) / n + e, r + ((t - r) * i) / n + e * 2));
      if (lados.every((c) => !(this.custo[c] > 0))) return false;
    }
    return true;
  }
  maisPerto(q, r) {
    if (this.forma !== 'hex') return this.casa(Math.floor(q + 0.5), Math.floor(r + 0.5));
    let a = Math.floor(q + 0.5), b = Math.floor(r + 0.5); const c = Math.floor(0.5 - q - r);
    const da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c + q + r);
    if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
    return this.casa(a, b);
  }
}

const tem = (o, k) => typeof k === 'string' && Object.hasOwn(o, k); // o nome pode vir da rede: "constructor" existe em todo objeto

/** As regras e o estado (e), sem tela. O estado é JSON puro, e só mudar() escreve nele. */
export class Mesa {
  constructor(dados, estado) {
    Object.assign(this, { dados, e: estado, grade: dados.mapa ? new Grade(dados.mapa) : null, historico: [], explorar: null });
    this.limpar();
  }
  static nova(dados, semente) {
    const e = { versao: dados.versao, sorte: semente >>> 0, rodada: 0, vez: [], pilha: [], espera: null, fim: '', copias: [], unidades: {} }, m = new Mesa(dados, e);
    for (const { id, tipo, lado, em = -1 } of dados.unidades) {
      const t = dados.tipos[tipo], u = { id, tipo, lado, em, vida: t.vida, bloqueio: 0, energia: 0, passos: 0, reacao: t.reacoes ? 1 : 0, agiu: 0, demora: 0, quando: Math.floor(10000 / t.vel) };
      for (const nome in dados.estados) u[nome] = 0; // todo campo nasce aqui, com zero. Criar ou apagar campo depois mudaria a ordem deles
      const compra = (t.baralho ?? []).map((acao) => e.copias.push({ acao, custo: dados.acoes[acao].custo }) - 1); // cada cópia da carta é uma, e a mão guarda o número dela
      e.unidades[id] = Object.assign(u, { compra: m.embaralhar(compra), mao: [], descarte: [], exilio: [] });
    }
    m.limpar();
    m.inicio = structuredClone(e.unidades); // a tela parte daqui e toca m.fatos: a primeira mão chega carta por carta
    m.resolver();
    return m;
  }
  limpar() { Object.assign(this, { diario: [], fatos: [], contados: 0, revelou: false }); }

  // trecho: miolo
  /** O único lugar que escreve no estado. Guarda o valor antigo: desfazer é ler o diário de trás para frente. Lista não leva push: troque por outra. */
  mudar(alvo, campo, valor) {
    if (!(campo in alvo)) throw new Error(`campo que não existe: ${campo}`);
    if (alvo[campo] === valor) return;
    this.diario.push([alvo, campo, alvo[campo]]);
    alvo[campo] = valor;
  }
  static voltar(diario) { for (let i = diario.length - 1; i >= 0; i--) { const [alvo, campo, antes] = diario[i]; alvo[campo] = antes; } }

  /** O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior: nada muda sem a tela saber. */
  fato(tipo, extra = {}) {
    if (this.explorar) return;
    const muda = {};
    for (const [alvo, campo] of this.diario.slice(this.contados)) if (alvo.lado) (muda[alvo.id] ??= {})[campo] = alvo[campo];
    this.contados = this.diario.length;
    this.fatos.push({ tipo, ...extra, muda });
  }

  /** Confere, aplica e devolve os fatos. Um erro no meio devolve o estado de antes. */
  fazer(cmd) {
    const motivo = this.validar(cmd);
    if (motivo) return { ok: false, motivo, fatos: [] };
    this.limpar();
    try { COMANDOS[cmd.tipo](this, cmd); this.resolver(); } catch (erro) { Mesa.voltar(this.diario); throw erro; }
    if (this.diario.slice(this.contados).some(([alvo]) => alvo.lado)) this.fato('ajuste'); // efeito novo que mudou um boneco e esqueceu de avisar
    this.historico.push({ cmd, diario: this.diario, revelou: this.revelou });
    return { ok: true, motivo: '', fatos: this.fatos };
  }
  desfazer() {
    const h = this.historico.pop();
    if (h) Mesa.voltar(h.diario);
    return h?.cmd;
  }
  /** Para o jogador: só volta o que não sorteou, não comprou carta e não passou a vez. Senão, desfazer vira espiar. */
  get podeDesfazer() { return this.historico.at(-1)?.revelou === false; }

  /** A pilha resolve de cima para baixo, e cada efeito pode pôr outros em cima. Ela mora no estado: dá para salvar no meio de uma pergunta. */
  empilhar(...efeitos) { this.mudar(this.e, 'pilha', [...this.e.pilha, ...efeitos.reverse()]); } // o primeiro da lista fica em cima
  resolver() {
    const { e } = this;
    for (let n = 0; !e.fim && !e.espera; n++) {
      if (!e.pilha.length) {
        if (e.vez.length) return;
        this.empilhar({ tipo: 'proximaVez' }); // ninguém da vez pode mais agir: passou, ou morreu no contra-ataque
      }
      if (n === 500) throw new Error(`laço de efeitos: ${e.pilha.slice(-3).map((x) => x.tipo)}`);
      const x = e.pilha.at(-1);
      this.mudar(e, 'pilha', e.pilha.slice(0, -1));
      EFEITOS[x.tipo](this, x);
    }
  }
  // fim: miolo

  /** Inteiro de 0 a 2³²−1 (mulberry32). O gerador é um número só, dentro do estado: salvar, desfazer e repetir valem para ele também. */
  sortear() {
    const s = (this.e.sorte + 0x6d2b79f5) >>> 0;
    this.mudar(this.e, 'sorte', s);
    this.revelou = true;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }
  /** Um índice, com estes pesos: escolha([70, 30]) dá 0 em 70% das vezes. Todo acaso das regras passa por aqui, e por isso a prévia conhece todos os resultados. */
  escolha(pesos) {
    if (pesos.filter((p) => p > 0).length === 1) return pesos.findIndex((p) => p > 0); // o que é certo não gasta sorte
    if (this.explorar) return this.explorar(pesos);
    let x = this.sortear() % pesos.reduce((a, b) => a + b);
    return pesos.findIndex((p) => (x -= p) < 0);
  }
  embaralhar(lista) {
    const c = [...lista];
    for (let i = c.length - 1; i > 0; i--) { const k = this.sortear() % (i + 1); [c[i], c[k]] = [c[k], c[i]]; }
    return c;
  }

  vivo(id) { const u = this.e.unidades[id]; return u?.vida > 0 ? u : null; }
  get vivos() { return Object.values(this.e.unidades).filter((u) => u.vida > 0); }
  inimigos(u) { return this.vivos.filter((x) => x.lado !== u.lado); }
  tipo(u) { return this.dados.tipos[u.tipo]; }
  ladoDaVez() { const { espera, vez, unidades } = this.e; return unidades[espera?.quem ?? vez[0]]?.lado; }

  /** Onde u pode parar. Aliado deixa passar, inimigo barra, e ninguém para em cima de ninguém. */
  destinos(u) {
    if (!this.grade || u.passos < 1) return { casas: [], veio: new Map() };
    const outros = this.vivos.filter((x) => x !== u), barra = new Set(outros.filter((x) => x.lado !== u.lado).map((x) => x.em)), cheias = new Set(outros.map((x) => x.em));
    const { custo, veio } = this.grade.alcance(u.em, u.passos, (c) => barra.has(c));
    return { casas: [...custo.keys()].filter((c) => c !== u.em && !cheias.has(c)), veio };
  }
  /** Onde u consegue acertar alguém neste turno, andando antes: a área vermelha que a tela mostra ao tocar no inimigo. */
  ameaca(u) {
    const tipo = this.tipo(u), acoes = tipo.acoes.map((a) => this.dados.acoes[a]).filter((a) => a.alcance && (a.alvo ?? 'inimigo') === 'inimigo');
    const de = [u.em, ...this.destinos({ ...u, passos: tipo.passos ?? 0 }).casas], { grade } = this;
    return [...grade.custo.keys()].filter((c) => grade.custo[c] > 0 && acoes.some((a) => de.some((d) => grade.distancia(d, c) <= a.alcance && (!a.visao || grade.ve(d, c)))));
  }
  /** O que o comando usa: uma ação do tipo dele, ou uma carta da mão. Os dois são a mesma coisa daqui em diante. */
  uso(u, { acao, carta }) {
    if (carta !== undefined) return u.mao.includes(carta) ? { custo: this.e.copias[carta].custo, def: this.dados.acoes[this.e.copias[carta].acao] } : null;
    return this.tipo(u).acoes.includes(acao) ? { custo: this.dados.acoes[acao].custo, def: this.dados.acoes[acao] } : null;
  }
  /** Por que não vale mirar aí: '' quando vale. */
  mira(u, def, alvo) {
    const quer = def.alvo ?? 'inimigo', t = tem(this.e.unidades, alvo) ? this.vivo(alvo) : null;
    if (quer === 'eu' || quer === 'todos') return alvo === '' ? '' : 'alvo';
    if (!t || (t.lado === u.lado) !== (quer === 'aliado')) return 'alvo';
    if (this.grade && this.grade.distancia(u.em, t.em) > def.alcance) return 'longe';
    return this.grade && def.visao && !this.grade.ve(u.em, t.em) ? 'visao' : '';
  }
  /** '' ou o motivo da recusa, para a tela explicar. O comando pode vir da rede: nada aqui confia nele. */
  validar(c) {
    const { fim, espera, vez, unidades } = this.e;
    if (fim) return 'fim';
    if (espera) return c?.tipo === 'responder' && c.quem === espera.quem && ['', ...espera.opcoes].includes(c.reacao) ? '' : 'espera';
    if (!vez.includes(c?.quem)) return 'vez';
    const u = unidades[c.quem];
    if (c.tipo === 'passar') return '';
    if (c.tipo === 'mover') return this.destinos(u).casas.includes(c.para) ? '' : 'longe';
    const x = c.tipo === 'agir' && this.uso(u, c);
    return !x ? 'comando' : x.custo > u.energia ? 'energia' : this.mira(u, x.def, c.alvo);
  }
  /** Tudo o que dá para fazer agora. A tela acende, a máquina escolhe e o teste sorteia a partir daqui. */
  comandos() {
    const { fim, espera, vez, unidades } = this.e;
    if (fim) return [];
    if (espera) return ['', ...espera.opcoes].map((reacao) => ({ tipo: 'responder', quem: espera.quem, reacao }));
    return vez.flatMap((quem) => {
      const u = unidades[quem], usos = [...this.tipo(u).acoes.map((acao) => ({ acao })), ...u.mao.map((carta) => ({ carta }))], alvos = ['', ...Object.keys(unidades)];
      return [{ tipo: 'passar', quem }, ...usos.flatMap((x) => alvos.map((alvo) => ({ tipo: 'agir', quem, ...x, alvo }))).filter((c) => !this.validar(c)),
        ...this.destinos(u).casas.map((para) => ({ tipo: 'mover', quem, para }))];
    });
  }

  // trecho: previa
  /** Todos os resultados possíveis de um comando, cada um com o peso dele. Joga de verdade e desfaz: a prévia e o golpe não têm como discordar. */
  ramos(cmd, ler, limite = 256) {
    const saida = [], fila = [[]];
    while (fila.length && saida.length < limite) {
      const roteiro = fila.pop(); let i = 0, peso = 1;
      this.explorar = (pesos) => {
        if (i === roteiro.length) {
          const bons = [...pesos.keys()].filter((k) => pesos[k] > 0);
          for (const k of bons.slice(1)) fila.push([...roteiro, k]);
          roteiro.push(bons[0]);
        }
        const k = roteiro[i++];
        peso *= pesos[k] / pesos.reduce((a, b) => a + b);
        return k;
      };
      try { this.fazer(cmd); saida.push({ peso, valor: ler(this) }); this.desfazer(); } finally { this.explorar = null; }
    }
    return saida;
  }
  /** Para a tela, antes de confirmar: { b1: { chance: 0.7, min: 2, max: 4, cai: 0.2 } }. Perda negativa é cura. Para na pergunta ao adversário: a resposta é dele. */
  prever(cmd) {
    const vidas = () => Object.values(this.e.unidades).map((u) => u.vida), ids = Object.keys(this.e.unidades), antes = vidas(), r = {};
    if (this.validar(cmd)) return r;
    for (const { peso, valor } of this.ramos(cmd, vidas)) ids.forEach((id, k) => {
      const perde = antes[k] - valor[k];
      if (!perde) return;
      const x = (r[id] ??= { chance: 0, min: Infinity, max: -Infinity, cai: 0 });
      Object.assign(x, { chance: x.chance + peso, min: Math.min(x.min, perde), max: Math.max(x.max, perde), cai: x.cai + (valor[k] ? 0 : peso) });
    });
    return r;
  }
  // fim: previa

  /** Quem age agora, e se a rodada virou. Os três modos usam a mesma função, e a barra de ordem também. */
  proximos(vivos) {
    const vel = (u) => this.dados.tipos[u.tipo].vel, modo = this.dados.iniciativa, id = (a, b) => (a.id < b.id ? -1 : 1); // empate sempre resolvido: sem isto, a ordem depende da engine
    if (modo === 'linha') return { quem: vivos.sort((a, b) => a.quando - b.quando || vel(b) - vel(a) || id(a, b)).slice(0, 1), virou: true }; // aqui a rodada conta as vezes
    let faltam = vivos.filter((u) => !u.agiu); const virou = !faltam.length;
    if (virou) faltam = vivos;
    if (modo === 'velocidade') return { quem: faltam.sort((a, b) => vel(b) - vel(a) || id(a, b)).slice(0, 1), virou };
    const lado = this.dados.lados.find((l) => faltam.some((u) => u.lado === l)); // 'lados': o lado inteiro age, na ordem que quiser
    return { quem: faltam.filter((u) => u.lado === lado), virou };
  }
  /** A espera na linha do tempo: ação rápida (tempo 50) volta antes. Inteiro, para não acumular erro. */
  espera(u, demora) { return Math.floor(((demora || 50) * 100) / this.tipo(u).vel); }
  /** As próximas n vezes, para a barra de ordem, supondo ação comum de todos. */
  ordem(n) {
    const copia = this.vivos.map(({ id, tipo, lado, quando, agiu }) => ({ id, tipo, lado, quando, agiu })), saida = [];
    let quem = copia.filter((u) => this.e.vez.includes(u.id));
    while (saida.length < n) {
      for (const u of quem) { saida.push(u.id); u.agiu = 1; u.quando += this.espera(u, 100); }
      const x = this.proximos([...copia]);
      if (x.virou) for (const u of copia) u.agiu = 0;
      quem = x.quem;
    }
    return saida.slice(0, n);
  }
}

const COMANDOS = {
  mover: (m, { quem, para }) => m.empilhar(...Grade.caminho(m.destinos(m.e.unidades[quem]).veio, para).map((casa) => ({ tipo: 'passo', quem, casa }))), // casa a casa, para a reação caber no meio
  agir(m, { quem, acao, carta, alvo }) {
    const u = m.e.unidades[quem], { def, custo } = m.uso(u, { acao, carta });
    m.mudar(u, 'energia', u.energia - custo);
    m.mudar(u, 'demora', u.demora + (def.tempo ?? 100));
    if (carta !== undefined) { // sai da mão antes do efeito: "compre 2" com a mão cheia já conta esta vaga
      const destino = def.exila ? 'exilio' : 'descarte';
      m.mudar(u, 'mao', u.mao.filter((c) => c !== carta));
      m.mudar(u, destino, [...u[destino], carta]);
    }
    m.fato('agiu', { quem, acao: acao ?? m.e.copias[carta].acao, alvo });
    m.lancar(def, quem, alvo);
  },
  passar: (m, { quem }) => m.empilhar({ tipo: 'fimDaVez', quem }),
  responder(m, { quem, reacao }) {
    const { contra } = m.e.espera;
    m.mudar(m.e, 'espera', null);
    if (reacao) m.empilhar({ tipo: 'reagir', quem, contra, reacao });
  },
};
/** Põe na pilha os efeitos de uma ação, carta ou reação, para cada alvo. */
Mesa.prototype.lancar = function (def, de, alvo, reagindo = false) {
  const u = this.e.unidades[de], quer = def.alvo ?? 'inimigo';
  const alvos = quer === 'eu' ? [de] : quer === 'todos' ? this.inimigos(u).filter((x) => !this.grade || !def.alcance || this.grade.distancia(u.em, x.em) <= def.alcance).map((x) => x.id) : [alvo];
  this.empilhar(...alvos.flatMap((em) => def.faz.map((x) => ({ ...x, de, em, reagindo }))));
};

/** Uma função por tipo de efeito. Carta, golpe, veneno e reação nova entram nos dados, e não aqui. */
export const EFEITOS = {
  proximaVez(m) {
    const { quem, virou } = m.proximos(m.vivos);
    if (virou || !m.e.rodada) m.mudar(m.e, 'rodada', m.e.rodada + 1);
    if (virou) for (const u of m.vivos) m.mudar(u, 'agiu', 0);
    m.mudar(m.e, 'vez', quem.map((u) => u.id));
    m.revelou = true;
    m.fato('vez', { quem: m.e.vez, rodada: m.e.rodada });
    m.empilhar(...m.e.vez.map((id) => ({ tipo: 'comecoDaVez', quem: id })));
  },
  comecoDaVez(m, { quem }) {
    const u = m.e.unidades[quem], t = m.tipo(u);
    for (const [campo, valor] of [['energia', t.energia], ['passos', t.passos ?? 0], ['reacao', t.reacoes ? 1 : 0], ['bloqueio', 0], ['demora', 0]]) m.mudar(u, campo, valor);
    m.fato('comecou', { quem });
    if (t.mao) m.empilhar({ tipo: 'comprar', em: quem, n: t.mao });
  },
  fimDaVez(m, { quem }) {
    const u = m.e.unidades[quem], dores = [];
    m.mudar(u, 'descarte', [...u.descarte, ...u.mao]);
    m.mudar(u, 'mao', []);
    for (const [nome, { dano }] of Object.entries(m.dados.estados)) if (u[nome]) { // o único lugar em que a duração cai
      if (dano) dores.push({ tipo: 'dano', em: quem, n: dano, direto: true });
      m.mudar(u, nome, u[nome] - 1);
    }
    m.mudar(u, 'agiu', 1);
    m.mudar(u, 'quando', u.quando + m.espera(u, u.demora));
    m.mudar(m.e, 'vez', m.e.vez.filter((id) => id !== quem));
    m.fato('terminou', { quem });
    m.empilhar(...dores);
  },
  passo(m, { quem, casa }) {
    const u = m.vivo(quem);
    if (!u) return; // caiu no meio do caminho
    m.mudar(u, 'passos', u.passos - m.grade.custo[casa]);
    m.mudar(u, 'em', casa);
    m.fato('andou', { quem, casa });
    m.empilhar(...m.inimigos(u).map((x) => ({ tipo: 'janela', quando: 'passo', quem: x.id, contra: quem })));
  },
  golpe(m, x) {
    const a = m.vivo(x.de), [min, max] = x.dano;
    if (!a || !m.vivo(x.em)) return;
    if (!x.avisado) { m.empilhar({ tipo: 'janela', quando: 'antes', quem: x.em, contra: x.de }, { ...x, avisado: true }); return; } // volta para a pilha, embaixo da reação
    const depois = x.reagindo ? [] : [{ tipo: 'janela', quando: 'depois', quem: x.em, contra: x.de }]; // ninguém revida um revide
    if (m.escolha([x.chance, 100 - x.chance])) { m.fato('errou', { quem: x.de, alvo: x.em }); m.empilhar(...depois); return; }
    let n = min + m.escolha(Array(max - min + 1).fill(1));
    for (const [nome, { forca = 100 }] of Object.entries(m.dados.estados)) if (a[nome]) n = Math.floor((n * forca) / 100);
    m.empilhar({ tipo: 'dano', em: x.em, n }, ...(x.mais ?? []).map((y) => ({ ...y, de: x.de, em: x.em })), ...depois);
  },
  /** O momento de reagir: antes do golpe, depois dele, ou a cada passo na área vigiada. */
  janela(m, { quando, quem, contra }) {
    const u = m.vivo(quem), c = m.vivo(contra);
    if (!u?.reacao || !c) return; // cada um reage uma vez por rodada
    const opcoes = Object.entries(m.tipo(u).reacoes).filter(([, r]) => r.quando === quando && (r.alvo === 'eu' || !m.mira(u, r, contra)));
    if (!opcoes.length) return;
    if (!opcoes.some(([, r]) => r.pergunta)) { m.empilhar({ tipo: 'reagir', quem, contra, reacao: opcoes[0][0] }); return; }
    m.mudar(m.e, 'espera', { quem, contra, opcoes: opcoes.map(([nome]) => nome) }); // a partida para aqui, com a pilha guardada, até vir o comando 'responder'
    m.revelou = true;
    m.fato('pergunta', m.e.espera);
  },
  reagir(m, { quem, contra, reacao }) {
    const u = m.e.unidades[quem];
    m.mudar(u, 'reacao', u.reacao - 1);
    m.revelou = true;
    m.fato('reagiu', { quem, contra, reacao });
    m.lancar(m.tipo(u).reacoes[reacao], quem, contra, true);
  },
  anular(m) { m.mudar(m.e, 'pilha', m.e.pilha.slice(0, -1)); }, // o que está embaixo da reação é o golpe que ela interrompeu
  dano(m, { em, n, direto }) {
    const t = m.vivo(em);
    if (!t) return;
    const seguro = direto ? 0 : Math.min(t.bloqueio, n);
    m.mudar(t, 'bloqueio', t.bloqueio - seguro);
    m.mudar(t, 'vida', Math.max(0, t.vida - n + seguro));
    m.fato('dano', { quem: em, n: n - seguro, seguro });
    if (t.vida) return;
    m.mudar(m.e, 'vez', m.e.vez.filter((id) => id !== em)); // sem isto, o jogo espera para sempre a jogada de quem morreu no contra-ataque
    m.fato('caiu', { quem: em });
    const lados = new Set(m.vivos.map((u) => u.lado));
    if (lados.size > 1) return;
    m.mudar(m.e, 'pilha', []);
    m.mudar(m.e, 'fim', [...lados][0]);
    m.fato('fim', { lado: m.e.fim });
  },
  cura(m, { em, n }) { const t = m.vivo(em); if (t) { m.mudar(t, 'vida', Math.min(m.tipo(t).vida, t.vida + n)); m.fato('curou', { quem: em, n }); } },
  soma(m, { em, campo, n }) { const t = m.vivo(em); if (t) { m.mudar(t, campo, t[campo] + n); m.fato('somou', { quem: em, campo, n }); } }, // bloqueio, energia, veneno, fraco
  comprar(m, { em, n }) {
    const u = m.vivo(em);
    for (let i = 0; u && i < n && u.mao.length < 10; i++) {
      if (!u.compra.length) { m.mudar(u, 'compra', m.embaralhar(u.descarte)); m.mudar(u, 'descarte', []); }
      if (!u.compra.length) return;
      const carta = u.compra.at(-1);
      m.mudar(u, 'compra', u.compra.slice(0, -1));
      m.mudar(u, 'mao', [...u.mao, carta]);
      m.revelou = true;
      m.fato('comprou', { quem: em, carta });
    }
  },
};
// trecho: empurrar
/** Empurra o alvo n casas para longe de quem bateu de perto. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano. */
EFEITOS.empurrar = (m, { de, em, n }) => {
  const alvo = m.vivo(em); // null: o golpe que veio antes já derrubou
  if (!alvo) return;
  const [q, r] = m.grade.eixo(m.e.unidades[de].em), [s, t] = m.grade.eixo(alvo.em);
  for (let i = 1; i <= n; i++) {
    const casa = m.grade.casa(s + (s - q) * i, t + (t - r) * i);
    if (!(m.grade.custo[casa] > 0) || m.vivos.some((u) => u.em === casa)) { m.empilhar({ tipo: 'dano', em, n: 2 }); return; } // o dano é outro efeito: a morte, a vez e o fim já estão lá
    m.mudar(alvo, 'em', casa);
    m.fato('empurrado', { quem: em, casa });
  }
};
// fim: empurrar

/** A tela toca os fatos um por um e só muda no fim de cada um. Ela nunca lê a Mesa enquanto anima: a Mesa já está no fim da jogada. */
export class FilaDaTela {
  /** tocar(fato, visto) começa a animação e devolve quantos segundos ela dura. */
  constructor(unidades, tocar) { Object.assign(this, { tocar, itens: [], falta: 0, velocidade: 1 }); this.igualar(unidades); }
  get ocupada() { return this.itens.length > 0 || this.falta > 0; }
  receber(fatos) { this.itens.push(...fatos); }
  quadro(dt) {
    this.falta -= dt * this.velocidade;
    while (this.falta <= 0 && this.itens.length) this.falta += this.proximo(); // fato sem animação dura 0 e não gasta um quadro
    this.falta = Math.max(0, this.falta);
  }
  proximo() {
    const fato = this.itens.shift(), dura = this.tocar(fato, this.visto);
    for (const id in fato.muda) Object.assign(this.visto[id], fato.muda[id]);
    return dura;
  }
  /** Botão de pular: o resultado é o mesmo, sem esperar. */
  pular() { while (this.itens.length) this.proximo(); this.falta = 0; }
  /** Depois de desfazer ou carregar: larga a fila e copia o estado. */
  igualar(unidades) { this.visto = structuredClone(unidades); this.itens = []; this.falta = 0; }
}

/** Um número que resume o estado. Igual nas três engines, para achar em que comando duas partidas se separaram. */
export function resumo(e) {
  const partes = [e.sorte, e.rodada, e.vez, e.pilha.length, e.espera?.quem ?? '', e.fim, ...e.copias.map((c) => c.custo)];
  for (const u of Object.values(e.unidades)) for (const campo of Object.keys(u)) partes.push(u[campo]);
  let h = 2166136261;
  for (const letra of partes.join('|')) h = Math.imul(h ^ letra.charCodeAt(0), 16777619);
  return h >>> 0;
}
/** A partida que vai para o arquivo: a semente, os comandos e o estado de agora. */
export class Gravacao {
  constructor(dados, semente) { this.mesa = Mesa.nova(dados, semente); this.registro = { versao: dados.versao, semente, comandos: [], contas: [] }; }
  fazer(cmd) {
    const r = this.mesa.fazer(cmd);
    if (r.ok) { this.registro.comandos.push(cmd); this.registro.contas.push(resumo(this.mesa.e)); }
    return r;
  }
  desfazer() { this.registro.comandos.pop(); this.registro.contas.pop(); return this.mesa.desfazer(); }
  salvar() { return JSON.stringify({ ...this.registro, estado: this.mesa.e }); }
  /** Continua do estado, e não da repetição: assim o save abre mesmo depois de uma atualização que mudou as regras. */
  static abrir(dados, texto) {
    const { estado, ...registro } = JSON.parse(texto);
    return Object.assign(Object.create(Gravacao.prototype), { mesa: new Mesa(dados, estado), registro });
  }
}
/** Joga tudo de novo. errado é o índice do primeiro comando que deu outro resultado, ou -1. Com a versão das regras diferente, não prova nada. */
export function repetir(dados, { semente, comandos, contas }) {
  const mesa = Mesa.nova(dados, semente);
  const errado = comandos.findIndex((cmd, i) => !mesa.fazer(cmd).ok || resumo(mesa.e) !== contas[i]);
  return { mesa, errado };
}

/** Cópia para a máquina pensar: a mão do adversário e a ordem dos baralhos são trocadas por outras possíveis. Sem isto, ela joga vendo as cartas. */
export function semSegredo(mesa, lado) {
  const m = new Mesa(mesa.dados, structuredClone(mesa.e));
  m.e.sorte = 1; // nem a sorte de verdade ela conhece
  for (const u of Object.values(m.e.unidades)) {
    const mao = u.lado === lado ? 0 : u.mao.length, tudo = m.embaralhar([...u.compra, ...u.mao.slice(0, mao)].sort((a, b) => a - b)); // em ordem antes: senão a ordem de verdade vaza
    if (mao) u.mao = tudo.splice(0, mao);
    u.compra = tudo;
  }
  m.limpar();
  return m;
}
/** Quanto a situação vale para um lado. É aqui que se dá personalidade: um tipo pesa mais a própria vida, outro a distância. */
export function avaliar(m, lado) {
  if (m.e.fim) return m.e.fim === lado ? 1000 : -1000;
  let nota = 0;
  for (const u of m.vivos) {
    let vale = 20 + 3 * u.vida + u.bloqueio;
    for (const [nome, { dano = 1 }] of Object.entries(m.dados.estados)) vale -= 3 * dano * u[nome];
    nota += u.lado === lado ? vale : -vale;
    if (m.grade && u.lado === lado) nota -= 3 * Math.min(...m.inimigos(u).map((x) => m.grade.distancia(u.em, x.em)));
  }
  return nota;
}
/** O melhor comando de quem tem a vez. Olha 2 jogadas do próprio turno, pela média dos resultados, e supõe que o adversário escolhe a pior reação.
 *  O limite é em jogadas testadas, e não em tempo: com relógio, a mesma partida daria outra em uma máquina lenta. */
export function pensar(mesa, { fundo = 2, largura = 6, folego = 4000 } = {}) {
  const eu = mesa.ladoDaVez(), m = semSegredo(mesa, eu); let feitas = 0;
  const media = (cmd, f) => { const r = m.ramos(cmd, f, 64); feitas += r.length; return r.reduce((s, x) => s + x.peso * x.valor, 0) / r.reduce((s, x) => s + x.peso, 0); };
  const melhor = (resta) => {
    const meu = m.ladoDaVez() === eu;
    if (m.e.fim || !resta || feitas > folego || (!meu && !m.e.espera)) return { nota: avaliar(m, eu) };
    const sinal = meu ? 1 : -1;
    let lista = m.comandos().map((cmd, i) => ({ cmd, i, nota: media(cmd, () => avaliar(m, eu)) })).sort((a, b) => sinal * (b.nota - a.nota) || a.i - b.i).slice(0, largura);
    if (resta > 1) for (const x of lista) if (x.cmd.tipo !== 'passar') x.nota = media(x.cmd, () => melhor(resta - 1).nota);
    return lista.reduce((a, b) => (sinal * (b.nota - a.nota) > 1e-9 ? b : a)); // empate fica com o primeiro, e passar vem antes de andar à toa
  };
  return melhor(fundo).cmd;
}

// trecho: partida
/** Liga as regras à tela. Chame quadro(dt) a cada desenho e desenhe fila.visto. tocar(fato, visto) começa a animação e devolve os segundos dela. */
export class Partida {
  constructor(dados, semente, tocar, ladosDaMaquina = []) {
    this.gravacao = new Gravacao(dados, semente);
    this.maquina = ladosDaMaquina;
    this.fila = new FilaDaTela(this.mesa.inicio, tocar);
    this.fila.receber(this.mesa.fatos);
  }
  get mesa() { return this.gravacao.mesa; }
  get esperando() { return !this.fila.ocupada && !this.mesa.e.fim && !this.maquina.includes(this.mesa.ladoDaVez()); }
  quadro(dt) {
    this.fila.quadro(dt);
    if (!this.fila.ocupada && this.maquina.includes(this.mesa.ladoDaVez()) && !this.mesa.e.fim) this.mandar(pensar(this.mesa)); // uma jogada por vez, e só depois da animação da anterior
  }
  /** O clique vira comando. Devolve '' ou o motivo, para a tela explicar. Para acender as casas, mesa.destinos(u).casas; para mostrar o golpe antes, mesa.prever(cmd). */
  pedir(cmd) { return this.esperando ? this.mandar(cmd) : 'espere'; }
  mandar(cmd) { const r = this.gravacao.fazer(cmd); this.fila.receber(r.fatos); return r.motivo; }
  desfazer() {
    if (!this.esperando || !this.mesa.podeDesfazer) return false;
    this.gravacao.desfazer();
    this.fila.igualar(this.mesa.e.unidades);
    return true;
  }
}
// fim: partida

/** Os três jogos pequenos do teste. As versões de Godot e Unity jogam os mesmos. */
const TIPOS = {
  cavaleiro: { vida: 12, vel: 8, energia: 1, passos: 3, acoes: ['espada', 'defender'], reacoes: { aparar: { quando: 'antes', pergunta: true, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 3 }] }, revidar: { quando: 'depois', alcance: 1, faz: [{ tipo: 'golpe', chance: 80, dano: [1, 3] }] } } },
  arqueiro: { vida: 8, vel: 10, energia: 1, passos: 3, acoes: ['arco'], reacoes: { vigiar: { quando: 'passo', alcance: 3, visao: true, faz: [{ tipo: 'golpe', chance: 60, dano: [1, 2] }] } } },
  bruxa: { vida: 7, vel: 12, energia: 2, passos: 3, acoes: ['praga', 'fogo', 'curar'], reacoes: { contramagia: { quando: 'antes', pergunta: true, alvo: 'eu', faz: [{ tipo: 'anular' }] } } },
};
const ACOES = {
  espada: { custo: 1, alcance: 1, faz: [{ tipo: 'golpe', chance: 90, dano: [3, 5] }] },
  defender: { custo: 1, alvo: 'eu', tempo: 60, faz: [{ tipo: 'soma', campo: 'bloqueio', n: 2 }] },
  arco: { custo: 1, alcance: 4, visao: true, faz: [{ tipo: 'golpe', chance: 70, dano: [2, 4] }] },
  praga: { custo: 1, alcance: 3, visao: true, faz: [{ tipo: 'golpe', chance: 100, dano: [1, 1], mais: [{ tipo: 'soma', campo: 'veneno', n: 2 }, { tipo: 'soma', campo: 'fraco', n: 1 }] }] },
  fogo: { custo: 2, alcance: 2, alvo: 'todos', faz: [{ tipo: 'dano', n: 3 }] },
  curar: { custo: 1, alcance: 2, alvo: 'aliado', faz: [{ tipo: 'cura', n: 4 }] },
};
const ESTADOS = { veneno: { dano: 1 }, fraco: { forca: 75 } }, casas = (texto) => [...texto.replace(/\s/g, '')].map(Number);
const boneco = (id, tipo, lado, em) => ({ id, tipo, lado, em });
export const EXEMPLOS = {
  tatico: { versao: 1, iniciativa: 'lados', lados: ['azul', 'rubro'], estados: ESTADOS, tipos: TIPOS, acoes: ACOES,
    mapa: { forma: 'quadrada', largura: 8, custo: casas('11111111 11211111 10011211 11011111 11111011 11211001 11111211 11111111') },
    unidades: [boneco('a1', 'cavaleiro', 'azul', 3), boneco('a2', 'arqueiro', 'azul', 1), boneco('a3', 'bruxa', 'azul', 5), boneco('b1', 'cavaleiro', 'rubro', 60), boneco('b2', 'arqueiro', 'rubro', 62), boneco('b3', 'bruxa', 'rubro', 58)] },
  hex: { versao: 1, iniciativa: 'linha', lados: ['azul', 'rubro'], estados: ESTADOS, tipos: TIPOS, acoes: ACOES,
    mapa: { forma: 'hex', largura: 7, custo: casas('1111111 1121111 1101211 1111111 1121011 1111211 1111111') },
    unidades: [boneco('a1', 'cavaleiro', 'azul', 2), boneco('a2', 'arqueiro', 'azul', 4), boneco('b1', 'cavaleiro', 'rubro', 46), boneco('b2', 'arqueiro', 'rubro', 44)] },
  cartas: { versao: 1, iniciativa: 'velocidade', lados: ['heroi', 'monstro'], estados: ESTADOS,
    tipos: { ladina: { vida: 40, vel: 10, energia: 3, mao: 5, acoes: [], baralho: ['golpe', 'golpe', 'golpe', 'golpe', 'escudo', 'escudo', 'escudo', 'frasco', 'estudo', 'giro'] }, lobo: { vida: 14, vel: 5, energia: 1, acoes: ['mordida', 'uivo'] }, ogro: { vida: 24, vel: 4, energia: 1, acoes: ['pancada', 'uivo'] } },
    acoes: { golpe: { custo: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [6, 6] }] }, escudo: { custo: 1, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 5 }] }, frasco: { custo: 1, faz: [{ tipo: 'soma', campo: 'veneno', n: 5 }, { tipo: 'soma', campo: 'fraco', n: 2 }] },
      estudo: { custo: 0, alvo: 'eu', exila: true, faz: [{ tipo: 'comprar', n: 2 }, { tipo: 'soma', campo: 'energia', n: 1 }] }, giro: { custo: 1, alvo: 'todos', faz: [{ tipo: 'dano', n: 4 }] },
      mordida: { custo: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [5, 7] }] }, pancada: { custo: 1, faz: [{ tipo: 'golpe', chance: 80, dano: [9, 12] }] }, uivo: { custo: 1, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 6 }] } },
    unidades: [boneco('h1', 'ladina', 'heroi'), boneco('m1', 'lobo', 'monstro'), boneco('m2', 'ogro', 'monstro')] },
};

/** Erros de digitação nos dados, antes de a partida quebrar na mão de alguém. */
export function conferirDados(d) {
  const faltam = ['lados', 'estados', 'tipos', 'acoes', 'unidades'].filter((k) => !d?.[k]);
  if (faltam.length) return [`falta no arquivo: ${faltam.join(', ')} (veja --exemplo)`];
  const erros = [], diz = (c, onde, o) => { if (!c) erros.push(`${onde}: ${o}`); }, inteiro = (n, min = 0) => Number.isInteger(n) && n >= min;
  const campos = new Set(['bloqueio', 'energia', 'passos', 'reacao', ...Object.keys(d.estados ?? {})]);
  const faz = (lista, onde) => {
    diz(Array.isArray(lista) && lista.length, onde, "falta 'faz'");
    for (const x of lista ?? []) {
      diz(Object.hasOwn(EFEITOS, x.tipo ?? ''), onde, `efeito '${x.tipo}' não existe`);
      if (x.tipo === 'golpe') { diz(inteiro(x.chance) && x.chance <= 100, onde, `chance ${x.chance} precisa ser inteiro de 0 a 100`); diz(inteiro(x.dano?.[0]) && inteiro(x.dano?.[1]) && x.dano[0] <= x.dano[1], onde, `dano ${JSON.stringify(x.dano)} precisa ser [min, max] em inteiros`); if (x.mais) faz(x.mais, onde); } else if (['dano', 'cura', 'comprar'].includes(x.tipo)) diz(inteiro(x.n, 1), onde, `n ${x.n} precisa ser inteiro a partir de 1`);
      if (x.tipo === 'soma') diz(campos.has(x.campo) && Number.isInteger(x.n), onde, `soma em '${x.campo}': o campo não existe, ou n não é inteiro`);
    }
  };
  const alvo = (a, onde) => { diz(['inimigo', 'aliado', 'eu', 'todos'].includes(a.alvo ?? 'inimigo'), onde, `alvo '${a.alvo}' não existe`); if (d.mapa && ['inimigo', 'aliado'].includes(a.alvo ?? 'inimigo')) diz(inteiro(a.alcance), onde, 'com mapa, falta o alcance'); faz(a.faz, onde); };
  diz(['lados', 'velocidade', 'linha'].includes(d.iniciativa), 'iniciativa', `'${d.iniciativa}' não existe`);
  for (const [nome, a] of Object.entries(d.acoes)) { diz(inteiro(a.custo), `ação ${nome}`, 'custo precisa ser inteiro'); alvo(a, `ação ${nome}`); }
  for (const [nome, t] of Object.entries(d.tipos)) {
    diz(inteiro(t.vida, 1) && inteiro(t.vel, 1), `tipo ${nome}`, 'vida e vel precisam ser inteiros a partir de 1');
    for (const a of [...t.acoes, ...(t.baralho ?? [])]) diz(Object.hasOwn(d.acoes, a), `tipo ${nome}`, `ação '${a}' não existe`);
    for (const [r, x] of Object.entries(t.reacoes ?? {})) { diz(['antes', 'depois', 'passo'].includes(x.quando), `reação ${nome}/${r}`, `quando '${x.quando}' não existe`); alvo(x, `reação ${nome}/${r}`); }
  }
  if (d.mapa) diz(d.mapa.custo.length % d.mapa.largura === 0 && d.mapa.custo.every((c) => inteiro(c)), 'mapa', 'custo precisa de linhas completas, em inteiros');
  const usadas = new Set(), ids = new Set();
  for (const u of d.unidades) {
    diz(Object.hasOwn(d.tipos, u.tipo) && d.lados.includes(u.lado), `boneco ${u.id}`, `tipo '${u.tipo}' ou lado '${u.lado}' não existe`);
    diz(!ids.has(u.id) && u.id, `boneco ${u.id}`, 'id vazio ou repetido'); ids.add(u.id);
    if (d.mapa) { diz(d.mapa.custo[u.em] > 0 && !usadas.has(u.em), `boneco ${u.id}`, `casa ${u.em} é parede, está fora do mapa ou já tem gente`); usadas.add(u.em); }
  }
  return erros;
}

/** A máquina dos dois lados. Serve para comparar versões dos dados, e não para prever pessoas. */
export function jogarSozinha(dados, semente, escolher = () => pensar, limite = 600) {
  const mesa = Mesa.nova(dados, semente), usos = {}; let n = 0;
  for (; n < limite && !mesa.e.fim; n++) {
    const cmd = escolher(mesa.ladoDaVez())(mesa);
    if (cmd.tipo === 'agir') { const nome = cmd.acao ?? mesa.e.copias[cmd.carta].acao; usos[nome] = (usos[nome] ?? 0) + 1; }
    mesa.fazer(cmd);
  }
  return { fim: mesa.e.fim || 'sem fim', rodada: mesa.e.rodada, usos, n };
}

const acaso = (s) => () => (s = (s * 16807) % 2147483647); // sorteio do teste, separado da sorte do jogo e igual nas três engines
/** Um comando válido ao acaso. Metade das vezes evita andar, senão a partida vira passeio. */
export function qualquer(mesa, sorteia) {
  const r = sorteia(), todos = mesa.comandos(), fixos = todos.filter((c) => c.tipo !== 'mover'), lista = r & 1 ? fixos : todos;
  return lista[(r >> 1) % lista.length];
}
/** 300 comandos ao acaso e o resumo no fim: os mesmos números saem no Godot e na Unity. */
export function passeio(dados, semente, comandos = 300) {
  const sorteia = acaso(semente); let mesa = Mesa.nova(dados, semente), partidas = 1;
  for (let i = 0; i < comandos; i++) { mesa.fazer(qualquer(mesa, sorteia)); if (mesa.e.fim) mesa = Mesa.nova(dados, semente + 1000 * partidas++); }
  return `${partidas} ${resumo(mesa.e)}`;
}
const OURO = { tatico: '1 1496560271', hex: '1 1164710854', cartas: '9 1849169277', maquina: '738005003' };

function testar() {
  const falhas = [], certo = (c, m) => { if (!c && falhas.length < 10 && !falhas.includes(m)) falhas.push(m); };
  try { conferirTudo(certo); } catch (e) { falhas.push(`quebrou no meio: ${e.stack.split('\n', 3).join('')}`); }
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: em 3.600 comandos sorteados, desfazer devolveu cada estado, e a mesma semente deu a mesma partida');
}

function conferirTudo(certo) {
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), { tatico, hex, cartas } = EXEMPLOS;
  const muda = (d, f) => { const c = structuredClone(d); f(c); return c; }, perto = (a, b, folga) => Math.abs(a - b) <= folga;

  // Grade: distância, alcance e visão comparados com a força bruta, em mapas sorteados.
  const r = acaso(5);
  for (const forma of ['quadrada', 'diagonal', 'hex']) {
    const lisa = new Grade({ forma, largura: 9, custo: Array(72).fill(1) });
    for (const de of [0, 8, 40, 63, 71]) { const { custo } = lisa.alcance(de, 99); for (let c = 0; c < 72; c++) { certo(custo.get(c) === lisa.distancia(de, c), `${forma}: a distância de ${de} a ${c} deu ${lisa.distancia(de, c)}, e andando são ${custo.get(c)}`); certo(lisa.ve(de, c), `${forma}: sem parede, ${de} não vê ${c}`); } }
    for (let k = 0; k < 30; k++) {
      const g = new Grade({ forma, largura: 8, custo: Array.from({ length: 56 }, () => [0, 0, 1, 1, 1, 1, 2, 3][r() % 8]) }), de = r() % 56, pontos = 1 + (r() % 9), { custo, veio } = g.alcance(de, pontos);
      const bruta = Array(56).fill(Infinity); bruta[de] = 0;
      for (let volta = 0; volta < 56; volta++) g.vizinhos.forEach((vs, c) => vs.forEach((v) => { bruta[v] = Math.min(bruta[v], bruta[c] + g.custo[v]); }));
      for (let c = 0; c < 56; c++) {
        certo((custo.get(c) ?? Infinity) === (bruta[c] <= pontos ? bruta[c] : Infinity), `${forma}: o alcance errou o custo da casa ${c}: ${custo.get(c)} em vez de ${bruta[c]}`);
        for (let d = 0; d < c; d++) certo(g.ve(c, d) === g.ve(d, c), `${forma}: a visão só vale para um lado, entre ${c} e ${d}`);
        const casas = Grade.caminho(veio, c); let gasto = 0, antes = de;
        for (const x of casas) { certo(g.vizinhos[antes].includes(x), `${forma}: o caminho pulou de ${antes} para ${x}`); gasto += g.custo[x]; antes = x; }
        if (custo.has(c)) certo(gasto === custo.get(c) && antes === c, `${forma}: o caminho até ${c} gasta ${gasto}, e o alcance prometeu ${custo.get(c)}`);
      }
    }
  }
  const muro = new Grade({ forma: 'diagonal', largura: 5, custo: casas('11111 11011 10111 11111') });
  certo(!muro.vizinhos[6].includes(12) && muro.vizinhos[12].length === 3, 'andou na diagonal por cima da quina de uma parede'); certo(!muro.ve(7 - 5, 17) && muro.ve(6, 8) === false, 'viu através da parede');
  for (const [mapa, quer] of [['110 111', true], ['111 101', true], ['101 101', false]]) certo(new Grade({ largura: 3, custo: casas(mapa) }).ve(0, 5) === quer, `na divisa de duas casas, com o mapa ${mapa}, a visão deveria ser ${quer}`);
  certo(new Grade({ largura: 5, custo: Array(10).fill(1) }).vizinhos[4].length === 2 && !new Grade({ largura: 5, custo: Array(10).fill(1) }).vizinhos[4].includes(5), 'saiu pela direita e entrou na linha de baixo');

  // Partidas sorteadas: recusa não mexe em nada, a tela acompanha pelos fatos, desfazer e refazer dão o mesmo estado.
  const vistos = {}, tortos = [null, {}, { tipo: 'mover' }, { tipo: 'agir', quem: 'constructor', acao: 'espada', alvo: 'a1' }, { tipo: 'agir', quem: 'a1', acao: 'constructor', alvo: 'b1' }, { tipo: 'agir', quem: 'h1', carta: 99, alvo: 'm1' }, { tipo: 'mover', quem: 'a1', para: -1 }, { tipo: 'voar', quem: 'a1' }, { tipo: 'responder', quem: 'a1', reacao: 'aparar' }];
  for (const [nome, dados] of Object.entries(EXEMPLOS)) for (const semente of [1, 2, 3, 4]) {
    const sorteia = acaso(semente); let mesa = Mesa.nova(dados, semente), tela = new FilaDaTela(Object.fromEntries(dados.unidades.map((u) => [u.id, {}])), (f) => { vistos[f.tipo] = (vistos[f.tipo] ?? 0) + 1; return 0; }), fotos = [JSON.stringify(mesa.e)];
    tela.igualar(mesa.e.unidades);
    const voltarTudo = () => {
      const feitos = mesa.historico.map((h) => h.cmd), n = feitos.length;
      for (let i = n - 1; i >= 0; i--) { mesa.desfazer(); if (JSON.stringify(mesa.e) !== fotos[i]) { certo(false, `${nome}: desfazer o comando ${feitos[i].tipo} não devolveu o estado de antes`); return; } }
      for (let i = 0; i < n; i++) { mesa.fazer(feitos[i]); if (JSON.stringify(mesa.e) !== fotos[i + 1]) { certo(false, `${nome}: refazer o comando ${feitos[i].tipo} deu outro resultado`); return; } }
    };
    for (let i = 0; i < 300; i++) {
      const antes = JSON.stringify(mesa.e), torto = tortos[i % tortos.length], cmd = qualquer(mesa, sorteia);
      if (mesa.validar(torto)) { const x = mesa.fazer(torto); certo(!x.ok && x.motivo && JSON.stringify(mesa.e) === antes, `${nome}: aceitou ou deixou rastro do comando torto ${JSON.stringify(torto)}`); }
      mesa.prever(cmd); certo(JSON.stringify(mesa.e) === antes, `${nome}: a prévia mudou a partida`);
      const { ok, fatos } = mesa.fazer(cmd), us = Object.values(mesa.e.unidades); certo(ok, `${nome}: comandos() ofereceu o que validar() recusa: ${JSON.stringify(cmd)}`);
      tela.receber(fatos); if (i % 2) tela.quadro(1); else tela.pular(); certo(igual(tela.visto, mesa.e.unidades), `${nome}: a tela, só com os fatos, ficou diferente do estado depois de ${cmd.tipo}`);
      certo(us.every((u) => u.vida >= 0 && u.vida <= dados.tipos[u.tipo].vida && u.energia >= 0 && u.passos >= 0 && u.bloqueio >= 0), `${nome}: número fora do limite depois de ${cmd.tipo}`);
      if (mesa.grade && !mesa.e.pilha.length) certo(new Set(mesa.vivos.map((u) => u.em)).size === mesa.vivos.length, `${nome}: duas pessoas na mesma casa`);
      certo(us.flatMap((u) => [...u.compra, ...u.mao, ...u.descarte, ...u.exilio]).sort((a, b) => a - b).join() === [...mesa.e.copias.keys()].join(), `${nome}: uma carta sumiu ou está em duas pilhas`);
      certo(mesa.e.fim || mesa.vivo(mesa.e.espera?.quem ?? mesa.e.vez[0]), `${nome}: a vez ficou com quem morreu`);
      fotos.push(JSON.stringify(mesa.e));
      if (mesa.e.fim || i === 299) { voltarTudo(); mesa = Mesa.nova(dados, semente + 1000 * (i + 1)); tela.igualar(mesa.e.unidades); fotos = [JSON.stringify(mesa.e)]; }
    }
  }
  certo(['vez', 'comecou', 'terminou', 'agiu', 'andou', 'errou', 'dano', 'caiu', 'fim', 'curou', 'somou', 'pergunta', 'reagiu', 'comprou'].every((x) => vistos[x] > 5) && !vistos.ajuste, `algum acontecimento quase não apareceu nas partidas sorteadas: ${JSON.stringify(vistos)}`);

  // Salvar no meio de uma pergunta, abrir, continuar, e repetir pelos comandos.
  for (const dados of [tatico, cartas]) {
    let g = new Gravacao(dados, 11); const sorteia = acaso(11); let perguntas = 0;
    for (let i = 0; i < 400 && !g.mesa.e.fim; i++) { g.fazer(qualquer(g.mesa, sorteia)); if (g.mesa.e.espera || i === 8) { perguntas++; const texto = g.salvar(); g = Gravacao.abrir(dados, texto); certo(g.salvar() === texto, 'o save abriu diferente'); } if (i === 40) { const antes = resumo(g.mesa.e), c = qualquer(g.mesa, sorteia); g.fazer(c); certo(igual(g.desfazer(), c) && resumo(g.mesa.e) === antes, 'desfazer na gravação não voltou'); } }
    const { mesa, errado } = repetir(dados, JSON.parse(g.salvar())); certo(perguntas > (dados === tatico ? 3 : 0), `a partida acabou sem salvar no meio de uma pergunta (${perguntas})`); certo(errado === -1 && igual(mesa.e, g.mesa.e), `a mesma semente com os mesmos comandos deu outra partida no comando ${errado}`);
    const outra = muda(dados, (d) => { d.acoes.espada = d.acoes.golpe = { ...(d.acoes.espada ?? d.acoes.golpe), custo: 0 }; }); certo(repetir(outra, g.registro).errado >= 0, 'as regras mudaram, e a repetição não percebeu');
  }
  certo(!igual(Mesa.nova(cartas, 1).e.unidades.h1.mao, Mesa.nova(cartas, 2).e.unidades.h1.mao), 'duas sementes deram a mesma mão');

  // Um duelo montado à mão: em(casa) põe os dois lado a lado.
  const duelo = (tipoA, tipoB, a = 27, b = 28, f = () => {}) => { const d = muda(tatico, (x) => { x.mapa.custo.fill(1); x.unidades = [boneco('a', tipoA, 'azul', a), boneco('b', tipoB, 'rubro', b)]; f(x); }); return Mesa.nova(d, 3); };
  const espada = { tipo: 'agir', quem: 'a', acao: 'espada', alvo: 'b' }, resp = (reacao) => ({ tipo: 'responder', quem: 'b', reacao });
  let m = duelo('cavaleiro', 'cavaleiro', 27, 28, (x) => { x.acoes.espada.faz[0].chance = 100; x.acoes.espada.faz[0].dano = [4, 4]; x.tipos.cavaleiro.reacoes.revidar.faz[0] = { tipo: 'golpe', chance: 100, dano: [2, 2] }; });
  certo(m.fazer({ ...espada, alvo: 'a' }).motivo === 'alvo' && m.fazer({ ...espada, quem: 'b' }).motivo === 'vez', 'aceitou bater em si mesmo, ou agir fora da vez');
  m.fazer(espada); certo(m.e.espera?.quem === 'b' && igual(m.comandos().map((c) => c.reacao), ['', 'aparar']) && m.fazer({ tipo: 'passar', quem: 'a' }).motivo === 'espera' && !m.podeDesfazer, 'a pergunta não parou a partida');
  const naPergunta = JSON.stringify(m.e), copia = new Mesa(m.dados, JSON.parse(naPergunta)); m.fazer(resp('aparar')); copia.fazer(resp('aparar'));
  certo(m.e.unidades.b.vida === 11 && m.e.unidades.b.bloqueio === 0 && JSON.stringify(copia.e) === JSON.stringify(m.e), `aparar deveria deixar passar 1 de 4: vida ${m.e.unidades.b.vida}`);
  certo(m.e.unidades.a.vida === 12 && m.e.unidades.b.reacao === 0, 'reagiu duas vezes na mesma rodada'); certo(m.fazer(espada).motivo === 'energia', 'agiu sem energia');
  m = new Mesa(m.dados, JSON.parse(naPergunta)); m.fazer(resp('')); certo(m.e.espera?.quem === 'a', 'o revide não perguntou a quem atacou se ele quer aparar'); m.fazer({ ...resp(''), quem: 'a' }); certo(m.e.unidades.b.vida === 8 && m.e.unidades.a.vida === 10, `recusar a pergunta deveria dar 4 de dano e levar 2 de volta: ${m.e.unidades.b.vida} e ${m.e.unidades.a.vida}`);
  m = duelo('cavaleiro', 'bruxa', 27, 28); m.fazer(espada); m.fazer(resp('contramagia')); certo(m.e.unidades.b.vida === 7 && !m.e.pilha.length, 'a contramagia não anulou o golpe que interrompeu');
  // Quem morre no contra-ataque, ou no meio do caminho, passa a vez.
  m = duelo('cavaleiro', 'cavaleiro', 27, 28, (x) => { x.tipos.cavaleiro.reacoes = { revidar: { quando: 'depois', alcance: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [50, 50] }] } }; x.acoes.espada.faz[0].dano = [1, 1]; x.unidades.push(boneco('c', 'arqueiro', 'azul', 0)); x.iniciativa = 'velocidade'; });
  m.fazer({ tipo: 'passar', quem: 'c' }); certo(m.e.vez[0] === 'a', 'empate de velocidade deveria sair pela ordem do id'); m.fazer(espada); certo(!m.vivo('a') && m.e.vez[0] === 'b' && !m.e.fim, `morreu no contra-ataque e a vez ficou com ${m.e.vez}`);
  m = duelo('cavaleiro', 'arqueiro', 24, 28, (x) => { x.tipos.cavaleiro.reacoes = undefined; x.tipos.arqueiro.reacoes.vigiar.faz[0] = { tipo: 'golpe', chance: 100, dano: [50, 50] }; x.unidades.push(boneco('c', 'arqueiro', 'azul', 0)); }); const casasDo = m.fazer({ tipo: 'mover', quem: 'a', para: 27 }).fatos.filter((f) => f.tipo === 'andou').map((f) => f.casa); certo(igual(casasDo, [25]) && !m.vivo('a') && !m.e.fim, `andou depois de cair no meio do caminho: ${casasDo}`);
  // Aliado deixa passar, inimigo barra.
  m = duelo('cavaleiro', 'arqueiro', 0, 9, (x) => { x.mapa = { largura: 4, custo: casas('1111 0100 0111') }; x.unidades = [boneco('a', 'cavaleiro', 'azul', 0), boneco('c', 'cavaleiro', 'azul', 1), boneco('b', 'arqueiro', 'rubro', 5)]; }); certo(igual(m.destinos(m.e.unidades.a).casas, [2, 3]), `alcance com aliado na frente e inimigo no gargalo: ${m.destinos(m.e.unidades.a).casas}`);
  m = duelo('arqueiro', 'cavaleiro', 0, 63); certo(m.ameaca(m.e.unidades.a).length === 36 && igual(m.ameaca(m.e.unidades.a).filter((c) => m.grade.distancia(0, c) > 7), []), `a ameaça do arqueiro no canto (3 passos e alcance 4) deu ${m.ameaca(m.e.unidades.a).length} casas`);
  m = duelo('arqueiro', 'cavaleiro', 25, 28, (x) => { x.mapa.custo[26] = 0; }); certo(m.fazer({ tipo: 'agir', quem: 'a', acao: 'arco', alvo: 'b' }).motivo === 'visao', 'atirou através da parede');
  // Efeito novo: empurrar para o campo, contra a parede, contra alguém e para fora do mapa; e a prévia já conta com ele.
  for (const [nome, ax, bx, extra, casa, vida] of [['o campo', 27, 28, 0, 30, 12], ['a parede', 27, 28, (x) => { x.mapa.custo[30] = 0; }, 29, 10], ['outro boneco', 27, 28, (x) => { x.unidades.push(boneco('c', 'arqueiro', 'rubro', 29)); }, 28, 10], ['fora do mapa', 30, 31, 0, 31, 10]]) {
    m = duelo('cavaleiro', 'cavaleiro', ax, bx, (x) => { x.acoes.espada.faz = [{ tipo: 'empurrar', n: 2 }]; if (extra) extra(x); }); const antes = JSON.stringify(m.e), prev = m.prever(espada).b?.max ?? 0; m.fazer(espada);
    certo(m.e.unidades.b.em === casa && m.e.unidades.b.vida === vida && prev === 12 - vida, `empurrar para ${nome}: parou na casa ${m.e.unidades.b.em} com vida ${m.e.unidades.b.vida}, e a prévia disse ${prev}`); m.desfazer(); certo(JSON.stringify(m.e) === antes, 'empurrar não se desfaz');
  }
  m = duelo('cavaleiro', 'arqueiro', 27, 28, (x) => { x.acoes.espada.faz = [{ tipo: 'dano', n: 50 }, { tipo: 'empurrar', n: 2 }]; x.unidades.push(boneco('c', 'arqueiro', 'rubro', 60)); }); m.fazer(espada); certo(m.e.unidades.b.em === 28 && !m.e.fim, 'empurrou quem já tinha caído');
  // Um efeito que quebra no meio não deixa meia jogada, e o laço sem fim tem teto.
  m = duelo('cavaleiro', 'cavaleiro', 27, 28, (x) => { x.acoes.espada.alvo = 'eu'; x.acoes.espada.faz = [{ tipo: 'soma', campo: 'bloqueio', n: 1 }, { tipo: 'soma', campo: 'blokeio', n: 1 }]; }); const inteiro = JSON.stringify(m.e); let quebrou = ''; try { m.fazer({ ...espada, alvo: '' }); } catch (e) { quebrou = e.message; } certo(quebrou.includes('blokeio') && JSON.stringify(m.e) === inteiro, 'um erro no meio do comando deixou meia jogada');
  EFEITOS.eco = (x, y) => x.empilhar({ ...y }, { ...y }); m = duelo('cavaleiro', 'cavaleiro', 27, 28, (x) => { x.acoes.defender.faz = [{ tipo: 'eco' }]; }); quebrou = ''; try { m.fazer({ tipo: 'agir', quem: 'a', acao: 'defender', alvo: '' }); } catch (e) { quebrou = e.message; } delete EFEITOS.eco; certo(quebrou.includes('laço de efeitos'), 'dois efeitos que se chamam travaram o jogo');

  // Prévia: a chance mostrada é a frequência dos sorteios, e quem não pode agir não tem prévia.
  const tiro = { tipo: 'agir', quem: 'a', acao: 'arco', alvo: 'b' }; m = duelo('arqueiro', 'cavaleiro', 27, 30, (x) => { x.tipos.cavaleiro.vida = 3; x.tipos.cavaleiro.reacoes = undefined; }); const p = m.prever(tiro).b, conta = { acertou: 0, caiu: 0 };
  for (let s = 0; s < 10000; s++) { const n = new Mesa(m.dados, { ...structuredClone(m.e), sorte: s * 7919 }); n.fazer(tiro); if (n.e.unidades.b.vida < 3) conta.acertou++; if (!n.vivo('b')) conta.caiu++; }
  certo(perto(p.chance, 0.7, 1e-9) && perto(p.cai, 0.7 * 2 / 3, 1e-9) && p.min === 2 && p.max === 3, `a prévia do tiro de 70% deu ${JSON.stringify(p)}`); certo(perto(conta.acertou / 1e4, p.chance, 0.015) && perto(conta.caiu / 1e4, p.cai, 0.015), `a prévia promete ${p.chance} e ${p.cai}, e em 10 mil tiros saiu ${conta.acertou / 1e4} e ${conta.caiu / 1e4}`); certo(igual(m.prever({ ...tiro, alvo: 'a' }), {}), 'deu prévia de comando inválido'); certo(m.fazer(tiro).ok && !m.podeDesfazer, 'viu o resultado do tiro e pôde desfazer');

  // Desfazer do jogador: andar volta; golpe sorteado, carta comprada e fim da vez não voltam.
  m = duelo('arqueiro', 'cavaleiro', 0, 28); certo(!m.podeDesfazer && m.desfazer() === undefined, 'desfez o que não existe'); m.fazer({ tipo: 'mover', quem: 'a', para: 8 }); certo(m.podeDesfazer, 'andar sem revelar nada deveria poder voltar'); m.fazer({ ...tiro }); m.fazer({ tipo: 'passar', quem: 'a' }); certo(!m.podeDesfazer, 'passou a vez e pôde voltar');
  m = Mesa.nova(cartas, 5); const naMao = (nome) => m.e.unidades.h1.mao.find((c) => m.e.copias[c].acao === nome), joga = (nome, alvo) => m.fazer({ tipo: 'agir', quem: 'h1', carta: naMao(nome), alvo });
  for (let s = 5; naMao('estudo') === undefined || naMao('golpe') === undefined; s++) m = Mesa.nova(cartas, s); const golpe = naMao('golpe'); m.mudar(m.e.copias[golpe], 'custo', 0);
  certo(joga('golpe', 'm1').ok && m.podeDesfazer && m.e.unidades.h1.energia === 3 && m.e.copias.filter((c) => c.acao === 'golpe' && c.custo === 1).length === 3, 'baratear uma cópia barateou todas, ou o golpe certo gastou sorte'); certo(joga('estudo', '').ok && !m.podeDesfazer && m.e.unidades.h1.mao.length === 5 && m.e.unidades.h1.exilio.length === 1, 'comprar carta pôde ser desfeito, ou a carta que se exila foi para o descarte');
  // Embaralhar: cada carta cai em cada lugar com a mesma frequência.
  const lugar = Array.from({ length: 5 }, () => Array(5).fill(0)); for (let k = 0; k < 20000; k++) m.embaralhar([0, 1, 2, 3, 4]).forEach((c, i) => lugar[c][i]++); certo(lugar.flat().every((n) => perto(n / 20000, 0.2, 0.015)), `embaralhar vicia: ${lugar.map((l) => l.map((n) => (n / 200).toFixed(0)))}`);

  // Iniciativa: na linha do tempo, vel 12 age 1,5 vez o que age vel 8, e a barra de ordem acerta o que vem.
  m = duelo('bruxa', 'cavaleiro', 0, 63, (x) => { x.iniciativa = 'linha'; x.acoes.praga.alvo = x.acoes.defender.alvo = 'eu'; x.acoes.praga.faz = x.acoes.defender.faz; x.acoes.defender.tempo = 100; }); const vezes = { a: 0, b: 0 }, ordem = m.ordem(100); let acertou = true;
  for (let i = 0; i < 100; i++) { const quem = m.e.vez[0]; vezes[quem]++; acertou &&= ordem[i] === quem; m.fazer({ tipo: 'agir', quem, acao: quem === 'a' ? 'praga' : 'defender', alvo: '' }); m.fazer({ tipo: 'passar', quem }); } certo(perto(vezes.a / vezes.b, 1.5, 0.05), `vel 12 agiu ${vezes.a} vezes e vel 8 agiu ${vezes.b}`); certo(acertou, 'a barra de ordem mostrou uma vez que não aconteceu');
  m = Mesa.nova(tatico, 1); certo(igual(m.ordem(8), ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'a1', 'a2']), `ordem por lado: ${m.ordem(8)}`); m.fazer({ tipo: 'passar', quem: 'a2' }); certo(igual(m.e.vez, ['a1', 'a3']) && igual(m.ordem(3), ['a1', 'a3', 'b1']), 'no turno por lado, a ordem dentro do lado é de quem joga'); m = Mesa.nova(muda(tatico, (d) => { d.iniciativa = 'velocidade'; }), 1); certo(igual(m.ordem(8), ['a3', 'b3', 'a2', 'b2', 'a1', 'b1', 'a3', 'b3']) && m.e.rodada === 1, `ordem por velocidade: ${m.ordem(8)}`);

  // A tela: nada muda antes da hora, acelerar encurta, e o fato leva o número novo.
  m = duelo('arqueiro', 'cavaleiro', 0, 28); const tocados = [], tela = new FilaDaTela(m.e.unidades, (f) => { tocados.push(f.tipo); return f.tipo === 'andou' ? 0.3 : 0; }); tela.receber(m.fazer({ tipo: 'mover', quem: 'a', para: 2 }).fatos);
  certo(m.e.unidades.a.em === 2 && tela.visto.a.em === 0 && tela.ocupada, 'a tela pulou para o fim da jogada'); tela.quadro(0.1); certo(tocados.length === 1, 'tocou dois passos ao mesmo tempo'); tela.quadro(0.1); certo(tocados.length === 1 && tela.ocupada, 'o segundo passo começou antes de o primeiro acabar'); tela.velocidade = 4; tela.quadro(0.1); certo(tocados.length === 2, 'acelerar não encurtou'); tela.quadro(1); certo(!tela.ocupada && tela.visto.a.em === 2, 'a fila não esvaziou');

  { const p = new Partida(cartas, 1, () => 0), mao = p.fila.visto.h1.mao.length; p.quadro(0.01); certo(mao === 0 && igual(p.fila.visto, p.mesa.e.unidades) && p.fila.visto.h1.mao.length === 5, `a primeira mão apareceu antes de ser comprada: ${mao} cartas`); }
  // Quem liga as duas: recusa no meio da animação, desfaz na tela e joga até o fim.
  { const p = new Partida(tatico, 2, (f) => (f.tipo === 'andou' ? 0.1 : 0)); p.quadro(0); certo(p.pedir({ tipo: 'mover', quem: 'a2', para: 62 }) === 'longe' && p.pedir({ tipo: 'mover', quem: 'a2', para: 8 }) === '' && p.pedir({ tipo: 'passar', quem: 'a2' }) === 'espere' && !p.desfazer(), 'aceitou comando no meio da animação'); p.quadro(0.1); p.quadro(0.1); p.quadro(0.1); certo(p.fila.visto.a2.em === 8 && p.desfazer() && p.fila.visto.a2.em === 1 && !p.gravacao.registro.comandos.length, 'desfazer não voltou o boneco na tela');
    p.maquina = ['azul', 'rubro']; for (let i = 0; i < 2000 && !p.mesa.e.fim; i++) p.quadro(1); certo(p.mesa.e.fim && !p.esperando && repetir(tatico, p.gravacao.registro).errado === -1, 'a máquina contra ela mesma não terminou a partida'); }

  // A máquina: ganha de quem joga ao acaso, não vê carta escondida e decide igual toda vez.
  const placar = {}; for (const dados of [tatico, hex]) for (const lado of dados.lados) for (let s = 1; s <= 10; s++) { const sorteia = acaso(s), x = jogarSozinha(dados, s, (l) => (l === lado ? pensar : (y) => qualquer(y, sorteia))); placar[x.fim === lado ? 'maquina' : 'acaso'] = (placar[x.fim === lado ? 'maquina' : 'acaso'] ?? 0) + 1; } certo(placar.maquina >= 38, `a máquina venceu só ${placar.maquina} de 40 contra quem joga ao acaso`);
  for (let s = 1; s <= 12; s++) { m = Mesa.nova(cartas, s); const foto = JSON.stringify(m.e), dela = JSON.stringify(semSegredo(m, 'heroi').e); certo(m.validar(pensar(m)) === '' && foto === JSON.stringify(m.e), 'pensar mudou a partida'); const u = m.e.unidades.h1; u.compra = [...u.compra].reverse(); m.e.sorte = s * 999; certo(JSON.stringify(semSegredo(m, 'heroi').e) === dela, 'a máquina conhece a ordem do baralho, ou a sorte que vem'); }
  { const d = muda(cartas, (x) => { x.tipos.ladina.vel = 1; x.tipos.ladina.reacoes = { esquiva: { quando: 'antes', pergunta: true, alvo: 'eu', faz: [{ tipo: 'anular' }] } }; }); m = Mesa.nova(d, 4); m.e.unidades.h1.mao = m.e.unidades.h1.compra.slice(0, 5); m.e.unidades.h1.compra = m.e.unidades.h1.compra.slice(5); const n = semSegredo(m, 'monstro').e.unidades.h1; certo(n.mao.length === 5 && n.compra.length === 5 && !igual(n.mao, m.e.unidades.h1.mao), 'a máquina pensou com a mão do adversário aberta'); certo(m.validar(pensar(m)) === '', 'a máquina escolheu comando inválido'); }

  // Dados com erro de digitação, e os números de ouro que as outras engines repetem.
  certo(Object.values(EXEMPLOS).every((d) => !conferirDados(d).length), 'os exemplos não passam na conferência');
  for (const [d, f, quer] of [[tatico, (x) => { x.acoes.arco.faz[0].tipo = 'tiro'; }, "efeito 'tiro' não existe"], [tatico, (x) => { x.acoes.arco.faz[0].dano = [4, 2]; }, 'precisa ser [min, max]'], [tatico, (x) => { x.acoes.arco.faz[0].chance = 0.7; }, 'chance 0.7'], [tatico, (x) => { delete x.acoes.arco.alcance; }, 'falta o alcance'], [tatico, (x) => { x.tipos.bruxa.acoes.push('gelo'); }, "ação 'gelo' não existe"], [tatico, (x) => { x.unidades[0].em = 17; }, 'casa 17'], [tatico, (x) => { x.unidades[1].id = 'a1'; }, 'repetido'], [tatico, (x) => { x.mapa.custo.pop(); }, 'linhas completas'], [cartas, (x) => { x.acoes.frasco.faz[0].campo = 'venenoo'; }, "soma em 'venenoo'"], [tatico, (x) => { x.tipos.arqueiro.reacoes.vigiar.quando = 'sempre'; }, "quando 'sempre'"], [cartas, (x) => { x.iniciativa = 'rodada'; }, "'rodada' não existe"], [cartas, (x) => { delete x.estados; }, 'falta no arquivo: estados']]) certo(conferirDados(muda(d, f)).some((e) => e.includes(quer)), `a conferência dos dados não acusou: ${quer}`);
  for (const [nome, d] of Object.entries(EXEMPLOS)) certo(passeio(d, 7) === OURO[nome], `${nome}: 300 comandos sorteados deram "${passeio(d, 7)}", e o número de ouro é "${OURO[nome]}"`);
  m = Mesa.nova(hex, 3); for (let i = 0; i < 60 && !m.e.fim; i++) m.fazer(pensar(m)); certo(`${resumo(m.e)}` === OURO.maquina, `a partida da máquina deu ${resumo(m.e)}, e o número de ouro é ${OURO.maquina}`);
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('turnos.mjs')) {
  const op = (nome) => argv[argv.indexOf(nome) + 1], arquivo = argv.slice(2).find((x, i, l) => !x.startsWith('--') && !['--partidas', '--exemplo'].includes(l[i - 1]));
  if (argv.includes('--teste')) testar();
  else if (argv.includes('--exemplo')) console.log(JSON.stringify(EXEMPLOS[op('--exemplo')] ?? EXEMPLOS.tatico, null, 1));
  else if (arquivo) {
    const dados = JSON.parse(process.getBuiltinModule('node:fs').readFileSync(arquivo, 'utf8')), erros = conferirDados(dados), n = argv.includes('--partidas') ? Number(op('--partidas')) : 100;
    if (erros.length) { console.log(erros.map((e) => `ERRO  ${e}`).join('\n')); process.exitCode = 1; } else {
      const fins = {}, usos = Object.fromEntries(Object.keys(dados.acoes).map((a) => [a, 0])), rodadas = [];
      for (let s = 1; s <= n; s++) { const r = jogarSozinha(dados, s); fins[r.fim] = (fins[r.fim] ?? 0) + 1; rodadas.push(r.rodada); for (const k in r.usos) usos[k] += r.usos[k]; }
      const total = Object.values(usos).reduce((a, b) => a + b, 0) || 1, por = (x, de) => `${Math.round((100 * x) / de)}%`;
      console.log(`${n} partidas, máquina contra máquina\nvence:    ${Object.entries(fins).map(([k, x]) => `${k} ${por(x, n)}`).join(', ')}\nrodadas:  metade das partidas acaba até a ${rodadas.sort((a, b) => a - b)[n >> 1]}ª\nuso:      ${Object.entries(usos).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${por(x, total)}`).join(', ')}`);
    }
  } else console.log('node turnos.mjs --teste | --exemplo tatico|hex|cartas | dados.json [--partidas 100]');
}
