#!/usr/bin/env node
// Menu e jogo na mesma página, no Chromium, com tecla, dedo e mouse de verdade: quem segura o Espaço em cada tela, e se o aperto que fecha o menu vira pulo.
// Roda assets/jogo-minimo.mjs (telas.mjs) e assets/ligar.mjs (Interface), os dois com a Entrada de input-handling.   Uso: node juntas.mjs --teste
import { fileURLToPath } from 'node:url';
import { abrir, servir } from '../../input-handling/scripts/navegador.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const pagina = (modulo) => {
  const jogo = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin: 0; height: 3000px"><canvas id="jogo"></canvas><script type="module" src="/game-ui/assets/${modulo}"></script>`;
  return servir(RAIZ, { '/': jogo, '/jogo': jogo, '/portal': `<!doctype html><body style="margin: 0"><iframe sandbox="allow-scripts" allow="gamepad 'none'" width="800" height="400" src="/jogo"></iframe>` });
};
const PADS = `window.pads = [null], window.pad = (...botoes) => [{ mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: botoes.includes(i) })) }], navigator.getGamepads = () => pads, 0`;

/** Espera n quadros do jogo, e não milissegundos: em máquina lenta, 100 ms podem não ter quadro nenhum, e "não aconteceu" passaria sem provar nada. */
const passarQuadros = (onde, n) => onde.ler(`new Promise((ok) => { let n = ${n}; (function ver() { if (n--) requestAnimationFrame(ver); else ok(); })(); })`);

