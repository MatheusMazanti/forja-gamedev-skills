# Dialogue and quests na web

**Prova:** executado em Node, em `scripts/conversa.mjs --teste` e `scripts/missoes.mjs --teste`: a cena da `narrative-design` e a da oficina por todos os caminhos, catorze cenas quebradas de propósito e as duas missões do aceite ao prêmio.

Dois módulos sem dependência, para navegador e Node: [scripts/conversa.mjs](../scripts/conversa.mjs) e [scripts/missoes.mjs](../scripts/missoes.mjs), que importa o primeiro. Copie os dois.

## Condições e memória

```js scripts/conversa.mjs#condicao
const TERMO = /^(!?)([\p{L}_][\p{L}\p{N}_.:-]*)(?:\s*(>=|<=|=|>|<)\s*(-?\d+))?$/u;
/** "mentiu", "!mentiu", "amizade>=3", e juntas: "peca.pronta e !brigou". Devolve null se alguém escreveu errado. */
export function termos(se) {
  const lista = (se ?? '').split(/\s+e\s+/).filter(Boolean).map((t) => TERMO.exec(t.trim()));
  return lista.includes(null) ? null : lista.map(([, nao, nome, sinal = '>=', n = 1]) => ({ nao: !!nao, nome, sinal, n: Number(n) }));
}
const CONTAS = { '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '=': (a, b) => a === b, '>': (a, b) => a > b, '<': (a, b) => a < b };
/** Condição que não dá para entender vale falso: a opção some, e a conferência acusa. */
export const vale = (se, ler) => termos(se)?.every((t) => CONTAS[t.sinal](ler(t.nome), t.n) !== t.nao) ?? false;

/** O que o mundo lembra, tudo em número: marca (0 ou 1), conta (amizade) e quantas vezes algo aconteceu ("matou:lobo"). Vai inteiro para o save. */
export class Memoria {
  /** fontes: (nome) => número, ou undefined. Para o que mora em outro lugar, como moedas e itens: copiar para cá ficaria velho. */
  constructor(valores = {}, fontes = []) { this.valores = { ...valores }; this.fontes = [...fontes]; }
  deFonte(nome) { for (const fonte of this.fontes) { const x = fonte(nome); if (x !== undefined) return Number(x); } }
  ler(nome) { return this.deFonte(nome) ?? this.valores[nome] ?? 0; }
  somar(nome, n = 1) { this.valores[nome] = (this.valores[nome] ?? 0) + n; }
}
```

## A conversa

```js scripts/conversa.mjs#conversa
export class Conversa {
  /** fazer(evento): o jogo executa "aceitar:peca" ou "abrir:loja" na hora, antes de a próxima fala ser escolhida.
   *  traduzir(chave, original): o texto no idioma da pessoa. avisar(mensagem): registra defeito da cena, sem parar o jogo. */
  constructor(cena, memoria, { fazer = () => {}, traduzir = (_, original) => original, avisar = console.warn, no } = {}) {
    Object.assign(this, { cena, memoria, fazer, traduzir, avisar, no: null });
    if (no && cena.nos[no]) this.no = no; // retomar de um save não repete os efeitos da fala
    else this.ir(cena.inicio);
  }
  /** O que a tela mostra, ou null quando acabou. Sem opções, a tela espera o avancar(). */
  get fala() {
    const no = this.cena.nos[this.no];
    if (!no) return null;
    return { quem: no.quem && this.traduzir(`quem.${no.quem}`, no.quem), texto: this.texto(this.no, no.texto), opcoes: this.abertas(no).map((o) => ({ id: o.id, texto: this.texto(o.id, o.texto) })) };
  }
  avancar() {
    const no = this.cena.nos[this.no];
    if (!no || this.abertas(no).length) return false; // toque duplo não pula uma escolha
    if (no.opcoes?.length) this.avisar(`${this.no}: todas as opções sumiram, e a conversa ${no.vai ? `foi para '${no.vai}'` : 'terminou'}`);
    this.ir(no.vai ?? 'fim');
    return true;
  }
  escolher(id) {
    const o = this.no && this.abertas(this.cena.nos[this.no]).find((x) => x.id === id); // confere de novo: o ouro pode ter acabado com a escolha na tela
    if (!o) return false;
    this.efeitos(o);
    this.ir(o.vai);
    return true;
  }
  salvar() { return { cena: this.cena.id, no: this.no }; }

  abertas(no) { return (no.opcoes ?? []).map((o, i) => ({ ...o, id: o.id ?? `${i}` })).filter((o) => vale(o.se, (nome) => this.memoria.ler(nome))); }
  efeitos({ marca, soma = {}, evento }) {
    for (const nome of [marca, ...Object.keys(soma)]) if (nome && this.memoria.deFonte(nome) !== undefined) this.avisar(`'${nome}' vem da mochila ou das missões: marcar ou somar aqui não muda nada. Use um evento, como "cobrar:5"`);
    if (marca) this.memoria.valores[marca] = 1;
    for (const [nome, n] of Object.entries(soma)) this.memoria.somar(nome, n);
    if (evento) this.fazer(evento);
  }
  ir(destino) {
    for (let saltos = 0; destino !== 'fim'; saltos++) {
      const no = this.cena.nos[destino];
      if (!no) { this.avisar(`a fala '${destino}' não existe`); break; }
      this.efeitos(no);
      if (!no.desvio) { this.no = destino; return; }
      const o = this.abertas(no)[0]; // desvio não aparece na tela: segue a primeira opção que vale
      if (!o || saltos > 100) { this.avisar(o ? `${destino}: desvios em círculo` : `${destino}: nenhum desvio serve`); break; } // sem o limite, o jogo congela aqui
      this.efeitos(o);
      destino = o.vai;
    }
    this.no = null;
    this.memoria.somar(`falou:${this.cena.id}`); // defeito ou não, toda conversa termina e devolve o controle
  }
  /** Traduz e só depois troca {engrenagem} pelo número: cada idioma põe o número onde precisa. */
  texto(chave, original = '') {
    return this.traduzir(`${this.cena.id}.${chave}`, original).replace(/\{([^{}]+)\}/g, (_, nome) => this.memoria.ler(nome));
  }
}
```

