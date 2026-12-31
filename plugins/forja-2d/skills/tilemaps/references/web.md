# Tilemaps na web, em Canvas 2D

**Prova:** executado em Node, em `scripts/mapa.mjs --teste` (o leitor), e no Chromium 159, em `demo/demo.js` (o desenho).

Sem biblioteca. Todas as medidas são em pixels do mundo: um bloco tem 16, e `zoom` diz quantos pixels da tela cada um ocupa. O Phaser já traz as duas partes (`phaser-workflow`).

## Ler o mapa em letras (testado em `scripts/mapa.mjs`)

Copie o bloco e mude só a legenda:

```js scripts/mapa.mjs#mapa
/**
 * blocos: letras que ficam na grade ('#' chão, '^' espinho). solidos: as que seguram o corpo; tijolo novo entra nas duas listas, senão o herói o atravessa.
 * objetos: { letra: tipo }, que saem da grade e viram uma lista.
 * unicos: tipos que precisam aparecer uma vez só. O vazio é '.', e nunca espaço: editor e agente apagam espaço no fim da linha.
 * O erro diz todos os problemas de uma vez, com linha e coluna contadas a partir de 1, no canto do mapa.
 */
export function lerMapa(texto, { blocos = '#', solidos = '#', objetos = {}, unicos = [], bloco = 16 } = {}) {
  const linhas = texto.replace(/^\s*\n|\s+$/g, '').split('\n').map((l) => l.trim()), colunas = linhas[0].length, erros = [];
  const mapa = { colunas, linhas: linhas.length, bloco, largura: colunas * bloco, altura: linhas.length * bloco, objetos: [] };
  linhas.forEach((l, cy) => {
    if (l.length !== colunas) erros.push(`linha ${cy + 1}: tem ${l.length} letras, e a primeira tem ${colunas}`);
    [...l].forEach((c, cx) => {
      if (c in objetos) mapa.objetos.push({ tipo: objetos[c], cx, cy, x: (cx + 0.5) * bloco, y: (cy + 1) * bloco });   // o pé: meio do bloco, embaixo
      else if (c !== '.' && !blocos.includes(c)) erros.push(`linha ${cy + 1}, coluna ${cx + 1}: letra ${JSON.stringify(c)} desconhecida; valem . ${[...blocos, ...Object.keys(objetos)].join(' ')}`);
    });
  });
  for (const tipo of unicos) {
    const n = mapa.objetos.filter((o) => o.tipo === tipo).length;
    if (n !== 1) erros.push(`"${tipo}" aparece ${n} vezes, e precisa ser 1`);
  }
  if (erros.length) throw new Error(`mapa com ${erros.length} ${erros.length === 1 ? 'erro' : 'erros'}:\n${erros.slice(0, 10).join('\n')}`);
  mapa.letra = (cx, cy) => (blocos.includes(linhas[cy]?.[cx]) ? linhas[cy][cx] : '.');            // fora do mapa, vazio
  mapa.solido = (cx, cy) => cx < 0 || cx >= colunas || solidos.includes(mapa.letra(cx, cy));       // os lados são parede; em cima e embaixo se passa
  mapa.trocar = (cx, cy, letra) => { linhas[cy] = linhas[cy].slice(0, cx) + letra + linhas[cy].slice(cx + 1); };   // bloco que quebra ou porta que abre
  mapa.achar = (tipo) => mapa.objetos.filter((o) => o.tipo === tipo);
  return mapa;
}

/** Junta os blocos sólidos vizinhos em retângulos { x, y, l, a }, em pixels: menos contas por passo, e nenhuma emenda no meio do chão. Traz também os dois lados do mapa. */
export function juntarParedes(mapa) {
  const B = mapa.bloco, usado = new Set(), saida = [-B, mapa.largura].map((x) => ({ x, y: -mapa.altura, l: B, a: mapa.altura * 3 }));
  const livre = (cx, cy) => cx < mapa.colunas && cy < mapa.linhas && mapa.solido(cx, cy) && !usado.has(cy * mapa.colunas + cx);
  for (let cy = 0; cy < mapa.linhas; cy++) for (let cx = 0; cx < mapa.colunas; cx++) {
    if (!livre(cx, cy)) continue;
    let l = 1, a = 1;
    while (livre(cx + l, cy)) l++;
    const cabe = (y) => { for (let i = 0; i < l; i++) if (!livre(cx + i, y)) return false; return true; };
    while (cabe(cy + a)) a++;
    for (let y = cy; y < cy + a; y++) for (let x = cx; x < cx + l; x++) usado.add(y * mapa.colunas + x);
    saida.push({ x: cx * B, y: cy * B, l: l * B, a: a * B });
  }
  return saida;
}
```

