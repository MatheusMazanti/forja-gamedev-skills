#!/usr/bin/env node
// A mão de cartas de assets/mao.mjs, jogada no Chromium com dedo, mouse, tecla e controle: o primeiro toque mostra, o segundo usa, arrastar leva, e o foco passa para a vizinha.
// Uso: node mesa.mjs --teste
import certo from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { abrir, servir } from '../../input-handling/scripts/navegador.mjs';
import { leque } from '../assets/mao.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');

/** A conta, sem navegador. */
function testarLeque() {
  const TELAS = [[844, 390, 1], [390, 844, 1], [1280, 720, 1], [3440, 1440, 2]], CARTA = [156, 216];
  for (const [w, h, u] of TELAS) for (let n = 1; n <= 10; n++) {
    const largura = w - 48 * u, l = leque(n, largura, h, CARTA.map((x) => x * u)), fim = l.de + l.passo * (n - 1) + l.largura, onde = `${n} cartas em ${w}x${h}`;
    certo.ok(l.altura <= h * 0.4 + 1e-9, `a mão tomou mais de 40% da altura da tela: ${onde}`);
    certo.ok(l.de >= -1e-9 && fim <= largura + 1e-9, `a mão saiu da tela: ${onde}, de ${l.de.toFixed(0)} a ${fim.toFixed(0)}`);
    certo.ok(Math.abs(l.de + fim - largura) < 1e-6 && Math.abs(l.largura / l.altura - 156 / 216) < 1e-9, `a mão saiu do meio, ou a carta esticou: ${onde}`);
  }
  certo.equal(leque(5, 1232, 720, CARTA).k, 1, 'no monitor, a carta encolheu sem precisar');
  certo.ok(Math.abs(leque(5, 1232, 720, CARTA).passo - 156 * 1.05) < 1e-9 && Math.abs(leque(7, 342, 844, CARTA).passo - 31) < 1e-9, 'as cartas que cabem deveriam ficar lado a lado, e as que não cabem, usar a largura toda');
}

