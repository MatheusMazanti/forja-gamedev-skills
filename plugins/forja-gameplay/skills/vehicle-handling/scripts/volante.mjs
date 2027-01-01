#!/usr/bin/env node
// Direção na web: a tecla enche o volante aos poucos, o analógico é fino perto do centro, e o volante de toque nasce sob o dedo.
// Fica por cima da Entrada de input-handling, que cuida de teclas presas, foco, menu, pausa e do segundo dedo.
// Uso: node volante.mjs --teste   (a conta em Node e, no Chromium, tecla e dedo de verdade dirigindo a página de assets/laco.mjs)
const limitar = (v, m) => Math.max(-m, Math.min(m, v));

// trecho: volante
/** Para new Entrada(7, { acoes: DIRIGIR }). Os gatilhos ficam de fora: valem de 0 a 1, e quem os lê é o Volante. */
export const DIRIGIR = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'freio', KeyS: 'freio', ArrowLeft: 'esquerda', KeyA: 'esquerda', ArrowRight: 'direita', KeyD: 'direita', Space: 'mao', ShiftLeft: 'mao',
  Pad14: 'esquerda', Pad15: 'direita', Pad0: 'mao', Pad5: 'mao', Escape: 'pausar', KeyP: 'pausar', Pad9: 'pausar',
};
/** Metade esquerda é o volante; à direita, freio e freio de mão. O gás é sozinho: sobra um polegar para derrapar. */
export const TELA_DE_VOLANTE = `<style>
  #toque { position: fixed; inset: 0; display: none; grid-template-columns: 2fr 1fr 1fr; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  @media (any-pointer: coarse) { #toque { display: grid; } }
  #toque b { display: grid; place-content: end center; padding-bottom: max(24px, env(safe-area-inset-bottom)); font: 20px system-ui, sans-serif; color: rgb(255 255 255 / 0.6); }
</style>
<div id="toque"><b data-acao="mover">volante</b><b data-acao="freio">freio</b><b data-acao="mao">derrapar</b></div>`;

/** Menos resposta perto do centro, a mesma no fim: corrige a reta sem perder a curva fechada. */
export const curva = (v, expoente) => Math.sign(v) * Math.abs(v) ** expoente;

export class Volante {
  /** ida e volta: quanto o volante anda por segundo quando a tecla aperta e quando solta. curso: pixels do centro ao fim no toque. */
  constructor(entrada, { ida = 4.2, volta = 8, curso = 58 } = {}) { Object.assign(this, { entrada, ida, volta, curso, tecla: 0, dedo: 0 }); }
  /** A mesma área de entrada.ligarToque(), e depois dela. */
  ligarToque(area) {
    area.addEventListener('pointerdown', (e) => { if (this.entrada.alavanca.dedo === `dedo${e.pointerId}`) this.dedo = 0; }); // o centro é onde o dedo encostou
    area.addEventListener('pointermove', (e) => {
      const { alavanca } = this.entrada; if (alavanca.dedo !== `dedo${e.pointerId}`) return;
      const x = (e.clientX - alavanca.x) / this.curso; this.dedo = limitar(x, 1);
      if (Math.abs(x) > 1) alavanca.x = e.clientX - Math.sign(x) * this.curso; // passou do fim: o centro vem junto, e voltar responde na hora
    });
    return this;
  }
  /** Uma vez por quadro, depois de entrada.lerControle(). O resultado vai para comandar(), de carro.mjs. */
  ler(dt) {
    const e = this.entrada, quer = Number(e.segura('direita')) - Number(e.segura('esquerda'));
    this.tecla += limitar(quer - this.tecla, (quer && quer * this.tecla >= 0 ? this.ida : this.volta) * dt);
    const comDedo = e.livre() && e.seguradas.has(e.alavanca.dedo), toque = e.aparelho === 'toque', gatilho = (n) => (e.livre() ? puxado(n) : 0);
    const freio = Math.max(Number(e.segura('freio')), gatilho(6)), gas = Math.max(Number(e.segura('gas')), gatilho(7), Number(toque && e.livre() && !freio));
    const direcao = comDedo ? curva(this.dedo, 1.3) : this.tecla || (e.livre() ? curva(e.vetor[0], 1.4) : 0);
    return { gas, freio, direcao, mao: e.segura('mao') };
  }
}
/** Um gatilho do controle, de 0 a 1: 6 é o esquerdo, e 7, o direito. */
function puxado(n) {
  let todos = [];
  try { todos = [...navigator.getGamepads()]; } catch { /* iframe sem allow="gamepad": segue sem controle */ }
  return Math.max(0, ...todos.filter((g) => g?.mapping === 'standard').map((g) => g.buttons[n].value));
}
// fim: volante

