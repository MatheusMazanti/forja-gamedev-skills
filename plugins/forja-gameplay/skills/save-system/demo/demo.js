// Seis aberturas do mesmo jogo, com o localStorage de verdade do navegador, cada uma em seu iframe.
// Antes: o código que todo mundo escreve, JSON.parse direto. Depois: a classe Guarda, de scripts/guarda.mjs.
export const meta = { titulo: 'save-system', legendaAntes: 'JSON.parse direto', legendaDepois: 'classe Guarda' };

const V1 = (dados) => JSON.stringify({ versao: 1, dados }), BOM = V1({ recorde: 120, musica: true, idioma: 'pt' });
// nome do caso, o que já está guardado, o que o jogo faz ao abrir e o recorde que a pessoa espera ver
const CASOS = [
  { nome: 'site que bloqueia', preso: true, pontos: 50, certo: 50 },
  { nome: 'save cortado', jogo: BOM.slice(0, 25), copia: BOM, certo: 120 },
  { nome: 'campo mexido', jogo: BOM.replace('120', '"muito"'), certo: 0 },
  { nome: 'save da versão 1', jogo: V1({ pontos: 70 }), versao: 2, certo: 70 },
  { nome: 'sem espaço', jogo: BOM, cheio: true, pontos: 500, certo: 500 },
  { nome: 'duas abas', jogo: BOM, outra: V1({ recorde: 900, musica: true, idioma: 'pt' }), certo: 900 },
];
// O jogo de cada iframe, nas duas versões. Ele abre, espera a outra aba gravar (quando há outra), muda os dados e diz o que mostraria na tela.
const DIRETO = (c) => `
  const save = JSON.parse(localStorage.getItem(CHAVE))?.dados ?? { recorde: 0, musica: true };
  await outraAba();
  save.recorde = Math.max(save.recorde, ${c.pontos ?? 0}); save.musica = false; save.fases = Array(400).fill(1);
  localStorage.setItem(CHAVE, JSON.stringify({ versao: ${c.versao ?? 1}, dados: save }));
  dizer({ recorde: JSON.parse(localStorage.getItem(CHAVE)).dados.recorde });`;
const COM_GUARDA = (c) => `
  const campos = { recorde: [0, (v) => v >= 0], musica: [true], idioma: ['pt'], fases: [[]] };
  const guarda = new Guarda(CHAVE, ${c.versao ?? 1}, campos, { 2: (d) => ({ ...d, recorde: d.pontos }) });
  await outraAba();
  const saiu = guarda.mudar((d) => { d.recorde = Math.max(d.recorde, ${c.pontos ?? 0}); d.musica = false; d.fases = Array(400).fill(1); });
  dizer({ recorde: guarda.dados.recorde, saiu });`;

/** Enche o que sobra do localStorage até o último caractere, e devolve quanto entrou. */
function encher(letra = 'x') {
  let texto = '';
  for (let n = 2 ** 24; n >= 1; n /= 2) try { localStorage.setItem('peso', texto + letra.repeat(n)); texto += letra.repeat(n); } catch { /* não coube: tenta a metade */ }
  return texto.length;
}

function abrir(caso, i, codigo, classe) {
  const chave = `caso-${i}`, quadro = document.createElement('iframe');
  localStorage.clear();
  if (caso.jogo) localStorage.setItem(chave, caso.jogo);
  if (caso.copia) localStorage.setItem(`${chave}.bak`, caso.copia);
  if (caso.cheio) encher();
  if (caso.preso) quadro.setAttribute('sandbox', 'allow-scripts');       // como um portal que põe o jogo em um quadro sem armazenamento
  return new Promise((pronto) => {
    addEventListener('message', function ouvir({ source, data }) {
      if (source !== quadro.contentWindow) return;
      if (data.esperando) { if (caso.outra) localStorage.setItem(chave, caso.outra); quadro.contentWindow.postMessage('siga', '*'); return; }
      removeEventListener('message', ouvir); quadro.remove();
      pronto({ ...data, salvo: caso.preso ? null : localStorage.getItem(chave) });
    });
    quadro.srcdoc = `<script type="module">${classe}
      const CHAVE = '${chave}', dizer = (x) => parent.postMessage(x, '*');
      const outraAba = () => new Promise((ok) => { onmessage = ok; dizer({ esperando: true }); });
      try { ${codigo(caso)} } catch (e) { dizer({ erro: e.name }); }<\/script>`;
    document.body.append(quadro);
  });
}

