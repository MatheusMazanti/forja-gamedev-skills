#!/usr/bin/env node
// Missões com etapas, objetivos contados por evento, falha, prêmio uma vez só e diário. Usa a memória e as condições de conversa.mjs.
// Uso: node missoes.mjs --teste
//      node missoes.mjs missoes.json [cena1.json cena2.json ...] [--itens itens.json] [--de-fora ouro] [--do-codigo amizade]   confere as missões e joga as cenas que falam delas
//      node missoes.mjs missoes.json [cena1.json cena2.json ...] --textos                      mostra um CSV só, com tudo o que há para traduzir
import { Memoria, vale, termos, nomes, explorar, textos, csv, nulos, torto, semRastro, lerJson, listaDe, objetos, defeitoDaCena } from './conversa.mjs';

// trecho: missoes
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
// fim: missoes

// trecho: ligar
/** O fazer(evento) da Conversa: aceitar:peca, entregar:peca e cobrar:5. pagar usa a transação do inventário; outro(evento) abre loja, toca animação, e devolve false se não conhece. */
export const ligar = (missoes, { pagar, outro = () => false, avisar = console.warn }) => (evento) => {
  const [acao, id] = evento.split(':');
  const certo = acao === 'aceitar' ? missoes.aceitar(id)
    : acao === 'entregar' ? missoes.entregar(id, pagar) || missoes.ler(`${id}.pronta`) // pronta e recusada é mochila cheia, e a próxima fala trata disso
    : acao === 'cobrar' ? Number(id) > 0 && pagar({ moedas: -Number(id) }) === true
    : outro(evento) !== false;
  if (!certo) avisar(`evento '${evento}' da conversa, recusado: missão que não está disponível ou pronta, moedas que faltam, ou nome que ninguém conhece`);
};
// fim: ligar

