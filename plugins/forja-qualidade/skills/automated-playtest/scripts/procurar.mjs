#!/usr/bin/env node
// Um bot que sabe jogar: procura o caminho em cópias do estado, com as regras do próprio jogo, e devolve as ações que vencem.
// Uso: node procurar.mjs ./caminho/jogo.mjs [opções]   |   node procurar.mjs --teste
//   --semente 1         a partida, ou várias: 1,2,3
//   --segurar 8         por quantos passos cada ação é segurada antes de decidir de novo (a 1/60 s, 0,13 s)
//   --limite 400000     passos simulados até desistir
// Sai com 0 se venceu todas, 1 se não achou caminho e 2 se não conseguiu usar o módulo.
//
// O módulo é o mesmo de bot.mjs (novo, acoes, passo, fim), e exporta também `busca`:
//   falta(estado) -> quantos passos ainda faltam, no melhor caso: distância ÷ velocidade. Precisa diminuir no caminho certo
//   chave(estado) -> texto igual para duas situações que dão na mesma: posição arredondada e tudo que muda o que dá para fazer. Arredonde para até 2/3 do que se anda em uma jogada
//   copiar(estado) -> cópia que não divide nada com o original   (opcional; o padrão é structuredClone, mais lento)
//   segurar, limite, peso                                        (opcionais; os padrões estão em procurar)
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const DT = 1 / 60;
/** O estado depois do passo, que pode devolver um novo ou alterar o que recebeu. Uma lista só é estado se o estado já era uma lista: senão, são eventos. */
const proximo = (antes, devolvido) => (devolvido && typeof devolvido === 'object' && Array.isArray(devolvido) === Array.isArray(antes) ? devolvido : antes);

/** Fila que devolve sempre o item de menor nota (heap binário). */
class Fila {
  itens = [];
  por(no) {
    const a = this.itens; let i = a.push(no) - 1;
    for (let pai; i && a[pai = (i - 1) >> 1].nota > no.nota; i = pai) a[i] = a[pai];
    a[i] = no;
  }
  tirar() {
    const a = this.itens, menor = a[0], ultimo = a.pop();
    if (!a.length) return menor;
    let i = 0;
    for (let f; (f = 2 * i + 1) < a.length; i = f) { if (a[f + 1]?.nota < a[f].nota) f++; if (a[f].nota >= ultimo.nota) break; a[i] = a[f]; }
    a[i] = ultimo;
    return menor;
  }
}

/** Busca A* a partir de `inicio`. Devolve { acoes, passos, simulados, motivo }: acoes tem uma por passo, ou é null se não achou caminho. */
export function procurar(jogo, inicio, opcoes = {}) {
  const { falta, chave, copiar = structuredClone, segurar = 8, limite = 400000, peso = 1.5, avisar = () => {} } = { ...jogo.busca, ...opcoes };
  const abertos = new Fila(), vistos = new Set(), partida = chave(inicio);
  let simulados = 0;
  const sair = (motivo, acoes = null, passos = 0) => {
    if (chave(inicio) !== partida) throw new Error('a busca mexeu na partida de verdade: copiar() divide uma lista ou um objeto com o original');
    return { motivo, acoes, passos, simulados };
  };
  abertos.por({ e: copiar(inicio), passos: 0, nota: 0, de: null });
  while (abertos.itens.length) {
    const no = abertos.tirar();                                   // o de menor tempo gasto mais tempo que falta
    if (jogo.fim(no.e) === 'vitoria') {
      const acoes = [];
      for (let n = no; n.de; n = n.de) acoes.push(...Array(n.passos - n.de.passos).fill(n.acao));
      return sair('achou', acoes.reverse(), no.passos);
    }
    const k = chave(no.e);
    if (vistos.has(k)) continue;                                  // já se chegou aqui, mais cedo
    vistos.add(k);
    if (simulados > limite) return sair('limite');
    for (const acao of jogo.acoes(no.e)) {
      let e = copiar(no.e), n = 0;
      do { e = proximo(e, jogo.passo(e, acao, DT)); n++; } while (n < segurar && !jogo.fim(e));
      simulados += n; avisar();
      if (jogo.fim(e) !== 'derrota') abertos.por({ e, acao, passos: no.passos + n, nota: no.passos + n + peso * falta(e), de: no });
    }
  }
  return sair('esgotou');                                         // nenhum caminho com esta chave e estas ações
}