A tela desenha `conversa.fala`, chama `escolher(id)` ou `avancar()` e desenha de novo. `fala` igual a `null` fecha a caixa.

## As missões

```js scripts/missoes.mjs#missoes
/** O save guarda só o que não dá para calcular: ativa, entregue ou falhou, a etapa e a base. Se está pronta, por exemplo, é conta feita na hora. */
export class Missoes {
  /** defs: a lista do missoes.json. salvo: o que salvar() devolveu. */
  constructor(defs, memoria, salvo = {}) {
    Object.assign(this, { defs: new Map(defs.map((d) => [d.id, d])), memoria, feitas: structuredClone(salvo), novas: [] }); // novas: [{ id, que }], que a tela esvazia uma vez por quadro
    memoria.fontes.push((nome) => this.ler(nome)); // "peca.pronta" passa a valer em qualquer condição, inclusive nas conversas
  }
  /** peca.ativa, peca.pronta... e peca.achar, o nome da etapa atual. Devolve undefined para o que não é missão. */
  ler(nome) {
    const [id, campo] = nome.split('.');
    if (campo === undefined || !this.defs.has(id)) return undefined;
    const f = this.feitas[id];
    if (campo === 'vezes') return f?.vezes ?? 0;
    if (['bloqueada', 'disponivel'].includes(campo)) return this.estado(id) === campo; // só aqui o "se" da outra missão é lido: duas que se excluem não ficam perguntando uma para a outra sem fim
    return !!f && (f.estado === 'ativa' ? [this.estado(id), this.etapa(id).id].includes(campo) : campo === f.estado);
  }
  /** bloqueada, disponivel, ativa, pronta, entregue ou falhou. */
  estado(id) {
    const def = this.defs.get(id), f = this.feitas[id];
    if (f?.estado === 'ativa') return this.etapa(id) === def.etapas.at(-1) && this.completa(id) ? 'pronta' : 'ativa';
    if (f && !def.repete) return f.estado;
    return vale(def.se, (nome) => this.memoria.ler(nome)) ? 'disponivel' : 'bloqueada';
  }
  etapa(id) { const { etapas } = this.defs.get(id); return etapas.find((e) => e.id === this.feitas[id].etapa) ?? etapas[0]; } // por id: a versão nova pode ter posto uma etapa no meio
  /** O contador do mundo nunca zera. Cada objetivo desconta o que já estava lá no aceite, a não ser que diga "antes": true. */
  progresso(id) {
    return this.etapa(id).objetivos.map((o) => ({ id: o.id, n: o.n, feito: Math.max(0, Math.min(o.n, this.memoria.ler(o.conta) - (this.feitas[id].base[o.id] ?? 0))) }));
  }
  completa(id) { return this.progresso(id).every((o) => o.feito >= o.n); }

  aceitar(id) {
    if (!this.defs.has(id) || this.estado(id) !== 'disponivel') return false;
    const def = this.defs.get(id);
    this.feitas[id] = { ordem: Object.keys(this.feitas).length, ...this.feitas[id], estado: 'ativa', avisada: false, falhas: this.memoria.ler(def.falha ?? '') };
    this.comecar(id, def.etapas[0]);
    this.novas.push({ id, que: 'aceita' });
    this.atualizar(); // o que já foi feito pode completar etapas na hora
    return true;
  }
  comecar(id, etapa) {
    const base = Object.fromEntries(etapa.objetivos.filter((o) => !o.antes).map((o) => [o.id, this.memoria.ler(o.conta)]));
    Object.assign(this.feitas[id], { etapa: etapa.id, base });
  }
  /** Tudo o que acontece no jogo passa por aqui: registrar('matou:lobo'). */
  registrar(evento, n = 1) { this.memoria.somar(evento, n); this.atualizar(); }
  /** Chame uma vez por quadro: item que entrou ou saiu da mochila e conversa que acabou não avisam ninguém. */
  atualizar() {
    for (const [id, f] of Object.entries(this.feitas)) {
      const def = this.defs.get(id);
      if (!def || f.estado !== 'ativa') continue; // missão que saiu do jogo continua no save, parada
      if (def.falha && this.memoria.ler(def.falha) > f.falhas) { f.estado = 'falhou'; this.novas.push({ id, que: 'falhou' }); continue; }
      for (let k = 0; k < def.etapas.length && this.completa(id) && this.etapa(id) !== def.etapas.at(-1); k++) { // com teto: duas etapas de mesmo id não congelam o jogo
        this.comecar(id, def.etapas[def.etapas.indexOf(this.etapa(id)) + 1]);
        this.novas.push({ id, que: 'etapa' });
      }
      const pronta = this.estado(id) === 'pronta';
      if (pronta && !f.avisada) this.novas.push({ id, que: 'pronta' });
      f.avisada = pronta; // vendeu a engrenagem: deixa de estar pronta, e avisa de novo quando voltar a estar
    }
  }
  /** pagar(premio) dá tudo e devolve true, ou não dá nada e devolve false (mochila cheia): aí a missão continua pronta. */
  entregar(id, pagar) {
    if (!this.defs.has(id) || this.estado(id) !== 'pronta') return false;
    const f = this.feitas[id];
    let pago = false;
    f.estado = 'entregue'; // antes de pagar: se o prêmio disparar outro entregar(), ele encontra a porta fechada
    try { pago = pagar(this.defs.get(id).premio ?? {}) === true; } finally { if (pago) f.vezes = (f.vezes ?? 0) + 1; else f.estado = 'ativa'; }
    if (pago) this.novas.push({ id, que: 'entregue' });
    return pago;
  }
  /** Para a tela do diário, na ordem em que foram aceitas. Os textos saem por chave: missao.peca.achar.engrenagens. */
  diario(traduzir = (_, original) => original) {
    return Object.keys(this.feitas).filter((id) => this.defs.has(id)).sort((a, b) => this.feitas[a].ordem - this.feitas[b].ordem).map((id) => {
      const def = this.defs.get(id), estado = this.feitas[id].estado === 'ativa' ? this.estado(id) : this.feitas[id].estado, etapa = this.etapa(id), aberta = ['ativa', 'pronta'].includes(estado);
      return { id, estado, titulo: traduzir(`missao.${id}`, def.titulo), etapa: aberta ? traduzir(`missao.${id}.${etapa.id}`, etapa.texto) : null,
        objetivos: aberta ? this.progresso(id).map((p, k) => ({ ...p, texto: traduzir(`missao.${id}.${etapa.id}.${p.id}`, etapa.objetivos[k].texto) })) : [] };
    });
  }
  salvar() { return structuredClone(this.feitas); }
}
```

