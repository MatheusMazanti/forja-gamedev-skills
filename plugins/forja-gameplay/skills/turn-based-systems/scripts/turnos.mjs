#!/usr/bin/env node
// Motor de turnos sem tela: tático em grade, RPG por turnos e cartas com o mesmo código. Sem dependência, no navegador e no Node.
//   node turnos.mjs --exemplo tatico > dados.json      os dados de um jogo pequeno: tatico, hex, cartas ou intencao
//   node turnos.mjs dados.json [--partidas 200]        confere os dados e joga a máquina contra ela mesma
//   node turnos.mjs --teste

const FORMAS = {
  quadrada: [[1, 0], [0, 1], [-1, 0], [0, -1]],
  diagonal: [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]],
  hex: [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], // em coordenada axial
};

/** O tabuleiro. Casa é um número: linha × largura + coluna. No hex, as linhas ímpares ficam meia casa para a direita. */
export class Grade {
  /** custo: um inteiro por casa, o preço de ENTRAR nela. 0 é parede: não passa e não deixa ver. cobertura, se houver: quantos pontos de chance perde o golpe contra quem está em cada casa. */
  constructor({ forma = 'quadrada', largura, custo, cobertura = [] }) {
    Object.assign(this, { forma, largura, custo, cobertura, altura: custo.length / largura });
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

  /** De casa em casa, a direção que mais se afasta de a, para quem está em b. */
  rumo(a, b) {
    const [q, r] = this.eixo(a), [s, t] = this.eixo(b), x = s - q, y = t - r, quanto = ([c, d]) => c * x + d * y + (this.forma === 'hex' ? (c + d) * (x + y) : 0);
    return FORMAS[this.forma].reduce((melhor, d) => (quanto(d) > quanto(melhor) ? d : melhor));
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

const reage = (t) => (t.reacoes ? t.reage ?? 1 : 0); // quantas vezes por rodada
const tem = (o, k) => typeof k === 'string' && Object.hasOwn(o, k); // o nome pode vir da rede: "constructor" existe em todo objeto

/** As regras e o estado (e), sem tela. O estado é JSON puro, e só mudar() escreve nele. */
export class Mesa {
  constructor(dados, estado) {
    Object.assign(this, { dados, e: estado, grade: dados.mapa ? new Grade(dados.mapa) : null, historico: [], explorar: null, recusas: null, aproximou: false });
    this.limpar();
  }
  static nova(dados, semente) {
    const e = { versao: dados.versao, sorte: semente >>> 0, rodada: 0, vez: [], pilha: [], espera: null, fim: '', copias: [], unidades: {} }, m = new Mesa(dados, e);
    for (const { id, tipo, lado, em = -1 } of dados.unidades) {
      const t = dados.tipos[tipo], u = { id, tipo, lado, em, vida: t.vida, bloqueio: 0, energia: 0, passos: 0, reacao: reage(t), agiu: 0, demora: 0, quando: Math.floor(10000 / t.vel) };
      for (const nome in dados.estados) u[nome] = 0; // todo campo nasce aqui, com zero. Criar ou apagar campo depois mudaria a ordem deles
      const compra = (t.baralho ?? []).map((acao) => e.copias.push({ carta: e.copias.length, acao, custo: dados.acoes[acao].custo }) - 1); // cada cópia da carta é uma, e a mão guarda o número dela
      e.unidades[id] = Object.assign(u, { compra: m.embaralhar(compra), mao: [], descarte: [], exilio: [], jogo: [] }, t.plano && { plano: 0, intencao: '', contra: '' });
    }
    m.limpar();
    m.inicio = structuredClone({ unidades: e.unidades, copias: e.copias }); // a tela parte daqui e toca m.fatos: a primeira mão chega carta por carta
    m.empilhar(...Object.keys(e.unidades).map((quem) => ({ tipo: 'planejar', quem })));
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

  /** O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior, e "cartas", o das cópias de carta: nada muda sem a tela saber. */
  fato(tipo, extra = {}) {
    if (this.explorar) return;
    const muda = {}, cartas = {};
    for (const [alvo, campo] of this.diario.slice(this.contados)) if (alvo !== this.e) ((alvo.lado ? muda : cartas)[alvo.id ?? alvo.carta] ??= {})[campo] = alvo[campo];
    this.contados = this.diario.length;
    this.fatos.push({ tipo, ...extra, muda, cartas });
  }

  /** Confere, aplica e devolve os fatos. Um erro no meio devolve o estado de antes. */
  fazer(cmd) {
    const motivo = this.validar(cmd);
    if (motivo) return { ok: false, motivo, fatos: [] };
    this.limpar();
    try { COMANDOS[cmd.tipo](this, cmd); this.resolver(); } catch (erro) { Mesa.voltar(this.diario); throw erro; }
    if (this.diario.slice(this.contados).some(([alvo]) => alvo !== this.e)) this.fato('ajuste'); // efeito novo que mudou um boneco ou uma carta e esqueceu de avisar
    this.historico.push({ cmd, diario: this.diario, revelou: this.revelou });
    return { ok: true, motivo: '', fatos: this.fatos };
  }
  desfazer() {
    const h = this.historico.pop();
    if (h) Mesa.voltar(h.diario);
    return h?.cmd;
  }
  /** Para o jogador: só volta o que não sorteou, não comprou carta, não causou reação e não passou a vez. Senão, desfazer vira espiar. */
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
      if (!x.de || this.vivo(x.de)) EFEITOS[x.tipo](this, x); // quem cai no meio da própria ação não termina o resto dela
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
  /** Por que não vale mirar aí: '' quando vale. Com alvo 'carta', outra é uma carta da mão que não é a jogada. */
  mira(u, def, { alvo, outra, carta }) {
    const quer = def.alvo ?? 'inimigo', t = tem(this.e.unidades, alvo) ? this.vivo(alvo) : null;
    if (quer === 'eu' || quer === 'todos') return alvo === '' ? '' : 'alvo';
    if (quer === 'carta') return alvo === '' && outra !== carta && u.mao.includes(outra) ? '' : 'alvo';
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
    return !x ? 'comando' : x.custo > u.energia ? 'energia' : this.mira(u, x.def, c);
  }
  /** Tudo o que dá para fazer agora. A tela acende, a máquina escolhe e o teste sorteia a partir daqui. */
  comandos() {
    const { fim, espera, vez, unidades } = this.e;
    if (fim) return [];
    if (espera) return ['', ...espera.opcoes].map((reacao) => ({ tipo: 'responder', quem: espera.quem, reacao }));
    return vez.flatMap((quem) => {
      const u = unidades[quem], usos = [...this.tipo(u).acoes.map((acao) => ({ acao })), ...u.mao.map((carta) => ({ carta }))], alvos = ['', ...Object.keys(unidades)].map((alvo) => ({ alvo })), cartas = u.mao.map((outra) => ({ alvo: '', outra }));
      return [{ tipo: 'passar', quem }, ...usos.flatMap((x) => (this.uso(u, x).def.alvo === 'carta' ? cartas : alvos).map((y) => ({ tipo: 'agir', quem, ...x, ...y }))).filter((c) => !this.validar(c)),
        ...this.destinos(u).casas.map((para) => ({ tipo: 'mover', quem, para }))];
    });
  }

  // trecho: acerto
  /** O único lugar em que atacante, alvo e casa mexem no golpe. Defesa, altura e vantagem de arma entram aqui: a prévia e a máquina já contam com elas. */
  acerto(a, t, { chance }) {
    let por = 100; // do dano, em porcentagem
    for (const [nome, { forca = 100, sofre = 100 }] of Object.entries(this.dados.estados)) {
      if (a[nome] > 0) por = Math.floor((por * forca) / 100);
      if (t[nome] > 0) por = Math.floor((por * sofre) / 100);
    }
    return { chance: Math.max(0, chance - (this.grade?.cobertura[t.em] ?? 0)), por };
  }
  // fim: acerto

  // trecho: previa
  /** Todos os resultados possíveis de um comando, cada um com o peso dele. Joga de verdade e desfaz: a prévia e o golpe são a mesma conta.
   *  Com resultados demais, sorteia quatro vezes o limite, com um gerador só dela, e liga aproximou: parar no meio daria uma chance errada. */
  ramos(cmd, ler, limite = 256) {
    let saida = [], fila = [[]], dado = 0; // dado 0: enumera; depois, é o gerador do sorteio
    this.aproximou = false;
    while (fila.length) {
      if (!dado && saida.length === limite) { this.aproximou = true; dado = 1; saida = []; fila = Array(4 * limite).fill([]); }
      const roteiro = [...fila.pop()]; let i = 0, peso = 1;
      this.explorar = (pesos) => {
        const total = pesos.reduce((a, b) => a + b);
        if (dado) { dado = (dado * 16807) % 2147483647; let x = dado % total; return pesos.findIndex((p) => (x -= p) < 0); }
        if (i === roteiro.length) {
          const bons = [...pesos.keys()].filter((k) => pesos[k] > 0);
          for (const k of bons.slice(1)) fila.push([...roteiro, k]);
          roteiro.push(bons[0]);
        }
        const k = roteiro[i++];
        peso *= pesos[k] / total;
        return k;
      };
      try { this.fazer(cmd); saida.push({ peso: dado ? 0.25 / limite : peso, valor: ler(this) }); this.desfazer(); } finally { this.explorar = null; }
    }
    return saida;
  }
  /** Para a tela, antes de confirmar: { b1: { chance: 0.7, min: 2, max: 4, cai: 0.2, pergunta: ['aparar'], aproximado: false } }. Perda negativa é cura.
   *  Os números são os de quem recusa toda pergunta; pergunta diz com o que ele ainda pode responder. */
  prever(cmd) {
    const us = Object.values(this.e.unidades), vidas = () => us.map((u) => u.vida), antes = vidas(), r = {};
    if (this.validar(cmd)) return r;
    const recusas = this.recusas = []; let ramos;
    try { ramos = this.ramos(cmd, vidas); } finally { this.recusas = null; }
    const linha = (id) => (r[id] ??= { chance: 0, min: 0, max: 0, cai: 0, pergunta: [], aproximado: this.aproximou });
    for (const { peso, valor } of ramos) us.forEach(({ id }, k) => {
      const perde = antes[k] - valor[k];
      if (!perde) return;
      const x = linha(id), novo = !x.chance;
      Object.assign(x, { chance: x.chance + peso, min: novo ? perde : Math.min(x.min, perde), max: novo ? perde : Math.max(x.max, perde), cai: x.cai + (valor[k] ? 0 : peso) });
    });
    for (const { quem, opcoes } of recusas) linha(quem).pergunta = [...new Set([...linha(quem).pergunta, ...opcoes])];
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
  mover: (m, { quem, para }) => m.empilhar({ tipo: 'passo', quem, sai: m.e.unidades[quem].em, casas: Grade.caminho(m.destinos(m.e.unidades[quem]).veio, para) }),
  agir(m, { quem, acao, carta, alvo, outra }) {
    const u = m.e.unidades[quem], { def, custo } = m.uso(u, { acao, carta });
    m.mudar(u, 'energia', u.energia - custo);
    m.mudar(u, 'demora', u.demora + (def.tempo ?? 100));
    if (u.intencao) m.mudar(u, 'intencao', ''); // cumpriu o que anunciou: a próxima sai no fim da vez dele
    if (carta !== undefined) { // sai da mão já: "compre 2" com a mão cheia conta esta vaga
      m.mudar(u, 'mao', u.mao.filter((c) => c !== carta));
      m.mudar(u, 'jogo', [...u.jogo, carta]);
    }
    m.fato('agiu', { quem, acao: acao ?? m.e.copias[carta].acao, alvo });
    if (def.encerra) m.empilhar({ tipo: 'fimDaVez', quem });
    if (carta !== undefined) m.empilhar({ tipo: 'guardar', quem, carta, onde: def.exila ? 'exilio' : 'descarte' }); // embaixo dos efeitos: no descarte antes da hora, "compre 1" devolveria a própria carta
    m.lancar(def, quem, alvo, { outra });
  },
  passar: (m, { quem }) => m.empilhar({ tipo: 'fimDaVez', quem }),
  responder(m, { quem, reacao }) {
    const { contra } = m.e.espera;
    m.mudar(m.e, 'espera', null);
    m.revelou = true; // senão, quem atacou desfaz a decisão do outro
    if (reacao) m.empilhar({ tipo: 'reagir', quem, contra, reacao });
  },
};
/** Põe na pilha os efeitos de uma ação, carta ou reação: um efeito de cada vez, em todos os alvos. Com em 'eu', ele cai em quem usou, uma vez só. */
Mesa.prototype.lancar = function (def, de, alvo, resto) {
  const u = this.e.unidades[de], quer = def.alvo ?? 'inimigo';
  const alvos = quer === 'eu' || quer === 'carta' ? [de] : quer === 'todos' ? this.inimigos(u).filter((x) => !this.grade || !def.alcance || this.grade.distancia(u.em, x.em) <= def.alcance).map((x) => x.id) : [alvo];
  this.empilhar(...def.faz.flatMap((x) => (x.em === 'eu' ? [de] : alvos).map((em) => ({ ...x, de, em, ...resto }))));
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
    for (const [campo, valor] of [['energia', t.energia], ['passos', t.passos ?? 0], ['reacao', reage(t)], ['bloqueio', 0], ['demora', 0]]) m.mudar(u, campo, valor);
    m.fato('comecou', { quem });
    if (t.mao) m.empilhar({ tipo: 'comprar', em: quem, n: t.mao });
  },
  guardar(m, { quem, carta, onde }) {
    const u = m.e.unidades[quem];
    m.mudar(u, 'jogo', u.jogo.filter((c) => c !== carta));
    m.mudar(u, onde, [...u[onde], carta]);
    m.fato('guardou', { quem, carta });
  },
  fimDaVez(m, { quem }) {
    const u = m.vivo(quem), dores = [];
    if (!u) return; // a ação encerrava a vez, e ele caiu no contra-ataque
    m.mudar(u, 'descarte', [...u.descarte, ...u.mao]);
    m.mudar(u, 'mao', []);
    for (const [nome, { dano }] of Object.entries(m.dados.estados)) if (u[nome] > 0) { // o único lugar em que a duração cai
      if (dano) dores.push({ tipo: 'dano', em: quem, n: dano, direto: true });
      m.mudar(u, nome, u[nome] - 1);
    }
    m.mudar(u, 'agiu', 1);
    m.mudar(u, 'quando', u.quando + m.espera(u, u.demora));
    m.mudar(m.e, 'vez', m.e.vez.filter((id) => id !== quem));
    m.fato('terminou', { quem });
    m.empilhar(...dores, { tipo: 'planejar', quem });
  },
  /** Anda até a próxima casa livre e abre a janela de quem vigia. Por cima de aliado passa direto: assim, quem é parado no caminho sempre tem casa para ficar. */
  passo(m, { quem, sai, casas }) {
    const u = m.vivo(quem), dono = (c) => m.vivos.find((x) => x.em === c), n = casas.findIndex((c) => !dono(c)) + 1, trecho = casas.slice(0, n);
    if (!u || !n || u.em !== sai || trecho.some((c) => dono(c) && dono(c).lado !== u.lado) || trecho.reduce((s, c) => s + m.grade.custo[c], 0) > u.passos) return; // caiu, foi empurrado, perdeu os passos ou fecharam o caminho: larga o resto
    for (const casa of trecho) {
      m.mudar(u, 'passos', u.passos - m.grade.custo[casa]);
      m.mudar(u, 'em', casa);
      m.fato('andou', { quem, casa });
    }
    m.empilhar(...m.inimigos(u).map((x) => ({ tipo: 'janela', quando: 'passo', quem: x.id, contra: quem })), ...(casas.length > n ? [{ tipo: 'passo', quem, sai: u.em, casas: casas.slice(n) }] : []));
  },
  golpe(m, x) {
    const a = m.vivo(x.de), t = m.vivo(x.em), [min, max] = x.dano;
    if (!t) return;
    if (!x.avisado) { m.empilhar({ tipo: 'janela', quando: 'antes', quem: x.em, contra: x.de }, { ...x, avisado: true }); return; } // volta para a pilha, embaixo da reação
    const depois = x.reagindo ? [] : [{ tipo: 'janela', quando: 'depois', quem: x.em, contra: x.de }], { chance, por } = m.acerto(a, t, x); // ninguém revida um revide
    if (m.escolha([chance, 100 - chance])) { m.fato('errou', { quem: x.de, alvo: x.em }); m.empilhar(...depois); return; }
    const n = Math.floor(((min + m.escolha(Array(max - min + 1).fill(1))) * por) / 100);
    m.empilhar({ tipo: 'dano', em: x.em, n }, ...(x.mais ?? []).map((y) => ({ ...y, de: x.de, em: y.em === 'eu' ? x.de : x.em })), ...depois);
  },
  /** O momento de reagir: antes do golpe, depois dele, ou a cada passo na área vigiada. */
  janela(m, { quando, quem, contra }) {
    const u = m.vivo(quem), c = m.vivo(contra);
    if (!u?.reacao || !c) return;
    const opcoes = Object.entries(m.tipo(u).reacoes ?? {}).filter(([, r]) => r.quando === quando && (r.alvo === 'eu' || !m.mira(u, r, { alvo: contra })));
    if (!opcoes.length) return;
    if (!opcoes.some(([, r]) => r.pergunta)) { m.empilhar({ tipo: 'reagir', quem, contra, reacao: opcoes[0][0] }); return; }
    if (m.recusas) { m.recusas.push({ quem, opcoes: opcoes.map(([nome]) => nome) }); return; } // na prévia da tela, segue como se ele recusasse
    m.mudar(m.e, 'espera', { quem, contra, opcoes: opcoes.map(([nome]) => nome) }); // a partida para aqui, com a pilha guardada, até vir o comando 'responder'
    m.revelou = true;
    m.fato('pergunta', m.e.espera);
  },
  reagir(m, { quem, contra, reacao }) {
    const u = m.e.unidades[quem];
    m.mudar(u, 'reacao', u.reacao - 1);
    m.revelou = true;
    m.fato('reagiu', { quem, contra, reacao });
    m.lancar(m.tipo(u).reacoes[reacao], quem, contra, { reagindo: true });
  },
  /** Tira o golpe que a reação interrompeu. Ele pode estar embaixo de outros efeitos dela. */
  anular(m, { de }) { const i = m.e.pilha.findLastIndex((x) => x.avisado && x.em === de); if (i >= 0) m.mudar(m.e, 'pilha', m.e.pilha.filter((_, k) => k !== i)); },
  /** Quem anda fica onde está. */
  parar(m, { em }) { m.mudar(m.e, 'pilha', m.e.pilha.filter((x) => x.tipo !== 'passo' || x.quem !== em)); m.fato('parou', { quem: em }); },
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
    if (lados.size > 1) { // quem mirava nele escolhe outro alvo, e a jogada anunciada continua a mesma
      for (const u of m.vivos) if (u.intencao && u.contra === em) { m.mudar(u, 'contra', m.mirar(u)); m.fato('planejou', { quem: u.id, acao: u.intencao, alvo: u.contra }); }
      return;
    }
    m.mudar(m.e, 'pilha', []);
    m.mudar(m.e, 'fim', [...lados][0]);
    m.fato('fim', { lado: m.e.fim });
  },
  cura(m, { em, n }) { const t = m.vivo(em); if (t) { m.mudar(t, 'vida', Math.min(m.tipo(t).vida, t.vida + n)); m.fato('curou', { quem: em, n }); } },
  soma(m, { em, campo, n }) { const t = m.vivo(em); if (t) { m.mudar(t, campo, Math.max(0, t[campo] + n)); m.fato('somou', { quem: em, campo, n }); } }, // bloqueio, energia, veneno, fraco. Sem o piso, antídoto a mais vira imunidade
  comprar(m, { em, n }) {
    const u = m.vivo(em);
    for (let i = 0; u && i < n && u.mao.length < 10; i++) {
      if (!u.compra.length && !u.descarte.length) return;
      if (!u.compra.length) { m.mudar(u, 'compra', m.embaralhar(u.descarte)); m.mudar(u, 'descarte', []); }
      const carta = u.compra.at(-1);
      m.mudar(u, 'compra', u.compra.slice(0, -1));
      m.mudar(u, 'mao', [...u.mao, carta]);
      m.revelou = true;
      m.fato('comprou', { quem: em, carta });
    }
  },
};
// trecho: intencao
/** O inimigo que tem "plano" escolhe a próxima jogada no fim da vez dele e guarda a ação e o alvo. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora. */
EFEITOS.planejar = (m, { quem }) => {
  const u = m.vivo(quem), { plano } = u ? m.tipo(u) : {};
  if (!plano) return;
  const opcoes = [plano[u.plano % plano.length]].flat(); // o plano roda em ordem; uma lista dentro dele é sorteio
  m.mudar(u, 'plano', u.plano + 1);
  m.mudar(u, 'intencao', opcoes[m.escolha(opcoes.map(() => 1))]);
  m.mudar(u, 'contra', m.mirar(u));
  m.fato('planejou', { quem, acao: u.intencao, alvo: u.contra });
};
/** Contra quem vai a jogada anunciada: um inimigo ao acaso, ou o aliado que perdeu mais vida. Se o alvo cai antes da hora, o efeito dano chama de novo. */
Mesa.prototype.mirar = function (u) {
  const quer = this.dados.acoes[u.intencao].alvo ?? 'inimigo', falta = (x) => this.tipo(x).vida - x.vida;
  if (quer === 'aliado') return this.vivos.filter((x) => x.lado === u.lado).reduce((a, b) => (falta(b) > falta(a) ? b : a)).id;
  const lista = quer === 'inimigo' ? this.inimigos(u) : [];
  return lista.length ? lista[this.escolha(lista.map(() => 1))].id : '';
};
/** O comando de quem anunciou e está na vez; null se ninguém anunciou. Atordoado (m.mudar(u, 'intencao', '')) ou sem poder agir, passa a vez. */
Mesa.prototype.anunciado = function (quem = this.e.vez[0]) {
  const u = this.e.unidades[quem], cmd = { tipo: 'agir', quem, acao: u?.intencao, alvo: u?.contra };
  if (this.e.fim || this.e.espera || !u || !this.tipo(u).plano) return null;
  return this.validar(cmd) ? { tipo: 'passar', quem } : cmd;
};
/** Para desenhar em cima do inimigo: { acao, alvo, bruto, previsto }, os dois no formato de prever(). bruto.h1.max é o número do ícone; previsto.h1, a vida que sai mesmo, com o bloqueio de agora.
 *  É a vez dele de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. */
Mesa.prototype.anuncio = function (quem) {
  const u = this.vivo(quem), m = new Mesa(this.dados, structuredClone(this.e));
  if (this.e.fim || !u?.intencao) return null;
  for (let n = 0; n < 99 && !m.e.fim && (m.e.espera || !m.e.vez.includes(quem)); n++) m.fazer(m.e.espera ? { tipo: 'responder', quem: m.e.espera.quem, reacao: '' } : { tipo: 'passar', quem: m.e.vez[0] }); // até a vez dele, com todos passando
  const cmd = { tipo: 'agir', quem, acao: u.intencao, alvo: u.contra }, previsto = m.prever(cmd);
  for (const x of m.inimigos(u)) { x.bloqueio = 0; x.vida += 9999; } // a vida que sobra é para o golpe que mata não esconder os seguintes
  return { acao: u.intencao, alvo: u.contra, bruto: m.prever(cmd), previsto };
};
// fim: intencao
// trecho: empurrar
/** Empurra o alvo n casas para longe de quem bateu. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano. */
EFEITOS.empurrar = (m, { de, em, n }) => {
  const alvo = m.vivo(em); // null: o golpe que veio antes já derrubou
  if (!alvo) return;
  const [a, b] = m.grade.rumo(m.e.unidades[de].em, alvo.em), [q, r] = m.grade.eixo(alvo.em);
  for (let i = 1; i <= n; i++) {
    const casa = m.grade.casa(q + a * i, r + b * i);
    if (!(m.grade.custo[casa] > 0) || m.vivos.some((u) => u.em === casa)) { m.empilhar({ tipo: 'dano', em, n: 2 }); return; } // o dano é outro efeito: a morte, a vez e o fim já estão lá
    m.mudar(alvo, 'em', casa);
    m.fato('empurrado', { quem: em, casa });
  }
};
// fim: empurrar
// trecho: baratear
/** Muda outra carta da mão, a que o comando trouxe em "outra". Cada cópia é um registro em e.copias: as outras iguais não mudam. Para melhorar, troque acao em vez de custo. */
EFEITOS.baratear = (m, { de, outra, n }) => {
  const copia = m.e.copias[outra];
  m.mudar(copia, 'custo', Math.max(0, copia.custo - n));
  m.fato('barateou', { quem: de, carta: outra });
};
// fim: baratear

/** A tela toca os fatos um por um e só muda no fim de cada um. Ela nunca lê a Mesa enquanto anima: a Mesa já está no fim da jogada. */
export class FilaDaTela {
  /** tocar(fato, visto) começa a animação e devolve quantos segundos ela dura. */
  constructor(estado, tocar) { Object.assign(this, { tocar, itens: [], falta: 0, velocidade: 1 }); this.igualar(estado); }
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
    for (const n in fato.cartas) Object.assign(this.cartas[n], fato.cartas[n]);
    return dura;
  }
  /** Botão de pular: o resultado é o mesmo, sem esperar. */
  pular() { while (this.itens.length) this.proximo(); this.falta = 0; }
  /** Depois de desfazer ou carregar: larga a fila e copia o estado. visto são os bonecos; cartas[n] é a cópia n, que visto.h1.mao cita pelo número. */
  igualar({ unidades, copias }) { this.visto = structuredClone(unidades); this.cartas = structuredClone(copias); this.itens = []; this.falta = 0; }
}

/** Um número que resume o estado. Igual nas três engines, para achar em que comando duas partidas se separaram. */
export function resumo(e) {
  const partes = [e.sorte, e.rodada, e.vez, e.pilha.length, e.espera?.quem ?? '', e.fim, ...e.copias.map((c) => `${c.acao}${c.custo}`)];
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
  desfazer() { const cmd = this.mesa.desfazer(); if (cmd) { this.registro.comandos.pop(); this.registro.contas.pop(); } return cmd; } // partida recém-aberta não tem o que desfazer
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
  const dito = mesa.anunciado();
  if (dito) return dito; // quem mostrou a intenção faz o que mostrou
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
    this.fila.igualar(this.mesa.e);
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
  espada: { custo: 1, alcance: 1, encerra: true, faz: [{ tipo: 'golpe', chance: 90, dano: [3, 5] }] },
  defender: { custo: 1, alvo: 'eu', tempo: 60, faz: [{ tipo: 'soma', campo: 'bloqueio', n: 2 }] },
  arco: { custo: 1, alcance: 4, visao: true, faz: [{ tipo: 'golpe', chance: 70, dano: [2, 4] }] },
  praga: { custo: 1, alcance: 3, visao: true, faz: [{ tipo: 'golpe', chance: 100, dano: [1, 1], mais: [{ tipo: 'soma', campo: 'veneno', n: 2 }, { tipo: 'soma', campo: 'fraco', n: 1 }] }] },
  fogo: { custo: 2, alcance: 2, alvo: 'todos', faz: [{ tipo: 'dano', n: 3 }] },
  curar: { custo: 1, alcance: 2, alvo: 'aliado', faz: [{ tipo: 'cura', n: 4 }] },
};
const ESTADOS = { veneno: { dano: 1 }, fraco: { forca: 75 } }, casas = (texto) => [...texto.replace(/\s/g, '')].map(Number);
const MATO = casas('11111111 11211111 10011211 11011111 11111011 11211001 11111211 11111111'); // no 2, custa mais entrar e é mais difícil de acertar
const boneco = (id, tipo, lado, em) => ({ id, tipo, lado, em });
export const EXEMPLOS = {
  tatico: { versao: 1, iniciativa: 'lados', lados: ['azul', 'rubro'], estados: ESTADOS, tipos: TIPOS, acoes: ACOES,
    mapa: { forma: 'quadrada', largura: 8, custo: MATO, cobertura: MATO.map((c) => (c === 2 ? 20 : 0)) },
    unidades: [boneco('a1', 'cavaleiro', 'azul', 3), boneco('a2', 'arqueiro', 'azul', 1), boneco('a3', 'bruxa', 'azul', 5), boneco('b1', 'cavaleiro', 'rubro', 60), boneco('b2', 'arqueiro', 'rubro', 62), boneco('b3', 'bruxa', 'rubro', 58)] },
  hex: { versao: 1, iniciativa: 'linha', lados: ['azul', 'rubro'], estados: ESTADOS, tipos: TIPOS, acoes: ACOES,
    mapa: { forma: 'hex', largura: 7, custo: casas('1111111 1121111 1101211 1111111 1121011 1111211 1111111') },
    unidades: [boneco('a1', 'cavaleiro', 'azul', 2), boneco('a2', 'arqueiro', 'azul', 4), boneco('b1', 'cavaleiro', 'rubro', 46), boneco('b2', 'arqueiro', 'rubro', 44)] },
  cartas: { versao: 1, iniciativa: 'velocidade', lados: ['heroi', 'monstro'], estados: ESTADOS,
    tipos: { ladina: { vida: 40, vel: 10, energia: 3, mao: 5, acoes: [], baralho: ['golpe', 'golpe', 'golpe', 'golpe', 'escudo', 'escudo', 'escudo', 'frasco', 'estudo', 'giro', 'rajada', 'investida', 'afiar'] }, lobo: { vida: 14, vel: 5, energia: 1, acoes: ['mordida', 'uivo'] }, ogro: { vida: 24, vel: 4, energia: 1, acoes: ['pancada', 'uivo'] } },
    acoes: { golpe: { custo: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [6, 6] }] }, escudo: { custo: 1, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 5 }] }, frasco: { custo: 1, faz: [{ tipo: 'soma', campo: 'veneno', n: 5 }, { tipo: 'soma', campo: 'fraco', n: 2 }] },
      estudo: { custo: 0, alvo: 'eu', exila: true, faz: [{ tipo: 'comprar', n: 2 }, { tipo: 'soma', campo: 'energia', n: 1 }] }, giro: { custo: 1, alvo: 'todos', faz: [{ tipo: 'dano', n: 4 }] },
      rajada: { custo: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [4, 4] }, { tipo: 'comprar', n: 1, em: 'eu' }] }, investida: { custo: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [4, 4] }, { tipo: 'soma', campo: 'bloqueio', n: 3, em: 'eu' }] }, afiar: { custo: 0, alvo: 'carta', exila: true, faz: [{ tipo: 'baratear', n: 1 }] },
      mordida: { custo: 1, faz: [{ tipo: 'golpe', chance: 100, dano: [5, 7] }] }, pancada: { custo: 1, faz: [{ tipo: 'golpe', chance: 80, dano: [9, 12] }] }, uivo: { custo: 1, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 6 }] } },
    unidades: [boneco('h1', 'ladina', 'heroi'), boneco('m1', 'lobo', 'monstro'), boneco('m2', 'ogro', 'monstro')] },
};
/** As mesmas cartas, dois heróis, e três inimigos que mostram o que vão fazer. */
EXEMPLOS.intencao = structuredClone({ ...EXEMPLOS.cartas, iniciativa: 'lados', unidades: [boneco('h1', 'ladina', 'heroi'), boneco('h2', 'ladina', 'heroi'), boneco('m1', 'lobo', 'monstro'), boneco('m2', 'ogro', 'monstro'), boneco('m3', 'paje', 'monstro')] });
Object.assign(EXEMPLOS.intencao.acoes, { benzer: { custo: 1, alvo: 'aliado', faz: [{ tipo: 'cura', n: 6 }] }, varrer: { custo: 1, alvo: 'todos', faz: [{ tipo: 'golpe', chance: 100, dano: [4, 4] }] } });
Object.assign(EXEMPLOS.intencao.tipos.lobo, { plano: ['mordida', ['mordida', 'uivo']] });
Object.assign(EXEMPLOS.intencao.tipos.ogro, { plano: ['uivo', ['pancada', 'varrer'], 'pancada'], acoes: ['pancada', 'uivo', 'varrer'] });
EXEMPLOS.intencao.tipos.paje = { vida: 18, vel: 6, energia: 1, acoes: ['benzer', 'mordida'], plano: [['benzer', 'mordida']] };