/** Uma linha [chave, texto, quem] por texto do diário. */
export const textosDasMissoes = (defs) => defs.flatMap((d) => [[`missao.${d.id}`, d.titulo, 'diário'], ...(d.etapas ?? []).flatMap((e) => [[`missao.${d.id}.${e.id}`, e.texto, 'diário'], ...(e.objetivos ?? []).map((o) => [`missao.${d.id}.${e.id}.${o.id}`, o.texto, 'diário'])])]);
const ESTADOS = ['bloqueada', 'disponivel', 'ativa', 'pronta', 'entregue', 'falhou', 'vezes'];
/** Os nomes que as missões oferecem às condições. */
export const nomesDe = (defs) => defs.flatMap((d) => [...ESTADOS, ...(d.etapas ?? []).map((e) => e.id)].map((x) => `${d.id}.${x}`));
export function conferirMissoes(defs, cenas = [], { deFora = [], doCodigo = [], itens } = {}) { // itens: o catálogo da inventory-items, { id: definição }. Os ids também são nomes lidos de fora
  if (itens) deFora = [...deFora, ...Object.keys(itens)];
  const erros = [], avisos = [], notas = [], oferece = new Set(nomesDe(defs)), ids = defs.map((d) => d.id), grava = cenas.map((c) => nomes(c).grava), gravam = new Set(grava.flatMap((g) => [...g])), eventos = cenas.flatMap((c) => nomes(c).eventos);
  const contados = defs.flatMap((d) => [d.falha ?? [], ...(d.etapas ?? []).flatMap((e) => (e.objetivos ?? []).map((o) => o.conta))]).flat();
  const repetidos = (lista) => lista.filter((x, i) => lista.indexOf(x) !== i);
  for (const id of repetidos(ids)) erros.push(`duas missões com o id '${id}'`);
  for (const d of defs) {
    const onde = `missão ${d.id}`, lidos = termos(d.se);
    if (/[.:\s]/.test(d.id)) erros.push(`${onde}: o id não pode ter ponto, dois-pontos nem espaço`);
    if (!lidos) erros.push(`${onde}: condição que não dá para entender: "${d.se}"`);
    for (const t of lidos ?? []) if (ids.includes(t.nome.split('.')[0]) && !oferece.has(t.nome)) erros.push(`${onde}: '${t.nome}' não existe`);
    for (const x of nulos(d)) erros.push(`${onde}: ${x} está com null, e o Godot quebra nele: apague o campo`);
    if (!d.etapas?.length) { erros.push(`${onde}: sem etapas`); continue; }
    for (const [nome, x] of [["o 'titulo'", d.titulo], ...d.etapas.flatMap((e) => [[`o 'texto' da etapa ${e.id}`, e.texto], ...(e.objetivos ?? []).map((o) => [`o 'texto' do objetivo ${o.id}`, o.texto])])]) if (typeof x !== 'string') erros.push(`${onde}: falta ${nome}, e o diário do Godot quebra`);
    for (const id of repetidos(d.etapas.map((e) => e.id))) erros.push(`${onde}: duas etapas com o id '${id}'`);
    for (const e of d.etapas) {
      if (ESTADOS.includes(e.id)) erros.push(`${onde}: a etapa não pode se chamar '${e.id}'`);
      if (!e.objetivos?.length) erros.push(`${onde}, etapa ${e.id}: sem objetivos, passaria sozinha`);
      for (const o of e.objetivos ?? []) {
        if (!o.id || !o.conta || !(Number.isInteger(o.n) && o.n > 0)) erros.push(`${onde}, etapa ${e.id}: objetivo precisa de id, conta e n a partir de 1`);
        if (deFora.includes(o.conta) && !o.antes) avisos.push(`${onde}, etapa ${e.id}: '${o.conta}' é o que a pessoa tem agora; sem "antes": true, o que ela já carrega não vale`);
      }
    }
    const leva = d.premio?.leva ?? {}, da = d.premio?.da ?? {}, pede = d.etapas.at(-1).objetivos ?? [];
    for (const id of [...Object.keys(leva), ...Object.keys(da)]) if (itens && !Object.hasOwn(itens, id)) erros.push(`${onde}: o prêmio fala do item '${id}', que não existe`);
    for (const [id, n] of Object.entries(leva)) if (!pede.some((o) => o.conta === id && o.antes && o.n >= n)) avisos.push(`${onde}: a entrega leva ${n} de '${id}', e a última etapa não exige isso: ela fica pronta e a entrega é recusada`);
    for (const id of Object.keys(leva)) if (itens?.[id]?.unico) (eventos.includes(`entregar:${d.id}`) ? erros : avisos).push(`${onde}: a entrega leva '${id}', que é item único, e é recusada até alguém dizer qual exemplar. Dê ao item da missão um id só dele, sem "unico"; ou entregue pelo código, com premiar() e o uid que a pessoa escolheu`);
    for (const c of cenas) if (nomes(c).eventos.includes(`entregar:${d.id}`) && pede.some((o) => o.conta === `falou:${c.id}`)) avisos.push(`${onde}: a última etapa pede falou:${c.id}, que só soma quando essa conversa acaba, e é nela que a entrega acontece: o prêmio sairia só na segunda conversa`);
    if (d.falha && !lidos?.some((t) => t.nome === d.falha)) avisos.push(`${onde}: se '${d.falha}' acontecer antes do aceite, ela fica impossível; ponha !${d.falha} em "se"`);
  }
  // Pré-requisito em círculo: A pede B, que pede A.
  const pede = new Map(defs.map((d) => [d.id, (termos(d.se) ?? []).filter((t) => /\.(bloqueada|disponivel)$/.test(t.nome) || (!t.nao && t.n > 0 && t.sinal !== '<' && t.sinal !== '<=')).map((t) => t.nome.split('.')[0])]));
  const libera = new Set(); for (let antes = -1; antes < libera.size;) { antes = libera.size; for (const [id, ps] of pede) if (ps.every((p) => libera.has(p) || !pede.has(p))) libera.add(id); }
  for (const id of ids) if (!libera.has(id)) erros.push(`missão ${id}: nunca abre, o pré-requisito dela depende dela mesma`);
  for (const e of new Set(eventos)) {
    const [acao, id] = e.split(':');
    if (['aceitar', 'entregar'].includes(acao) && !ids.includes(id)) erros.push(`a conversa manda '${e}', e essa missão não existe`);
    if (acao === 'cobrar' && !/^[1-9]\d*$/.test(id)) erros.push(`a conversa manda '${e}', e cobrar precisa de um número inteiro, como cobrar:5`);
  }
  for (const [i, c] of cenas.entries()) { // o que outra cena grava, ou o jogo conta, chega nesta com qualquer valor
    const r = explorar(c, { deFora: [...oferece, ...deFora], doCodigo: [...doCodigo, ...grava.flatMap((g, k) => (k === i ? [] : [...g])), ...contados.filter((x) => !grava[i].has(x))] });
    erros.push(...r.erros.map((e) => `${c.id}: ${e}`)); avisos.push(...r.avisos.map((e) => `${c.id}: ${e}`));
  }
  const doJogo = [...new Set([...contados, ...defs.flatMap((d) => (termos(d.se) ?? []).map((t) => t.nome))])].filter((x) => !oferece.has(x) && !gravam.has(x) && !deFora.includes(x)), pedidos = [...new Set(eventos)].filter((e) => !/^(aceitar|entregar|cobrar):/.test(e));
  if (doJogo.length) notas.push(`procure no código do jogo quem registra: ${doJogo.join(', ')}`); // o script não vê o código: "matou:lobos" lá e "matou:lobo" aqui nunca se encontram
  for (const acao of cenas.length ? ['aceitar', 'entregar'] : []) { const sem = ids.filter((id) => !eventos.includes(`${acao}:${id}`)); if (sem.length) notas.push(`nenhuma destas conversas manda ${acao} estas missões, procure no código do jogo quem chama ${acao}(): ${sem.join(', ')}`); }
  if (pedidos.length) notas.push(`procure no código do jogo quem atende: ${pedidos.join(', ')}`);
  return { erros, avisos, notas };
}

