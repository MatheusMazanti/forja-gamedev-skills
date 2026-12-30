#!/usr/bin/env node
// Menu e jogo na mesma página, no Chromium, com tecla, dedo e mouse de verdade: quem segura o Espaço em cada tela, e se o aperto que fecha o menu vira pulo.
// Roda assets/jogo-minimo.mjs (telas.mjs) e assets/ligar.mjs (Interface), os dois com a Entrada de input-handling.   Uso: node juntas.mjs --teste
import { fileURLToPath } from 'node:url';
import { abrir, servir } from '../../input-handling/scripts/navegador.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const pagina = (modulo, extra = '') => servir(RAIZ, `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin: 0; height: 3000px"><canvas id="jogo"></canvas>${extra}<script type="module" src="/game-ui/assets/${modulo}"></script>`);
const PADS = `window.pads = [null], window.pad = (...botoes) => [{ mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: botoes.includes(i) })) }], navigator.getGamepads = () => pads, 0`;

/** O mesmo roteiro para as duas versões. abaixo: a tela que abre o segundo botão da pausa. */
async function percorrer(p, certo, abaixo) {
  const jogo = (campo) => p.ler(`jogo.${campo}`), tela = (nome) => p.ate(`jogo.tela === '${nome}'`), livre = () => p.ate('jogo.livre'), foco = () => p.ler('document.activeElement.textContent');
  /** Fecha a tela, espera a entrada voltar para o jogo e dá tempo de um pulo que sobrou aparecer. */
  const voltou = async (como) => { const antes = await jogo('pulos'); await como(); const ok = await tela('jogo') && await livre(); await p.ate(`jogo.passos > ${await jogo('passos')} + 12`); return ok && await jogo('pulos') === antes; };
  const pausar = async () => { await p.tecla('Escape'); const abriu = await tela('pausa'); await p.ate('false', 50); return abriu; }, pula = async (como) => { const antes = await jogo('pulos'); await como(); return p.ate(`jogo.pulos === ${antes + 1}`); };
  certo(await p.ate('window.jogo?.tela === "titulo"', 20000) && await foco() === 'Jogar', 'o jogo não abriu no título, com foco em Jogar');

  certo(await voltou(() => p.tecla('Space')) && await jogo('partidas') === 1, 'no título, o Espaço não começou o jogo uma vez, ou o mesmo aperto virou pulo');
  certo(await pula(() => p.tecla('Space')) && await p.ler('scrollY') === 0, 'no jogo, o Espaço não pulou, ou rolou a página');
  certo(await pausar() && await foco() === 'Continuar', 'o Esc não abriu a pausa com foco em Continuar');
  const parado = await jogo('passos'); await p.ate('false', 200); certo(await jogo('passos') === parado, 'o jogo andou com a pausa aberta');
  certo(await voltou(() => p.tecla('Escape')), 'o Esc não fechou a pausa');
  await pausar(); certo(await voltou(() => p.tecla('Space')), 'na pausa, o Espaço não apertou Continuar, ou o mesmo aperto virou pulo');
  await pausar(); certo(await voltou(() => p.tecla('Enter')), 'na pausa, o Enter não apertou Continuar');
  await p.ler(`window.guloso = (e) => { if (e.code === 'Space') e.preventDefault(); }, addEventListener('keydown', guloso, true)`);
  await pausar(); certo(await voltou(() => p.tecla('Space')), 'outro código da página segura o Espaço, e o botão do menu parou de responder'); await p.ler(`removeEventListener('keydown', guloso, true)`);
  await p.descer('KeyD'); await pausar(); await p.descer('Space'); await tela('jogo');
  await p.ate('false', 150); certo(!await jogo('livre'), 'o jogo voltou antes de soltar a tecla que fechou o menu');
  await p.subir('Space'); const x = await jogo('x'); certo(await livre() && await p.ate(`jogo.x > ${x}`), 'quem fecha a pausa com o D apertado deveria sair andando'); await p.subir('KeyD');

  await pausar(); await p.tecla('ArrowDown'); await p.descer('Enter'); for (let i = 0; i < 3; i++) await p.descer('Enter', true); await p.subir('Enter');
  certo(await tela(abaixo), `seta e Enter não abriram a tela ${abaixo}, ou segurar o Enter apertou também o botão dela`);
  if (abaixo === 'titulo') { await p.tecla('Escape'); certo(await jogo('tela') === 'titulo', 'o Esc fechou o título'); await p.tecla('Enter'); await livre(); certo(await jogo('partidas') === 2, 'sair para o título e jogar de novo não começou outra partida'); }
  else { await p.ate('false', 50); await p.tecla('Escape'); await tela('pausa'); await p.tecla('Escape'); await livre(); }

  // Dedo e mouse: os botões de toque do jogo estão na página, por baixo do menu.
  const botao = () => p.ler(`(() => { const r = document.querySelector('section:not([hidden]) button')?.getBoundingClientRect() ?? { x: 0, y: 0, width: 0, height: 0 }; return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const tocar = async (px, py) => { await p.dedos([1, px, py]); await p.dedos(); };
  await tocar(780, 20); certo(await tela('pausa'), 'o botão de pausa na tela não respondeu ao dedo');
  await tocar(760, 350); await p.ate('false', 100); const b = await botao(); certo(await jogo('tela') === 'pausa' && await voltou(() => tocar(...b)), 'com a pausa aberta, o toque passou para o jogo, ou Continuar não respondeu ao dedo');
  certo(await pula(() => tocar(600, 200)), 'a metade direita da tela não pulou');
  await pausar(); await p.clicar(5, 200); await p.tecla('ArrowDown'); certo(await foco() === 'Continuar', 'clicaram no vazio, e a seta não trouxe o foco de volta'); await p.tecla('Escape'); await livre();

  // Controle de mentira, no formato que o navegador devolve.
  await p.ler(PADS); const aperta = (...n) => p.ler(`pads = pad(${n}), 0`);
  await aperta(9); certo(await tela('pausa'), 'o Start não pausou'); await p.ate('false', 150); certo(await jogo('tela') === 'pausa', 'o Start que abriu a pausa também a fechou');
  await aperta(); await p.ate('false', 60); await aperta(0); await tela('jogo'); await p.ate('false', 100); const cedo = await jogo('livre');
  certo(!cedo && await voltou(() => aperta()), 'o botão A que fechou a pausa virou pulo, ou o jogo voltou antes de ele ser solto');
  certo(await pula(() => aperta(0)), 'o botão A não pulou no jogo'); await aperta();
  await pausar(); await aperta(13); await p.ate('false', 60); const desceu = await foco(); await p.ler('pads = [{ ...pad()[0], axes: [0, -0.9] }], 0'); await p.ate('false', 60); const subiu = await foco(); await aperta(1); certo(await tela('jogo') && desceu !== 'Continuar' && subiu === 'Continuar', 'na pausa, o direcional desce, o analógico sobe e o B fecha: um dos três não funcionou'); await aperta(); await livre();
}

async function testar() {
  const falhas = [];
  for (const [versao, modulo, abaixo] of [['mínima', 'jogo-minimo.mjs', 'titulo'], ['completa', 'ligar.mjs', 'opcoes']]) {
    const certo = (ok, caso) => { if (!ok) throw new Error(caso); }, site = await pagina(modulo), p = await abrir(site.url);
    try {                                                              // para na primeira falha: o resto do roteiro só esperaria à toa
      await percorrer(p, certo, abaixo);
      if (versao === 'mínima') {
        await p.ler('jogo.fim = true, 0'); certo(await p.ate('jogo.tela === "fim"'), 'a tela de fim não abriu');
        await p.tecla('Enter'); certo(await p.ate('jogo.partidas === 3 && jogo.livre'), 'De novo não começou outra partida');
        await p.tecla('Escape'); await p.ate('jogo.tela === "pausa"'); await p.clicar(5, 200); await p.tecla('Space'); certo(await p.ate('jogo.livre'), 'clicaram no cenário, e o Espaço deixou de valer como o primeiro botão');
        await p.descer('Enter'); await p.ler('dispatchEvent(new Event("blur"))'); await p.ate('jogo.tela === "pausa"'); await p.tecla('Escape'); certo(await p.ate('jogo.livre'), 'uma tecla presa ao sair da janela travou o jogo'); await p.subir('Enter');
        await p.ler(`navigator.getGamepads = () => { throw new DOMException('negado', 'SecurityError'); }, 0`); await p.tecla('Escape'); certo(await p.ate('jogo.tela === "pausa"'), 'o iframe que proíbe o controle derrubou o jogo');
      } else {
        await p.tecla('Escape'); await p.ate('jogo.tela === "pausa"'); await p.tecla('ArrowDown'); await p.tecla('Space'); await p.ate('jogo.tela === "opcoes"'); await p.ate('false', 50);
        await p.ler('localStorage.clear()'); await p.tecla('ArrowLeft'); await p.tecla('ArrowDown'); await p.tecla('Space'); const valeu = await p.ler('jogo.volume === 0.75 && tremor.ariaChecked === "false"'), cedo = await p.ler('localStorage.opcoes'); await p.tecla('Escape');
        certo(valeu && !cedo && await p.ler('localStorage.opcoes') === '{"volume":75,"tremor":false}', `as opções não valeram na hora, ou não gravaram ao sair: ${await p.ler('localStorage.opcoes')}`);
        await p.tecla('Space'); await p.ate('false', 50); await p.tecla('ArrowLeft'); await p.ler(`document.dispatchEvent(new Event('visibilitychange')), 0`); certo((await p.ler('localStorage.opcoes')).includes('70'), 'trocar de aba com as opções abertas perdeu o volume novo');
        await p.tecla('ArrowUp'); await p.tecla('ArrowDown'); await p.tecla('Space'); await p.tecla('ArrowDown'); await p.tecla('ArrowDown'); await p.tecla('Space'); certo(await p.ate('jogo.tela === "pausa"'), 'o botão Voltar não voltou para a pausa');
      }
    } catch (e) { falhas.push(`${e.message} (versão ${versao})`); }
    for (const e of p.erros) falhas.push(`erro na página: ${e} (versão ${versao})`);
    await p.fechar(site); site.fechar();
  }
  if (falhas.length) { console.error(falhas.map((f) => `FALHOU: ${f}`).join('\n')); process.exitCode = 1; } else console.log('ok: menu e jogo dividem Espaço, Enter, Esc, dedo e botões do controle, nas versões mínima e completa');
}
if (process.argv[1]?.endsWith('juntas.mjs')) { if (process.argv.includes('--teste')) await testar(); else console.log('node juntas.mjs --teste'); }
