// O mesmo menu, com os mesmos textos, em três telas (ultrawide, portátil e celular em pé) e uma lista de mil itens, em HTML de verdade.
// Antes: posição e tamanho fixos, desenhados para 1280x720. Depois: a folha de estilo e a classe Interface da skill.
import { ESTILO, Interface, listaLonga } from './interface.js';

export const meta = { titulo: 'game-ui', legendaAntes: 'posição fixa, sem foco, 1.000 linhas', legendaDepois: 'coluna, foco visível, 10 linhas' };

const TEXTOS = ['Continuar partida', 'Opções', 'Voltar ao menu principal sem salvar a partida', 'Sair do jogo'];
// nome, tamanho em pixels de CSS, onde aparece na imagem de 640x360, área segura (o recorte do celular)
const TELAS = [
  { nome: 'ultrawide', w: 1290, h: 540, x: 4, y: 50, k: 0.352, seguro: [0, 0] },
  { nome: 'portátil', w: 854, h: 480, x: 4, y: 244, k: 0.236, seguro: [0, 0] },
  { nome: 'lista', w: 700, h: 320, x: 210, y: 244, k: 0.354, seguro: [0, 0] },
  { nome: 'celular', w: 390, h: 740, x: 465, y: 50, k: 0.415, seguro: [59, 34] },
];
const MIL = Array.from({ length: 1000 }, (_, i) => `Item ${i + 1}`), MARCADO = 500;
const ANTES = `
.antes { position: absolute; inset: 0; font: 22px system-ui, sans-serif; color: #fff; overflow: hidden; }
.antes button { position: absolute; left: 480px; width: 320px; height: 48px; border: 0; border-radius: 8px; background: #2a3448; color: #fff; font: inherit; white-space: nowrap; overflow: hidden; }
.antes button:focus { outline: none; }
.antes .lista { position: absolute; inset: 20px; overflow-y: auto; }
.antes .lista div { height: 48px; line-height: 48px; padding: 0 16px; background: #2a3448; }`;
const LINHA = '.linha { padding: 9px 16px; background: #1b2230; } .linha[aria-selected="true"] { background: #ffc53d; color: #14181f; font-weight: 600; } .mil .tela { align-content: stretch; grid-template-rows: minmax(0, 1fr); } .mil .tela > * { max-width: none; } .mil .tela :focus { box-shadow: none; }';

const novo = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const quadros = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };

/** Desenha um elemento da página em um canvas, com a mesma folha de estilo. */
async function fotografar(caixa, css, w, h) {
  document.activeElement?.setAttribute('data-foto', '');
  const copia = caixa.cloneNode(true), rolados = [...caixa.querySelectorAll('*')], iguais = [...copia.querySelectorAll('*')];
  rolados.forEach((e, i) => { if (e.scrollTop) iguais[i].firstElementChild.style.marginTop = `${-e.scrollTop}px`; });
  document.activeElement?.removeAttribute('data-foto');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><style xmlns="http://www.w3.org/1999/xhtml">${css.replaceAll(':focus', '[data-foto]').replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</style>${new XMLSerializer().serializeToString(copia)}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = novo('canvas', { width: w, height: h });
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}

/** Mede o que a pessoa vê: botão fora da área segura, texto cortado e contraste entre o foco e o que está em volta. */
function medirTela(t, raiz, foto) {
  const base = raiz.getBoundingClientRect(), [cima, baixo] = t.seguro, ruins = [];
  for (const b of raiz.querySelectorAll('button')) {
    const r = b.getBoundingClientRect(), y = r.top - base.top, x = r.left - base.left;
    if (x < 0 || x + r.width > t.w + 0.5 || y < cima - 0.5 || y + r.height > t.h - baixo + 0.5 || b.scrollWidth > b.clientWidth) ruins.push(b.textContent);
  }
  // Atravessa a borda esquerda do botão com foco e procura o maior contraste entre dois pontos vizinhos que não existem no botão de baixo.
  const f = document.activeElement.getBoundingClientRect(), g = foto.getContext('2d'), CEU = 0.62;   // o que aparece atrás das partes transparentes
  const luz = (x, y) => { const [r, v, b, a] = g.getImageData(Math.round(x), Math.round(y), 1, 1).data, l = (c) => (c / 255 * a / 255 + (1 - a / 255) * CEU) ** 2.2; return 0.2126 * l(r) + 0.7152 * l(v) + 0.0722 * l(b) + 0.05; };
  const x0 = f.left - base.left, y0 = f.top - base.top + f.height / 2;
  let foco = 1;
  if (x0 < t.w) for (let x = Math.max(0, x0 - 12); x < x0; x++) foco = Math.max(foco, luz(x, y0) / luz(Math.max(0, x0 - 14), y0), luz(Math.max(0, x0 - 14), y0) / luz(x, y0));
  return { ruins, foco };
}

export async function setup(ctx) {
  const { THREE, scene, camera, util, rng } = ctx;
  scene.background = new THREE.Color(0x9fc4dd); scene.fog = new THREE.Fog(0x9fc4dd, 15, 70);
  scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x6b5a3a, 1.4));
  const sol = new THREE.DirectionalLight(0xfff0d0, 2.2); sol.position.set(4, 8, 5); scene.add(sol);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x5f7f4a })); chao.rotation.x = -Math.PI / 2; scene.add(chao);
  scene.add(util.floresta(90, rng), util.carro());
  camera.position.set(3.4, 1.9, 5.2);

  const tampa = new THREE.OrthographicCamera(0, ctx.width, ctx.height, 0, -1, 1), camada = new THREE.Scene();
  const e = { css: ANTES, raizes: [], quadrados: [], medidas: {} };
  for (const t of TELAS) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(t.w * t.k, t.h * t.k), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
    q.position.set(t.x + t.w * t.k / 2, ctx.height - t.y - t.h * t.k / 2, 0); camada.add(q); e.quadrados.push(q);
  }
  e.mostrar = (i, canvas) => { const m = e.quadrados[i].material; m.map?.dispose(); m.map = new THREE.CanvasTexture(canvas); m.map.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true; };
  ctx.render = () => {
    const r = ctx.renderer; r.setScissorTest(false); r.setViewport(0, 0, ctx.width, ctx.height); r.setClearColor(0x15181e); r.autoClear = true; r.clear(); r.autoClear = false; r.setScissorTest(true);
    for (const t of TELAS) {
      const v = [t.x, ctx.height - t.y - t.h * t.k, t.w * t.k, t.h * t.k]; r.setViewport(...v); r.setScissor(...v);
      camera.aspect = t.w / t.h; camera.fov = t.w < t.h ? 75 : 40; camera.lookAt(0, 0.7, 0); camera.updateProjectionMatrix(); r.render(scene, camera);
    }
    r.setScissorTest(false); r.setViewport(0, 0, ctx.width, ctx.height); r.render(camada, tampa);
  };
  // O menu de quem escreveu para 1280x720: posição fixa, texto em uma linha, sem anel de foco, uma <div> por item.
  document.head.append(novo('style', { textContent: ANTES + LINHA, id: 'antes' }));
  for (const [i, t] of TELAS.entries()) {
    const corpo = novo('div', { className: 'antes' });
    if (t.nome === 'lista') corpo.append(novo('div', { className: 'lista', tabIndex: 0 }, ...MIL.map((x) => novo('div', { textContent: x }))));
    else corpo.append(...TEXTOS.map((x, n) => { const b = novo('button', { textContent: x }); b.style.top = `${300 + n * 60}px`; return b; }));
    const raiz = novo('div', {}, corpo); raiz.style.cssText = `position:absolute;left:0;top:0;width:${t.w}px;height:${t.h}px`;
    document.body.append(raiz);
    (raiz.querySelector('button') ?? raiz.querySelector('.lista')).focus({ preventScroll: true });
    const foto = await fotografar(raiz, ANTES, t.w, t.h);
    e.mostrar(i, foto);
    e.medidas[t.nome] = t.nome === 'lista' ? { linhas: corpo.querySelectorAll('.lista *').length } : medirTela(t, raiz, foto);
    raiz.remove();
  }
  return e;
}