function testar(ler) {
  const falhas = [];
  try { conferir((c, m) => { if (!c) falhas.push(m); }, ler); } catch (e) { falhas.push(`quebrou no meio: ${e.stack.split("\n", 2).join("")}`); }
  if (falhas.length) { console.error([...new Set(falhas)].slice(0, 10).map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; return; }
  console.log('ok: as duas missões jogadas do aceite ao prêmio, com o que já estava feito, falha, mochila cheia, save no meio e definição que mudou');
}

function conferir(certo, ler) {
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), pasta = new URL('../demo/', import.meta.url), [defs, oficina] = ['missoes.json', 'oficina.json'].map((f) => JSON.parse(ler(new URL(f, pasta), 'utf8')));
  const mundo = (valores = {}, salvo, lista = defs) => { const j = { mochila: { engrenagem: 0 }, espaco: true, pagos: 0, moedas: 0 }; j.m = new Memoria(valores, [(n) => j.mochila[n]]); j.q = new Missoes(lista, j.m, salvo); j.pagar = (p) => { if (!j.espaco) return false; for (const [i, n] of Object.entries(p.leva ?? {})) j.mochila[i] -= n; j.moedas += p.moedas ?? 0; j.pagos++; return true; }; return j; };
  const novas = (j) => j.q.novas.splice(0).map((x) => `${x.id} ${x.que}`).join(', '), feitos = (j, id) => j.q.progresso(id).map((o) => o.feito);

  // Do começo ao fim, com o item contado na mochila, e não por evento.
  let j = mundo(); certo(j.m.ler('peca.vezes') === 0 && j.q.estado('peca') === 'disponivel' && j.q.estado('estrada') === 'bloqueada' && !j.q.aceitar('estrada') && !j.q.aceitar('nada'), 'pré-requisito'); certo(j.q.aceitar('peca') && !j.q.aceitar('peca') && j.m.ler('peca.ativa') === 1 && j.m.ler('peca.achar') === 1, 'aceitar'); certo(!j.q.entregar('peca', j.pagar) && !j.pagos, 'entregou missão que não estava pronta');
  j.mochila.engrenagem = 3; j.q.atualizar(); j.q.atualizar(); certo(novas(j) === 'peca aceita, peca pronta', 'avisou que ficou pronta zero ou duas vezes'); j.mochila.engrenagem = 2; j.q.atualizar(); certo(j.q.estado('peca') === 'ativa', 'vendeu a peça e a missão continuou pronta'); j.mochila.engrenagem = 4; j.q.atualizar(); certo(novas(j) === 'peca pronta', 'não avisou que voltou a ficar pronta');
  j.espaco = false; certo(!j.q.entregar('peca', j.pagar) && j.q.estado('peca') === 'pronta', 'a mochila cheia perdeu o prêmio, ou a missão'); j.espaco = true; let subiu = false; try { j.q.entregar('peca', () => { throw new Error('x'); }); } catch { subiu = true; } certo(subiu && j.q.estado('peca') === 'pronta', 'um erro ao pagar perdeu a missão');
  certo(j.q.entregar('peca', (p) => { j.q.entregar('peca', j.pagar); return j.pagar(p); }) && !j.q.entregar('peca', j.pagar) && j.pagos === 1 && j.moedas === 50 && j.mochila.engrenagem === 1, `o prêmio saiu ${j.pagos} vezes`); certo(j.q.estado('peca') === 'entregue' && j.q.estado('estrada') === 'disponivel' && !j.q.aceitar('peca'), 'a entrega não abriu a próxima, ou a missão pôde ser aceita de novo');

  // O que já foi feito: os lobos de antes não valem, as fogueiras valem.
  j.q.registrar('matou:lobo', 4); j.q.registrar('acendeu:fogueira', 2); j.m.somar('falou:oficina'); j.q.aceitar('estrada'); certo(igual(feitos(j, 'estrada'), [0, 2]), `ao aceitar, o progresso era ${feitos(j, 'estrada')}, e só as fogueiras valem de antes`);
  for (let k = 0; k < 4; k++) j.q.registrar('matou:lobo'); certo(igual(feitos(j, 'estrada'), [4, 2]) && j.m.ler('matou:lobo') === 8, 'contagem'); const antes = JSON.parse(JSON.stringify({ v: j.m.valores, q: Object.fromEntries(Object.entries(j.q.salvar()).sort()) })); // o JSON do Godot põe as chaves em ordem alfabética
  novas(j); j.q.registrar('matou:lobo', 3); certo(novas(j) === 'estrada etapa' && j.m.ler('estrada.avisar') === 1 && j.q.estado('estrada') === 'ativa', 'não passou para a segunda etapa'); j.q.registrar('falou:oficina'); certo(novas(j) === 'estrada pronta', 'a conversa de antes contou, ou a de agora não'); certo(j.q.entregar('estrada', j.pagar) && j.moedas === 130 && novas(j) === 'estrada entregue', 'segundo prêmio');
  // Save no meio da etapa: o progresso volta, e a base também.
  j = mundo(antes.v, antes.q); certo(igual(feitos(j, 'estrada'), [4, 2]) && j.q.estado('peca') === 'entregue', `o save voltou com ${feitos(j, 'estrada')}`); j.q.registrar('matou:lobo'); certo(j.m.ler('estrada.avisar') === 1, 'depois do save, não terminou a etapa');
  const diario = j.q.diario((k, o) => (k === 'missao.estrada.avisar' ? 'Tell Lia' : o)); certo(igual(diario.map((d) => [d.id, d.estado, d.etapa]), [['peca', 'entregue', null], ['estrada', 'ativa', 'Tell Lia']]) && igual(diario[1].objetivos, [{ id: 'lia', n: 1, feito: 0, texto: 'Fale com Lia' }]), `diário: ${JSON.stringify(diario)}`);
  // Uma atualização põe uma etapa no começo, apaga outra e tira uma missão.
  const v2 = structuredClone(defs); v2[1].etapas.unshift({ id: 'mapa', texto: '', objetivos: [{ id: 'm', conta: 'pegou:mapa', n: 1 }] }); certo(mundo(antes.v, antes.q, v2).m.ler('estrada.limpar') === 1, 'uma etapa nova no começo fez a missão andar para trás'); v2[1].etapas.splice(1, 1); j = mundo(antes.v, antes.q, v2); j.q.atualizar(); certo(j.m.ler('estrada.mapa') === 1, 'a etapa apagada travou a missão');
  j = mundo(antes.v, antes.q, [defs[1]]); j.q.registrar('matou:lobo'); certo(j.q.salvar().peca.estado === 'entregue' && j.q.diario().length === 1, 'missão que saiu do jogo derrubou o diário, ou sumiu do save');
  const dupla = structuredClone(defs); dupla[1].etapas.splice(1, 0, structuredClone(dupla[1].etapas[0])); dupla[1].etapas.push(structuredClone(dupla[1].etapas[2])); j = mundo({ 'matou:lobo': 0 }, { estrada: { ordem: 0, estado: 'ativa', etapa: 'limpar', falhas: 0, base: {} } }, dupla); j.m.somar('acendeu:fogueira', 2); j.q.registrar('matou:lobo', 99); certo(j.q.estado('estrada') === 'ativa', 'duas etapas com o mesmo id');
  // Falha, que só vale depois do aceite, e missão que repete.
  j = mundo(); j.q.aceitar('peca'); j.mochila.engrenagem = 3; j.q.registrar('morreu:lia'); certo(novas(j).endsWith('peca falhou') && j.q.estado('peca') === 'falhou' && !j.q.entregar('peca', j.pagar) && !j.q.aceitar('peca'), 'não falhou, ou falhou e pagou'); j = mundo({ 'morreu:lia': 1 }); certo(j.q.estado('peca') === 'bloqueada', 'aceitou missão de quem já morreu');
  const caca = [{ id: 'caca', repete: true, falha: 'morreu:eu', etapas: [{ id: 'e', objetivos: [{ id: 'l', conta: 'matou:lobo', n: 2 }] }] }]; j = mundo({ 'morreu:eu': 5, 'matou:lobo': 9 }, {}, caca);
  for (let k = 1; k <= 3; k++) { certo(j.q.aceitar('caca') && j.q.estado('caca') === 'ativa', `volta ${k}: a missão que repete começou pronta, ou falhada`); j.q.registrar('matou:lobo', 2); certo(j.q.entregar('caca', j.pagar) && j.m.ler('caca.vezes') === k, `volta ${k} não pagou`); } j.q.aceitar('caca'); j.q.registrar('morreu:eu'); certo(j.q.diario()[0].estado === 'falhou' && j.q.aceitar('caca'), 'não deu para tentar de novo');

  const facao = (id, outra) => ({ id, titulo: id, se: `!${outra}.entregue`, falha: `${outra}.entregue`, etapas: [{ id: 'e', texto: '', objetivos: [{ id: 'l', texto: '', conta: 'matou:lobo', n: 1 }] }] }); j = mundo({}, {}, [facao('reis', 'rebeldes'), facao('rebeldes', 'reis')]); let abriu = false; try { abriu = j.q.aceitar('reis') && j.m.ler('reis.e') === 1 && j.q.aceitar('rebeldes'); } catch { /* uma perguntou pela outra até estourar a pilha */ } certo(abriu, 'duas missões que se excluem não abriram'); j.q.registrar('matou:lobo'); j.q.entregar('reis', j.pagar); j.q.atualizar(); certo(j.q.estado('rebeldes') === 'falhou' && !j.q.entregar('rebeldes', j.pagar) && j.pagos === 1, 'entregar para os reis não fechou a missão dos rebeldes'); certo(!conferirMissoes([facao('reis', 'rebeldes'), facao('rebeldes', 'reis')]).erros.length, 'a conferência recusou duas missões que se excluem');
  j = mundo({}, {}, caca); j.q.aceitar('caca'); j.q.registrar('matou:lobo', 2); j.q.entregar('caca', j.pagar); certo(j.m.ler('caca.entregue') === 1 && j.m.ler('caca.disponivel') === 1, 'depois de pagar, a conversa da missão que repete acha que a mochila estava cheia'); j.q.aceitar('caca'); certo(!j.m.ler('caca.entregue') && j.m.ler('caca.ativa') === 1, 'aceitou de novo, e continuou entregue');

  // Os dados, e a conversa que fala das missões.
  const itens = { engrenagem: {}, lanterna: {} }, bons = conferirMissoes(defs, [oficina], { itens }); certo(!bons.erros.length && !bons.avisos.length, `o exemplo não passa: ${JSON.stringify(bons)}`); certo(igual(bons.notas.map((x) => x.split(': ')[1]), ['morreu:lia, matou:lobo, acendeu:fogueira', 'estrada', 'estrada', 'dormir']), `a lista do que o jogo precisa registrar e atender: ${bons.notas}`);
  for (const [estraga, quer] of [[(d) => { d[0].se = 'estrada.entregue'; }, 'nunca abre'], [(d) => { d[0].se = 'estrada.vezes>=1'; }, 'nunca abre'], [(d) => { d[0].se = '!peca.disponivel'; }, 'nunca abre'], [(d) => { d[1].se = 'peca.entrege'; }, "'peca.entrege' não existe"], [(d) => { d[1].etapas[0].objetivos = []; }, 'passaria sozinha'], [(d) => { d[0].etapas[0].objetivos[0].n = 0; }, 'n a partir de 1'], [(d) => { delete d[0].se; }, 'fica impossível'], [(d) => { d[0].premio.da = { lantena: 1 }; }, "item 'lantena'"], [(d) => { d[0].premio.leva.engrenagem = 4; }, 'a entrega é recusada'], [(d) => { delete d[0].etapas[0].objetivos[0].antes; }, 'já carrega não vale'], [(d) => { d[0].id = 'pecas'; }, "manda 'aceitar:peca'"], [(d) => { d[1].id = 'peca'; }, 'duas missões'], [(d) => { d[0].etapas[0].id = 'pronta'; }, 'não pode se chamar'], [(d) => { d[0].etapas = []; }, 'sem etapas'], [(d) => { delete d[1].etapas; }, 'missão estrada: sem etapas'], [(d) => { delete d[0].etapas[0].objetivos[0].texto; }, "falta o 'texto' do objetivo engrenagens"], [(d) => { delete d[0].titulo; }, "falta o 'titulo'"], [(d) => { d[1].premio.da = null; }, 'premio.da está com null'], [(d) => { d[0].etapas[0].objetivos.push({ id: 'l', texto: '', conta: 'falou:oficina', n: 1 }); }, 'só na segunda conversa'], [(d) => { d[1].etapas[1].id = 'limpar'; }, 'duas etapas'], [(d) => { d[0].se = 'x=>1'; }, 'não dá para entender'], [(d) => { d[1].etapas[0].objetivos[0].conta = 'matou:urso'; }, "ninguém grava 'matou:lobo'"]]) { const d = structuredClone(defs); estraga(d); const r = conferirMissoes(d, [oficina], { itens }); certo([...r.erros, ...r.avisos].some((x) => x.includes(quer)), `a conferência não acusou "${quer}": ${JSON.stringify(r)}`); }
  const unica = { engrenagem: { unico: true }, lanterna: {} }; certo(conferirMissoes(defs, [oficina], { itens: unica }).erros.some((x) => x.includes("leva 'engrenagem', que é item único")) && conferirMissoes(defs, [], { itens: unica }).avisos.some((x) => x.includes('é item único')), 'missão que leva item único passou, e a entrega dela seria sempre recusada');
  // Duas cenas somam na mesma amizade; o guarda oferece uma missão que pode estar bloqueada; o pedágio cobra.
  const cenaDe = (id, opcoes, nos = {}) => ({ id, inicio: 'a', nos: { a: { quem: 'L', texto: 'Oi.', opcoes: [...opcoes.map((o, k) => ({ id: `${id}${k}`, texto: 'x', vai: 'fim', ...o })), { id: `${id}z`, texto: 'Tchau.', vai: 'fim' }] }, ...nos } }), soma = (m) => ({ se: `!${m}`, marca: m, soma: { amizade: 1 } });
  const lia = cenaDe('lia', [soma('l1')]), taverna = cenaDe('taverna', [soma('t1'), { se: 'amizade>=2', vai: 'b' }], { b: { quem: 'T', texto: 'O túnel.', vai: 'fim' } }), r5 = conferirMissoes([], [taverna, lia]); certo(!r5.erros.length && !r5.avisos.length && conferirMissoes([], [taverna]).erros.length && !conferirMissoes([], [taverna], { doCodigo: ['amizade'] }).erros.length, `uma fala que só outra cena abre foi acusada: ${r5.erros}`);
  const oferta = (x) => conferirMissoes(defs, [oficina, cenaDe('guarda', [{ evento: 'aceitar:estrada', ...x }])], { itens }).avisos; certo(oferta().some((x) => x.includes("chega em 'aceitar:estrada' com a missão bloqueada")) && !oferta({ se: 'estrada.disponivel' }).length, `oferecer missão bloqueada passou, ou a oferta protegida foi acusada: ${oferta({ se: 'estrada.disponivel' })}`);
  const pedagio = (x) => conferirMissoes([], [cenaDe('p', [{ se: 'ouro>=5', ...x }])], { deFora: ['ouro'] }); certo(pedagio({ soma: { ouro: -5 } }).erros.some((x) => x.includes("soma em 'ouro'")) && pedagio({ evento: 'cobrar:cinco' }).erros.length === 1 && !pedagio({ evento: 'cobrar:5' }).erros.length && !pedagio({ evento: 'cobrar:5' }).notas.length, `cobrar com soma passou, ou cobrar com evento foi acusado: ${JSON.stringify(pedagio({ evento: 'cobrar:5' }))}`);
  const linhas = textosDasMissoes(defs); j = mundo(); j.q.aceitar('peca'); const usadas = []; j.q.diario((k, o) => { usadas.push([k, o]); return o; }); certo(linhas.length === 9 && usadas.length === 3 && usadas.every(([k, o]) => linhas.some((l) => l[0] === k && l[1] === o)), `o diário usa chave que não vai para a tradução: ${JSON.stringify(usadas)}`);
  j = mundo(); const outros = [], avisos = [], fazer = ligar(j.q, { pagar: j.pagar, outro: (e) => (e === 'dormir' ? outros.push(e) : false), avisar: (x) => avisos.push(x) }); fazer('aceitar:peca'); j.mochila.engrenagem = 3; j.q.atualizar(); fazer('entregar:peca'); fazer('dormir'); fazer('dormri'); certo(j.pagos === 1 && igual(outros, ['dormir']) && avisos.length === 1 && avisos[0].includes('dormri'), 'os eventos da conversa não chegaram às missões, ou um evento desconhecido passou calado'); ligar(j.q, { avisar: (x) => avisos.push(x) })('abrir:loja'); certo(avisos.length === 2, 'sem outro(), o evento desconhecido passou calado');
  // Evento recusado não some calado; mochila cheia é da conversa, e não é defeito.
  const recusas = [], cobrados = [], de = (pagar) => ligar(j.q, { pagar, avisar: (x) => recusas.push(x.split("'")[1]) }), caixa = de((x) => { cobrados.push(x.moedas); return cobrados.length < 2; }); caixa('aceitar:peca'); caixa('entregar:estrada'); caixa('cobrar:5'); caixa('cobrar:6'); caixa('cobrar:-7'); j = mundo(); j.mochila.engrenagem = 3; j.q.aceitar('peca'); de(() => false)('entregar:peca');
  certo(igual(recusas, ['aceitar:peca', 'entregar:estrada', 'cobrar:6', 'cobrar:-7']) && igual(cobrados, [-5, -6]), `a conversa mandou um evento que foi recusado, e o aviso saiu errado ou não saiu: ${recusas} / ${cobrados}`);
  // Etapas que já estavam cumpridas passam todas no aceite, na mesma chamada.
  const pronto = [{ id: 'p', titulo: '', etapas: ['um', 'dois', 'tres'].map((id) => ({ id, texto: '', objetivos: [{ id: 'o', texto: '', conta: 'viu:tudo', n: 1, antes: true }] })) }]; j = mundo({ 'viu:tudo': 1 }, {}, pronto); j.q.aceitar('p'); certo(j.q.estado('p') === 'pronta' && novas(j) === 'p aceita, p etapa, p etapa, p pronta', 'aceitar uma missão já cumprida não passou por todas as etapas na hora');
  const chamar = (...args) => { const r = process.getBuiltinModule('node:child_process').spawnSync(process.execPath, [argv[1], ...args.map((x) => (x.endsWith('.json') ? process.getBuiltinModule('node:url').fileURLToPath(new URL(x, pasta)) : x))], { encoding: 'utf8' }); return r.status === 1 && !r.stderr && r.stdout; };
  for (const [quer, ...args] of [['o arquivo não existe', 'nada.json'], ['é uma cena; o arquivo das missões vem primeiro', 'oficina.json', 'missoes.json'], ['a cena não tem id', 'missoes.json', 'cena.json'], ['--itens precisa de', 'missoes.json', '--itens']]) { const saiu = chamar(...args); certo(saiu && saiu.includes(quer) && saiu.startsWith('ERRO'), `a chamada errada deveria sair em uma linha, com "${quer}": ${saiu}`); }
}