A fase do jogo, com a legenda em um lugar só:

```js scripts/mapa.mjs#fase
/** A legenda do jogo fica em um lugar só: o leitor, o desenho e o teste usam a mesma. */
export const LEGENDA = { blocos: '#^', objetos: { P: 'heroi', F: 'fim', o: 'moeda' }, unicos: ['heroi', 'fim'], bloco: 16 };
export const FASE = `
......................
..........oo..........
.........####.........
.P..o............o..F.
#######..^^..#########
#######..##..#########
`;
export function montarFase(texto = FASE) {
  const mapa = lerMapa(texto, LEGENDA), [heroi] = mapa.achar('heroi'), [fim] = mapa.achar('fim');
  return { mapa, heroi: { x: heroi.x, y: heroi.y }, fim, moedas: mapa.achar('moeda'), paredes: juntarParedes(mapa) };
}
```

- `x` e `y` de cada objeto são o pé, no meio do bloco. Um corpo com o canto em cima à esquerda, como o de `character-controller`, nasce em `(x - largura / 2, y - altura)`.
- `paredes` já vem no formato de `moverEmBlocos`, de `character-controller`.
- Espinho fica na grade sem ser sólido: pergunte `mapa.letra(cx, cy) === '^'`.
- Plataforma vazada, que se atravessa por baixo, não sai daqui: ponha `'='` em `blocos` e some a `paredes` um `{ x, y, l: 16, a: 4, vazada: true }` por letra, ou use `lerFase`, de `level-design`, que já a separa.
- **Mapa com erro não abre,** e o erro diz tudo de uma vez:

```text
mapa com 2 erros:
linha 4: tem 21 letras, e a primeira tem 22
linha 5, coluna 11: letra "x" desconhecida; valem . # ^ P F o
```

Fase em arquivo separado: `node scripts/mapa.mjs fase1.txt --blocos '#^' --objetos 'P=heroi,F=fim,o=moeda'` confere e sai com código 1 se houver erro.

## Desenhar em pedaços guardados (testado em `demo/demo.js`)

Um `fillRect` por bloco deixa linhas finas entre os blocos e repete todo o trabalho a cada quadro. A classe pinta cada pedaço de 16 × 16 blocos uma vez, em um canvas à parte, e depois só o copia. Na mesma cena, com zoom de 2,37 e a câmera andando, foram de 44.828 pixels de fresta em dez quadros para zero, e de 139 pinturas para 4 cópias por quadro.

![À esquerda, uma grade de linhas finas no meio da terra; à direita, a terra lisa](../demo/antes-depois.jpg)

