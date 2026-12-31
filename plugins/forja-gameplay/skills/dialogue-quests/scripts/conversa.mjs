#!/usr/bin/env node
// Conversa com escolhas, sem tela: lê o mesmo JSON do dialogo.py da skill narrative-design, e nunca prende o jogador.
// Uso: node conversa.mjs --teste
//      node conversa.mjs cena.json [--de-fora ouro] [--do-codigo tem_chave]   joga todos os caminhos, inclusive falar de novo com a mesma pessoa
//      node conversa.mjs cena.json --numerar                    dá id fixo à cena e às opções que não têm e regrava o arquivo
//      node conversa.mjs cena.json --textos                     mostra o CSV para tradução: keys,pt_BR,_quem

// trecho: condicao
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
// fim: condicao

// trecho: conversa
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
// fim: conversa

// trecho: textos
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
// fim: textos

/** Erro de quem chamou, e não do script: sai em uma linha, sem o rastro do Node. */
export const torto = (mensagem) => Object.assign(new Error(mensagem), { torto: true });
export function semRastro(fazer) { try { fazer(); } catch (e) { if (!e.torto) throw e; console.log(`ERRO  ${e.message}`); process.exitCode = 1; } }
/** defeito(dados) devolve o que está errado no formato, ou nada. */
export function lerJson(arquivo, defeito) {
  let dados, motivo;
  try { dados = JSON.parse(process.getBuiltinModule('node:fs').readFileSync(arquivo, 'utf8')); motivo = defeito(dados); } catch (e) { motivo = e.code === 'ENOENT' ? 'o arquivo não existe' : e.message; }
  if (motivo) throw torto(`${arquivo}: ${motivo}`);
  return dados;
}
export function listaDe(args, nome) {
  if (!args.includes(nome)) return [];
  const valor = args[args.indexOf(nome) + 1];
  if (!valor || valor.startsWith('--')) throw torto(`${nome} precisa de um valor logo depois, como --de-fora ouro,tem_chave ou --itens itens.json`);
  return valor.split(',');
}
export const objetos = (lista) => Array.isArray(lista) && lista.every((x) => x && typeof x === 'object');
export const defeitoDaCena = (d) => Array.isArray(d) ? 'é uma lista, e não uma cena; o arquivo das missões vem primeiro'
  : typeof d?.inicio !== 'string' || !d.nos || !objetos(Object.values(d.nos)) || !Object.values(d.nos).every((no) => objetos(no.opcoes ?? [])) ? "não é uma cena: precisa de 'inicio' e de 'nos', com um objeto por fala e uma lista em 'opcoes'" : null;
/** Os campos com null. Na web e na Unity valem como campo que falta; no Godot, quebram a fala. */
export const nulos = (x, onde = '') => x === null ? [onde] : typeof x === 'object' ? Object.entries(x).flatMap(([k, y]) => nulos(y, onde ? `${onde}.${k}` : k)) : [];

const partes = (cena) => Object.values(cena.nos).flatMap((no) => [no, ...(no.opcoes ?? [])]);
/** O que a cena lê e o que ela mesma grava. A diferença vem do jogo, ou é erro de digitação. */
export function nomes(cena) {
  const lidos = partes(cena).flatMap((x) => termos(x.se) ?? []), grava = new Set([`falou:${cena.id}`, ...partes(cena).flatMap((x) => [...(x.marca ? [x.marca] : []), ...Object.keys(x.soma ?? {})])]);
  return { lidos, grava, eventos: [...new Set(partes(cena).flatMap((x) => x.evento ?? []))] };
}

/** Joga a cena com o motor de verdade, de todos os jeitos: cada escolha, cada combinação do que vem de fora, e de novo depois do fim.
 *  deFora: o que uma função responde (ouro, itens, estado das missões). doCodigo: o que o código, ou outra cena, também grava na memória. */