const MOTIVOS = { limite: 'chegou ao limite de passos simulados sem achar caminho', esgotou: 'testou tudo e não achou caminho: chave() arredonda demais ou esquece algo, falta uma ação em acoes(), ou a fase é impossível. Corte pela metade o arredondamento da posição e rode de novo' };
const QUEBROU = 'o plano não se cumpriu: passo() usa algo de fora do estado (Math.random, relógio, variável do módulo)';
/** Bot no formato de `bots`, de bot.mjs: planeja na primeira jogada e segue o plano. opcoes: as mesmas de procurar. */
export const botQueProcura = (jogo, opcoes) => () => {
  let plano = null, i = 0;
  return (acoes, e) => {
    plano ??= procurar(jogo, e, opcoes);
    if (!plano.acoes) throw new Error(MOTIVOS[plano.motivo]);
    if (i === plano.acoes.length) throw new Error(QUEBROU);
    return plano.acoes[i++];
  };
};

/** Procura e depois joga o plano em uma partida nova, para conferir que ele se repete. */
export function provar(jogo, semente, opcoes) {
  const r = procurar(jogo, jogo.novo(semente), opcoes);
  if (!r.acoes) return { ...r, erro: MOTIVOS[r.motivo] };
  let e = jogo.novo(semente);
  for (const a of r.acoes) e = proximo(e, jogo.passo(e, a, DT));
  return jogo.fim(e) === 'vitoria' ? r : { ...r, erro: QUEBROU };
}
/** O plano em texto: "direita 40, pula-direita 8". O número é de passos. */
export function resumir(acoes) {
  const partes = [];
  for (const a of acoes) { const nome = typeof a === 'string' ? a : JSON.stringify(a); if (partes.at(-1)?.[0] === nome) partes.at(-1)[1]++; else partes.push([nome, 1]); }
  return partes.map((p) => p.join(' ')).join(', ');
}

