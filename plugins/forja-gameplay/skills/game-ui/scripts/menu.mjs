#!/usr/bin/env node
// A parte do menu que não depende do navegador: pilha de telas, para onde o direcional anda, repetição, lista longa, escala e opções.   Uso: node menu.mjs --teste

// trecho: pilha
/** Pilha de telas. Pausa, foco e trava do jogo saem daqui, e não de cada tela. aoMudar(camadas) desenha. */
export class Pilha {
  constructor(aoMudar = () => {}) { Object.assign(this, { camadas: [], livre: true, saindo: false, aoMudar }); }
  get topo() { return this.camadas.at(-1); }
  /** Nenhuma tela mexe na pausa sozinha. Fechado o menu, ela dura até soltarem o botão que o fechou: senão o pulo que estava no ar perde o botão que a pessoa ainda segura. */
  get pausado() { if (this.saindo) return true; return this.camadas.some((c) => c.pausa); }
  get visiveis() { return this.camadas.slice(this.camadas.findLastIndex((c) => !c.sobre)); }
  abrir(tela, { sobre = false, fixa = false, pausa = true, espera = 0, foco = null, aoCancelar, aoPedirPausa } = {}) {
    if (this.topo) this.topo.foco = foco;                                  // de onde a pessoa saiu
    this.camadas.push({ tela, sobre, fixa, pausa, espera, foco: null, aoCancelar, aoPedirPausa });   // espera: segundos sem aceitar botão, para a tela que abre sozinha
    this.livre = this.saindo = false;
    this.aoMudar(this);
  }
  voltar(confirmou = false) {
    if (!this.topo || this.topo.fixa) return void this.topo?.aoPedirPausa?.();   // B e Esc na tela fixa em que se joga, como uma mesa de cartas
    const c = this.camadas.pop();
    this.saindo = c.pausa && !this.camadas.length;
    this.aoMudar(this);
    if (!confirmou) c.aoCancelar?.();
  }
  /** "Jogar" no título (fecha até a tela fixa), "Continuar" na pausa e troca de fase. Pergunta aberta conta como cancelada. */
  fecharTudo() {
    this.saindo = this.pausado;
    const fechadas = this.camadas.splice(0);
    if (fechadas.length) this.aoMudar(this);
    for (const c of fechadas) c.aoCancelar?.();
  }
  /** A cada quadro. O jogo só lê a entrada com livre em true: o B que fechou o menu precisa ser solto antes. */
  quadro(botaoApertado) { if (!this.camadas.length && !botaoApertado) { this.livre = true; this.saindo = false; } }
}
// fim: pilha

// trecho: vizinho
/** Para onde o direcional leva o foco. caixas: o getBoundingClientRect() de cada botão. Devolve o índice, ou o próprio quando não há nada daquele lado. */
export function vizinho(caixas, atual, [dx, dy]) {
  const a = caixas[atual];
  if (!a) return caixas.length ? 0 : -1;                                   // o foco se perdeu: volta ao primeiro
  let melhor = atual, menor = Infinity;
  caixas.forEach((b, i) => {
    const vx = b.x + b.width / 2 - a.x - a.width / 2, vy = b.y + b.height / 2 - a.y - a.height / 2;
    const frente = vx * dx + vy * dy;
    if (i === atual || frente <= 1) return;
    // Distância de lado entre as bordas, e não entre os centros: botão largo embaixo de coluna estreita continua sendo "embaixo".
    const lado = dx ? Math.max(0, Math.abs(vy) - (a.height + b.height) / 2) : Math.max(0, Math.abs(vx) - (a.width + b.width) / 2);
    const custo = frente + lado * 3;
    if (custo < menor) { menor = custo; melhor = i; }
  });
  return melhor;
}
// fim: vizinho

// trecho: repetir
/** Segurar o direcional: anda uma vez, espera 0,4 s e repete 10 vezes por segundo. */
export class Repetir {
  constructor(atraso = 0.4, cada = 0.1) { Object.assign(this, { atraso, cada, direcao: '', espera: 0 }); }
  passo(direcao, dt) {
    if (direcao !== this.direcao) { this.direcao = direcao; this.espera = this.atraso; return !!direcao; }
    this.espera -= dt;
    if (!direcao || this.espera > 0) return false;
    this.espera += this.cada;
    return true;
  }
}
// fim: repetir