export function explorar(cena, { deFora = [], doCodigo = [], maximo = 1000, limite = 100000 } = {}) {
  const erros = new Map(), avisos = new Set(), { lidos, grava } = nomes(cena), casos = {}, vistos = new Map(), falas = new Set(), abertas = new Set(), fila = [];
  const erro = (texto, quando = '') => erros.has(texto) || erros.set(texto, quando);
  const conhecido = (nome) => grava.has(nome) || deFora.includes(nome) || doCodigo.includes(nome), quem = 'erro de digitação, ou diga em --de-fora (o jogo responde por função) ou em --do-codigo (o código grava)';
  if (!cena.id) erro('a cena não tem id, e sem ele a conversa não conta em falou:, não se traduz e não volta do save; rode --numerar');
  for (const x of nulos(cena.nos)) erro(`${x} está com null, e o Godot quebra nele: apague o campo`);
  for (const x of grava) if (deFora.includes(x)) erro(`marca ou soma em '${x}', que o jogo responde por função: a conta fica escondida, e nada é cobrado. Use um evento, como "cobrar:5"; se é o código que também soma, diga em --do-codigo`);
  for (const [nome, no] of Object.entries(cena.nos)) if (!no.desvio && [no, ...(no.opcoes ?? [])].some((x) => !x.texto)) erro(`${nome}: fala ou opção sem texto`);
  for (const x of partes(cena)) if (!termos(x.se)) erro(`condição que não dá para entender: "${x.se}"`);
  for (const t of lidos) { // os números que mudam a resposta: um de cada lado do limite
    for (const n of { '>=': [t.n - 1, t.n], '<': [t.n - 1, t.n], '>': [t.n, t.n + 1], '<=': [t.n, t.n + 1], '=': [t.n - 1, t.n, t.n + 1] }[t.sinal]) (casos[t.nome] ??= new Set([0])).add(n);
    if (!conhecido(t.nome)) erro(`ninguém grava '${t.nome}': ${quem}`);
  }
  for (const e of nomes(cena).eventos) if (e.startsWith('aceitar:') && deFora.includes(`${e.slice(8)}.disponivel`)) casos[`${e.slice(8)}.disponivel`] = new Set([0, 1]); // a missão pode estar bloqueada ou feita
  const ids = Object.values(cena.nos).filter((no) => !no.desvio).flatMap((no) => no.opcoes ?? []).flatMap((o) => o.id ?? []);
  for (const id of ids) if (ids.indexOf(id) !== ids.lastIndexOf(id) || Object.hasOwn(cena.nos, id)) erro(`o id '${id}' está em dois lugares: copiou uma opção? Apague o id da cópia e rode --numerar`);
  for (const x of partes(cena)) for (const [, nome] of (x.texto ?? '').matchAll(/\{([^{}]+)\}/g)) if (!conhecido(nome)) erro(`ninguém grava '${nome}', que aparece em um texto: ${quem}`);
  const fora = Object.keys(casos).filter((x) => !grava.has(x) || deFora.includes(x) || doCodigo.includes(x)), total = fora.reduce((n, x) => n * casos[x].size, 1), jogos = Math.min(total, maximo);
  if (jogos < total) avisos.add(`${total} combinações do que vem de fora: joguei ${jogos}, espalhadas`);
  const combinacao = (k) => { let i = Math.floor(k * total / jogos); return Object.fromEntries(fora.map((x) => { const v = [...casos[x]], y = v[i % v.length]; i = Math.floor(i / v.length); return [x, y]; })); };
  const todas = Array.from({ length: jogos }, (_, k) => combinacao(k)), noEvento = todas.map((v) => Object.fromEntries(Object.entries(v).filter(([x]) => !grava.has(x)))), ordem = Object.keys(casos).sort(), faixa = Object.fromEntries(ordem.map((x) => [x, [Math.min(...casos[x]), Math.max(...casos[x])]]));
  const chaveDe = (no, m) => `${no}|${ordem.map((x) => Math.min(faixa[x][1], Math.max(faixa[x][0], m.valores[x] ?? 0)))}`; // só o que alguma condição lê separa uma situação da outra
  /** Anda um passo. Se um evento aconteceu, o jogo pode ter mudado qualquer coisa de fora: tenta todas. */
  const andar = (no, valores, passo) => {
    const saida = [], tentar = (mudou) => {
      const m = new Memoria(valores); let houve = false;
      const c = new Conversa(cena, m, { no, avisar: (x) => erro(x, JSON.stringify(m.valores)), fazer: (e) => {
        const missao = e.startsWith('aceitar:') && `${e.slice(8)}.disponivel`; houve = true;
        if (missao && casos[missao] && !m.valores[missao]) avisos.add(`a conversa chega em '${e}' com a missão bloqueada ou já feita: a pessoa aceita e nada acontece. Ponha "se": "${missao}" na opção`);
        Object.assign(m.valores, mudou);
      } });
      if (no) passo(c);
      const chave = chaveDe(c.no, m); saida.push(chave);
      if (!vistos.has(chave)) { vistos.set(chave, { no: c.no, valores: m.valores, vai: [] }); fila.push(chave); }
      return houve;
    };
    if (tentar({})) noEvento.forEach(tentar);
    return saida;
  };
  for (const valores of todas) andar(null, valores);
  let vez = 0;
  while (vez < fila.length && vistos.size < limite) {
    const s = vistos.get(fila[vez++]);
    if (!s.no) { andar(null, s.valores); continue; } // acabou: fala com a mesma pessoa outra vez
    falas.add(s.no);
    const { opcoes } = new Conversa(cena, new Memoria(s.valores), { no: s.no }).fala;
    for (const o of opcoes) { abertas.add(`${s.no}/${o.id}`); s.vai.push(...andar(s.no, s.valores, (c) => c.escolher(o.id))); }
    if (!opcoes.length) s.vai.push(...andar(s.no, s.valores, (c) => c.avancar()));
  }
  const resto = fila.slice(vez); // cada marca que não depende das outras dobra as situações: com o limite, o que sobrou na fila fica sem veredito
  if (resto.length) avisos.add(`parei em ${vistos.size} situações: a busca foi parcial, e pode haver defeito mais adiante. Para conferir tudo, divida a cena`);
  for (const k of resto) falas.add(vistos.get(k).no);
  const chega = new Set([...[...vistos].filter(([, s]) => !s.no).map(([k]) => k), ...resto]); // de trás para a frente: que situações chegam ao fim?
  for (let mudou = true; mudou;) { mudou = false; for (const [k, s] of vistos) if (!chega.has(k) && s.vai.some((x) => chega.has(x))) { chega.add(k); mudou = true; } }
  for (const [k, s] of vistos) if (!chega.has(k)) erro(`${s.no}: a conversa não tem saída daqui`, JSON.stringify(s.valores));
  for (const [nome, no] of Object.entries(cena.nos)) if (!no.desvio) {
    if (!falas.has(nome)) { if (!resto.length) erro(`${nome}: ninguém chega nesta fala`); }
    else if (!resto.length) (no.opcoes ?? []).forEach((o, i) => { if (!abertas.has(`${nome}/${o.id ?? i}`)) avisos.add(`${nome}: a opção "${o.texto}" nunca aparece`); });
    if (no.opcoes?.some((o) => !o.id)) avisos.add(`${nome}: opção sem id, e a tradução dela se perde quando a ordem mudar (rode --numerar)`);
  }
  return { erros: [...erros].map(([texto, quando]) => quando ? `${texto}, com ${quando}` : texto), avisos: [...avisos], situacoes: vistos.size };
}

