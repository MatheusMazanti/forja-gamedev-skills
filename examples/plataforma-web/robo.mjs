// Um jogador automático. Usa a própria simulação para testar alguns pulos à frente e escolhe o caminho mais curto até o próximo alvo.
import { PASSO, CAO, BLOCO } from './src/ajustes.js';
import { novaPartida, passo } from './src/sim.js';

const entrada = (direcao, apertou = false, segura = false) => ({ direcao, apertou, segura });
const NADA = entrada(0);
const copiar = (e) => ({
  ...e, cao: { ...e.cao }, volta: { ...e.volta }, pegas: [...e.pegas], acesos: [...e.acesos],
  inimigos: e.inimigos.map((i) => ({ ...i })), eventos: [],
});

/** O que dá para fazer de pé: andar um pouco, esperar ou pular. `faz(n)` devolve a entrada do passo n da jogada. */
function jogadas(reacao) {
  const lista = [
    { minimo: 8, faz: () => entrada(1) }, { minimo: 8, faz: () => entrada(-1) }, { minimo: 20, faz: () => NADA },
  ];
  for (const segura of [2, 40]) {
    for (const [direcao, solta] of [[1, 99], [1, 22], [1, 12], [0, 0], [-1, 99], [-1, 16]]) {
      const faz = (n) => (n < reacao ? NADA : entrada(n - reacao < solta ? direcao : 0, n === reacao, n - reacao < segura));
      lista.push({ minimo: reacao + 2, faz });
    }
  }
  return lista;
}

/** Ficar parado aqui por meio segundo não assusta o cão? Sem isto, o robô pega a moeda e fica preso na frente do caracol. */
function seguro(e, mapa) {
  const q = copiar(e);
  for (let i = 0; i < 30; i++) passo(q, mapa, NADA, PASSO);
  return !q.sumido;
}

/**
 * Joga a fase inteira. reacao: passos que ele para e olha antes de cada pulo (15 é um quarto de segundo). moedas: busca todas?
 * Devolve o estado final, as entradas de cada passo e, se não achou caminho, onde travou.
 */
export function jogar(mapa, { reacao = 0, moedas = false } = {}) {
  let e = novaPartida(mapa);
  const entradas = Array(90).fill(NADA), opcoes = jogadas(reacao);
  for (const nada of entradas) passo(e, mapa, nada, PASSO);
  const alvos = mapa.salas.map((s) => {
    const x = Math.min(s.x1, mapa.fim.x + 1);
    return { nome: `fim da sala ${s.nome}`, x, feito: (q) => q.fim || (q.cao.x >= x - 1 && q.cao.noChao) };
  });
  if (moedas) mapa.moedas.forEach((m, k) => alvos.push({
    nome: `moeda no bloco ${Math.floor(m.x / BLOCO)}`, x: m.x - 1, feito: (q) => q.pegas[k] && (q.fim || (q.cao.noChao && seguro(q, mapa))),
  }));
  for (const alvo of alvos.sort((a, b) => a.x - b.x)) {
    if (alvo.feito(e)) continue;
    const achado = procurar(e, mapa, alvo, opcoes);
    if (!achado) return { e, entradas, travou: alvo.nome };
    e = achado.e; entradas.push(...achado.entradas);
  }
  return { e, entradas };
}

/** Busca A*: abre primeiro o estado com o menor tempo gasto mais o tempo que falta, correndo em linha reta. */
function procurar(inicio, mapa, alvo, opcoes) {
  const abertos = [{ e: inicio, custo: 0, nota: 0, de: null, entradas: [] }], vistos = new Set();
  while (abertos.length && vistos.size < 6000) {
    const no = abertos.splice(abertos.reduce((k, a, i) => (a.nota < abertos[k].nota ? i : k), 0), 1)[0];
    if (alvo.feito(no.e)) {
      const partes = [];
      for (let n = no; n; n = n.de) partes.unshift(...n.entradas);
      return { e: no.e, entradas: partes };
    }
    const { cao, noite, moedas, inimigos } = no.e;
    const chave = [Math.round(cao.x / 6), Math.round(cao.y / 6), noite, inimigos.map((i) => +(i.tonto > 0)).join(''), Math.floor(no.custo / 40), moedas].join();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    for (const { minimo, faz } of opcoes) {
      const e = copiar(no.e), entradas = [];
      do {
        entradas.push(faz(entradas.length));
        passo(e, mapa, entradas.at(-1), PASSO);
      } while (!e.sumido && !e.fim && entradas.length < 200 && (entradas.length < minimo || !e.cao.noChao));
      if (e.sumido || entradas.length === 200) continue;
      const custo = no.custo + entradas.length, falta = Math.abs(alvo.x - e.cao.x) / CAO.velocidade * 60;
      abertos.push({ e, custo, nota: custo + falta * 1.5, de: no, entradas });
    }
  }
  return null;
}