export async function apply(ctx, e) {
  document.head.append(novo('style', { textContent: ESTILO }));
  for (const [i, t] of TELAS.entries()) {
    const raiz = novo('div', { className: `interface${t.nome === 'lista' ? ' mil' : ''}` });
    raiz.style.cssText = `position:absolute;inset:auto;left:0;top:0;width:${t.w}px;height:${t.h}px;--topo:${t.seguro[0]}px;--base:${t.seguro[1]}px`;
    document.body.append(raiz);
    const ui = new Interface(raiz), tela = novo('div', { className: 'tela' });
    let lista;
    if (t.nome === 'lista') tela.append(novo('div', { className: 'lista', id: 'itens', tabIndex: 0 }));
    else tela.append(...TEXTOS.map((x) => novo('button', { textContent: x })));
    ui.abrir(tela);
    if (t.nome === 'lista') { lista = criarLista(tela.firstChild); lista.marcar(MARCADO); }
    ui.usar('controle');
    await quadros();
    const foto = await fotografar(raiz, ESTILO + LINHA, t.w, t.h);
    e.mostrar(i, foto);
    e.medidas[t.nome] = lista ? { linhas: tela.querySelectorAll('.linha').length } : medirTela(t, raiz, foto);
    raiz.remove();
  }
  e.roteiro = await percorrer();
}

const criarLista = (el, escolher = () => {}, outras = {}) => listaLonga(el, { total: 1000, altura: 48, criar: () => novo('div', { className: 'linha' }), preencher: (l, i) => { l.textContent = MIL[i]; }, escolher, ...outras });