/** O mesmo roteiro para as duas versões. abaixo: a tela que abre o segundo botão da pausa. */
async function percorrer(p, certo, abaixo) {
  const jogo = (campo) => p.ler(`jogo.${campo}`), tela = (nome) => p.ate(`jogo.tela === '${nome}'`), livre = () => p.ate('jogo.livre'), foco = () => p.ler('document.activeElement.textContent'), quadros = (n) => passarQuadros(p, n);
  /** Fecha a tela, espera a entrada voltar para o jogo e dá tempo de um pulo que sobrou aparecer. */
  const voltou = async (como) => { const antes = await jogo('pulos'); await como(); const ok = await tela('jogo') && await livre() && await p.ate(`jogo.passos > ${await jogo('passos')} + 12`); return ok && await jogo('pulos') === antes; };
  const pausar = async () => { await p.tecla('Escape'); const abriu = await tela('pausa'); await quadros(4); return abriu; }, pula = async (como) => { const antes = await jogo('pulos'); await como(); return p.ate(`jogo.pulos === ${antes + 1}`); };
  certo(await p.ate('window.jogo?.tela === "titulo"', 20000) && await foco() === 'Jogar', 'o jogo não abriu no título, com foco em Jogar');

  certo(await voltou(() => p.tecla('Space')) && await jogo('partidas') === 1, 'no título, o Espaço não começou o jogo uma vez, ou o mesmo aperto virou pulo');
  const pulou = await pula(() => p.tecla('Space')); await quadros(6); certo(pulou && await p.ler('scrollY') === 0, 'no jogo, o Espaço não pulou, ou rolou a página');   // a rolagem é suave: no primeiro quadro, ainda está em zero
  certo(await pausar() && await foco() === 'Continuar', 'o Esc não abriu a pausa com foco em Continuar');
  const parado = await jogo('passos'); await quadros(12); certo(await jogo('passos') === parado, 'o jogo andou com a pausa aberta');
  certo(await voltou(() => p.tecla('Escape')), 'o Esc não fechou a pausa');
  await pausar(); certo(await voltou(() => p.tecla('Space')), 'na pausa, o Espaço não apertou Continuar, ou o mesmo aperto virou pulo');
  await pausar(); certo(await voltou(() => p.tecla('Enter')), 'na pausa, o Enter não apertou Continuar');
  await p.ler(`window.guloso = (e) => { if (e.code === 'Space') e.preventDefault(); }, addEventListener('keydown', guloso, true)`);
  await pausar(); certo(await voltou(() => p.tecla('Space')), 'outro código da página segura o Espaço, e o botão do menu parou de responder'); await p.ler(`removeEventListener('keydown', guloso, true)`);
  await p.descer('KeyD'); await pausar(); await p.descer('Space'); await tela('jogo');
  await quadros(9); certo(!await jogo('livre'), 'o jogo voltou antes de soltar a tecla que fechou o menu');
  await p.subir('Space'); const x = await jogo('x'); certo(await livre() && await p.ate(`jogo.x > ${x}`), 'quem fecha a pausa com o D apertado deveria sair andando'); await p.subir('KeyD');

  await pausar(); await p.tecla('ArrowDown'); await p.descer('Enter'); for (let i = 0; i < 3; i++) await p.descer('Enter', true); await p.subir('Enter');
  certo(await tela(abaixo), `seta e Enter não abriram a tela ${abaixo}, ou segurar o Enter apertou também o botão dela`);
  if (abaixo === 'titulo') { await p.tecla('Escape'); await quadros(4); certo(await jogo('tela') === 'titulo', 'o Esc fechou o título'); await p.tecla('Enter'); await livre(); certo(await jogo('partidas') === 2, 'sair para o título e jogar de novo não começou outra partida'); }
  else { await quadros(4); await p.tecla('Escape'); await tela('pausa'); await p.tecla('Escape'); await livre(); }

  // Dedo e mouse: os botões de toque do jogo estão na página, por baixo do menu.
  const botao = () => p.ler(`(() => { const r = document.querySelector('section:not([hidden]) button')?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 }; return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await p.ler(`window.cliques = 0, addEventListener('click', () => { cliques++; }, true), 0`);
  const tocar = async (px, py) => { const n = await p.ler('cliques'); await p.dedos([1, px, py]); await p.dedos(); await p.ate(`cliques > ${n}`); };   // o clique que o navegador imita chega por último
  await tocar(780, 20); certo(await tela('pausa'), 'o botão de pausa na tela não respondeu ao dedo');
  await tocar(760, 350); await quadros(6); const b = await botao(); certo(await jogo('tela') === 'pausa' && await voltou(() => tocar(...b)), 'com a pausa aberta, o toque passou para o jogo, ou Continuar não respondeu ao dedo');
  certo(await pula(() => tocar(600, 200)), 'a metade direita da tela não pulou');
  await pausar(); await p.clicar(5, 200); await p.tecla('ArrowDown'); certo(await foco() === 'Continuar', 'clicaram no vazio, e a seta não trouxe o foco de volta'); await p.tecla('Escape'); await livre();
  await pausar(); await p.clicar(5, 200); certo(await voltou(() => p.tecla('Space')), 'clicaram no cenário, e o Espaço deixou de valer como o primeiro botão');
  await pausar(); await p.clicar(5, 200); certo(await voltou(() => p.tecla('Enter')), 'clicaram no cenário, e o Enter deixou de valer como o primeiro botão');

  // Pausar no meio do pulo e voltar, com o Espaço e o D presos. O Esc fica 6 quadros apertado, perto do 0,1 s de um dedo de verdade. "soltos" conta os passos em que o jogo não viu o pulo preso.
  const demorar = async (desce, sobe) => { await desce(); await quadros(6); await sobe(); }, noPulo = async (caso, pausa) => {
    const soltos = await jogo('soltos'); await pausa(); const abriu = await tela('pausa'); await quadros(9); const ficou = await jogo('tela') === 'pausa'; await pausa();
    certo(abriu && ficou && await p.ate('jogo.livre', 1000), `quem pausou no meio do pulo ficou sem o jogo até soltar o botão (${caso})`);
    const x = await jogo('x'), andou = await p.ate(`jogo.passos > ${await jogo('passos')} + 12`); certo(andou && await jogo('soltos') === soltos, `voltar da pausa soltou o pulo que estava no ar (${caso})`); return await jogo('x') > x;
  };
  await p.descer('KeyD'); await p.descer('Space'); await quadros(4);
  certo(await noPulo('Espaço', () => demorar(() => p.descer('Escape'), () => p.subir('Escape'))), 'quem pausou correndo, com a tecla presa, voltou parado'); await p.subir('Space'); await p.subir('KeyD');

  // Controle de mentira, no formato que o navegador devolve.
  await p.ler(PADS); const aperta = async (...n) => { await p.ler(`pads = pad(${n}), 0`); await quadros(4); };   // o jogo só olha o controle uma vez por quadro
  await p.ler(`window.vistas = [], (function ver() { if (vistas.at(-1) !== jogo.tela) vistas.push(jogo.tela); requestAnimationFrame(ver); })(), 0`);   // anota cada tela: a que abre e fecha em um quadro não seria vista daqui
  await aperta(9); await quadros(9); const vistas = await p.ler('vistas.join()'); certo(vistas.startsWith('jogo,pausa'), 'o Start não pausou'); certo(vistas === 'jogo,pausa', 'o Start que abriu a pausa também a fechou');
  await aperta(); await aperta(0); await tela('jogo'); await quadros(6); const cedo = await jogo('livre');
  certo(!cedo && await voltou(() => aperta()), 'o botão A que fechou a pausa virou pulo, ou o jogo voltou antes de ele ser solto');
  certo(await pula(() => aperta(0)), 'o botão A não pulou no jogo'); await aperta();
  await aperta(0); await noPulo('botão A', () => demorar(() => aperta(0, 9), () => aperta(0))); await aperta();
  await pausar(); await p.clicar(5, 200); certo(await voltou(async () => { await aperta(0); await aperta(); }), 'clicaram no cenário, e o botão A deixou de valer como o primeiro botão');
  await pausar(); await p.ler(`window.focos = [], addEventListener('focusin', (e) => { focos.push(e.target.textContent); }), 0`); const focados = () => p.ler('[focos.join(), document.activeElement.textContent]');   // o foco que chegou, e o que ficou: o menu que se redesenha perde o botão marcado logo depois
  await aperta(13); const [desceu, marcado] = await focados(); await p.ler('pads = [{ ...pad()[0], axes: [0, -0.9] }], 0'); await quadros(4); const [subiu, acima] = await focados(); await aperta(1); certo(await tela('jogo') && desceu !== 'Continuar' && marcado === desceu && subiu === `${desceu},Continuar` && acima === 'Continuar', 'na pausa, o direcional desce, o analógico sobe e o B fecha: um dos três não funcionou'); await aperta(); await livre();

  // A partida acaba enquanto a pessoa ainda martela o pulo. A tela de fim ignora botão por 0,7 s, e uma máquina lenta gastaria isso só para apertar: o relógio da página para, e só anda quando o teste pede, 50 ms por quadro.
  await p.ler(`(() => { const agora = performance.now.bind(performance), raf = requestAnimationFrame.bind(window); let parou = null, atraso = 0;
    performance.now = () => parou ?? agora() - atraso; window.requestAnimationFrame = (f) => raf(() => f(performance.now()));
    window.parar = () => { parou = performance.now(); }; window.seguir = () => { atraso = agora() - parou; parou = null; };
    window.avancar = (ms) => new Promise((ok) => (function passar() { if (ms <= 0) return void raf(() => raf(ok)); parou += 50; ms -= 50; raf(passar); })()); })(), 0`);
  const partidas = await jogo('partidas'), martelar = async () => { const deNovo = await botao(); await p.tecla('Space'); await p.tecla('Enter'); await p.clicar(...deNovo); await aperta(0); await aperta(); };
  // O primeiro aperto e o primeiro clique saem da própria página, no quadro em que a tela abre: a proteção que só chega no quadro seguinte os deixaria passar.
  certo(await p.ler(`new Promise((ok) => { const limite = performance.now() + 5000; jogo.fim = true; (function ver() {
    if (jogo.tela !== 'fim') return void (performance.now() < limite ? requestAnimationFrame(ver) : ok(false));
    parar();
    for (const tipo of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(tipo, { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    const r = document.querySelector('section:not([hidden]) button')?.getBoundingClientRect(); if (r) document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button')?.click(); ok(true);   // elementFromPoint() não acha o que está inert
  })(); })`), 'a tela de fim não abriu');
  await martelar(); await p.ler('avancar(650)'); await martelar();
  certo(await jogo('tela') === 'fim' && await jogo('partidas') === partidas, 'a tela de fim aceitou o último pulo e recomeçou sem mostrar o resultado');
  await p.ler('seguir(), 0'); const acordou = await p.ate('document.activeElement.textContent === "De novo"');
  certo(acordou && await voltou(() => p.tecla('Enter')) && await jogo('partidas') === partidas + 1, 'De novo não começou outra partida');
}

/** O jogo no quadro de outro site, sem permissão de controle nem de foco antes do primeiro gesto. */
async function noPortal(site, certo) {
  const p = await abrir(`${site.url}portal`);
  try {
    certo(await p.quadro.ate('window.jogo?.tela === "titulo"', 20000), 'no quadro de um portal, o jogo não abriu'); await passarQuadros(p.quadro, 6);   // o aviso pode nascer no laço do jogo, e não só ao abrir a tela
    certo(!p.avisos.length, `no quadro de um portal, abrir o menu deu aviso no console: ${p.avisos[0]}`);
    // O jogo já responde, mas a imagem do quadro pode não ter chegado à tela: até lá, o clique cai na página de fora. Repete só até o quadro receber um, e é esse que precisa dar o foco. Ele passa por outro processo: medido, chega no quadro seguinte, e 12 dão folga.
    await p.quadro.ler(`addEventListener('pointerdown', () => { window.clicaram = true; }, true), 0`);
    for (let i = 0; i < 20; i++) { await p.clicar(5, 200); if (await p.quadro.ate('window.clicaram', 500)) break; }
    await passarQuadros(p.quadro, 12); certo(await p.quadro.ler('document.hasFocus()'), 'no quadro de um portal, o primeiro clique não deu o teclado ao jogo');
    await p.tecla('Enter'); certo(await p.quadro.ate('jogo.tela === "jogo" && jogo.partidas === 1'), 'no quadro de um portal, o Enter não começou o jogo');
    certo(!p.erros.length, `erro no quadro de um portal: ${p.erros[0]}`);
  } finally { await p.fechar(); }
}

async function testar() {
  const falhas = [];
  for (const [versao, modulo, abaixo] of [['mínima', 'jogo-minimo.mjs', 'titulo'], ['completa', 'ligar.mjs', 'opcoes']]) {
    const certo = (ok, caso) => { if (!ok) throw new Error(caso); }, site = await pagina(modulo), p = await abrir(site.url);
    try {                                                              // para na primeira falha: o resto do roteiro só esperaria à toa
      await percorrer(p, certo, abaixo);
      if (versao === 'mínima') {
        await p.tecla('Escape'); await p.ate('jogo.tela === "pausa"'); await p.tecla('Escape'); await p.ate('jogo.livre');
        await p.descer('Enter'); await p.ler('dispatchEvent(new Event("blur"))'); await p.ate('jogo.tela === "pausa"'); await p.tecla('Escape'); certo(await p.ate('jogo.livre'), 'uma tecla presa ao sair da janela travou o jogo'); await p.subir('Enter');
        await p.ler(`navigator.getGamepads = () => { throw new DOMException('negado', 'SecurityError'); }, 0`); await p.tecla('Escape'); certo(await p.ate('jogo.tela === "pausa"'), 'o iframe que proíbe o controle derrubou o jogo');
        const foco = () => p.ler('document.activeElement.textContent'); await p.ler(`document.getElementById('pausa').insertAdjacentHTML('beforeend', '<button>Som</button>'), 0`); await p.tecla('ArrowDown'); const desceu = await foco(); await p.tecla('ArrowUp'); certo(desceu === 'Sair' && await foco() === 'Continuar', `com três botões, a seta para baixo levou a ${desceu}`);
        await p.ler(`document.getElementById('telas').insertAdjacentHTML('beforeend', '<section id="espera" hidden><p>Conectando…</p></section>'), document.querySelector('#pausa button').dataset.ir = 'espera', 0`); await p.tecla('Enter'); await p.ate('jogo.tela === "espera"'); await p.tecla('ArrowDown'); await p.tecla('Enter');
        const ficou = await p.ler('jogo.tela'), quebrou = p.erros.splice(0); certo(ficou === 'espera' && !quebrou.length, `a tela sem botão, como a de "conectando", derrubou o menu: ${quebrou[0]?.split('\n')[0]}`);
      } else {
        await p.tecla('Escape'); await p.ate('jogo.tela === "pausa"'); await p.tecla('ArrowDown'); await p.tecla('Space'); await p.ate('jogo.tela === "opcoes"'); await passarQuadros(p, 4);
        await p.ler('localStorage.clear()'); await p.tecla('ArrowLeft'); await p.tecla('ArrowDown'); await p.tecla('Space'); const valeu = await p.ler('jogo.volume === 0.75 && tremor.ariaChecked === "false"'), cedo = await p.ler('localStorage.opcoes'); await p.tecla('Escape');
        certo(valeu && !cedo && await p.ler('localStorage.opcoes') === '{"volume":75,"tremor":false}', `as opções não valeram na hora, ou não gravaram ao sair: ${await p.ler('localStorage.opcoes')}`);
        await p.tecla('Space'); await passarQuadros(p, 4); await p.tecla('ArrowLeft'); await p.ler(`document.dispatchEvent(new Event('visibilitychange')), 0`); certo((await p.ler('localStorage.opcoes')).includes('70'), 'trocar de aba com as opções abertas perdeu o volume novo');
        await p.tecla('ArrowUp'); await p.tecla('ArrowDown'); await p.tecla('Space'); await p.tecla('ArrowDown'); await p.tecla('ArrowDown'); await p.tecla('Space'); certo(await p.ate('jogo.tela === "pausa"'), 'o botão Voltar não voltou para a pausa');
      }
    } catch (e) { falhas.push(`${e.message} (versão ${versao})`); }
    for (const e of p.erros) falhas.push(`erro na página: ${e} (versão ${versao})`);
    await p.fechar(site); if (!falhas.length) await noPortal(site, certo).catch((e) => falhas.push(`${e.message} (versão ${versao})`)); site.fechar();
  }
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; } else console.log('ok: menu e jogo dividem Espaço, Enter, Esc, dedo e botões do controle, nas versões mínima e completa');
}
if (process.argv[1]?.endsWith('juntas.mjs')) { if (process.argv.includes('--teste')) await testar(); else console.log('node juntas.mjs --teste'); }