function testar(ler, existe) {
  const falhas = [];
  try { conferir((c, m) => { if (!c) falhas.push(m); }, ler, existe); } catch (e) { falhas.push(`quebrou no meio: ${e.stack.split("\n", 2).join("")}`); }
  if (falhas.length) { console.error([...new Set(falhas)].slice(0, 10).map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: a cena da narrative-design e a da oficina jogadas por todos os caminhos, e nenhum defeito prendeu o jogador');
}

function conferir(certo, ler, existe) {
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), pasta = new URL('../demo/', import.meta.url), cena = JSON.parse(ler(new URL('cena.json', pasta), 'utf8')), oficina = JSON.parse(ler(new URL('oficina.json', pasta), 'utf8'));
  const jogar = (c, ...passos) => { const ditas = [c.fala?.texto]; for (const x of passos) { certo(x === null ? c.avancar() : c.escolher(x), `não deu para ${x === null ? 'avançar' : `escolher ${x}`} em ${c.no}`); ditas.push(c.fala?.texto ?? null); } return ditas; };

  // O exemplo da narrative-design, sem mudar nada: a marca gravada no começo abre uma opção no fim.
  const vizinha = new URL('../../../../forja-design/skills/narrative-design/SKILL.md', import.meta.url);
  if (existe(vizinha)) certo(igual(cena, JSON.parse(/```json\n(.*?)```/s.exec(ler(vizinha, 'utf8'))[1])), 'demo/cena.json ficou diferente do exemplo da narrative-design');
  let m = new Memoria(), c = new Conversa(cena, m); certo(c.fala.quem === 'Lia' && igual(c.fala.opcoes.map((o) => o.texto), ['Comprei.', 'Você quer ou não?']), 'a primeira fala do exemplo');
  certo(igual(jogar(c, '0', null, '0', null), ['Essa peça tem dono.', 'Claro que comprou.', 'Mais alguma coisa?', 'Eu sei. Obrigada por dizer.', null]), 'quem mentiu não conseguiu confessar'); certo(m.ler('mentiu') === 1, 'a marca não ficou na memória');
  c = new Conversa(cena, new Memoria()); certo(igual(jogar(c, '1', null).at(-1), 'Mais alguma coisa?') && igual(c.fala.opcoes.map((o) => o.texto), ['Não. Até amanhã.']), 'a opção de confessar apareceu para quem não mentiu');
  certo(!c.escolher('0') && !c.escolher('nada') && c.no === 'd', 'escolheu uma opção escondida'); certo(!c.avancar() && c.no === 'd', 'o toque duplo pulou uma escolha'); certo(c.escolher('1') && c.fala === null && !c.avancar() && !c.escolher('1'), 'a conversa não terminou');

  // Condições.
  const ler5 = (nome) => ({ ouro: 5, tem_chave: 1, 'peca.pronta': 1, 'matou:lobo': 3 })[nome] ?? 0;
  for (const [se, quer] of [[undefined, true], ['tem_chave', true], ['!tem_chave', false], ['ouro>=5', true], ['ouro > 5', false], ['ouro=5', true], ['ouro<=4', false], ['ouro<6 e tem_chave', true], ['ouro>=5 e !tem_chave', false], ['!ouro>=9', true], ['peca.pronta e matou:lobo>=3', true], ['nada', false], ['ouro=>5', false], ['tem chave', false]]) certo(vale(se, ler5) === quer, `a condição "${se}" deveria dar ${quer}`);

  // A oficina: o mesmo lugar, três conversas, conforme o que a pessoa já fez.
  const estado = { disponivel: 1, ativa: 0, pronta: 0, entregue: 0, cabe: 1, ouvidos: [] }, fontes = [(n) => n.startsWith('peca.') ? estado[n.slice(5)] : n === 'engrenagem' ? 2 : undefined], avisos = [];
  const fazer = (e) => { estado.ouvidos.push(e); if (e === 'aceitar:peca') estado.ativa = 1; if (e === 'entregar:peca' && estado.cabe) { estado.entregue = 1; estado.pronta = 0; } }, abrir = (mem, extra) => new Conversa(oficina, mem, { fazer, avisar: (x) => avisos.push(x), ...extra });
  m = new Memoria({ 'matou:lobo': 4 }, fontes); certo(igual(jogar(abrir(m), null, 'o1', null), ['Foi você que limpou a estrada dos lobos.', 'Preciso de três engrenagens do ferro-velho.', 'Cuidado com o cachorro.', null]) && m.ler('amizade') === 1, 'não reagiu ao que o jogador já tinha feito'); certo(m.ler('falou:oficina') === 1, 'não contou a conversa');
  certo(abrir(m).fala.texto === 'Você tem 2 de 3.', `o número não entrou no texto: ${abrir(m).fala.texto}`);
  estado.pronta = 1; estado.ativa = 0; estado.cabe = 0; certo(jogar(abrir(m), 'o3')[1].startsWith('Você não tem onde guardar'), 'a próxima fala foi escolhida antes de o jogo tentar entregar'); estado.cabe = 1; certo(igual(jogar(abrir(m), 'o3', null).slice(1), ['Ficou melhor que a original.', 'A oficina é sua quando quiser.']) && m.ler('amizade') === 2, 'a entrega não mudou a conversa');
  certo(igual(abrir(m).fala.opcoes.map((o) => o.id), ['o5', 'o6']) && igual(estado.ouvidos, ['aceitar:peca', 'entregar:peca', 'entregar:peca']), `eventos: ${estado.ouvidos}`); certo(jogar(new Conversa(oficina, m), 'o5')[1] === null, 'sem fazer(), um evento parou a conversa');

  // Salvar no meio, e o texto por chave.
  m = new Memoria({ 'matou:lobo': 4 }, fontes); Object.assign(estado, { entregue: 0, pronta: 0 }); c = abrir(m); const salvo = JSON.parse(JSON.stringify({ onde: c.salvar(), valores: m.valores })), m2 = new Memoria(salvo.valores, fontes), c2 = abrir(m2, { no: salvo.onde.no });
  certo(c2.fala.texto === c.fala.texto && m2.ler('amizade') === 1, `retomar o save repetiu o efeito da fala: amizade ${m2.ler('amizade')}`); certo(abrir(new Memoria(), { no: 'fala_apagada' }).fala?.texto.startsWith('Preciso'), 'save em uma fala que não existe mais deveria recomeçar a conversa');
  const en = { 'oficina.cobra': 'Out of 3, you have {engrenagem}.', 'oficina.o1': 'On it.' }; estado.ativa = 1; certo(abrir(new Memoria({}, fontes), { traduzir: (k, o) => en[k] ?? o }).fala.texto === 'Out of 3, you have 2.', 'a tradução não pôde mudar o número de lugar'); estado.ativa = 0; certo(igual(abrir(new Memoria({}, fontes), { traduzir: (k, o) => en[k] ?? o }).fala.opcoes.map((o) => o.texto), ['On it.', 'Agora não.']), 'opção não foi traduzida pela chave');
  const nova = structuredClone(cena); nova.id = 'peca'; numerar(nova); certo(igual(nova.nos.d.opcoes.map((o) => o.id), ['o3', 'o4']), 'numerar'); nova.nos.d.opcoes.splice(1, 1); nova.nos.a.opcoes.unshift({ texto: 'Que peça?', vai: 'd' }); numerar(nova); certo(igual(nova.nos.a.opcoes.map((o) => o.id), ['o5', 'o1', 'o2']) && nova.ultimaOpcao === 5, 'uma opção nova ficou com o id, e com a tradução, de outra');
  const feitas = numerar({ id: 'm', nos: { a: { opcoes: [{ id: 'o1' }, { id: 'o2' }, {}] } } }).nos.a.opcoes.map((o) => o.id); certo(igual(feitas, ['o1', 'o2', 'o3']), `o id escrito à mão foi repetido em uma opção nova: ${feitas}`);
  certo(csv(textos(nova)).split('\n').slice(0, 3).join('/') === 'keys,pt_BR,_quem/peca.a,Essa peça tem dono.,Lia/peca.o5,Que peça?,jogador' && csv(textos({ id: 'x', nos: { a: { quem: 'L', texto: 'Oi, "Zé".' } } })).includes('x.a,"Oi, ""Zé"".",L'), `CSV: ${csv(textos(nova)).slice(0, 90)}`); const nega = (x) => { try { textos(x); } catch (e) { return e.torto; } }; certo(nega({ ...cena, id: 'c' }) && nega({ nos: {} }), 'fez CSV de opção, ou de cena, sem id'); const daOficina = csv(textos(oficina)); certo(!daOficina.includes('chegada') && daOficina.includes('oficina.o6,Até amanhã.,jogador'), 'desvio foi para a tradução, ou uma opção não foi');
  certo(daOficina.split('\n').filter((l) => l === 'quem.Lia,Lia,nome').length === 1 && new Conversa(oficina, new Memoria({}, fontes), { traduzir: (k, o) => (k === 'quem.Lia' ? 'Leah' : o) }).fala.quem === 'Leah', 'o nome de quem fala não vai para a tradução, ou não volta dela');

  // Cenas quebradas: o jogo segue, o defeito é registrado e a conferência acusa.
  const no = (x) => ({ quem: 'L', texto: 'Oi.', ...x }), op = (vai, x) => ({ id: `o${vai}`, texto: vai, vai, ...x });
  const ruins = {
    'a fala \'x\' não existe': { a: no({ vai: 'x' }) },
    'todas as opções sumiram': { a: no({ opcoes: [op('fim', { se: 'chave' }), op('b', { se: 'mapa' })] }), b: no({ vai: 'fim' }) },
    'desvios em círculo': { a: { desvio: true, texto: '', opcoes: [op('b', { soma: { voltas: 1 } })] }, b: { desvio: true, texto: '', opcoes: [op('a')] } },
    'nenhum desvio serve': { a: { desvio: true, texto: '', opcoes: [op('b', { se: 'chave' })] }, b: no({ vai: 'fim' }) },
    'não tem saída daqui': { a: no({ vai: 'b' }), b: no({ vai: 'a' }) },
    'ninguém chega nesta fala': { a: no({ vai: 'fim' }), b: no({ vai: 'fim' }) },
    'ninguém grava \'chve\'': { a: no({ opcoes: [op('b', { marca: 'chave' }), op('fim', { se: 'chve' })] }), b: no({ vai: 'fim' }) },
    'não dá para entender': { a: no({ opcoes: [op('b', { se: 'ouro=>3' }), op('fim')] }), b: no({ vai: 'fim' }) },
    'está em dois lugares': { a: no({ opcoes: [op('b'), op('fim'), { ...op('fim'), texto: 'cópia' }] }), b: no({ vai: 'fim' }) },
    'sem texto': { a: { quem: 'L', opcoes: [op('fim')] } },
    'que aparece em um texto': { a: no({ texto: 'Tenho {oro}.', vai: 'fim' }) },
    'a.opcoes.0.se está com null': { a: no({ opcoes: [op('fim', { se: null })] }) },
    'marca ou soma em \'chave\'': { a: no({ opcoes: [op('fim', { soma: { chave: -1 } })] }) },
    'todas as opções sumiram, e a conversa foi para \'b\'': { a: no({ opcoes: [op('fim', { se: 'chave' })], vai: 'b' }), b: no({ vai: 'fim' }) },
  };
  for (const [quer, nos] of Object.entries(ruins)) {
    const r = explorar({ id: 'ruim', inicio: 'a', nos }, { deFora: ['chave', 'mapa'] }); certo(r.erros.some((e) => e.includes(quer)), `a conferência não acusou "${quer}": ${r.erros}`);
    const ditos = [], mem = new Memoria(), j = new Conversa({ id: 'ruim', inicio: 'a', nos }, mem, { avisar: (x) => ditos.push(x) }); let passos = 0; while (j.fala && passos < 10) { passos++; j.fala.opcoes.length ? j.escolher(j.fala.opcoes[0].id) : j.avancar(); }
    certo(passos < 10 || quer === 'não tem saída daqui', `a cena quebrada (${quer}) prendeu o jogador`); certo(mem.ler('voltas') < 1000, `o motor deu ${mem.ler('voltas')} voltas em desvios em círculo, e o jogo congelaria`); if (/existe|sumiram|círculo|serve/.test(quer)) certo(ditos.some((x) => x.includes(quer)), `o motor terminou calado: ${quer}`);
  }
  // Só aparece na segunda vez: quem já pegou a chave não tem mais o que responder.
  const segunda = { id: 's', inicio: 'a', nos: { a: no({ opcoes: [op('b', { se: '!pegou', marca: 'pegou' })] }), b: no({ vai: 'fim' }) } }; certo(explorar(segunda).erros.some((e) => e.includes('todas as opções sumiram')), 'não falou com a mesma pessoa duas vezes');
  certo(explorar(cena).erros.some((e) => e.startsWith('a cena não tem id')) && !explorar({ id: 'v', inicio: 'a', nos: { a: no({ opcoes: [], vai: 'b' }), b: no({ vai: 'fim' }) } }).erros.length, 'cena sem id passou, ou lista de opções vazia com vai foi acusada');
  // Cobrar somando no que uma função responde: a conta fica escondida atrás da mochila.
  const pedagio = { id: 'p', inicio: 'a', nos: { a: no({ opcoes: [op('fim', { se: 'ouro>=5', soma: { ouro: -5 } })] }) } }, queixas = [], bolso = new Memoria({}, [(n) => (n === 'ouro' ? 5 : undefined)]); new Conversa(pedagio, bolso, { avisar: (x) => queixas.push(x) }).escolher('ofim'); certo(bolso.ler('ouro') === 5 && queixas.some((x) => x.includes("'ouro' vem da mochila")), 'cobrar com soma falhou calado');
  // O que outra cena também grava chega aqui com qualquer valor.
  const taverna = { id: 't', inicio: 'a', nos: { a: no({ opcoes: [op('b', { se: 'amizade>=2' }), op('c', { se: '!bebeu', marca: 'bebeu', soma: { amizade: 1 } }), op('fim')] }), b: no({ vai: 'fim' }), c: no({ vai: 'fim' }) } }; certo(explorar(taverna).erros.some((e) => e.includes('b: ninguém chega')) && !explorar(taverna, { doCodigo: ['amizade'] }).erros.length, `uma fala que só outra cena abre foi acusada: ${explorar(taverna, { doCodigo: ['amizade'] }).erros}`);
  const pega = { id: 'g', inicio: 'a', nos: { a: no({ opcoes: [op('b', { se: '!tem', marca: 'tem', evento: 'som' }), op('fim')] }), b: { desvio: true, texto: '', opcoes: [op('c', { se: 'tem' })] }, c: no({ vai: 'fim' }) } }; certo(!explorar(pega, { doCodigo: ['tem'] }).erros.length, `um evento apagou o que a própria cena acabou de marcar: ${explorar(pega, { doCodigo: ['tem'] }).erros}`);
  const perguntas = { id: 'q', inicio: 'a', nos: { a: no({ opcoes: [...Array.from({ length: 30 }, (_, k) => op('a', { id: `p${k}`, se: `!fez${k}`, marca: `fez${k}` })), op('fim')] }), z: no({ vai: 'fim' }) } }, r4 = explorar(perguntas, { limite: 500 }); certo(r4.situacoes < 600 && !r4.erros.length && r4.avisos.some((x) => x.includes('a busca foi parcial')), `trinta perguntas que somem: ${JSON.stringify(r4).slice(0, 300)}`);
  const r1 = explorar({ id: 'peca', ...cena }), r2 = explorar(oficina, { deFora: ['peca.disponivel', 'peca.entregue', 'peca.pronta', 'peca.ativa', 'matou:lobo', 'engrenagem'] }); certo(!r1.erros.length && !r2.erros.length && !r2.avisos.length && r2.situacoes > 100, `as cenas de exemplo não passam: ${JSON.stringify([r1, r2])}`);
  const muitos = { id: 'n', inicio: 'a', nos: { a: no({ opcoes: [...Array.from({ length: 14 }, (_, k) => op('fim', { id: `o${k}`, se: `m${k}` })), op('fim')] }) } }, r3 = explorar(muitos, { deFora: Array.from({ length: 14 }, (_, k) => `m${k}`) }); certo(!r3.erros.length && r3.avisos.some((x) => x.includes('16384 combinações')), `muitas condições: ${JSON.stringify(r3)}`);
  const chamar = (...args) => { const r = process.getBuiltinModule('node:child_process').spawnSync(process.execPath, [argv[1], ...args], { encoding: 'utf8' }); return r.status === 1 && !r.stderr && r.stdout; }, em = (nome) => process.getBuiltinModule('node:url').fileURLToPath(new URL(nome, pasta));
  for (const [quer, ...args] of [['o arquivo não existe', 'nada.json'], ['é uma lista, e não uma cena', em('missoes.json')], ['--de-fora precisa de um valor', em('oficina.json'), '--de-fora'], ['a cena não tem id', em('cena.json'), '--textos']]) { const saiu = chamar(...args); certo(saiu && saiu.includes(quer) && saiu.startsWith('ERRO'), `a chamada errada deveria sair em uma linha, com "${quer}": ${saiu}`); }
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre. getBuiltinModule: o bundler não tropeça em node:fs
if (argv[1]?.endsWith('conversa.mjs')) {
  const { readFileSync, writeFileSync, existsSync } = process.getBuiltinModule('node:fs'), arquivo = argv.slice(2).find((x, k) => !x.startsWith('--') && !['--de-fora', '--do-codigo'].includes(argv[k + 1]));
  if (argv.includes('--teste')) testar(readFileSync, existsSync);
  else if (!arquivo) console.log('node conversa.mjs --teste | cena.json [--de-fora a,b] [--do-codigo c,d] | cena.json --numerar | cena.json --textos');
  else semRastro(() => {
    const cena = lerJson(arquivo, defeitoDaCena);
    if (argv.includes('--numerar')) { const nova = numerar({ id: arquivo.split(/[\\/]/).at(-1).replace(/\.json$/, ''), ...cena }); writeFileSync(arquivo, `${JSON.stringify(nova, null, 2)}\n`); console.log(`cena '${nova.id}', opções numeradas até o${nova.ultimaOpcao}`); }
    else if (argv.includes('--textos')) console.log(csv(textos(cena)));
    else {
      const { erros, avisos, situacoes } = explorar(cena, { deFora: listaDe(argv, '--de-fora'), doCodigo: listaDe(argv, '--do-codigo') });
      console.log([...erros.map((e) => `ERRO  ${e}`), ...avisos.map((e) => `AVISO ${e}`), `${situacoes} situações jogadas, ${erros.length} erro(s), ${avisos.length} aviso(s)`].join('\n'));
      process.exitCode = erros.length ? 1 : 0;
    }
  });
}