## Ligar tudo

```js scripts/missoes.mjs#ligar
/** O fazer(evento) da Conversa: aceitar:peca, entregar:peca e cobrar:5. pagar usa a transação do inventário; outro(evento) abre loja, toca animação, e devolve false se não conhece. */
export const ligar = (missoes, { pagar, outro = () => false, avisar = console.warn }) => (evento) => {
  const [acao, id] = evento.split(':');
  const certo = acao === 'aceitar' ? missoes.aceitar(id)
    : acao === 'entregar' ? missoes.entregar(id, pagar) || missoes.ler(`${id}.pronta`) // pronta e recusada é mochila cheia, e a próxima fala trata disso
    : acao === 'cobrar' ? Number(id) > 0 && pagar({ moedas: -Number(id) }) === true
    : outro(evento) !== false;
  if (!certo) avisar(`evento '${evento}' da conversa, recusado: missão que não está disponível ou pronta, moedas que faltam, ou nome que ninguém conhece`);
};
```

Na abertura do jogo, nesta ordem:

1. `memoria = new Memoria(save.valores, [(nome) => nome === 'ouro' ? mochila.moedas : Object.hasOwn(catalogo, nome) ? mochila.quantos(nome) : undefined])`. A função devolve `undefined` para o nome que não é dela.
2. `missoes = new Missoes(defs, memoria, save.missoes)`.
3. `conversa = new Conversa(cena, memoria, { fazer: ligar(missoes, { pagar, outro }), traduzir })`, a cada conversa. Para voltar ao meio dela, passe `no: save.conversa.no`. Save sem conversa fecha a caixa que estiver aberta.
4. Uma vez por quadro, `missoes.atualizar()`, e esvazie `missoes.novas.splice(0)` para mostrar "Missão atualizada".