// trecho: janela
/** Quais linhas de uma lista longa existem na página. Todas têm a mesma altura. */
export function janela(total, altura, rolagem, visivel, folga = 2) {
  const de = Math.max(0, Math.floor(rolagem / altura) - folga);
  return { de, ate: Math.min(total, Math.ceil((rolagem + visivel) / altura) + folga), inteira: total * altura };
}
/** Rolagem que deixa o item i inteiro à vista, mexendo o mínimo. */
export const rolarAte = (i, altura, rolagem, visivel) => Math.min(i * altura, Math.max(rolagem, (i + 1) * altura - visivel));
// fim: janela

// trecho: unidade
/** Pixels de CSS por unidade da interface. No celular é 1 (o CSS já vem em pontos); no monitor, o desenho de 1280x720 cresce até encostar. */
export function unidade(largura, altura, opcao = 1) {
  const maior = Math.max(largura, altura), menor = Math.min(largura, altura);
  return Math.min(Math.max(1, Math.min(maior / 1280, menor / 720)) * opcao, menor / 320);   // a opção "interface grande" não expulsa botões
}
// fim: unidade

// trecho: opcoes
/** Opções que valem na hora, sobrevivem ao fechar e aguentam arquivo velho. regras: { volume: [80, 0, 100], tremor: [true] } */
export class Opcoes {
  /** guarda é uma função: com o armazenamento bloqueado, só escrever "localStorage" já lança erro. */
  constructor(regras, guarda = () => localStorage, chave = 'opcoes') {
    Object.assign(this, { regras, guarda, chave, ouvintes: {}, valores: {} });
    let lido = {};
    try { lido = JSON.parse(guarda().getItem(chave)) ?? {}; } catch { /* armazenamento bloqueado no iframe do portal, ou texto estragado: padrões */ }
    for (const k in regras) this.valores[k] = this.aceitar(k, lido[k]);
  }
  aceitar(k, v) {
    const [padrao, min, max] = this.regras[k];
    if (typeof v !== typeof padrao || Number.isNaN(v)) return padrao;
    return min === undefined ? v : Math.min(max, Math.max(min, v));
  }
  ouvir(k, fn) { this.ouvintes[k] = fn; fn(this.valores[k]); }              // aplica já o valor salvo, antes da primeira tela
  mudar(k, v) { this.valores[k] = this.aceitar(k, v); this.ouvintes[k]?.(this.valores[k]); }
  salvar() { try { this.guarda().setItem(this.chave, JSON.stringify(this.valores)); return true; } catch { return false; } } // ao fechar a tela e em visibilitychange
}
// fim: opcoes

