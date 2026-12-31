// O único lugar que baixa arquivo. Os caminhos contam a partir do index.html e não começam com "/": assim o jogo abre dentro da subpasta de um portal.
async function imagem(caminho) { const i = new Image(); i.src = caminho; await i.decode(); return i; }                  // decode: o primeiro desenho não engasga
async function audio(caminho) {
  const r = await fetch(caminho);
  if (!r.ok) throw new Error(r.status);
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(await r.arrayBuffer());                                   // decodifica sem esperar o primeiro toque
}

/** carregar({ heroi: 'arte/heroi.png' }, { pegou: 'som/pegou.wav' }, (de0a1) => {}) devolve { imagens, sons }. Se faltar algum, o erro diz todos os que faltaram. */
export async function carregar(imagens, sons = {}, aoAndar = () => {}) {
  const pedidos = [...Object.entries(imagens).map(([n, c]) => ['imagens', n, c, imagem]), ...Object.entries(sons).map(([n, c]) => ['sons', n, c, audio])];
  const saida = { imagens: {}, sons: {} }, faltam = [];
  let prontos = 0;
  await Promise.all(pedidos.map(async ([grupo, nome, caminho, ler]) => {
    try { saida[grupo][nome] = await ler(caminho); } catch { faltam.push(caminho); }
    aoAndar(++prontos / pedidos.length);
  }));
  if (faltam.length) throw new Error(`Não carregou: ${faltam.join(', ')}`);
  return saida;
}