`pagar(premio)` tira `premio.leva`, põe `premio.da`, soma `premio.moedas` e devolve se deu certo, tudo em uma transação. `cobrar:5` chama a mesma função com `{ moedas: -5 }`, e ela recusa se faltar. Com a `inventory-items`, é `premiar(mochila, mundo)`.

## Textos para traduzir

```js scripts/conversa.mjs#textos
/** Dá id às opções que não têm. O contador fica no arquivo e nunca volta: id reaproveitado levaria a tradução antiga para a opção nova. */
export function numerar(cena) {
  const opcoes = Object.values(cena.nos).filter((no) => !no.desvio).flatMap((no) => no.opcoes ?? []), usados = [...Object.keys(cena.nos), ...opcoes.map((o) => o.id)];
  cena.ultimaOpcao = Math.max(cena.ultimaOpcao ?? 0, ...usados.map((id) => Number(/^o(\d+)$/.exec(id)?.[1] ?? 0))); // alguém pode ter escrito o1 e o2 à mão
  for (const o of opcoes) o.id ??= `o${++cena.ultimaOpcao}`;
  return cena;
}
/** Uma linha [chave, texto, quem] por texto da cena, e uma por nome de quem fala. */
export function textos(cena) {
  if (!cena.id) throw torto('a cena não tem id, e a chave de cada texto começa por ele; rode --numerar antes');
  const linhas = [];
  for (const [nome, no] of Object.entries(cena.nos)) {
    if (no.desvio) continue;
    linhas.push([`${cena.id}.${nome}`, no.texto, no.quem]);
    for (const o of no.opcoes ?? []) {
      if (!o.id) throw torto(`${cena.id}, ${nome}: opção sem id; rode --numerar antes de mandar traduzir`);
      linhas.push([`${cena.id}.${o.id}`, o.texto, 'jogador']);
    }
  }
  return [...linhas, ...[...new Set(Object.values(cena.nos).filter((no) => !no.desvio && no.quem).map((no) => no.quem))].map((quem) => [`quem.${quem}`, quem, 'nome'])];
}
/** O CSV que o Godot importa: coluna que começa com _ é só comentário para quem traduz. */
export const csv = (linhas, idioma = 'pt_BR') => [...new Set([['keys', idioma, '_quem'], ...linhas] // Set: a mesma pessoa fala em várias cenas
  .map((l) => l.map((x) => /[",\n]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x).join(',')))].join('\n');
```

## Só na web

- **Importe o JSON com o bundler** (`import cena from './oficina.json'`) ou baixe todas as cenas antes de começar. Baixar na hora de falar deixa a personagem muda por um instante.
- **Texto da cena na página:** use `textContent`. Com `innerHTML`, o que estiver na tradução vira HTML.
- **Repetição de tecla:** segurar a barra de espaço chama `avancar()` muitas vezes. Ignore `event.repeat`.