/** Uma pessoa com o dedo, depois com o mouse e com o controle, em um celular deitado de 844x390. */
async function jogar(p) {
  const jogo = (campo) => p.ler(`jogo.${campo}`), usadas = async () => (await jogo('usadas')).join(' '), marcada = () => p.ler('document.activeElement.dataset.carta ?? document.activeElement.textContent'), quadros = async () => { await p.doisQuadros(); await p.doisQuadros(); };
  const meio = (id) => p.ler(`(() => { const r = document.querySelector('[data-carta="${id}"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  /** Espera o que já está se mexendo. A carta que volta ao lugar leva 0,12 s, no relógio dos quadros, que em máquina lenta atrasa: quem não atrasa é a duração escrita no CSS. Ela só é cobrada do que move a carta: o enfeite que muda cor, brilho ou opacidade dura quanto quiser. */
  const assentou = async () => {
    await p.doisQuadros(); certo.ok(await p.ler(`(async () => {
      const curta = (a) => a.effect.getComputedTiming().endTime <= 200, daMao = [...document.querySelectorAll('.mao, [data-carta], .folha')].flatMap((c) => c.getAnimations());
      if (daMao.some((a) => /^(transform|translate|scale|left|width|height)$/.test(a.transitionProperty) && !curta(a))) return false;
      await Promise.all(document.getAnimations().filter((a) => a.playState === 'running' && curta(a)).map((a) => a.finished.catch(() => {}))); return true;
    })()`), 'a carta demora para voltar ao lugar');
  }, girar = async (w, h) => { await p.tela(w, h); await p.ate(`innerWidth === ${w}`); await assentou(); };
  /** O navegador imita um clique depois de cada toque, e ele chega por último: sem esperar por ele, não dá para dizer que o toque só valeu uma vez. */
  const tocar = async (id) => { const n = await p.ler('cliques'); await p.dedos([1, ...await meio(id)]); await p.dedos(); await p.ate(`cliques > ${n}`); await quadros(); }, solta = async (id) => p.ler(`document.querySelector('[data-carta="${id}"] .folha').getBoundingClientRect().bottom`);
  const arrastar = async (id, ...pontos) => { await p.dedos([1, ...await meio(id)]); for (const q of pontos) await p.dedos([1, ...q]); await p.dedos(); await quadros(); };
  certo.ok(await p.ate('window.jogo?.limpar', 20000), 'a página não abriu'); await p.ler(`window.cliques = 0, addEventListener('click', () => { cliques++; }, true), 0`); await assentou();
  certo.deepEqual([await jogo('pausado'), await marcada()], [false, '0'], 'a mesa pausou o jogo, ou não abriu com a primeira carta marcada');

  // Dedo.
  await tocar(0); certo.deepEqual([await usadas(), await marcada()], ['', '0'], 'a carta que já nasceu com foco foi usada no primeiro toque');
  await tocar(1); certo.deepEqual([await usadas(), await marcada(), await p.ler('previa.textContent')], ['', '1', 'Escudo: 4 de dano'], 'o primeiro toque deveria só mostrar a carta');
  await tocar(1); certo.equal(await usadas(), '1', 'o segundo toque não usou a carta, ou usou duas vezes');
  certo.equal(await marcada(), '2', 'a carta usada levou o foco com ela: ele deveria passar para a vizinha');
  await tocar(2); certo.equal(await usadas(), '1', 'a vizinha recebeu o foco sozinha, e um toque só já a usou');
  const lobo = await p.ler('(() => { const r = document.querySelector("[data-alvo]").getBoundingClientRect(); return [r.x + 9, r.y + 9]; })()'), [x2, y2] = await meio(2);
  await p.dedos([1, ...lobo]); await p.dedos(); await p.ate('document.activeElement.dataset.alvo'); await tocar(2); certo.equal(await usadas(), '1', 'tocar em outra coisa e voltar à carta deveria mostrar de novo');
  await arrastar(2, [x2, y2 - 40], lobo); certo.equal(await usadas(), '1 2>lobo', 'arrastar até o alvo não usou a carta nele');
  const [x3, y3] = await meio(3), chao = await solta(3);
  await p.dedos([1, x3, y3]); await p.dedos([1, x3 + 30, y3 - 60]); const subiu = chao - await solta(3), andou = await p.ler(`(() => { const r = document.querySelector('[data-carta="3"] .folha').getBoundingClientRect(); return r.x + r.width / 2; })()`) - x3; await p.dedos([1, x3, y3 - 20]); await p.dedos(); await assentou();
  certo.ok(Math.abs(subiu - 60) < 9 && Math.abs(andou - 30) < 2, `a carta não seguiu o dedo: subiu ${subiu.toFixed(0)} px em 60, e andou ${andou.toFixed(0)} em 30`);
  certo.ok(await usadas() === '1 2>lobo' && Math.abs(await solta(3) - chao) < 1, 'soltar em cima da mão deveria desistir, e a carta voltar ao lugar');
  const [x5] = await meio(5); await arrastar(3, [(x3 + x5) / 2, y3 + 6], [x5, y3 + 6]); certo.deepEqual([await marcada(), await usadas()], ['5', '1 2>lobo'], 'escorregar de lado deveria passar de carta em carta, sem usar nenhuma');
  await arrastar(3, [2, y3]); certo.deepEqual([await marcada(), await usadas()], ['3', '1 2>lobo'], 'o dedo que saiu pela ponta da mão trocou de carta, ou usou a que pegou'); await tocar(5);
  await arrastar(5, [x5 + 2, y3 - 6]); certo.equal(await usadas(), '1 2>lobo 5', 'o dedo tremeu 6 px no segundo toque, e ele se perdeu');
  await p.ler('jogo.recusa = "4", 0'); const [x4, y4] = await meio(4), base = await solta(4); await arrastar(4, [x4, y4 - 60], lobo); await assentou();
  certo.ok(await usadas() === '1 2>lobo 5' && Math.abs(await solta(4) - base) < 1, 'a carta recusada pelo jogo não voltou para a mão'); 
  await p.ler('jogo.aoRecusar = () => document.querySelector("[data-alvo]").focus(), 0'); await tocar(4); await tocar(4); certo.equal(await marcada(), 'Lobo', 'a carta pediu um alvo, e o clique que o navegador imita devolveu o foco a ela'); await p.ler('jogo.recusa = jogo.aoRecusar = "", 0');
  await p.dedos([1, x4, y4]); await p.dedos([1, x4, y4 - 150]); await p.cancelarDedos(); await assentou();
  certo.ok(await usadas() === '1 2>lobo 5' && Math.abs(await solta(4) - base) < 1, 'o sistema tomou o toque, e a carta foi usada ou ficou no ar');
  const [x0, y0] = await meio(0); await p.dedos([1, x4, y4]); await p.dedos([1, x4, y4], [2, x0, y0]); certo.equal(await marcada(), '4', 'o segundo dedo pegou outra carta'); await p.dedos(); await quadros();

  // Celular em pé, com dez cartas: tudo na tela, e a carta marcada aparece inteira.
  await p.ler('jogo.limpar(), Array.from({ length: 10 }, (_, i) => jogo.comprar(i)), 0'); await girar(390, 844);
  const fora = await p.ler(`[...document.querySelectorAll('[data-carta], #passar')].filter((c) => { const r = c.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight; }).length`);
  certo.equal(fora, 0, 'com a tela girada, a mão saiu da tela');

  // Mouse, com as cartas em faixas de 20 px: passar por cima mostra, sem pular nem piscar, e um clique usa.
  const mouse = (type, x, y) => p.pedir('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
  const [ini, alto] = await meio(0), [fim] = await meio(9), vistas = [], faixa = (fim - ini) / 9; await mouse('mouseMoved', ini - 60, alto - 150);
  for (let i = 0; i < 40; i++) { await mouse('mouseMoved', ini - 77 + i * faixa / 4, alto); await p.doisQuadros(); const m = await marcada(); if (vistas.at(-1) !== m) vistas.push(m); }
  certo.equal(vistas.join(''), '0123456789', 'com o mouse, passar por cima pulou uma carta, ou a marcada piscou');
  await mouse('mousePressed', fim, alto); await p.pedir('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ini - 60, y: alto, button: 'left', buttons: 1 }); await mouse('mouseReleased', ini - 60, alto); await quadros(); certo.deepEqual([await usadas(), await marcada()], ['', '0'], 'com o mouse, arrastar de lado deveria passar de carta em carta, sem usar nenhuma'); await mouse('mouseMoved', fim, alto - 5); await quadros();
  await mouse('mousePressed', fim, alto); await mouse('mouseReleased', fim, alto); await quadros(); certo.deepEqual([await usadas(), await marcada()], ['9', '8'], 'com o mouse, um clique deveria usar a carta marcada, e o foco passar para a vizinha');
  await girar(844, 390);
  certo.ok(await p.ler('mao.clientHeight <= innerHeight * 0.4 + 1'), 'com a tela girada, a mão não se arrumou de novo');

  // Controle e teclado.
  await p.ler(`window.pads = [], window.pad = (...b) => [{ mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: b.includes(i) })) }], navigator.getGamepads = () => pads, 0`);
  // Aperta e solta em um pedido só: se o soltar viesse em outro, a máquina ocupada seguraria o direcional por mais de 0,4 s, e ele repete. Conta 0,06 s como o jogo, que soma no máximo 0,1 s por quadro: aparece o que repete antes da hora.
  const aperta = async (n) => { await p.ler(`(async () => { const quadro = () => new Promise((ok) => requestAnimationFrame(ok)); pads = pad(${n}); for (let t = 0, antes = await quadro(), agora; t < 60; antes = agora) { agora = await quadro(); t += Math.min(100, agora - antes); } pads = pad(); })()`); await quadros(); };
  await aperta(14); await aperta(14); certo.equal(await marcada(), '6', 'o direcional não anda de carta em carta');
  await aperta(0); certo.deepEqual([await usadas(), await marcada()], ['9 6', '7'], 'o botão A não usou a carta, ou o foco não passou para a vizinha');
  await p.tecla('Enter'); await quadros(); await p.tecla('Space'); await quadros(); certo.deepEqual([await usadas(), await marcada()], ['9 6 7 8', '5'], 'Enter e Espaço não usaram a carta, ou, na ponta, o foco não voltou para a anterior');
  await aperta(9); certo.deepEqual([await jogo('tela'), await jogo('pausado')], ['pausa', true], 'na mesa, o Start não abriu a pausa');
  await aperta(0); certo.deepEqual([await jogo('tela'), await marcada()], ['mesa', '5'], 'Continuar não voltou para a mesa, com a mesma carta marcada');
  for (let i = 0; i < 6; i++) await aperta(0); certo.equal(await marcada(), 'Passar a vez', 'a mão acabou, e o controle ficou sem foco'); await aperta(0); certo.equal(await jogo('turnos'), 1, 'o A não passou a vez');
  await p.ler('jogo.comprar(2), jogo.comprar(3), 0'); await quadros(); certo.equal(await marcada(), '2', 'veio a mão nova, e o foco ficou em Passar a vez: o segundo A passaria de novo');
  await p.ler('passar.focus(), jogo.comprar(4), 0'); await quadros(); certo.equal(await marcada(), 'Passar a vez', 'uma carta a mais tirou a pessoa do botão que ela escolheu');
  await girar(2560, 1440); await p.ler('document.querySelector("[data-carta]").focus(), 0'); await assentou();
  const [cheia, comum] = await p.ler('[...document.querySelectorAll(".mao .folha")].map((f) => f.getBoundingClientRect().height)'); certo.ok(Math.abs(cheia - 432 * 1.05) < 2 && Math.abs(comum - 432) < 2, `em 2560x1440, a carta deveria crescer com a interface, para 432 px: ${comum.toFixed(0)}, e a marcada ${cheia.toFixed(0)}`); await girar(844, 390);

  // Tabuleiro: as mesmas regras, com casas no lugar de cartas.
  await p.ler(`import('/game-ui/assets/mao.mjs').then(({ ligarMao }) => {
    mesa.insertAdjacentHTML('beforeend', '<div class="tabuleiro" id="tab" style="position: absolute; left: 20px; top: 20px; display: grid; grid-template-columns: repeat(3, 60px); gap: 4px">' + Array.from({ length: 9 }, (_, i) => '<button data-carta="c' + i + '">' + i + '</button>').join('') + '</div>');
    jogo.usadas = []; ligarMao(tab, { tabuleiro: true, vazia: passar, mostrar() {}, usar(casa, ponto) { jogo.usadas.push(casa.dataset.carta + (ponto ? '>' + document.elementsFromPoint(...ponto).find((x) => x.dataset.carta).dataset.carta : '')); } });
  })`);
  await tocar('c4'); const so = await usadas(), [cx, cy] = await meio('c4'); await arrastar('c4', [cx + 6, cy]); await arrastar('c4', await meio('c5'), await meio('c8')); await arrastar('c4', await meio('c7')); await arrastar('c4', await meio('c3')); certo.deepEqual([so, await usadas()], ['', 'c4 c4>c8 c4>c7 c4>c3'], 'no tabuleiro, o primeiro toque usou a casa, o segundo, com o dedo tremendo, não, ou a peça não foi arrastada');
}

async function testar() {
  testarLeque();
  const site = await servir(RAIZ, '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin: 0; background: #345"><script type="module" src="/game-ui/assets/mesa.mjs"></script>');
  const p = await abrir(site.url, { largura: 844, altura: 390 });
  try { await jogar(p); certo.deepEqual([p.erros, p.avisos], [[], []], 'erro ou aviso na página'); } finally { await p.fechar(site); site.fechar(); }
  console.log('ok: o primeiro toque mostra, o segundo usa, arrastar leva, e o foco passa para a vizinha, com dedo, mouse, teclado e controle');
}
if (process.argv[1]?.endsWith('mesa.mjs')) { if (process.argv.includes('--teste')) await testar().catch((e) => { console.error(`${e.message}\nFALHOU: ${e.message.split('\n')[0]}`); process.exit(1); }); else console.log('node mesa.mjs --teste'); }