/** Uma pessoa com o controle, depois com teclado, mouse e dedo. Devolve o que aconteceu em cada passo. */
async function percorrer() {
  const raiz = novo('div', { className: 'interface' }), entrada = novo('div'), pad = { buttons: [], axes: [0, 0] }, passos = [];
  raiz.style.cssText = 'position:absolute;inset:auto;left:0;top:0;width:854px;height:480px'; document.body.append(raiz);
  const ui = new Interface(raiz, { entrada, lerControles: () => [null, pad] }), foco = () => document.activeElement.textContent || document.activeElement.type || document.activeElement.className;
  const sozinha = new Interface(novo('div')); let caiu = false;
  sozinha.quadro(0.016);                                                          // a leitura padrão do navegador, sem controle ligado
  navigator.getGamepads = () => { throw new DOMException('negado', 'SecurityError'); };
  try { sozinha.quadro(0.016); } catch { caiu = true; }
  delete navigator.getGamepads;
  const anotar = (nome, ok, detalhe = foco()) => passos.push({ nome, ok, detalhe });
  const aperta = (n) => { pad.buttons[n] = { pressed: true }; ui.quadro(0.016); }, solta = (n) => { pad.buttons[n] = { pressed: false }; ui.quadro(0.016); }, toque = (n) => { aperta(n); solta(n); };
  const tecla = (key, code = key, alvo = entrada, repeat = false) => { const ev = new Event('keydown', { cancelable: true, bubbles: true }); Object.assign(ev, { key, code, repeat }); alvo.dispatchEvent(ev); return ev; };
  const soltaTecla = (code) => entrada.dispatchEvent(Object.assign(new Event('keyup'), { code }));
  const menu = (...textos) => novo('div', { className: 'tela' }, ...textos.map((x) => novo('button', { textContent: x })));
  const centro = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
  let volume = 50, apagou = 0;
  const pausa = menu('Continuar', 'Opções', 'Apagar save'), barra = novo('input', { type: 'range', min: 0, max: 100, step: 5, value: 50, oninput: () => { volume = +barra.value; } }), caixa = novo('div', { className: 'lista', tabIndex: 0 });
  caixa.style.height = '200px';
  const opcoes = novo('div', { className: 'tela' }, barra, caixa, novo('button', { textContent: 'Fechar' }));
  pausa.children[1].onclick = () => ui.abrir(opcoes);
  pausa.children[2].onclick = async () => { if (await ui.perguntar('Apagar o save 2? Não dá para desfazer.', 'Apagar')) apagou++; };

  anotar('iframe que proíbe o controle não derruba o jogo', !caiu);
  ui.abrir(pausa); tecla('Escape'); soltaTecla('Escape');                         // o jogo ouviu o Esc primeiro e abriu a pausa; o mesmo evento chega à interface
  anotar('o Esc que abre a pausa não a fecha', ui.pilha.topo?.tela === pausa);
  anotar('o menu abre com foco e pausa', foco() === 'Continuar' && ui.pilha.pausado);
  toque(13); toque(0);
  anotar('o botão A abre as opções e a tela de baixo fica inerte', !opcoes.hidden && pausa.hidden && pausa.inert && foco() === 'range');
  toque(15); toque(15); toque(14);
  anotar('o direcional mexe no volume', volume === 55);
  let escolhido = -1; const lista = criarLista(caixa, (i) => { escolhido = i; });
  toque(13);
  aperta(13); for (let i = 0; i < 62; i++) ui.quadro(1 / 60); solta(13);
  toque(0);
  anotar('segurar o direcional por 1 s anda 8 itens na lista', escolhido === 8);
  lista.marcar(999); toque(13);
  anotar('no último item, o foco sai da lista', foco() === 'Fechar');
  lista.marcar(0); caixa.focus(); toque(5); toque(5); toque(4);
  anotar('R1 e L1 andam por página na lista', lista.marcado === 8);
  lista.mudar(3); caixa.dispatchEvent(new MouseEvent('click', { detail: 1, clientX: centro(caixa), clientY: caixa.getBoundingClientRect().top + 48 * 3.5 }));
  anotar('o clique abaixo do último item não escolhe nada', escolhido === 8 && lista.marcado === 2);
  lista.mudar(0); caixa.focus(); toque(0); toque(13);
  anotar('a lista vazia não escolhe e solta o foco', escolhido === 8 && foco() === 'Fechar'); lista.mudar(1000);
  toque(9);
  anotar('B ou Start devolve o foco ao botão de origem e o jogo segue pausado', foco() === 'Opções' && ui.pilha.pausado);
  toque(13); toque(0);
  anotar('a pergunta perigosa abre em Cancelar', foco() === 'Cancelar' && !pausa.hidden && pausa.inert);
  toque(0); await quadros(1);
  anotar('apertar A duas vezes não apaga o save', apagou === 0 && foco() === 'Apagar save');
  toque(0); toque(13); toque(0); await quadros(1);
  anotar('confirmar apaga', apagou === 1);
  pausa.children[2].remove(); toque(13);
  anotar('o botão com foco some e o controle ainda acha saída', foco() === 'Continuar');

  const campo = entrada.appendChild(novo('input', { type: 'text' }));
  tecla('ArrowDown', 'ArrowDown', campo); anotar('seta em campo de texto não tira o foco dele', foco() === 'Continuar');
  tecla('ArrowDown'); tecla('q');
  anotar('a seta do teclado anda no menu', foco() === 'Opções' && ui.aparelho === 'teclado');
  const ponteiro = (alvo, tipo, pointerType, movementX = 0) => alvo.dispatchEvent(new PointerEvent(tipo, { bubbles: true, pointerType, movementX }));
  for (let i = 0; i < 5; i++) ponteiro(pausa.children[0], 'pointermove', 'mouse', 1);
  anotar('a mesa treme e os ícones não mudam', ui.aparelho === 'teclado');
  for (let i = 0; i < 5; i++) ponteiro(pausa.children[0], 'pointermove', 'mouse', 1); // devagar, de 1 em 1 pixel
  anotar('o foco acompanha o mouse', ui.aparelho === 'mouse' && foco() === 'Continuar');
  ponteiro(pausa, 'pointermove', 'touch', 12); ponteiro(pausa, 'pointerdown', 'mouse'); ponteiro(pausa, 'pointerdown', 'touch');
  anotar('o toque é notado', ui.aparelho === 'toque');
  ui.abrir(opcoes); lista.marcar(0); caixa.focus(); tecla('ArrowDown'); tecla('Enter');
  anotar('Enter escolhe na lista', escolhido === 1 && lista.marcado === 1);
  lista.marcar(5); const espaco = tecla(' ', 'Space'); tecla(' ', 'Space', entrada, true);
  anotar('o Espaço escolhe na lista, e o clique é da interface', escolhido === 5 && espaco.defaultPrevented); lista.marcar(0);
  anotar('segurar Enter não aperta de novo', tecla('Enter', 'Enter', entrada, true).defaultPrevented);
  caixa.dispatchEvent(new MouseEvent('click', { detail: 1, clientX: centro(caixa), clientY: caixa.getBoundingClientRect().top + 48 * 2.5 }));
  anotar('o clique marca o item certo', escolhido === 2);
  barra.disabled = true; ui.voltar(); ui.quadro(0.016);

  tecla('Escape');
  ui.quadro(0.016);
  anotar('o jogo espera soltar a tecla que fechou o menu', !ui.pilha.livre && ui.pilha.pausado && document.activeElement === document.body);
  soltaTecla('Escape'); entrada.dispatchEvent(new Event('blur')); soltaTecla('q');
  pad.axes = [0, -0.9]; ui.quadro(0.016); pad.axes = [-0.9, 0]; ui.quadro(0.016); pad.axes = [0.9, 0]; ui.quadro(0.016); pad.axes = [0, 0.9]; ui.quadro(0.016); pad.axes = []; ui.quadro(0.016); // controle sem analógico
  anotar('solta a tecla, o jogo volta', ui.pilha.livre && !ui.pilha.pausado);
  ui.abrir(pausa); tecla('w', 'KeyW'); pausa.children[0].onclick = () => ui.voltar(); pausa.children[0].click(); ui.quadro(0.016);
  anotar('quem clica em Continuar com o W apertado já sai andando', ui.pilha.livre);
  await conferirAjustes(ui, raiz, menu, toque, anotar);
  // A partida acabou no meio de um pulo: o A já vinha apertado, e a pessoa ainda martela o Enter.
  let denovo = 0; const fim = menu('De novo'); fim.firstChild.onclick = () => { denovo++; ui.fecharTudo(); };
  aperta(0); ui.abrir(fim, { fixa: true, espera: 0.1 }); tecla('Enter'); soltaTecla('Enter'); solta(0); aperta(0); solta(0); const surda = denovo === 0 && fim.inert;
  for (let i = 0; i < 5; i++) ui.quadro(0.016);
  anotar('a tela que abre sozinha espera antes de aceitar botão', surda && !fim.inert && foco() === 'De novo');
  document.activeElement.blur(); tecla('Enter'); soltaTecla('Enter'); ui.quadro(0.016); ui.abrir(fim, { fixa: true }); document.activeElement.blur(); toque(0); ui.quadro(0.016);
  anotar('clicaram no fundo e o foco sumiu: Enter e A valem para o primeiro botão', denovo === 2 && ui.pilha.livre, denovo);
  aperta(0); ui.abrir(pausa); ui.quadro(0.016); const abriu = ui.pilha.pausado && !pausa.hidden; ui.voltar(); ui.quadro(0.016);
  anotar('o A do pulo, preso desde antes da pausa, não aperta Continuar nem segura a volta', abriu && ui.pilha.livre && !ui.pilha.pausado); solta(0);
  const titulo = menu('Jogar'); titulo.firstChild.onclick = () => ui.fecharTudo(); ui.abrir(titulo, { fixa: true, pausa: false }); toque(1);
  const ficou = !titulo.hidden; toque(0); ui.quadro(0.016);
  anotar('B não fecha o título, e o botão Jogar fecha', ficou && titulo.hidden && ui.pilha.livre);
  raiz.remove();
  return passos;
}