/** A conta, sem navegador: a mesma Entrada, com as teclas postas à mão. */
async function testarConta(certo) {
  const { Entrada } = await import('../../input-handling/scripts/entrada.mjs'), { novo, passo, comandar } = await import('./carro.mjs');
  const teclar = (roda, segundos) => { const e = new Entrada(7, { acoes: DIRIGIR, livre: () => true }), v = new Volante(e, roda), c = { ...novo(), vx: 150 / 3.6 }; let maior = 0; e.apertar('KeyD'); for (let i = 0; i < 60; i++) { if (i === Math.round(segundos * 60)) e.seguradas.clear(); const m = v.ler(1 / 60); maior = Math.max(maior, m.direcao); passo(c, comandar(c, m)); } return { maior, graus: c.ang * 180 / Math.PI, fim: v.tecla }; };
  const toque = teclar({}, 0.1), seco = teclar({ ida: 1e9, volta: 1e9 }, 0.1), todo = teclar({}, 0.5);
  certo(Math.abs(toque.maior - 0.42) < 0.01 && todo.maior === 1 && toque.fim === 0 && toque.graus < seco.graus * 0.65, `um toque de 0,1 s na tecla, a 150 km/h, deveria virar pouco: ${toque.graus.toFixed(1)}°, contra ${seco.graus.toFixed(1)}° sem a rampa; o volante foi a ${toque.maior.toFixed(2)}`);
  const e = new Entrada(7, { acoes: DIRIGIR, livre: () => true }), v = new Volante(e); e.vetor = [0.5, 0]; const meio = v.ler(1 / 60).direcao; e.vetor = [-1, 0]; certo(Math.abs(meio - 0.379) < 0.001 && v.ler(1 / 60).direcao === -1, `meio analógico deveria virar 38% e o fundo, tudo: ${meio.toFixed(3)}`);
  return { toque, seco };
}
/** Tecla e dedo mandados pelo próprio Chromium, na tela deitada de 800 x 400: 0 a 400 é o volante; 400 a 600, o freio; 600 a 800, o freio de mão. */
async function dirigir(p, certo) {
  const ler = (o) => p.ler(`jogo.${o}`), volante = () => p.ler('jogo.volante.ler(0).direcao');
  /** Com as teclas já apertadas, põe o carro na largada e o rival a meia volta, a uns 30 s, e espera a condição. Quem vira pede andou < 20: sem direção nenhuma, o carro bate e gira sozinho mais adiante. Tudo no mesmo pedido: entre dois, o jogo anda, e em máquina ocupada o carro já estaria encostado no muro. */
  const daLargada = async (condicao, vx = 0, ms = 15000) => {
    await p.ler(`import('/vehicle-handling/scripts/pista.mjs').then(({ largar }) => { window.largou = 0; window.porNaLargada = (vx) => { Object.assign(jogo.carro, largar(jogo.pista, 0, 0, vx)); Object.assign(jogo.rival, largar(jogo.pista, jogo.pista.total / 2)); window.antes = jogo.batidas; return 1; }; })`);
    return p.ate(`(largou ||= porNaLargada(${vx})) && ${condicao}`, ms);
  };
  certo(await p.ate('window.jogo?.carro', 20000), 'a página não abriu');
  await p.descer('KeyW'); certo(await daLargada('jogo.carro.vx > 8'), 'o W não acelerou'); await p.descer('KeyD'); certo(await daLargada('jogo.carro.giro > 0.1 && jogo.volante.tecla === 1 && jogo.carro.andou < 20'), 'o D não virou para a direita');
  await p.subir('KeyD'); certo(await p.ate('jogo.volante.tecla === 0'), 'soltar a tecla não centrou o volante'); await p.subir('KeyW');
  await p.descer('ArrowDown'); certo(await daLargada('jogo.carro.vx < -2', 10), 'segurar o freio não parou e deu ré'); await p.subir('ArrowDown');
  await p.dedos([1, 150, 300]); certo(await volante() === 0 && await p.ler('jogo.volante.ler(0).gas') === 1, 'no toque, o volante deveria nascer no centro, e o gás, sozinho');
  await p.dedos([1, 150 + 29, 300]); const meio = await volante(); certo(Math.abs(meio - 0.406) < 0.005, `meio curso do dedo deveria virar 41%: ${meio}`);
  await p.dedos([1, 150 + 200, 300]); const fundo = await volante(); await p.dedos([1, 150 + 200 - 58, 300]); const voltou = await volante(); certo(fundo === 1 && Math.abs(voltou) < 1e-9, `o centro não acompanhou o dedo que passou do fim: ${fundo} e, 58 px de volta, ${voltou}`);
  await p.dedos([1, 292, 300], [2, 700, 300]); certo(await p.ler('jogo.volante.ler(0).mao') === true && await p.ler('jogo.volante.ler(0).gas') === 1, 'com um dedo no volante, o outro não puxou o freio de mão');
  await p.dedos([1, 292, 300], [2, 500, 300]); const freando = await p.ler('jogo.volante.ler(0)'); certo(freando.freio === 1 && freando.gas === 0 && !freando.mao, `o dedo que escorregou para o freio não freou: ${JSON.stringify(freando)}`);
  await p.dedos([2, 500, 300]); certo(await volante() === 0, 'levantar o polegar não soltou o volante'); await p.dedos();
  await p.dedos([1, 60, 200]); await p.dedos([1, 560, 200]); certo(await ler('volante.ler(0).freio') === 0 && await volante() === 1, 'o dedo do volante que passou por cima do freio freou');
  await p.ler(`window.noAviso = null, addEventListener('pointercancel', () => { noAviso = jogo.volante.ler(0).direcao; }, { once: true }), 0`); await p.cancelarDedos(); certo(await p.ler('noAviso') === 0, 'o toque cancelado pelo sistema deixou o volante virado');
  await p.dedos([1, 60, 200]); certo(await volante() === 0, 'o dedo que encostou de novo herdou o volante virado do toque de antes'); await p.dedos();
  await p.ler(`navigator.getGamepads = () => [{ mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 7, value: i === 7 ? 0.6 : 0 })) }], 0`); certo(await p.ate('jogo.entrada.aparelho === "controle" && jogo.volante.ler(0).gas === 0.6'), 'o gatilho pela metade virou gás total ou nada'); await p.ler('navigator.getGamepads = () => [], 0');
  // Menu aberto: nada do que está apertado dirige. E o iframe que proíbe o controle não derruba o teclado.
  await p.ler(`document.body.insertAdjacentHTML('beforeend', '<button id="menu" style="position: fixed; top: 0">menu</button>'), menu.focus(), navigator.getGamepads = () => { throw new DOMException('negado', 'SecurityError'); }, 0`);
  await p.descer('KeyW'); await p.descer('KeyD'); const noMenu = await p.ler('jogo.volante.ler(1)'); certo(!noMenu.gas && !noMenu.freio && !noMenu.direcao && !noMenu.mao, `com o menu aberto, a tecla dirigiu: ${JSON.stringify(noMenu)}`);
  await p.ler('menu.remove()'); certo(await p.ate('jogo.volante.ler(0).gas === 1 && jogo.volante.tecla === 1'), 'o iframe que proíbe o controle derrubou o teclado'); await p.subir('KeyD'); await p.subir('KeyW');
  // Meia volta no muro: a tecla presa leva o carro à proteção, e ele fica do lado de dentro.
  await p.descer('KeyW'); await p.descer('KeyA'); certo(await daLargada('jogo.batidas > antes && -jogo.carro.lado > jogo.pista.meia[jogo.carro.i] && jogo.carro.andou < 20', 0, 20000), 'com o volante preso, o carro não chegou ao muro'); certo(await p.ler('Math.abs(jogo.carro.lado) < jogo.pista.meia[jogo.carro.i] + 2.5'), 'o carro passou pelo muro'); await p.subir('KeyA'); await p.subir('KeyW');
  await p.tecla('Escape'); certo(await p.ate('jogo.pausado'), 'o Esc não pausou');
}
async function testar() {
  const { abrir, servir } = await import('../../input-handling/scripts/navegador.mjs'), { fileURLToPath } = await import('node:url');
  const falhas = [], certo = (ok, caso) => { if (!ok) throw new Error(caso); };
  let conta; try { conta = await testarConta(certo); } catch (e) { console.error(`FALHOU: ${e.message}`); process.exitCode = 1; return; }
  const site = await servir(fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, ''), '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin: 0; height: 3000px"><script type="module" src="/vehicle-handling/assets/laco.mjs"></script>'), p = await abrir(site.url);
  try { await dirigir(p, certo); } catch (e) { falhas.push(e.message); }                // para na primeira: o resto do roteiro só esperaria à toa
  for (const e of p.erros) falhas.push(`erro na página: ${e}`);
  await p.fechar(site); site.fechar();
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; } else console.log(`ok: tecla, dois dedos e gatilho dirigindo no Chromium. Um toque de 0,1 s na tecla, a 150 km/h, vira ${conta.toque.graus.toFixed(1)}°, contra ${conta.seco.graus.toFixed(1)}° sem a rampa`);
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('volante.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) await testar(); else console.log('node volante.mjs --teste');
}