/** O que a pessoa vê: a tela do jogo com o recorde, ou a tela preta de quem parou no erro. */
function pintar(resultados) {
  const c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), g = c.getContext('2d');
  g.fillStyle = '#e8ecf4'; g.fillRect(0, 0, 640, 360); g.textAlign = 'center';
  resultados.forEach((r, i) => {
    const x = 12 + (i % 3) * 208, y = 52 + Math.floor(i / 3) * 152, certo = r.recorde === CASOS[i].certo;
    g.fillStyle = r.erro ? '#000' : '#7cc4ee'; g.fillRect(x, y, 200, 116);
    if (!r.erro) { g.fillStyle = '#4f9e57'; g.fillRect(x, y + 92, 200, 24); g.fillStyle = '#ffc53d'; g.beginPath(); g.arc(x + 100, y + 80, 12, 0, 7); g.fill(); }
    g.fillStyle = r.erro ? '#ff8d8d' : '#14181f'; g.font = `700 ${r.erro ? 14 : 24}px sans-serif`;
    g.fillText(r.erro ?? `recorde ${r.recorde}`, x + 100, y + 44);
    g.fillStyle = certo ? '#1d7a35' : '#b3261e'; g.fillRect(x, y + 116, 200, 24);
    g.fillStyle = '#fff'; g.font = '600 14px sans-serif'; g.fillText(`${CASOS[i].nome}: ${certo ? 'certo' : `era ${CASOS[i].certo}`}`, x + 100, y + 133);
  });
  return c;
}

export async function setup(ctx) {
  const { THREE, scene } = ctx;
  const fonte = await (await fetch(new URL('../scripts/guarda.mjs', import.meta.url))).text();
  const e = { classe: /\/\/ trecho: guarda\n([\s\S]*?)\/\/ fim: guarda/.exec(fonte)[1], medidas: {} };
  e.rodar = async (codigo) => {
    const lista = [];
    for (const [i, c] of CASOS.entries()) lista.push(await abrir(c, i, codigo, e.classe));
    localStorage.clear(); e.medidas = { resultados: lista };
    scene.background?.dispose?.(); scene.background = Object.assign(new THREE.CanvasTexture(pintar(lista)), { colorSpace: THREE.SRGBColorSpace });
  };
  e.limites = [encher('x')]; localStorage.clear(); e.limites.push(encher('漢')); localStorage.clear();
  await e.rodar(DIRETO);
  return e;
}
export const apply = (ctx, e) => e.rodar(COM_GUARDA);
export const measure = (ctx, e) => ({ ...e.medidas, limites: e.limites });

export function check({ antes, depois }) {
  const a = antes.resultados, d = depois.resultados, diz = (r) => r.map((x) => x.erro ?? x.recorde).join(', ');
  return [
    { nome: 'sem a classe, os seis casos dão errado', ok: a.every((r, i) => r.recorde !== CASOS[i].certo), detalhe: diz(a) },
    ...CASOS.map((c, i) => ({ nome: `${c.nome}: o recorde certo aparece`, ok: d[i].recorde === c.certo, detalhe: `${d[i].erro ?? d[i].recorde}, ${d[i].saiu}` })),
    { nome: 'o site que bloqueia e a falta de espaço são ditos ao jogo', ok: d[0].saiu === 'bloqueado' && d[4].saiu === 'cheio' && [1, 2, 3, 5].every((i) => d[i].saiu === 'gravado'), detalhe: d.map((r) => r.saiu).join(', ') },
    { nome: 'sem espaço, o save anterior fica inteiro', ok: d[4].salvo === BOM, detalhe: d[4].salvo },
    { nome: 'cabem 5 milhões de caracteres, contando a chave', ok: depois.limites.every((n) => n + 'peso'.length === 5 * 1024 * 1024), detalhe: depois.limites.join(' e ') },
  ];
}