async function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); };
  const jogo = await import(new URL('../assets/plataforma.mjs', import.meta.url));
  const jogar = (bot, semente) => { let e = jogo.novo(semente), n = 0; while (!jogo.fim(e) && n++ < 3600) e = proximo(e, jogo.passo(e, bot(e), DT)); return jogo.fim(e); };
  // Quem só anda e pula na beirada não vence nenhuma: morre no raio ou para na porta, sem a chave.
  const soAnda = (e) => ((e.x > 7.6 && e.x < 8) || (e.x > 16.6 && e.x < 17) ? 'pula-direita' : 'direita');
  const sementes = Array.from({ length: 10 }, (_, i) => i + 1), planos = sementes.map((s) => provar(jogo, s));
  certo(sementes.every((s) => jogar(soAnda, s) !== 'vitoria'), 'o bot que só anda venceu: o exemplo não prova nada');
  certo(planos.every((r) => !r.erro), `a busca não venceu o jogo de exemplo: ${planos.find((r) => r.erro)?.erro}`);
  certo(planos.every((r) => r.acoes.length === r.passos && r.acoes[0].includes('esquerda')), 'o caminho não começa pela chave, que fica para trás');
  certo(planos.every((r) => r.passos < 600 && r.simulados < 60000), `caminho longo demais: ${planos.map((r) => `${r.passos} passos, ${r.simulados} simulados`)}`);
  // Pesos: com 1, o caminho é o mais curto; os outros trocam tempo de jogo por tempo de busca.
  const curto = procurar(jogo, jogo.novo(3), { peso: 1 }), normal = planos[2];
  const exato = procurar(jogo, jogo.novo(3), { peso: 0, limite: 4e6 }); // sem contar o que falta, ele testa tudo em ordem de tempo
  certo(curto.passos <= normal.passos && curto.passos === exato.passos && curto.simulados < exato.simulados, `peso 1 não deu o caminho mais curto: ${curto.passos}, ${normal.passos} e ${exato.passos} passos, com ${curto.simulados} e ${exato.simulados} simulados`);
  const fila = new Fila(), saiu = []; for (let k = 1; k <= 200; k++) fila.por({ nota: k * 73 % 211 }); while (fila.itens.length) saiu.push(fila.tirar().nota);
  certo(saiu.length === 200 && saiu.every((n, k) => !k || n >= saiu[k - 1]), 'a fila não devolveu os nós em ordem de nota');
  certo(resumir(['a', 'a', 'b', { x: 1 }, 'a']) === 'a 2, b 1, {"x":1} 1, a 1', `o plano em texto saiu errado: ${resumir(['a', 'a', 'b', { x: 1 }, 'a'])}`);
  // Folga: segurando cada ação por 0,25 s, quatro decisões por segundo, ainda dá para vencer.
  certo(sementes.every((s) => !provar(jogo, s, { segurar: 15 }).erro), 'o jogo de exemplo só fecha com reflexo de máquina');

  // As duas respostas de quando não acha: testou tudo, ou parou no limite.
  const semSaida = { ...jogo, acoes: () => ['nada', 'direita', 'esquerda'] };
  certo(procurar(semSaida, jogo.novo(1)).motivo === 'esgotou', 'em fase impossível, a busca não disse que testou tudo');
  certo(procurar(jogo, jogo.novo(1), { limite: 1000 }).motivo === 'limite', 'a busca passou do limite sem avisar');
  const semTempo = (e) => jogo.busca.chave({ ...e, t: 0 });
  certo(procurar(jogo, jogo.novo(3), { chave: semTempo }).motivo === 'esgotou', 'sem o ciclo na chave, a busca deveria perder a espera do raio; o texto ensina o contrário');
  // Chave grossa: em 4 passos o herói anda 0,4 bloco. Arredondando de 2 em 2 blocos e de meio em meio segundo, a jogada não muda a chave e é descartada.
  const grossa = (e) => jogo.busca.chave({ ...e, x: Math.round(e.x / 2) * 2, t: Math.floor(e.t % 2.1 * 2) / 2 });
  certo(procurar(jogo, jogo.novo(3), { segurar: 4 }).acoes && procurar(jogo, jogo.novo(3), { segurar: 4, chave: grossa }).motivo === 'esgotou', 'com a chave grossa, a busca deveria perder o caminho; o texto ensina o contrário');

  // Corredores de 1 casa, vistos de cima, com o corpo de 0,6: em uma jogada se anda 0,53. Com a chave de 0,5, o corpo não acerta a entrada da coluna, e uma fase simples parece impossível.
  const MAPA = ['########', '#......#', '#.##...#', '#......#', '#....#.#', '########'], cabe = (x, y) => [-0.3, 0.3].every((i) => [-0.3, 0.3].every((j) => MAPA[Math.floor(y + j)][Math.floor(x + i)] === '.'));
  const corredores = (casa) => ({ novo: () => ({ x: 1.5, y: 1.5 }), acoes: () => ['nada', 'direita', 'esquerda', 'cima', 'baixo'], fim: (e) => (e.x > 6 && e.y > 4 ? 'vitoria' : null),
    passo: (e, a) => { const x = e.x + ((a === 'direita') - (a === 'esquerda')) / 15, y = e.y + ((a === 'baixo') - (a === 'cima')) / 15; if (cabe(x, y)) Object.assign(e, { x, y }); },
    busca: { falta: (e) => (11 - e.x - e.y) * 15, chave: (e) => `${Math.round(e.x / casa)} ${Math.round(e.y / casa)}` } });
  certo(procurar(corredores(0.5), { x: 1.5, y: 1.5 }).motivo === 'esgotou' && !provar(corredores(0.35), 1).erro, 'nos corredores, a chave de 94% da jogada deveria perder o caminho, e a de dois terços, achar; o texto ensina isso');

  // Regra que não ajuda: cópia que divide dados, sorteio fora do estado.
  const fundo = { novo: () => ({ p: { x: 0 } }), acoes: () => ['nada', 'direita'], passo: (e, a) => { if (a === 'direita') e.p.x++; }, fim: (e) => (e.p.x > 50 ? 'vitoria' : null), busca: { falta: (e) => 50 - e.p.x, chave: (e) => `${e.p.x}` } };
  const venceu = (j) => { const escolher = botQueProcura(j)(); let e = j.novo(1); for (let i = 0; i < 200 && !j.fim(e); i++) e = proximo(e, j.passo(e, escolher([], e), DT)); return j.fim(e); };
  const queixa = (j) => { try { return String(venceu(j)); } catch (e) { return e.message; } };
  certo(queixa(fundo) === 'vitoria', `o estado com um objeto dentro não foi copiado por inteiro: ${queixa(fundo)}`);
  let sorte = 1;
  const solto = { ...fundo, passo: (e, a) => { sorte = sorte * 48271 % 2147483647; if (a === 'direita' && sorte % 2) e.p.x++; } }; // sorteio guardado fora do estado
  certo(queixa(solto).startsWith('o plano não se cumpriu') && provar(solto, 1).erro === QUEBROU, `regra que depende de algo fora do estado passou sem aviso: ${queixa(solto)}`);
  certo(queixa({ ...fundo, busca: { ...fundo.busca, copiar: (e) => ({ ...e }) } }).startsWith('a busca mexeu na partida'), 'cópia rasa de um estado com objeto dentro passou sem aviso');
  certo(queixa({ ...semSaida }).startsWith('testou tudo') && provar(semSaida, 1).erro?.startsWith('testou tudo'), 'o bot não disse por que não achou caminho');
  // O estado pode ser novo a cada passo, em vez de alterado.
  const puro = { ...fundo, passo: (e, a) => ({ p: { x: e.p.x + (a === 'direita') } }) };
  certo(queixa(puro) === 'vitoria', `regra que devolve um estado novo não avançou: ${queixa(puro)}`);
  console.log(`ok: 10 partidas vencidas por quem procura e nenhuma por quem só anda; ${resumir(planos[2].acoes)}`);
}