```js demo/pedacos.js#pedacos
/** Desenha um mapa de blocos em Canvas 2D. Cada pedaço de lado x lado blocos é pintado uma vez, em um canvas à parte, e depois só copiado. */
export class Pedacos {
  /** pintar(g, letra, x, y, cx, cy) pinta um bloco, em pixels do mundo. Ele pode passar um pouco da borda, como um capim. liso: false para pixel art. memoria: MB de pedaços guardados fora da tela. */
  constructor(mapa, pintar, { lado = 16, memoria = 64, liso = true } = {}) { Object.assign(this, { mapa, pintar, lado, memoria, liso, prontos: new Map(), escala: 0 }); }

  /** (camX, camY): o canto de cima à esquerda da vista, em pixels do mundo. zoom: pixels do canvas por pixel do mundo. Não importa a transformação que o ctx tinha: ela volta no fim. */
  desenhar(ctx, camX, camY, zoom) {
    const T = this.lado * this.mapa.bloco, { width, height } = ctx.canvas, escala = this.liso ? Math.ceil(zoom) : 1, antes = ctx.getTransform();
    if (escala !== this.escala) { this.escala = escala; this.prontos.clear(); }                     // a tela girou ou mudou de zoom: pinta de novo, na resolução certa
    const ultimoX = Math.floor((camX + width / zoom) / T), ultimoY = Math.floor((camY + height / zoom) / T);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = this.liso;                                                          // aqui, e não na criação: mudar o tamanho do canvas apaga este ajuste
    for (let py = Math.floor(camY / T); py <= ultimoY; py++) for (let px = Math.floor(camX / T); px <= ultimoX; px++) {
      const pedaco = this.pegar(px, py);
      if (!pedaco) continue;
      const x = Math.round((px * T - camX) * zoom), y = Math.round((py * T - camY) * zoom);         // as bordas caem em pixel inteiro, e a do vizinho é a mesma conta: não sobra fresta
      ctx.drawImage(pedaco, x, y, Math.round(((px + 1) * T - camX) * zoom) - x, Math.round(((py + 1) * T - camY) * zoom) - y);
    }
    ctx.setTransform(antes);
    const naTela = (ultimoX - Math.floor(camX / T) + 1) * (ultimoY - Math.floor(camY / T) + 1), cabem = this.memoria * 1e6 / (4 * (T * escala) ** 2);   // 4 bytes por pixel
    while (this.prontos.size > Math.max(cabem, naTela)) this.prontos.delete(this.prontos.keys().next().value);   // sai o que está há mais tempo sem uso, e nunca o que está na tela
  }
  /** O bloco (cx, cy) mudou no mapa: joga fora só os pedaços que o mostram. */
  mudou(cx, cy) { for (const y of [cy - 1, cy + 1]) for (const x of [cx - 1, cx + 1]) this.prontos.delete(`${Math.floor(x / this.lado)},${Math.floor(y / this.lado)}`); }

  pegar(px, py) {
    const chave = `${px},${py}`;
    let pedaco = this.prontos.get(chave);
    if (pedaco === undefined) pedaco = this.criar(px, py);
    this.prontos.delete(chave); this.prontos.set(chave, pedaco);                                    // volta para o fim da fila
    return pedaco;
  }
  criar(px, py) {
    const { lado, mapa, escala } = this, B = mapa.bloco, c = document.createElement('canvas'), g = c.getContext('2d');
    let vazio = true;
    c.width = c.height = lado * B * escala; g.scale(escala, escala); g.translate(-px * lado * B, -py * lado * B);
    for (let cy = py * lado - 1; cy <= (py + 1) * lado; cy++) for (let cx = px * lado - 1; cx <= (px + 1) * lado; cx++) {   // um bloco a mais de cada lado: o capim do vizinho invade este pedaço
      const letra = mapa.letra(cx, cy);
      if (letra !== '.') { vazio = false; this.pintar(g, letra, cx * B, cy * B, cx, cy); }
    }
    return vazio ? null : c;                                                                        // céu não gasta memória
  }
}
```

O pintor é seu: recebe a letra e desenha um bloco. Este olha o vizinho de cima para saber onde vai capim:

```js demo/demo.js#pintor
const TERRA = '#6b4a34', CAPIM = '#5fae57', ESPINHO = '#d8dde6';
/** O desenho de um bloco. O vizinho de cima decide se há capim: é o autotile mais simples. O capim passa 3 pixels da borda. */
export const pintor = (mapa) => (g, letra, x, y, cx, cy) => {
  const B = mapa.bloco;
  if (letra === '^') { g.fillStyle = ESPINHO; g.beginPath(); for (const k of [0, 1]) { g.moveTo(x + k * 8, y + B); g.lineTo(x + k * 8 + 4, y + 4); g.lineTo(x + k * 8 + 8, y + B); } g.fill(); return; }
  g.fillStyle = TERRA; g.fillRect(x, y, B, B);
  if (!mapa.solido(cx, cy - 1)) { g.fillStyle = CAPIM; g.fillRect(x, y - 3, B, 8); }
};
```

Crie uma vez, com `const terreno = new Pedacos(mapa, pintor(mapa))`. Em todo quadro, antes dos personagens, `terreno.desenhar(ctx, camera.x, camera.y, zoom)`. No jogo pronto de `game-architecture`, é `terreno.desenhar(ctx, tela.x, tela.y, tela.zoom)`, logo depois de `tela.olhar(x, y, { l: mapa.largura, a: mapa.altura })`.

- **Só o que fica parado entra no pedaço.** Moeda, herói, água que mexe e capim ao vento são desenhados por cima, a cada quadro.
- **Bloco que quebra:** `mapa.trocar(cx, cy, '.')`, `terreno.mudou(cx, cy)` e `paredes = juntarParedes(mapa)`.
- **Pixel art:** `liso: false` e zoom inteiro. Com zoom quebrado não aparece cor nova, mas uns pixels ficam mais largos que outros.
- **Memória:** cada pedaço ocupa `(16 × 16 × zoom arredondado para cima)² × 4` bytes: 2,4 MB com zoom 3, e 17 MB com o zoom 8 de um monitor 4K. O limite é `memoria`, 64 MB (ponto de partida), e o que está na tela nunca sai.