/** Erros de digitação nos dados, antes de a partida quebrar na mão de alguém. */
export function conferirDados(d) {
  const faltam = ['lados', 'estados', 'tipos', 'acoes', 'unidades'].filter((k) => !d?.[k]);
  if (faltam.length) return [`falta no arquivo: ${faltam.join(', ')} (veja --exemplo)`];
  const erros = [], diz = (c, onde, o) => { if (!c) erros.push(`${onde}: ${o}`); }, inteiro = (n, min = 0) => Number.isInteger(n) && n >= min, lista = (l) => (Array.isArray(l) ? l : []), { mapa } = d;
  const campos = new Set(['bloqueio', 'energia', 'passos', 'reacao', ...Object.keys(d.estados)]), motor = ['passo', 'janela', 'reagir', 'proximaVez', 'comecoDaVez', 'guardar', 'fimDaVez', 'planejar'];
  const faz = (efeitos, onde, dona) => {
    diz(lista(efeitos).length, onde, "falta 'faz'");
    for (const x of lista(efeitos)) {
      const tipo = x?.tipo ?? '';
      if (!Object.hasOwn(EFEITOS, tipo) || motor.includes(tipo)) { diz(false, onde, `efeito '${x?.tipo}' não existe`); continue; }
      if (tipo === 'golpe') { diz(inteiro(x.chance) && x.chance <= 100, onde, `chance ${x.chance} precisa ser inteiro de 0 a 100`); diz(inteiro(x.dano?.[0]) && inteiro(x.dano?.[1]) && x.dano[0] <= x.dano[1], onde, `dano ${JSON.stringify(x.dano)} precisa ser [min, max] em inteiros`); if (x.mais) { faz(x.mais, onde, dona); diz(!lista(x.mais).some((y) => y?.tipo === 'golpe'), onde, "'mais' não aceita outro golpe"); } }
      if (['dano', 'cura', 'comprar', 'empurrar', 'baratear'].includes(tipo)) diz(inteiro(x.n, 1), onde, `n ${x.n} precisa ser inteiro a partir de 1`);
      if (tipo === 'soma') diz(campos.has(x.campo) && Number.isInteger(x.n), onde, `soma em '${x.campo}': o campo não existe, ou n não é inteiro`);
      if ('em' in x) diz(x.em === 'eu' && ['dano', 'cura', 'soma', 'comprar'].includes(tipo), onde, `em '${x.em}' no efeito ${tipo}: só vale 'eu', em dano, cura, soma e comprar`);
      if (tipo === 'empurrar') diz(mapa, onde, 'empurrar precisa de mapa');
      if (tipo === 'anular') diz(dona.quando === 'antes', onde, "anular só vale em reação 'antes'. Para interromper quem anda, use parar");
      if (tipo === 'parar') diz(dona.quando === 'passo', onde, "parar só vale em reação 'passo'");
      if (tipo === 'baratear') diz(dona.alvo === 'carta', onde, "baratear precisa de alvo 'carta' na ação");
    }
  };
  const alvo = (a, onde) => { const quer = a.alvo ?? 'inimigo'; diz(['inimigo', 'aliado', 'eu', 'todos'].includes(quer) || (quer === 'carta' && !a.quando), onde, `alvo '${a.alvo}' não existe${a.quando ? ' em reação' : ''}`); if (mapa && ['inimigo', 'aliado'].includes(quer)) diz(inteiro(a.alcance), onde, 'com mapa, falta o alcance'); faz(a.faz, onde, a); };
  diz(['lados', 'velocidade', 'linha'].includes(d.iniciativa), 'iniciativa', `'${d.iniciativa}' não existe`);
  for (const [nome, a] of Object.entries(d.acoes)) { diz(inteiro(a?.custo), `ação ${nome}`, 'custo precisa ser inteiro'); alvo(a ?? {}, `ação ${nome}`); }
  for (const [nome, t] of Object.entries(d.tipos)) {
    diz(inteiro(t?.vida, 1) && inteiro(t?.vel, 1), `tipo ${nome}`, 'vida e vel precisam ser inteiros a partir de 1');
    diz(inteiro(t?.energia) && inteiro(t?.passos ?? 0) && inteiro(t?.mao ?? 0) && inteiro(t?.reage ?? 1, 1), `tipo ${nome}`, 'energia, passos, mao e reage precisam ser inteiros, e energia não pode faltar');
    diz(Array.isArray(t?.acoes), `tipo ${nome}`, "falta 'acoes' (vazia, se ele só usa cartas)");
    for (const a of [...lista(t?.acoes), ...lista(t?.baralho)]) diz(Object.hasOwn(d.acoes, a), `tipo ${nome}`, `ação '${a}' não existe`);
    if (t?.plano) {
      diz(lista(t.plano).length && !mapa, `tipo ${nome}`, 'plano precisa de pelo menos uma jogada, e de jogo sem mapa');
      for (const a of lista(t.plano).flat()) diz(lista(t.acoes).includes(a) && d.acoes[a]?.custo <= t.energia && d.acoes[a]?.alvo !== 'carta', `tipo ${nome}`, `a jogada '${a}' do plano não está em 'acoes', custa mais que a energia dele ou pede uma carta`);
    }
    for (const [r, x] of Object.entries(t?.reacoes ?? {})) { diz(['antes', 'depois', 'passo'].includes(x?.quando), `reação ${nome}/${r}`, `quando '${x?.quando}' não existe`); alvo({ quando: '', ...x }, `reação ${nome}/${r}`); }
  }
  const custo = lista(mapa?.custo);
  if (mapa) {
    diz(Object.hasOwn(FORMAS, mapa.forma ?? 'quadrada'), 'mapa', `forma '${mapa.forma}' não existe: ${Object.keys(FORMAS).join(', ')}`);
    diz(custo.length && custo.length % mapa.largura === 0 && custo.every((c) => inteiro(c)), 'mapa', 'custo precisa de linhas completas, em inteiros');
    if (mapa.cobertura) diz(mapa.cobertura.length === custo.length && mapa.cobertura.every((c) => inteiro(c) && c <= 100), 'mapa', 'cobertura precisa de um inteiro de 0 a 100 por casa');
  }
  const usadas = new Set(), ids = new Set();
  for (const u of d.unidades) {
    diz(Object.hasOwn(d.tipos, u.tipo) && d.lados.includes(u.lado), `boneco ${u.id}`, `tipo '${u.tipo}' ou lado '${u.lado}' não existe`);
    diz(!ids.has(u.id) && u.id, `boneco ${u.id}`, 'id vazio ou repetido'); ids.add(u.id);
    if (mapa) { diz(custo[u.em] > 0 && !usadas.has(u.em), `boneco ${u.id}`, `casa ${u.em} é parede, está fora do mapa ou já tem gente`); usadas.add(u.em); }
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
/** 300 comandos ao acaso, e o de quem anunciou, com o resumo de cada um na conta: os mesmos números saem no Godot e na Unity. */
export function passeio(dados, semente, comandos = 300) {
  const sorteia = acaso(semente); let mesa = Mesa.nova(dados, semente), partidas = 1, conta = 0;
  for (let i = 0; i < comandos; i++) { mesa.fazer(mesa.anunciado() ?? qualquer(mesa, sorteia)); conta = Math.imul(conta ^ resumo(mesa.e), 16777619) >>> 0; if (mesa.e.fim) mesa = Mesa.nova(dados, semente + 1000 * partidas++); }
  return `${partidas} ${conta}`;
}
const OURO = { tatico: '1 472845831', hex: '1 934543255', cartas: '10 3644527312', cheia: '11 3843402773', maquina: '3782198524', intencao: '8 2828911943' };
/** Os três exemplos, e o de cartas com a mão no limite. */
const JOGOS = { ...EXEMPLOS, cheia: structuredClone(EXEMPLOS.cartas) };
JOGOS.cheia.tipos.ladina.mao = 10; JOGOS.cheia.acoes.estudo.exila = false; JOGOS.cheia.acoes.estudo.faz[0].n = 4;

function testar() {
  const falhas = [], certo = (c, m) => { if (!c && falhas.length < 10 && !falhas.includes(m)) falhas.push(m); };
  try { conferirTudo(certo); } catch (e) { falhas.push(`quebrou no meio: ${e.stack.split('\n', 3).join('')}`); }
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: em 4.500 comandos sorteados, desfazer devolveu cada estado, e a mesma semente deu a mesma partida');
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
  for (const [nome, dados] of Object.entries(JOGOS)) for (const semente of [1, 2, 3]) {
    const sorteia = acaso(semente); let mesa = Mesa.nova(dados, semente), tela = new FilaDaTela(mesa.inicio, (f) => { vistos[f.tipo] = (vistos[f.tipo] ?? 0) + 1; return 0; }), fotos = [JSON.stringify(mesa.e)];
    tela.igualar(mesa.e);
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
      tela.receber(fatos); if (i % 2) tela.quadro(1); else tela.pular(); certo(igual(tela.visto, mesa.e.unidades) && igual(tela.cartas, mesa.e.copias), `${nome}: a tela, só com os fatos, ficou diferente do estado depois de ${cmd.tipo}`);
      certo(us.every((u) => u.vida >= 0 && u.vida <= dados.tipos[u.tipo].vida && u.energia >= 0 && u.passos >= 0 && u.bloqueio >= 0), `${nome}: número fora do limite depois de ${cmd.tipo}`);
      if (mesa.grade && !mesa.e.pilha.length) certo(new Set(mesa.vivos.map((u) => u.em)).size === mesa.vivos.length, `${nome}: duas pessoas na mesma casa`);
      certo(us.flatMap((u) => [...u.compra, ...u.mao, ...u.descarte, ...u.exilio, ...u.jogo]).sort((a, b) => a - b).join() === [...mesa.e.copias.keys()].join(), `${nome}: uma carta sumiu ou está em duas pilhas`); certo(us.every((u) => u.mao.length <= 10), `${nome}: a mão passou de 10 cartas`);
      certo(mesa.e.fim || mesa.vivo(mesa.e.espera?.quem ?? mesa.e.vez[0]), `${nome}: a vez ficou com quem morreu`);
      fotos.push(JSON.stringify(mesa.e));
      if (mesa.e.fim || i === 299) { voltarTudo(); mesa = Mesa.nova(dados, semente + 1000 * (i + 1)); tela.igualar(mesa.e); fotos = [JSON.stringify(mesa.e)]; }
    }
  }
  certo(['vez', 'comecou', 'terminou', 'agiu', 'andou', 'errou', 'dano', 'caiu', 'fim', 'curou', 'somou', 'pergunta', 'reagiu', 'comprou', 'guardou', 'barateou'].every((x) => vistos[x] > 5) && !vistos.ajuste, `algum acontecimento quase não apareceu nas partidas sorteadas: ${JSON.stringify(vistos)}`);

  // Salvar no meio de uma pergunta, abrir, continuar, e repetir pelos comandos.
  for (const dados of [tatico, cartas]) {
    let g = new Gravacao(dados, 11); const sorteia = acaso(11); let perguntas = 0;
    for (let i = 0; i < 400 && !g.mesa.e.fim; i++) { g.fazer(qualquer(g.mesa, sorteia)); if (g.mesa.e.espera || i === 8) { perguntas++; const texto = g.salvar(); g = Gravacao.abrir(dados, texto); certo(g.salvar() === texto, 'o save abriu diferente'); } if (i === 40) { const antes = resumo(g.mesa.e), c = qualquer(g.mesa, sorteia); g.fazer(c); certo(igual(g.desfazer(), c) && resumo(g.mesa.e) === antes, 'desfazer na gravação não voltou'); } }
    const { mesa, errado } = repetir(dados, JSON.parse(g.salvar())); certo(perguntas > (dados === tatico ? 3 : 0), `a partida acabou sem salvar no meio de uma pergunta (${perguntas})`); certo(errado === -1 && igual(mesa.e, g.mesa.e), `a mesma semente com os mesmos comandos deu outra partida no comando ${errado}`);
    const outra = muda(dados, (d) => { d.acoes.espada = d.acoes.golpe = { ...(d.acoes.espada ?? d.acoes.golpe), custo: 0 }; }); certo(repetir(outra, g.registro).errado >= 0, 'as regras mudaram, e a repetição não percebeu');
  }
  certo(!igual(Mesa.nova(cartas, 1).e.unidades.h1.mao, Mesa.nova(cartas, 2).e.unidades.h1.mao), 'duas sementes deram a mesma mão');

  { const g = new Gravacao(tatico, 3); g.fazer({ tipo: 'mover', quem: 'a2', para: 8 }); const h = Gravacao.abrir(tatico, g.salvar()); certo(h.desfazer() === undefined && h.registro.comandos.length === 1 && repetir(tatico, h.registro).errado === -1, 'desfazer logo depois de abrir apagou um comando do registro'); }

  // Um duelo montado à mão: em(casa) põe os dois lado a lado.
  const duelo = (tipoA, tipoB, a = 27, b = 28, f = () => {}) => { const d = muda(tatico, (x) => { x.mapa.custo.fill(1); x.mapa.cobertura.fill(0); delete x.acoes.espada.encerra; x.unidades = [boneco('a', tipoA, 'azul', a), boneco('b', tipoB, 'rubro', b)]; f(x); }); return Mesa.nova(d, 3); };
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

  for (const [forma, de, em, quer] of [['quadrada', 24, 27, 28], ['quadrada', 11, 26, 34], ['diagonal', 11, 26, 33], ['diagonal', 24, 27, 28], ['hex', 24, 27, 28], ['hex', 27, 20, 12], ['hex', 28, 27, 26]]) { const g = new Grade({ forma, largura: 8, custo: Array(64).fill(1) }), [a, b] = g.rumo(de, em), [q, r] = g.eixo(em); certo(g.casa(q + a, r + b) === quer, `${forma}: quem está em ${em} e é empurrado de ${de} deveria ir para ${quer}, e foi para ${g.casa(q + a, r + b)}`); }
  // Quem é parado no meio do caminho fica onde está: empurrado, sem passos, ou por "parar". Por cima de aliado ninguém o para.
  const ronda = (faz, aliado) => { m = duelo('cavaleiro', 'arqueiro', 24, 28, (x) => { x.tipos.cavaleiro.reacoes = undefined; x.tipos.arqueiro.reacoes.vigiar.faz = faz; if (aliado) x.unidades.push(boneco('c', 'bruxa', 'azul', aliado)); }); return m.fazer({ tipo: 'mover', quem: 'a', para: 27 }).fatos.filter((f) => f.casa !== undefined).map((f) => f.casa).join(); };
  let foi = ronda([{ tipo: 'empurrar', n: 1 }]); certo(foi === '25,24', `quem foi empurrado no meio do caminho voltou para a rota: ${foi}`); foi = ronda([{ tipo: 'soma', campo: 'passos', n: -99 }]); certo(foi === '25' && m.e.unidades.a.passos === 0, `perdeu os passos e continuou andando: ${foi}, com ${m.e.unidades.a.passos}`);
  foi = ronda([{ tipo: 'parar' }]); certo(foi === '25' && m.e.unidades.a.passos === 2 && m.e.vez[0] === 'a', `"parar" não parou quem andava: ${foi}`); foi = ronda([{ tipo: 'parar' }], 25); certo(foi === '25,26', `parou em cima do aliado, ou não parou depois dele: ${foi}`);
  // "Cause 6 e compre 1", "cause 5 e ganhe 5 de bloqueio", roubo de vida: com em 'eu', o efeito cai em quem usou. Em golpe de área, uma vez só.
  m = duelo('cavaleiro', 'arqueiro', 27, 28, (x) => { x.acoes.espada.faz = [{ tipo: 'golpe', chance: 100, dano: [5, 5], mais: [{ tipo: 'cura', n: 3, em: 'eu' }] }, { tipo: 'soma', campo: 'bloqueio', n: 5, em: 'eu' }]; x.acoes.defender = { custo: 0, alvo: 'todos', alcance: 3, faz: [{ tipo: 'dano', n: 1 }, { tipo: 'soma', campo: 'bloqueio', n: 2, em: 'eu' }] }; x.unidades.push(boneco('c', 'arqueiro', 'rubro', 26)); });
  m.e.unidades.a.vida = 6; m.fazer(espada); let { a: eu, b: ele } = m.e.unidades; certo(eu.vida === 9 && eu.bloqueio === 5 && ele.vida === 3 && ele.bloqueio === 0, `o efeito em 'eu' não caiu em quem usou: vida ${eu.vida}, bloqueio ${eu.bloqueio}, e o alvo com ${ele.vida} e ${ele.bloqueio}`); m.fazer({ tipo: 'agir', quem: 'a', acao: 'defender', alvo: '' }); certo(eu.bloqueio === 7 && ele.vida === 2 && m.e.unidades.c.vida === 7, `em golpe de área, o efeito em 'eu' deveria valer uma vez: bloqueio ${eu.bloqueio}`);
  // Soma não passa de zero para baixo: antídoto a mais não vira imunidade, e ácido não vira dano dobrado.
  m = duelo('cavaleiro', 'cavaleiro', 27, 28, (x) => { x.acoes.espada = { custo: 0, alcance: 1, faz: [{ tipo: 'soma', campo: 'bloqueio', n: -5 }, { tipo: 'soma', campo: 'veneno', n: -3 }] }; }); m.fazer(espada); certo(m.e.unidades.b.bloqueio === 0 && m.e.unidades.b.veneno === 0, `soma negativa deixou o número abaixo de zero: bloqueio ${m.e.unidades.b.bloqueio}, veneno ${m.e.unidades.b.veneno}`); m.e.unidades.a.veneno = -1; m.fazer({ tipo: 'passar', quem: 'a' }); certo(m.e.unidades.a.vida === 12 && m.e.unidades.a.veneno === -1, 'o veneno abaixo de zero, de um save antigo, tirou vida');
  // Anular tira o golpe, e não o próximo efeito da própria reação.
  m = duelo('cavaleiro', 'bruxa', 27, 28, (x) => { x.tipos.bruxa.reacoes.contramagia.faz = [{ tipo: 'anular' }, { tipo: 'soma', campo: 'bloqueio', n: 2 }]; }); m.fazer(espada); m.fazer(resp('contramagia')); certo(m.e.unidades.b.vida === 7 && m.e.unidades.b.bloqueio === 2, `anular tirou outro efeito, e não o golpe: vida ${m.e.unidades.b.vida}, bloqueio ${m.e.unidades.b.bloqueio}`);
  // Quem cai no meio da própria ação não termina o resto dela, e a ação que encerra a vez não anda depois.
  m = duelo('cavaleiro', 'arqueiro', 27, 28, (x) => { x.acoes.espada = { custo: 1, alcance: 1, encerra: true, faz: [{ tipo: 'golpe', chance: 100, dano: [1, 1] }, { tipo: 'dano', n: 5 }] }; x.tipos.arqueiro.reacoes = { espinho: { quando: 'antes', alcance: 1, faz: [{ tipo: 'dano', n: 50 }] } }; x.unidades.push(boneco('c', 'arqueiro', 'azul', 0)); });
  m.fazer(espada); certo(!m.vivo('a') && m.e.unidades.b.vida === 8 && igual(m.e.vez, ['c']), `quem caiu na reação ainda acertou o resto da ação: vida ${m.e.unidades.b.vida}, vez de ${m.e.vez}`);
  m = duelo('cavaleiro', 'arqueiro', 27, 28, (x) => { x.acoes.espada.encerra = true; x.unidades.push(boneco('c', 'arqueiro', 'azul', 0)); }); m.fazer(espada); certo(igual(m.e.vez, ['c']) && m.e.unidades.a.agiu === 1, 'a ação que encerra a vez deixou andar depois');
  // Os modificadores do golpe: a casa protege o alvo, e o estado do alvo aumenta o dano.
  m = duelo('arqueiro', 'cavaleiro', 27, 30, (x) => { x.tipos.cavaleiro.reacoes = undefined; x.mapa.cobertura[30] = 20; x.estados.fraco = { sofre: 150 }; }); const flecha = { tipo: 'agir', quem: 'a', acao: 'arco', alvo: 'b' }; m.e.unidades.b.fraco = 1; certo(perto(m.prever(flecha).b.chance, 0.5, 1e-9) && m.prever(flecha).b.min === 3 && m.prever(flecha).b.max === 6, `70% contra 20 de cobertura, com 2 a 4 vezes 1,5, deveria dar 50% e 3 a 6: ${JSON.stringify(m.prever(flecha).b)}`);
  // A pergunta não esconde a prévia: ela mostra o golpe sem resposta, e diz que o outro pode responder.
  m = duelo('cavaleiro', 'cavaleiro', 27, 28); let v = m.prever(espada); certo(v.b && v.a && perto(v.b.chance, 0.9, 1e-9) && v.b.min === 3 && v.b.max === 5 && igual(v.b.pergunta, ['aparar']) && igual(v.a.pergunta, ['aparar']) && v.a.max === 3 && !v.b.aproximado, `a prévia contra quem pode aparar deu ${JSON.stringify(v)}`); m.fazer(espada); certo(m.e.espera?.quem === 'b', 'a prévia deixou a pergunta desligada');
  // Resultados demais: a chance sai de sorteios, e a prévia avisa.
  m = duelo('arqueiro', 'cavaleiro', 27, 30, (x) => { x.tipos.cavaleiro = { ...x.tipos.cavaleiro, vida: 40, reacoes: undefined }; x.acoes.arco.faz = Array.from({ length: 5 }, () => ({ tipo: 'golpe', chance: 80, dano: [1, 3] })); x.acoes.fogo = { custo: 0, alcance: 9, alvo: 'todos', faz: [{ tipo: 'golpe', chance: 80, dano: [1, 3] }] }; x.tipos.arqueiro = { ...x.tipos.arqueiro, acoes: ['arco', 'fogo'], reacoes: undefined }; for (let k = 0; k < 4; k++) x.unidades.push(boneco(`d${k}`, 'arqueiro', 'rubro', 40 + k)); });
  v = m.prever(flecha).b; certo(v.chance > 0.99 && v.aproximado && v.max > 10, `cinco golpes de 80% acertam ao menos um em 99,97%, e a prévia deu ${JSON.stringify(v)}`); v = Object.values(m.prever({ tipo: 'agir', quem: 'a', acao: 'fogo', alvo: '' })); certo(v.length === 5 && v.every((x) => perto(x.chance, 0.8, 0.04)), `golpe de 80% em cinco alvos deu ${v.map((x) => x.chance.toFixed(3))}`);

  // Prévia: a chance mostrada é a frequência dos sorteios, e quem não pode agir não tem prévia.
  const tiro = { tipo: 'agir', quem: 'a', acao: 'arco', alvo: 'b' }; m = duelo('arqueiro', 'cavaleiro', 27, 30, (x) => { x.tipos.cavaleiro.vida = 3; x.tipos.cavaleiro.reacoes = undefined; }); const p = m.prever(tiro).b, conta = { acertou: 0, caiu: 0 };
  for (let s = 0; s < 10000; s++) { const n = new Mesa(m.dados, { ...structuredClone(m.e), sorte: s * 7919 }); n.fazer(tiro); if (n.e.unidades.b.vida < 3) conta.acertou++; if (!n.vivo('b')) conta.caiu++; }
  certo(perto(p.chance, 0.7, 1e-9) && perto(p.cai, 0.7 * 2 / 3, 1e-9) && p.min === 2 && p.max === 3, `a prévia do tiro de 70% deu ${JSON.stringify(p)}`); certo(perto(conta.acertou / 1e4, p.chance, 0.015) && perto(conta.caiu / 1e4, p.cai, 0.015), `a prévia promete ${p.chance} e ${p.cai}, e em 10 mil tiros saiu ${conta.acertou / 1e4} e ${conta.caiu / 1e4}`); certo(igual(m.prever({ ...tiro, alvo: 'a' }), {}), 'deu prévia de comando inválido'); certo(m.fazer(tiro).ok && !m.podeDesfazer, 'viu o resultado do tiro e pôde desfazer');

  // Desfazer do jogador: andar volta; golpe sorteado, carta comprada e fim da vez não voltam.
  m = duelo('arqueiro', 'cavaleiro', 0, 28); certo(!m.podeDesfazer && m.desfazer() === undefined, 'desfez o que não existe'); m.fazer({ tipo: 'mover', quem: 'a', para: 8 }); certo(m.podeDesfazer, 'andar sem revelar nada deveria poder voltar'); m.fazer({ ...tiro }); m.fazer({ tipo: 'passar', quem: 'a' }); certo(!m.podeDesfazer, 'passou a vez e pôde voltar');
  m = duelo('cavaleiro', 'arqueiro', 24, 28, (x) => { x.tipos.arqueiro.reacoes.vigiar.faz[0] = { tipo: 'golpe', chance: 100, dano: [1, 1] }; x.tipos.cavaleiro.reacoes = undefined; }); m.fazer({ tipo: 'mover', quem: 'a', para: 25 }); certo(m.e.unidades.a.vida === 11 && !m.podeDesfazer, 'viu a reação do outro e pôde desfazer');
  m = duelo('cavaleiro', 'cavaleiro', 27, 28, (x) => { x.acoes.espada.faz[0].chance = 100; x.acoes.espada.faz[0].dano = [4, 4]; delete x.tipos.cavaleiro.reacoes.revidar; }); m.fazer(espada); m.fazer(resp('')); certo(m.ladoDaVez() === 'azul' && !m.podeDesfazer, 'desfez a decisão do outro lado');
  m = Mesa.nova(cartas, 5); const naMao = (nome) => m.e.unidades.h1.mao.find((c) => m.e.copias[c].acao === nome), joga = (nome, alvo) => m.fazer({ tipo: 'agir', quem: 'h1', carta: naMao(nome), alvo });
  for (let s = 5; naMao('estudo') === undefined || naMao('golpe') === undefined; s++) m = Mesa.nova(cartas, s); const golpe = naMao('golpe'); m.mudar(m.e.copias[golpe], 'custo', 0);
  certo(joga('golpe', 'm1').ok && m.podeDesfazer && m.e.unidades.h1.energia === 3 && m.e.copias.filter((c) => c.acao === 'golpe' && c.custo === 1).length === 3, 'baratear uma cópia barateou todas, ou o golpe certo gastou sorte'); certo(joga('estudo', '').ok && !m.podeDesfazer && m.e.unidades.h1.mao.length === 5 && m.e.unidades.h1.exilio.length === 1, 'comprar carta pôde ser desfeito, ou a carta que se exila foi para o descarte');
  // Uma carta que muda outra: escolhe na mão, muda só aquela cópia, avisa a tela e volta ao desfazer.
  m = Mesa.nova(cartas, 4); for (let s = 5; naMao('afiar') === undefined || naMao('golpe') === undefined; s++) m = Mesa.nova(cartas, s); { const afiar = naMao('afiar'), outra = naMao('golpe'), cmd = { tipo: 'agir', quem: 'h1', carta: afiar, alvo: '', outra }, t2 = new FilaDaTela(m.e, () => 0), antes = JSON.stringify(m.e);
    certo(m.comandos().filter((c) => c.carta === afiar).length === 4 && m.fazer({ ...cmd, outra: afiar }).motivo === 'alvo' && m.fazer({ ...cmd, outra: 99 }).motivo === 'alvo' && m.fazer({ ...cmd, outra: undefined }).motivo === 'alvo', 'a carta que muda outra aceitou a si mesma, ou uma fora da mão'); const { fatos } = m.fazer(cmd); t2.receber(fatos); t2.pular();
    certo(m.e.copias.filter((c) => c.custo === 0 && c.acao === 'golpe').length === 1 && m.e.copias[outra].custo === 0 && m.podeDesfazer, 'baratear não mudou só a cópia escolhida'); certo(t2.cartas[outra].custo === 0 && t2.visto.h1.exilio[0] === afiar, 'a tela não soube do custo novo da carta'); m.desfazer(); certo(JSON.stringify(m.e) === antes, 'baratear não se desfaz'); }
  // A carta jogada só vai para o descarte depois do efeito: com o baralho vazio, "compre 1" não a devolve. E a mão cheia não reembaralha.
  m = Mesa.nova(muda(cartas, (d) => { d.tipos.ladina.baralho = ['golpe', 'golpe', 'escudo', 'estudo']; d.acoes.estudo = { custo: 0, alvo: 'eu', faz: [{ tipo: 'comprar', n: 1 }] }; }), 1); const estudo = naMao('estudo'); joga('estudo', ''); certo(naMao('estudo') === undefined && igual(m.e.unidades.h1.descarte, [estudo]) && !m.e.unidades.h1.jogo.length, 'a carta que compra comprou ela mesma');
  { m = Mesa.nova(JOGOS.cheia, 1); const u = m.e.unidades.h1, est = m.e.copias.findIndex((c) => c.acao === 'estudo'), outras = [...m.e.copias.keys()].filter((c) => c !== est), { sorte } = m.e; Object.assign(u, { mao: [...outras.slice(0, 8), est], compra: outras.slice(8, 10), descarte: outras.slice(10) }); joga('estudo', ''); certo(u.mao.length === 10 && !u.compra.length && u.descarte.length === 3 && m.e.sorte === sorte, 'com a mão cheia, comprar reembaralhou o descarte'); }
  // A intenção: quem anunciou faz o que anunciou, com o número que a tela mostrou. Se o alvo cai, a mesma jogada vai para outro.
  const { intencao } = EXEMPLOS; let feitas = 0, trocou = 0;
  { const so = (f) => muda(intencao, (d) => { Object.assign(d.tipos.lobo, { plano: ['mordida'] }); d.acoes.mordida.faz = [3, 3].map((n) => ({ tipo: 'golpe', chance: 100, dano: [n, n] })); d.unidades = d.unidades.filter((u) => ['h1', 'h2', 'm1'].includes(u.id)); f?.(d); });
    m = Mesa.nova(so(), 1); const u = m.e.unidades, { contra } = u.m1, outro = contra === 'h1' ? 'h2' : 'h1', ve = () => { const a = m.anuncio('m1'); return [a.alvo, a.bruto[a.alvo]?.max, a.previsto[a.alvo]?.max ?? 0]; };
    certo(igual(ve(), [contra, 6, 6]), `duas mordidas de 3 deveriam mostrar 6: ${ve()}`); u.m1.fraco = 1; u[contra].bloqueio = 3; certo(igual(ve(), [contra, 4, 1]), `com fraco e 3 de bloqueio, o ícone deveria dizer 4, e a perda, 1: ${ve()}`);
    u.m1.fraco = 0; u[contra].bloqueio = 0; u[contra].vida = 2; certo(igual(ve(), [contra, 6, 2]), `o golpe que mata deveria mostrar o número inteiro: ${ve()}`);
    m.limpar(); m.empilhar({ tipo: 'dano', em: contra, n: 99 }); m.resolver(); certo(igual(ve(), [outro, 6, 6]) && u.m1.intencao === 'mordida', `o alvo caiu, e a jogada não foi para o outro: ${ve()}`);
    const volta = new Mesa(m.dados, JSON.parse(JSON.stringify(m.e))); certo(igual(volta.anuncio('m1'), m.anuncio('m1')), 'a intenção não sobreviveu ao save');
    m.mudar(u.m1, 'intencao', ''); m.fazer({ tipo: 'passar', quem: outro }); certo(m.e.vez[0] === 'm1' && m.anunciado().tipo === 'passar' && m.anuncio('m1') === null, 'atordoado, deveria perder a vez'); m.fazer(m.anunciado()); certo(u.m1.intencao === 'mordida', 'depois de perder a vez, não planejou de novo'); }
  for (let s = 1; s <= 25; s++) {
    const sorteia = acaso(s); m = Mesa.nova(intencao, s); certo(['m1', 'm2', 'm3'].every((id) => m.anuncio(id)?.acao) && !m.anuncio('h1'), 'a luta começou sem a intenção à vista');
    for (let i = 0; i < 150 && !m.e.fim; i++) {
      const cmd = m.anunciado(), us = m.e.unidades;
      if (!cmd) { const visto = ['m1', 'm2', 'm3'].map((id) => us[id].intencao + us[id].contra); m.fazer(qualquer(m, sorteia)); ['m1', 'm2', 'm3'].forEach((id, k) => { if (!m.e.fim && us[id].vida && visto[k]) { const agora = us[id].intencao + us[id].contra; if (m.e.vez[0]?.[0] === 'h') certo(agora === visto[k] || agora.startsWith(us[id].intencao), 'o inimigo trocou de jogada no meio da vez do herói'); trocou += agora !== visto[k]; } }); continue; }
      certo(igual(pensar(m), cmd), 'a máquina não fez o que o inimigo anunciou');
      const { quem, acao, alvo } = cmd, foto = JSON.stringify(m.e), dito = m.anuncio(quem), antes = structuredClone(us); certo(JSON.stringify(m.e) === foto, 'anuncio() mexeu na partida');
      if (cmd.tipo === 'agir') { feitas++; certo(dito.acao === acao && dito.alvo === alvo && us[quem].contra === alvo, `anunciou ${dito.acao} em ${dito.alvo}, e fez ${acao} em ${alvo}`); }
      m.fazer(cmd); const falta = (u) => m.tipo(u).vida - u.vida;
      if (!m.e.fim && us.m3.vida && us.m3.intencao === 'benzer' && cmd.tipo === 'passar' && quem === 'm3') certo(['m1', 'm2', 'm3'].every((id) => !us[id].vida || falta(us[id]) <= falta(us[us.m3.contra])), `vai curar ${us.m3.contra}, que não é o aliado mais ferido`);
      if (dito) for (const id of ['h1', 'h2']) { const perdeu = antes[id].vida - m.e.unidades[id].vida, x = dito.previsto[id], b = dito.bruto[id]; certo(perdeu ? x && perdeu >= x.min && perdeu <= x.max && b.max >= perdeu : !x || x.chance < 1, `a intenção prometeu ${JSON.stringify(x)} em ${id}, e ele perdeu ${perdeu}`); }
    }
  }
  certo(feitas > 150 && trocou > 3, `quase nenhuma intenção para conferir: ${feitas} jogadas e ${trocou} trocas de alvo`);
  { const comEscudo = (d) => { d.tipos.ladina.reacoes = { aparar: { quando: 'antes', pergunta: true, alvo: 'eu', faz: [{ tipo: 'soma', campo: 'bloqueio', n: 9 }] } }; d.unidades = d.unidades.filter((x) => ['h1', 'm1', 'm2'].includes(x.id)); d.tipos.ogro.plano = ['varrer']; };
    m = Mesa.nova(muda(intencao, comEscudo), 1); m.fazer({ tipo: 'passar', quem: 'h1' }); m.fazer({ tipo: 'agir', quem: 'm1', acao: 'mordida', alvo: 'h1' });
    const foto = JSON.stringify(m.e); certo(m.e.espera?.quem === 'h1' && m.anuncio('m2')?.bruto?.h1?.max === 4 && JSON.stringify(m.e) === foto, 'com uma pergunta aberta, a intenção do outro inimigo sumiu da tela'); }
  { m = Mesa.nova(muda(intencao, (d) => { d.unidades = ['h1', 'm1', 'm2'].map((id) => boneco(id, id === 'h1' ? 'ladina' : 'lobo', id === 'h1' ? 'heroi' : 'monstro')); d.tipos.lobo.plano = ['mordida']; d.acoes.mordida.faz[0].dano = [6, 6]; }), 1); const h = m.e.unidades.h1; h.bloqueio = 6;
    const [a, b] = ['m1', 'm2'].map((id) => m.anuncio(id)), antes = h.vida; m.fazer({ tipo: 'passar', quem: 'h1' }); while (m.anunciado()) m.fazer(m.anunciado());
    certo(!a.previsto.h1 && !b.previsto.h1 && antes - h.vida === a.bruto.h1.max + b.bruto.h1.max - 6, 'com dois inimigos, a vida que sai é a soma dos bruto menos o bloqueio, uma vez só'); }
  for (const [f, diz] of [[(d) => { d.tipos.lobo.plano = ['pancada']; }, "a jogada 'pancada' do plano"], [(d) => { d.acoes.mordida.custo = 2; }, 'custa mais que a energia'], [(d) => { d.tipos.lobo.plano = []; }, 'plano precisa de pelo menos uma jogada']]) certo(conferirDados(muda(intencao, f)).join().includes(diz), `os dados errados passaram: ${diz}`);
  certo(conferirDados(muda(tatico, (d) => { d.tipos.arqueiro.plano = ['arco']; })).join().includes('jogo sem mapa'), 'plano com mapa passou sem aviso');

  // Embaralhar: cada carta cai em cada lugar com a mesma frequência.
  const lugar = Array.from({ length: 5 }, () => Array(5).fill(0)); for (let k = 0; k < 20000; k++) m.embaralhar([0, 1, 2, 3, 4]).forEach((c, i) => lugar[c][i]++); certo(lugar.flat().every((n) => perto(n / 20000, 0.2, 0.015)), `embaralhar vicia: ${lugar.map((l) => l.map((n) => (n / 200).toFixed(0)))}`);

  // Iniciativa: na linha do tempo, vel 12 age 1,5 vez o que age vel 8, e a barra de ordem acerta o que vem.
  m = duelo('bruxa', 'cavaleiro', 0, 63, (x) => { x.iniciativa = 'linha'; x.acoes.praga.alvo = x.acoes.defender.alvo = 'eu'; x.acoes.praga.faz = x.acoes.defender.faz; x.acoes.defender.tempo = 100; }); const vezes = { a: 0, b: 0 }, ordem = m.ordem(100); let acertou = true;
  for (let i = 0; i < 100; i++) { const quem = m.e.vez[0]; vezes[quem]++; acertou &&= ordem[i] === quem; m.fazer({ tipo: 'agir', quem, acao: quem === 'a' ? 'praga' : 'defender', alvo: '' }); m.fazer({ tipo: 'passar', quem }); } certo(perto(vezes.a / vezes.b, 1.5, 0.05), `vel 12 agiu ${vezes.a} vezes e vel 8 agiu ${vezes.b}`); certo(acertou, 'a barra de ordem mostrou uma vez que não aconteceu');
  m = Mesa.nova(tatico, 1); certo(igual(m.ordem(8), ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'a1', 'a2']), `ordem por lado: ${m.ordem(8)}`); m.fazer({ tipo: 'passar', quem: 'a2' }); certo(igual(m.e.vez, ['a1', 'a3']) && igual(m.ordem(3), ['a1', 'a3', 'b1']), 'no turno por lado, a ordem dentro do lado é de quem joga'); m = Mesa.nova(muda(tatico, (d) => { d.iniciativa = 'velocidade'; }), 1); certo(igual(m.ordem(8), ['a3', 'b3', 'a2', 'b2', 'a1', 'b1', 'a3', 'b3']) && m.e.rodada === 1, `ordem por velocidade: ${m.ordem(8)}`);

  // A tela: nada muda antes da hora, acelerar encurta, e o fato leva o número novo.
  m = duelo('arqueiro', 'cavaleiro', 0, 28); const tocados = [], tela = new FilaDaTela(m.e, (f) => { tocados.push(f.tipo); return f.tipo === 'andou' ? 0.3 : 0; }); tela.receber(m.fazer({ tipo: 'mover', quem: 'a', para: 2 }).fatos);
  certo(m.e.unidades.a.em === 2 && tela.visto.a.em === 0 && tela.ocupada, 'a tela pulou para o fim da jogada'); tela.quadro(0.1); certo(tocados.length === 1, 'tocou dois passos ao mesmo tempo'); tela.quadro(0.1); certo(tocados.length === 1 && tela.ocupada, 'o segundo passo começou antes de o primeiro acabar'); tela.velocidade = 4; tela.quadro(0.1); certo(tocados.length === 2, 'acelerar não encurtou'); tela.quadro(1); certo(!tela.ocupada && tela.visto.a.em === 2, 'a fila não esvaziou');

  { const p = new Partida(cartas, 1, () => 0), mao = p.fila.visto.h1.mao.length; p.quadro(0.01); certo(mao === 0 && igual(p.fila.visto, p.mesa.e.unidades) && p.fila.visto.h1.mao.length === 5, `a primeira mão apareceu antes de ser comprada: ${mao} cartas`); }
  // Quem liga as duas: recusa no meio da animação, desfaz na tela e joga até o fim.
  { const p = new Partida(tatico, 2, (f) => (f.tipo === 'andou' ? 0.1 : 0)); p.quadro(0); certo(p.pedir({ tipo: 'mover', quem: 'a2', para: 62 }) === 'longe' && p.pedir({ tipo: 'mover', quem: 'a2', para: 8 }) === '' && p.pedir({ tipo: 'passar', quem: 'a2' }) === 'espere' && !p.desfazer(), 'aceitou comando no meio da animação'); p.quadro(0.1); p.quadro(0.1); p.quadro(0.1); certo(p.fila.visto.a2.em === 8 && p.desfazer() && p.fila.visto.a2.em === 1 && !p.gravacao.registro.comandos.length, 'desfazer não voltou o boneco na tela');
    p.maquina = ['azul', 'rubro']; for (let i = 0; i < 2000 && !p.mesa.e.fim; i++) p.quadro(1); certo(p.mesa.e.fim && !p.esperando && repetir(tatico, p.gravacao.registro).errado === -1, 'a máquina contra ela mesma não terminou a partida'); }

  // A máquina: ganha de quem joga ao acaso, não vê carta escondida e decide igual toda vez.
  const placar = {}; for (const dados of [tatico, hex]) for (const lado of dados.lados) for (let s = 1; s <= 10; s++) { const sorteia = acaso(s), x = jogarSozinha(dados, s, (l) => (l === lado ? pensar : (y) => qualquer(y, sorteia))); placar[x.fim === lado ? 'maquina' : 'acaso'] = (placar[x.fim === lado ? 'maquina' : 'acaso'] ?? 0) + 1; } certo(placar.maquina >= 38, `a máquina venceu só ${placar.maquina} de 40 contra quem joga ao acaso`);
  for (let s = 1; s <= 12; s++) { m = Mesa.nova(cartas, s); const foto = JSON.stringify(m.e), dela = JSON.stringify(semSegredo(m, 'heroi').e); certo(m.validar(pensar(m)) === '' && foto === JSON.stringify(m.e), 'pensar mudou a partida'); const u = m.e.unidades.h1; u.compra = [...u.compra].reverse(); m.e.sorte = s * 999; certo(JSON.stringify(semSegredo(m, 'heroi').e) === dela, 'a máquina conhece a ordem do baralho, ou a sorte que vem'); }
  { const d = muda(cartas, (x) => { x.tipos.ladina.vel = 1; x.tipos.ladina.reacoes = { esquiva: { quando: 'antes', pergunta: true, alvo: 'eu', faz: [{ tipo: 'anular' }] } }; }); m = Mesa.nova(d, 4); m.e.unidades.h1.mao = m.e.unidades.h1.compra.slice(0, 5); m.e.unidades.h1.compra = m.e.unidades.h1.compra.slice(5); const n = semSegredo(m, 'monstro').e.unidades.h1; certo(n.mao.length === 5 && n.compra.length === 8 && !igual(n.mao, m.e.unidades.h1.mao), 'a máquina pensou com a mão do adversário aberta'); certo(m.validar(pensar(m)) === '', 'a máquina escolheu comando inválido'); }

  // Dados com erro de digitação, e os números de ouro que as outras engines repetem.
  certo(Object.values(EXEMPLOS).every((d) => !conferirDados(d).length), 'os exemplos não passam na conferência');
  for (const [d, f, quer] of [[tatico, (x) => { x.acoes.arco.faz[0].tipo = 'tiro'; }, "efeito 'tiro' não existe"], [tatico, (x) => { x.acoes.arco.faz[0].tipo = 'fimDaVez'; }, "efeito 'fimDaVez' não existe"], [tatico, (x) => { x.acoes.arco.faz[0] = null; }, "efeito 'undefined' não existe"], [tatico, (x) => { x.acoes.arco.faz[0].dano = [4, 2]; }, 'precisa ser [min, max]'], [tatico, (x) => { x.acoes.arco.faz[0].chance = 0.7; }, 'chance 0.7'], [tatico, (x) => { delete x.acoes.arco.alcance; }, 'falta o alcance'], [tatico, (x) => { x.tipos.bruxa.acoes.push('gelo'); }, "ação 'gelo' não existe"], [tatico, (x) => { x.unidades[0].em = 17; }, 'casa 17'], [tatico, (x) => { x.unidades[1].id = 'a1'; }, 'repetido'], [tatico, (x) => { x.mapa.custo.pop(); }, 'linhas completas'], [tatico, (x) => { delete x.mapa.custo; }, 'linhas completas'], [tatico, (x) => { x.mapa.cobertura[0] = 0.2; }, 'cobertura precisa'], [tatico, (x) => { x.mapa.forma = 'hexagonal'; }, "forma 'hexagonal' não existe"],
    [cartas, (x) => { x.acoes.frasco.faz[0].campo = 'venenoo'; }, "soma em 'venenoo'"], [tatico, (x) => { x.tipos.arqueiro.reacoes.vigiar.quando = 'sempre'; }, "quando 'sempre'"], [cartas, (x) => { x.iniciativa = 'rodada'; }, "'rodada' não existe"], [cartas, (x) => { delete x.estados; }, 'falta no arquivo: estados'], [cartas, (x) => { delete x.tipos.lobo.energia; }, 'energia não pode faltar'], [cartas, (x) => { delete x.tipos.lobo.acoes; }, "falta 'acoes'"], [cartas, (x) => { x.acoes.golpe.faz[0] = { tipo: 'empurrar', n: 1 }; }, 'empurrar precisa de mapa'], [tatico, (x) => { x.acoes.espada.faz[0] = { tipo: 'anular' }; }, "anular só vale em reação 'antes'"], [tatico, (x) => { x.tipos.arqueiro.reacoes.vigiar.faz[0] = { tipo: 'anular' }; }, "anular só vale em reação 'antes'"], [tatico, (x) => { x.acoes.espada.faz[0] = { tipo: 'parar' }; }, "parar só vale em reação 'passo'"],
    [tatico, (x) => { x.acoes.praga.faz[0].mais[0] = x.acoes.arco.faz[0]; }, "'mais' não aceita"], [cartas, (x) => { x.acoes.rajada.faz[1].em = 'ele'; }, "em 'ele'"], [cartas, (x) => { x.acoes.golpe.faz[0].em = 'eu'; }, "em 'eu' no efeito golpe"], [cartas, (x) => { delete x.acoes.afiar.alvo; }, "baratear precisa de alvo 'carta'"], [tatico, (x) => { x.tipos.bruxa.reacoes.contramagia.alvo = 'carta'; }, "alvo 'carta' não existe em reação"]]) certo(conferirDados(muda(d, f)).some((e) => e.includes(quer)), `a conferência dos dados não acusou: ${quer}`);
  { const d = muda(tatico, (x) => { x.acoes.defender.faz = [{ tipo: 'soma', campo: 'reacao', n: 1 }]; delete x.tipos.cavaleiro.reacoes; x.tipos.arqueiro.reage = 2; }); m = Mesa.nova(d, 1); m.fazer({ tipo: 'agir', quem: 'a1', acao: 'defender', alvo: '' }); let ok = m.e.unidades.a2.reacao === 2; try { for (let i = 0; i < 200 && !m.e.fim; i++) m.fazer(qualquer(m, r)); } catch { ok = false; } certo(ok, 'somar reação a quem não tem nenhuma quebrou a partida, ou reage não valeu'); }
  const eu2 = globalThis.process?.argv[1], linha = (...a) => process.getBuiltinModule('node:child_process').spawnSync(process.execPath, [eu2, ...a], { encoding: 'utf8' });
  for (const [quer, ...a] of [['nao.json não existe', 'nao.json'], ['não é um JSON válido', eu2], ['--partidas precisa', 'nao.json', '--partidas', 'dez']]) { const x = linha(...a); certo(x.status === 1 && x.stdout.includes(quer) && !x.stderr, `a linha de comando não explicou o erro: ${quer}`); }
  for (const [nome, d] of Object.entries(JOGOS)) certo(passeio(d, 7) === OURO[nome], `${nome}: 300 comandos sorteados deram "${passeio(d, 7)}", e o número de ouro é "${OURO[nome]}"`);
  m = Mesa.nova(hex, 3); for (let i = 0; i < 60 && !m.e.fim; i++) m.fazer(pensar(m)); certo(`${resumo(m.e)}` === OURO.maquina, `a partida da máquina deu ${resumo(m.e)}, e o número de ouro é ${OURO.maquina}`);
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('turnos.mjs')) {
  const op = (nome) => argv[argv.indexOf(nome) + 1], arquivo = argv.slice(2).find((x, i, l) => !x.startsWith('--') && !['--partidas', '--exemplo'].includes(l[i - 1]));
  if (argv.includes('--teste')) testar();
  else if (argv.includes('--exemplo')) console.log(JSON.stringify(EXEMPLOS[op('--exemplo')] ?? EXEMPLOS.tatico, null, 1));
  else if (arquivo) {
    let dados, erros = []; const n = argv.includes('--partidas') ? Number(op('--partidas')) : 100;
    try { dados = JSON.parse(process.getBuiltinModule('node:fs').readFileSync(arquivo, 'utf8')); } catch (e) { erros = [e.code === 'ENOENT' ? `o arquivo ${arquivo} não existe` : `${arquivo} não é um JSON válido: ${e.message}`]; }
    if (dados !== undefined) erros = conferirDados(dados);
    if (!(Number.isInteger(n) && n > 0)) erros.push('--partidas precisa de um número inteiro a partir de 1');
    if (erros.length) { console.log(erros.map((e) => `ERRO  ${e}`).join('\n')); process.exitCode = 1; } else {
      const fins = {}, usos = Object.fromEntries(Object.keys(dados.acoes).map((a) => [a, 0])), rodadas = [];
      for (let s = 1; s <= n; s++) { const r = jogarSozinha(dados, s); fins[r.fim] = (fins[r.fim] ?? 0) + 1; rodadas.push(r.rodada); for (const k in r.usos) usos[k] += r.usos[k]; }
      const total = Object.values(usos).reduce((a, b) => a + b, 0) || 1, por = (x, de) => `${Math.round((100 * x) / de)}%`;
      console.log(`${n} partidas, máquina contra máquina\nvence:    ${Object.entries(fins).map(([k, x]) => `${k} ${por(x, n)}`).join(', ')}\nrodadas:  metade das partidas acaba até a ${rodadas.sort((a, b) => a - b)[n >> 1]}ª\nuso:      ${Object.entries(usos).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${por(x, total)}`).join(', ')}`);
    }
  } else console.log('node turnos.mjs --teste | --exemplo tatico|hex|cartas | dados.json [--partidas 100]');
}