async function testar() {
  const { default: certo } = await import('node:assert/strict');
  const p = new Pilha();
  p.abrir('jogo-pausado'); p.abrir('opcoes', { foco: 'botao-opcoes' });
  certo.equal(p.visiveis.length, 1, 'a tela nova não cobriu a de baixo');
  p.voltar();
  certo.ok(p.pausado, 'fechar as opções despausou o jogo com o menu de pausa ainda aberto');
  certo.equal(p.topo.foco, 'botao-opcoes', 'voltar perdeu o botão de origem');
  let cancelou = 0;
  p.abrir('apagar?', { sobre: true, aoCancelar: () => cancelou++ });
  certo.deepEqual(p.visiveis.map((c) => c.tela), ['jogo-pausado', 'apagar?'], 'a janela escondeu a tela de baixo');
  p.voltar(); certo.equal(cancelou, 1, 'fechar a pergunta com B não cancelou');
  p.abrir('apagar?', { sobre: true, aoCancelar: () => cancelou++ }); p.voltar(true); certo.equal(cancelou, 1, 'confirmar também cancelou');
  p.voltar(); p.quadro(true); certo.ok(!p.livre && p.pausado, 'o jogo voltou com o botão ainda apertado');
  p.quadro(false); certo.ok(p.livre && !p.pausado, 'o jogo não voltou depois de soltar o botão');
  p.abrir('titulo', { fixa: true, pausa: false }); p.voltar(); certo.ok(p.topo && !p.pausado, 'B fechou a tela de título, ou ela pausou o jogo');
  p.abrir('sair?', { sobre: true, aoCancelar: () => cancelou++ }); p.fecharTudo();
  certo.ok(!p.topo && cancelou === 2, 'o botão Jogar não fechou a tela de título, ou deixou uma pergunta sem resposta');

  const D = { baixo: [0, 1], cima: [0, -1], direita: [1, 0], esquerda: [-1, 0] };
  // Três botões em cima, um largo embaixo e, no canto, um de voltar.
  const c = [[0, 0, 100, 50], [110, 0, 100, 50], [220, 0, 100, 50], [0, 60, 320, 50], [250, 200, 60, 40]].map(([x, y, width, height]) => ({ x, y, width, height }));
  certo.equal(vizinho(c, 0, D.direita), 1, 'direita pulou um botão');
  certo.equal(vizinho(c, 0, D.baixo), 3, 'o botão largo de baixo ficou fora do caminho');
  certo.equal(vizinho(c, 2, D.baixo), 3, 'o direcional pulou o botão largo e foi direto ao do canto');
  certo.equal(vizinho(c, 3, D.baixo), 4, 'o botão do canto é inalcançável');
  certo.equal(vizinho(c, 0, D.cima), 0, 'na borda, o foco foi parar em outro lugar');
  certo.equal(vizinho(c, -1, D.baixo), 0, 'com o foco perdido, o controle ficou sem saída');
  certo.equal(vizinho([], 0, D.baixo), -1, 'tela sem botão quebrou a navegação');

  const contar = (fps, s) => { const r = new Repetir(); let n = 0; for (let i = 0; i < fps * s; i++) n += r.passo('baixo', 1 / fps); return n; };
  for (const fps of [30, 60, 144]) certo.equal(contar(fps, 1.05), 8, `segurar 1 s a ${fps} quadros por segundo não deu 8 passos`);
  const r = new Repetir(); r.passo('baixo', 0.016); certo.ok(!r.passo('', 0.016) && !r.passo('', 9), 'soltou o direcional e o foco continuou andando');

  const j = janela(1000, 48, 24000, 480);
  certo.ok(j.ate - j.de <= 14 && j.de <= 500 && j.ate >= 510 && j.inteira === 48000, `a lista criou nó demais ou deixou buraco: ${JSON.stringify(j)}`);
  certo.deepEqual([janela(3, 48, 0, 480).ate, janela(0, 48, 0, 480).ate], [3, 0], 'lista curta passou do fim');
  certo.deepEqual([rolarAte(0, 48, 900, 480), rolarAte(20, 48, 0, 480), rolarAte(5, 48, 0, 480)], [0, 528, 0], 'o item marcado ficou fora da vista, ou a lista pulou sem precisar');

  certo.deepEqual([unidade(1280, 720), unidade(390, 844), unidade(844, 390), unidade(3440, 1440)], [1, 1, 1, 2], 'a escala saiu do combinado');
  certo.ok(390 / unidade(390, 844, 1.5) >= 320, 'a opção de interface grande expulsou os botões da tela');

  const guarda = { dados: {}, getItem(k) { return this.dados[k] ?? null; }, setItem(k, v) { this.dados[k] = v; } }, regras = { volume: [80, 0, 100], legenda: [true] };
  const a = new Opcoes(regras, () => guarda), ouvido = [];
  a.ouvir('volume', (v) => ouvido.push(v)); a.mudar('volume', 35); a.mudar('legenda', false);
  certo.deepEqual(ouvido, [80, 35], 'mudar a opção não valeu na hora'); certo.deepEqual(guarda.dados, {}, 'gravou a cada passo do controle deslizante');
  certo.ok(a.salvar()); certo.deepEqual(new Opcoes(regras, () => guarda).valores, { volume: 35, legenda: false }, 'a opção não sobreviveu ao fechar');
  guarda.dados.opcoes = '{"volume":900,"legenda":"sim","velha":1}'; certo.deepEqual(new Opcoes(regras, () => guarda).valores, { volume: 100, legenda: true }, 'opção salva por outra versão quebrou a tela');
  const bloqueada = () => { throw new Error('SecurityError'); };
  certo.ok(new Opcoes(regras, bloqueada).valores.volume === 80 && !new Opcoes(regras, bloqueada).salvar() && new Opcoes(regras).valores.volume === 80, 'armazenamento bloqueado derrubou o jogo');
  console.log('ok: pilha, direcional, repetição, lista longa, escala e opções conferidos');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('menu.mjs')) {
  if (argv.includes('--teste')) await testar().catch((e) => { console.error(`${e.message}\nFALHOU: ${e.message.split('\n')[0]}`); process.exit(1); }); else console.log('node menu.mjs --teste');
}