if (process.argv[1]?.endsWith('procurar.mjs')) {
  const args = process.argv.slice(2), valor = (k, p) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : p);
  if (args.includes('--teste')) await testar().catch((e) => { console.error(`FALHOU: ${e.message}`); process.exit(1); });
  else if (args[0] && !args[0].startsWith('--')) {
    const jogo = await import(pathToFileURL(resolve(args[0])).href), faltam = ['novo', 'acoes', 'passo', 'fim'].filter((f) => typeof jogo[f] !== 'function').concat(['falta', 'chave'].filter((f) => typeof jogo.busca?.[f] !== 'function').map((f) => `busca.${f}`));
    if (faltam.length) { console.error(`Não deu para usar ${args[0]}: não exporta ${faltam.join(', ')}. O que o módulo exporta está no começo deste arquivo.`); process.exit(2); }
    let falhas = 0;
    for (const semente of String(valor('semente', 1)).split(',').map(Number)) {
      const t = performance.now(), r = provar(jogo, semente, { ...(args.includes('--segurar') && { segurar: +valor('segurar') }), ...(args.includes('--limite') && { limite: +valor('limite') }) });
      const custo = `${r.simulados} passos simulados em ${((performance.now() - t) / 1000).toFixed(1)} s`;
      if (r.erro) falhas++;
      console.log(r.erro ? `semente ${semente}: ${r.erro} (${custo})` : `semente ${semente}: venceu em ${(r.passos * DT).toFixed(1)} s de jogo (${custo})\n  ${resumir(r.acoes)}`);
    }
    process.exit(falhas ? 1 : 0);
  } else console.log('node procurar.mjs ./jogo.mjs [--semente 1,2,3] [--segurar 8] [--limite 400000] | --teste');
}
