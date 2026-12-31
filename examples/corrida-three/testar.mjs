// Prova a corrida sem tela e sem instalar nada: node testar.mjs. Sai com código 1 se algo quebrar.
import { CARRO, andar, novoCarro } from './src/sim/carro.js';
import { MEIA, MURO, PISTA, POCAS, agua, ponto, projetar } from './src/sim/pista.js';
import { LUZ, PASSO, VOLTAS, colocacao, fantasmaEm, novaCorrida, passo, relogio } from './src/sim/corrida.js';
import { pilotar, pilotarDerrapando } from './src/sim/pilotos.js';
import { PassoFixo } from './src/laco.js';
import { Automatica } from './src/visual/automatica.js';
import { PADRAO, comTracado, gravar, ler, voltaValida } from './src/guarda.js';
import { TEXTOS, escolherIdioma, tempoEscrito } from './src/textos.js';

let falhas = 0; const certo = (ok, nome, detalhe = '') => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}${detalhe && ` (${detalhe})`}`); if (!ok) falhas++; };
const media = (l) => l.reduce((a, b) => a + b, 0) / l.length, s = (v) => v.toFixed(2), sozinho = (e) => { for (const c of e.carros.slice(1)) c.habilidade = 0.01; return e; };
/** O que nunca pode acontecer, conferido a cada passo. */
function regra(e) {
  for (const c of e.carros) {
    if (![c.x, c.z, c.ang, c.vx, c.vz, c.giro, c.luz, c.turbo, c.andou].every(Number.isFinite)) return 'número que não é número';
    if (Math.abs(projetar(c.x, c.z, c.i).lado) > MURO - 0.6) return `carro do outro lado da proteção, em s ${c.s.toFixed(0)}`;
    if (c.luz < 0 || c.luz > 1 || c.turbo < 0 || c.turbo > LUZ.segundos + 1e-9) return 'luz ou impulso fora da faixa';
    if (Math.hypot(c.vx, c.vz) > 90) return 'mais de 320 km/h';
  }
  return null;
}
/** Põe o jogador em um ponto da pista, virado em relação a ela, com os outros parados longe. */
function posto(m, lado, vira, estado = {}) { const e = sozinho(novaCorrida()), c = e.carros[0], [x, z, ang] = ponto(m, lado), p = projetar(x, z, Math.round(m / PISTA.passo));
  e.tempo = 0; Object.assign(c, { x, z, ang: ang + vira, i: p.i, s: p.s, lado: p.lado, andou: p.s - PISTA.total }, estado); return e; }
/** Joga até o fim com um piloto. ver(e) roda depois de cada passo. */
function jogar(piloto, { limite = 260, preparar = (e) => e, ver = () => {} } = {}) {
  const e = preparar(novaCorrida()), recados = []; let erro = null;
  while (!e.fim && e.tempo < limite && !erro) { passo(e, piloto(e.carros[0], e)); recados.push(...e.eventos.splice(0)); erro = regra(e); ver(e); }
  return { e, recados, erro, voltas: e.carros[0].voltas };
}

// --- Pista
const raio = 1 / Math.max(...PISTA.k.map(Math.abs)); let perto = 1e9;
for (let i = 0; i < PISTA.n; i++) for (let j = i + 40; j < PISTA.n - Math.max(0, 40 - i);
  j++) perto = Math.min(perto, Math.hypot(PISTA.x[i] - PISTA.x[j], PISTA.z[i] - PISTA.z[j]));
certo(raio > MURO + 4 && perto > 2 * MURO + 6, 'a pista fecha sem se cruzar, e nenhuma curva é mais fechada que ela mesma', `${PISTA.total.toFixed(0)} m, raio mínimo de ${raio.toFixed(0)} m`);
certo([0, 333, 900, 1500].every((m) => { const [x, z] = ponto(m, 3), p = projetar(x, z, Math.round(m / PISTA.passo) % PISTA.n);
      return Math.abs(p.s - m) < 0.3 && Math.abs(p.lado - 3) < 0.1; }), 's e lado viram ponto no mundo e voltam');
certo(POCAS.every(([m, l]) => agua(m, l) === 1) && POCAS.every(([m, l]) => agua(m, -Math.sign(l || 1) * (MEIA - 0.4)) < 0.5),
  'toda poça tem água no meio e deixa um lado seco para quem não quer arriscar', `${POCAS.length} poças`);

// --- Carro
const reta = novoCarro(); let zeroCem = 0; while (reta.vx < 100 / 3.6) { andar(reta, { gas: 1, freio: 0, direcao: 0, mao: false }, 1, PASSO); zeroCem += PASSO; }
certo(zeroCem > 1.5 && zeroCem < 4 && Math.abs(reta.z) < 1e-9, 'de 0 a 100 em linha reta', `${s(zeroCem)} s`);
const junta = (molhado) => { const e = posto(POCAS[3][0] - 8, molhado ? POCAS[3][1] : 4, 0.4), c = e.carros[0]; let t = 0;
  for (; t < 0.5; t += PASSO) { c.vx = 22; c.vz = -9; passo(e, { gas: 1, freio: 0, direcao: 0, mao: false }); } return c.luz / t; };
const seco = junta(false), naPoca = junta(true); certo(naPoca > seco * 2.5 && seco > 0.1, 'derrapar na poça junta mais luz que no seco', `${s(naPoca)} contra ${s(seco)} por segundo; cheio é 1`);

// --- Corrida inteira
const cuidadoso = jogar((c) => pilotar(c, { habilidade: 0.95 })), ousado = jogar((c) => pilotarDerrapando(c));
for (const [nome, r] of [['que não derrapa', cuidadoso], ['que derrapa', ousado]]) certo(!r.erro && r.voltas.length === VOLTAS && r.voltas.every((v) => v >= 40 && v <= 60),
  `o robô ${nome} fecha as ${VOLTAS} voltas, cada uma entre 40 e 60 s`, r.erro ?? `${r.voltas.map(s).join(', ')}; chega em ${colocacao(r.e)}º`);
const limpo = jogar((c) => pilotar(c, { habilidade: 1 }), { preparar: sozinho }), drift = jogar((c) => pilotarDerrapando(c), { preparar: sozinho });
certo(media(drift.voltas) < media(limpo.voltas) * 0.96, 'derrapar compensa: sozinho na pista, o robô que derrapa é pelo menos 4% mais rápido', `${s(media(drift.voltas))} contra ${s(media(limpo.voltas))} s`);
certo(cuidadoso.e.carros.slice(1).every((c) => c.voltas.length >= VOLTAS - 1 && c.voltas.every((v) => v > 40 && v < 62)), 'os três adversários também correm',
  cuidadoso.e.carros.slice(1).map((c) => `${c.nome} ${s(Math.min(...c.voltas))}`).join(', '));
const apagou = [...cuidadoso.recados, ...ousado.recados, ...drift.recados].filter((r) => r.tipo === 'batida' && r.perdeu > 0.1).length;
const muro = posto(100, 6.8, 0.6, { vx: 30, luz: 0.8 }); for (let i = 0; i < 40; i++) passo(muro, { gas: 1, freio: 0, direcao: 0, mao: false });
const pancada = muro.eventos.find((r) => r.tipo === 'batida');
certo(pancada?.perdeu > 0.7 && muro.carros[0].luz < 0.1 && Math.hypot(muro.carros[0].vx, muro.carros[0].vz) < 26, 'bater apaga a luz e custa velocidade', `aconteceu ${apagou} vezes com os robôs`);

// --- Passo fixo: o mesmo jogo em qualquer tela
const filmar = (fps) => { let e = novaCorrida(), n = 0; const alvo = 60 / PASSO, laco = new PassoFixo(() => { if (n++ < alvo) passo(e, pilotarDerrapando(e.carros[0]));
      }, () => { e.eventos.length = 0; }, PASSO); while (n < alvo) laco.quadro(1 / fps); return JSON.stringify(e); };
const [a30, a60, a144] = [30, 60, 144].map(filmar); certo(a30 === a60 && a60 === a144, '60 s de corrida terminam idênticos a 30, 60 e 144 quadros por segundo', `${a60.length} letras de estado`);

// --- Ninguém quebra o jogo
const sorteio = (n) => () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; }; let quebra = null, longe = 0;
for (let i = 1; i <= 24 && !quebra; i++) {
  const r = sorteio(i); let cmd = {}, troca = 0; // metade aperta ao acaso, metade segura o botão como gente
  const j = jogar(() => { if (--troca <= 0) { troca = i % 2 ? 6 : 40 + r() * 160;
        cmd = { gas: r() < 0.8 ? 1 : 0, freio: r() < 0.15 ? 1 : 0, direcao: r() * 2 - 1, mao: r() < 0.25 }; } return cmd; }, { limite: 45 });
  quebra = j.erro && `semente ${i}: ${j.erro}`; longe = Math.max(longe, j.e.carros[0].andou);
}
certo(!quebra && longe > 150, '24 robôs sem noção, de 45 s cada: ninguém sai do mundo nem vira NaN', quebra ?? `o mais longe andou ${longe.toFixed(0)} m`);
const marcha = posto(30, 0, 0); marcha.carros[0].andou = 30; for (let t = 0; t < 40; t += PASSO) { marcha.carros[0].preso = 0;
  passo(marcha, { gas: 0, freio: 1, direcao: 0, mao: false }); }
certo(marcha.carros[0].voltas.length === 0 && marcha.carros[0].andou < 0, 'dar ré não conta volta', `andou ${marcha.carros[0].andou.toFixed(0)} m`);
const saiu = [[Math.PI / 2, 0, 1], [Math.PI, 8, 0]].map(([vira, vx, gas]) => { const e = posto(200, 7.9, vira, { vx }), c = e.carros[0], de = c.andou;
    for (let t = 0; t < 5; t += PASSO) passo(e, { gas, freio: 0, direcao: 0, mao: false }); return e.eventos.some((r) => r.tipo === 'reboque') || c.andou - de > 8; });
certo(saiu.every(Boolean), 'quem encalha na proteção ou fica de costas volta para a corrida em até 5 s');

// --- Fantasma
const desvios = [], caminho = [], gravada = jogar((c) => pilotarDerrapando(c),
  { preparar: sozinho, ver: (e) => { const c = e.carros[0]; if (c.cruzou !== null && c.chegou === null) caminho.push([c.voltas.length, relogio(e), c.x, c.z]); } }),
  { volta } = gravada.e, qual = gravada.voltas.indexOf(volta.tempo);
for (const [n, t, x, z] of caminho) if (n === qual && t < volta.tempo) { const f = fantasmaEm(volta, t); desvios.push(Math.hypot(f.x - x, f.z - z)); }
desvios.sort((x, y) => x - y);
certo(desvios.length > 4000 && desvios[Math.floor(desvios.length * 0.99)] < 0.1 && desvios.at(-1) < 0.8, 'o fantasma repete a melhor volta',
  `a menos de ${(desvios[Math.floor(desvios.length * 0.99)] * 100).toFixed(0)} cm de onde o carro passou em 99% dela; ${(desvios.at(-1) * 100).toFixed(0)} cm no pior instante`);
certo(volta.tempo === Math.min(...gravada.voltas) && fantasmaEm(volta, volta.tempo) === null && fantasmaEm(null, 3) === null, 'ele é o da volta mais rápida e some ao chegar');
const caixa = new Map(), onde = { getItem: (k) => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, v) };
gravar({ ...PADRAO, idioma: 'en', volta: comTracado(volta) }, onde); const lido = ler(onde);
certo(JSON.stringify(lido.volta) === JSON.stringify(comTracado(volta)) && lido.idioma === 'en', 'recorde e fantasma sobrevivem a fechar o jogo',
  `${(caixa.get('lusco-fusco').length / 1024).toFixed(1)} KB`);
const estragos = ['{', 'null', '{"versao":1,"volta":{"tempo":1}}', JSON.stringify({ versao: 1, volta: { ...comTracado(volta), tracado: 1 } }),
  JSON.stringify({ versao: 1, volta: { ...comTracado(volta), traco: [[1, 2, null]] } })];
certo(estragos.every((v) => ler({ getItem: () => v }).volta === null) && ler({ getItem() { throw new Error('bloqueado'); } }).som === true,
  'arquivo estragado, de outro traçado ou bloqueado: o jogo abre sem recorde');
const futuro = ler({ getItem: () => '{"versao":9}' }); certo(futuro.futuro && !gravar(futuro, onde) && voltaValida(ler(onde).volta),
  'arquivo de uma versão mais nova não é apagado');

// --- Qualidade automática: ms(nivel) é quanto cada aparelho leva por quadro
const aparelho = (comeco, ms) => { let trocas = 0; const a = new Automatica(comeco, 2, () => trocas++);
  for (let t = 0, i = 0; t < 60000; i++) { const q = ms(a.nivel) * (i % 9 ? 1 : 1.05); t += q; a.quadro(q); } return [a.nivel, trocas].join(); };
certo(aparelho(1, () => 16.7) === '2,1' && aparelho(1, () => 38) === '0,1' && aparelho(1, (n) => [16.7, 16.7, 30][n]) === '1,2' && aparelho(0,
    (n) => [16.7, 26, 60][n]) === '0,2', 'a qualidade sobe no aparelho forte, desce no fraco e não fica indo e voltando');

// --- Textos
certo(Object.keys(TEXTOS.pt).join() === Object.keys(TEXTOS.en).join() && Object.values(TEXTOS).every((t) => Object.entries(t).every(([k, v]) => v || k === 'ord')),
  'português e inglês têm as mesmas frases', `${Object.keys(TEXTOS.pt).length} de cada`);
certo(escolherIdioma(['fr-FR', 'pt-PT']) === 'pt' && escolherIdioma(['de']) === 'en' && tempoEscrito(59.999) === '1:00,00' && tempoEscrito(46.5, 'en') === '0:46.50',
  'idioma do navegador e hora escrita');
certo(CARRO.aderencia <= 1.7, 'aderência na faixa em que o passo de 1/120 s não treme');

console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.'); process.exitCode = falhas ? 1 : 0;