const argv = globalThis.process?.argv ?? [];
if (argv[1]?.endsWith('missoes.mjs')) {
  const { readFileSync } = process.getBuiltinModule('node:fs'), arquivos = argv.slice(2).filter((x, k) => !x.startsWith('--') && !['--de-fora', '--do-codigo', '--itens'].includes(argv[k + 1]));
  if (argv.includes('--teste')) testar(readFileSync);
  else if (!arquivos.length) console.log('node missoes.mjs --teste | missoes.json [cena.json ...] [--itens itens.json] [--de-fora ouro] [--do-codigo amizade] [--textos]');
  else semRastro(() => {
    const defs = lerJson(arquivos[0], (d) => d?.nos ? 'é uma cena; o arquivo das missões vem primeiro' : !objetos(d) || !d.every((x) => typeof x.id === 'string' && objetos(x.etapas ?? []) && (x.etapas ?? []).every((e) => objetos(e.objetivos ?? []))) ? "precisa ser uma lista de missões, cada uma com 'id' e uma lista de 'etapas' com 'objetivos'" : null);
    const cenas = arquivos.slice(1).map((a) => { const d = lerJson(a, defeitoDaCena); if (!d.id) throw torto(`${a}: a cena não tem id, e sem ele falou: nunca conta e nada se traduz; rode node conversa.mjs ${a} --numerar`); return d; });
    if (argv.includes('--textos')) console.log(csv([...textosDasMissoes(defs), ...cenas.flatMap(textos)]));
    else {
      const de = listaDe(argv, '--itens').join(','), catalogo = de && lerJson(de, (d) => d && typeof d === 'object' && !Array.isArray(d) ? null : 'precisa ser o catálogo da inventory-items'), { erros, avisos, notas } = conferirMissoes(defs, cenas, { deFora: listaDe(argv, '--de-fora'), doCodigo: listaDe(argv, '--do-codigo'), itens: catalogo && (catalogo.itens ?? catalogo) });
      console.log([...erros.map((e) => `ERRO  ${e}`), ...avisos.map((e) => `AVISO ${e}`), ...notas.map((e) => `NOTA  ${e}`), `missões: ${defs.length}, cenas: ${cenas.length}, erros: ${erros.length}, avisos: ${avisos.length}`].join('\n'));
      process.exitCode = erros.length ? 1 : 0;
    }
  });
}