/** O que muda com o idioma e com o tamanho da tela: barra em árabe, liga e desliga, grade e lista na unidade de 1440p. */
async function conferirAjustes(ui, raiz, menu, toque, anotar) {
  const barra = novo('input', { type: 'range', min: 0, max: 100, step: 5, value: 50 }), chave = novo('button', { role: 'switch', ariaChecked: 'false', textContent: 'Tremor' }), caixa = novo('div', { className: 'lista', id: 'grade', tabIndex: 0 });
  chave.onclick = () => { chave.ariaChecked = chave.ariaChecked !== 'true'; };
  caixa.style.height = 'calc(150px * var(--u))';
  const tela = novo('div', { className: 'tela' }, barra, chave, caixa); ui.abrir(tela);
  raiz.dir = 'rtl'; toque(15); toque(15); toque(14);                              // em árabe, a direita da barra é o zero
  anotar('em árabe, a barra anda para o lado que a pessoa aperta', +barra.value === 45, barra.value);
  const bolinha = () => getComputedStyle(chave, '::after').content; let antes;
  toque(13); antes = bolinha(); toque(0);
  anotar('o botão A liga a chave, e o desenho muda', chave.ariaChecked === 'true' && antes !== bolinha(), `${antes} ${bolinha()}`);
  toque(5); anotar('fora da lista, R1 não tira o foco do lugar', document.activeElement === chave);
  const pegou = [], grade = criarLista(caixa, (i) => pegou.push(i), { total: 13, colunas: 5 }), casa = (i) => caixa.querySelector(`#grade-${i}`).getBoundingClientRect();
  toque(13); toque(14); toque(13); toque(15); toque(12);                          // esquerda avança: a primeira casa é a da direita
  const clicar = (i) => caixa.dispatchEvent(new MouseEvent('click', { detail: 1, clientX: casa(i).left + 9, clientY: casa(i).top + 9 }));
  const ida = grade.marcado; clicar(3);
  anotar('em árabe, a grade espelha', ida === 0 && casa(0).left > casa(1).left && pegou.at(-1) === 3, `${ida}, ${pegou}`);
  raiz.dir = 'ltr'; grade.marcar(8); toque(13); const curta = grade.marcado; grade.marcar(4); toque(15);
  anotar('a grade para na ponta da fileira, e a última é curta', curta === 12 && grade.marcado === 4, `${curta}, ${grade.marcado}`);
  clicar(7); anotar('o clique na grade pega a casa certa', pegou.at(-1) === 7, `${pegou}`);
  grade.marcar(12); raiz.style.width = '2560px'; raiz.style.height = '1440px'; await quadros(3);   // a janela cresceu com a tela aberta: a unidade dobra
  const l = casa(12), c = caixa.getBoundingClientRect(), alto = Math.round(l.height), miolo = caixa.firstChild.offsetHeight;
  anotar('em 1440p, a linha da lista cresce com o botão', alto === 96 && miolo === 288 && l.bottom <= c.bottom + 1 && l.top >= c.top - 1, `linha ${alto}, botão ${chave.offsetHeight}`);
  ui.voltar(); tela.remove(); raiz.style.width = '854px'; raiz.style.height = '480px'; ui.quadro(0.016);
}

export const measure = (ctx, e) => ({ ...structuredClone(e.medidas), roteiro: e.roteiro ?? [] });

export function check({ antes, depois, dif }) {
  const telas = ['ultrawide', 'portátil', 'celular'];
  return [
    { nome: 'a posição fixa quebra nas três telas', ok: telas.every((t) => antes[t].ruins.length), detalhe: telas.map((t) => `${t}: ${antes[t].ruins.length} de 4`).join(', ') },
    { nome: 'todo botão inteiro, dentro da área segura e sem texto cortado', ok: telas.every((t) => !depois[t].ruins.length), detalhe: telas.map((t) => `${t}: ${depois[t].ruins.length} de 4`).join(', ') },
    { nome: 'o foco aparece, com contraste de 3 ou mais', ok: telas.every((t) => depois[t].foco >= 3), detalhe: telas.map((t) => `${antes[t].foco.toFixed(1)} -> ${depois[t].foco.toFixed(1)}`).join(', ') },
    { nome: 'mil itens cabem em até 20 linhas', ok: antes.lista.linhas === 1000 && depois.lista.linhas <= 20, detalhe: `${antes.lista.linhas} -> ${depois.lista.linhas}` },
    ...(depois.roteiro.length ? depois.roteiro : [{ nome: 'o roteiro com controle, teclado, mouse e toque rodou', ok: false }]),
    { nome: 'a imagem mudou', ok: dif.fracMudou > 0.1, detalhe: `${(dif.fracMudou * 100).toFixed(0)}%` },
  ];
}
