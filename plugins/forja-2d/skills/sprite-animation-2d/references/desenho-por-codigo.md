# Desenhar personagem e cenário 2D por código

**Prova:** executado no Chromium, com Canvas 2D, em `demo/demo.js`, que mede os pixels. No Godot, leia até a tabela e siga em [desenho-no-godot.md](desenho-no-godot.md).

![A mesma cena: rascunho, paleta e camadas, contorno só no que se toca, herói de peças, e as paletas da tarde e da noite](../demo/desenho-por-codigo.jpg)

Para quando não há imagem pronta. A cena é a mesma nos seis quadros, com as coisas nos mesmos lugares. O estilo é papel recortado: formas chapadas, poucas cores, silhueta forte. Ele perdoa quem não desenha, e é por isso que funciona por código. Pixel art por código não funciona assim: para ela, `pixel-art`.

## A ordem

1. **Paleta, antes de qualquer forma.** Um objeto com 10 nomes, e nenhuma cor escrita no meio do desenho. Uma paleta por hora do dia: o jogo ganha tarde e noite sem uma linha a mais.
2. **Fundo em camadas, apagado.** Céu, três fileiras de morros e névoa. Cada fileira mais perto é mais escura e anda mais depressa.
3. **Contorno só no que se toca:** herói, inimigo, plataforma, moeda, espinho. O fundo não tem linha nenhuma. Quem joga separa o perigo do enfeite sem pensar.
4. **Três tons no que se toca:** sombra embaixo, cor no meio, um fio de luz em cima. A luz vem sempre do mesmo lado.
5. **Personagem de peças,** com contorno em volta do conjunto, e não de cada peça.
6. **Movimento por último:** pernas pela distância, corpo que desce quando a perna abre, cabeça que mexe um pouco mais, um pano que atrasa, olho que pisca.

| O quê | Número | De onde |
|---|---|---|
| Claridade entre planos vizinhos do fundo | contraste de 1,2 ou mais, e o de perto mais escuro | medido no jogo de exemplo da Forja, de dia e de noite: de 1,23 a 1,50 |
| Saturação do fundo | até 0,5 no HSL; a do herói, 0,7 ou mais | medido no mesmo jogo: de 0,22 a 0,40 no fundo, 0,73 no herói |
| Herói contra cada morro | 3 para 1, no contorno **ou** na cor | ponto de partida: é o mínimo da WCAG para o que não é texto |
| Ritmo das fileiras com a câmera | 0,05, 0,14 e 0,3 | ponto de partida |
| Contorno | 1,3 px para um herói de 48 px | ponto de partida |
| Cabeça | metade da altura do herói | ponto de partida |

O herói contra o morro engana: de dia quem separa é o contorno escuro, e a cor quase empata com o verde. De noite o contorno some no escuro, e quem separa é a cor. Por isso a conta aceita um dos dois, e precisa ser feita em cada paleta.

## Canvas 2D (testado em `demo/demo.js`)

Copie [desenho.js](../demo/desenho.js). É tudo `Path2D`, sem biblioteca. As unidades são pixels do jogo; em tela de celular, `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` antes.

### Paletas e a conferência delas

```js demo/desenho.js#paleta
/** Uma paleta por hora. Os nomes são os mesmos, então o código que desenha não sabe que horas são. */
export const HORAS = {
  dia: { ceu: ['#4aa8d8', '#a5e0e2', '#fff1c9'], morros: ['#b4dcd4', '#86c4b8', '#5a9f92'], nevoa: '#f7efcf', astro: '#fff0a8', nuvem: '#ffffffcc',
    capim: '#57a54b', luz: '#c3ea6d', terra: '#a9663f', funda: '#83482f', contorno: '#3d2430' },
  tarde: { ceu: ['#40528f', '#a9709f', '#ffc08f'], morros: ['#c493ad', '#9b77a3', '#77659b'], nevoa: '#eaa38f', astro: '#fff0c4', nuvem: '#ffd0b8aa',
    capim: '#5d8a5c', luz: '#e6cf7c', terra: '#7b4a52', funda: '#573548', contorno: '#1d1530' },
  noite: { ceu: ['#0f1238', '#2c2a68', '#7a5290'], morros: ['#392f6e', '#2a2354', '#17132f'], nevoa: '#564085', astro: '#f2efff', nuvem: '#7a6cbb55',
    capim: '#2f7180', luz: '#7be0cb', terra: '#40305f', funda: '#2b2047', contorno: '#0e0b29' },
};
```

Fez a sua? Confira antes de olhar. Com os verdes do rascunho nos morros, ela aponta 4 erros:

```js demo/desenho.js#conferir
/** Devolve o que está errado na paleta, ou []. heroi: a cor que ocupa mais área no personagem. */
export function conferirPaleta(p, heroi) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const luz = (h) => rgb(h).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a, b) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
  const viva = (h) => { const c = rgb(h), M = Math.max(...c), m = Math.min(...c); return M === m ? 0 : (M - m) / (1 - Math.abs(M + m - 1)); }; // saturação do HSL
  const erros = [], planos = [p.ceu.at(-1), ...p.morros];
  p.morros.forEach((cor, i) => {
    if (luz(cor) >= luz(planos[i]) || contraste(cor, planos[i]) < 1.2) erros.push(`morro ${i}: precisa ser mais escuro que o plano de trás, com contraste de 1,2`);
    if (viva(cor) > 0.5) erros.push(`morro ${i}: saturação de ${viva(cor).toFixed(2)}, e o fundo vai até 0,5`);
    if (Math.max(contraste(p.contorno, cor), contraste(heroi, cor)) < 3) erros.push(`morro ${i}: nem o contorno nem o herói têm contraste de 3 com ele`); // de dia quem separa é o contorno; de noite, a cor
  });
  return erros;
}
```

### Fundo e chão

Chame `pintarFundo` sem a câmera, e `pintarChao` com ela. O `acaso(n)` no lugar do sorteio é o que mantém cada árvore no lugar quando a tela anda.

```js demo/desenho.js#camadas
export const RITMO = [0.05, 0.14, 0.3]; // quanto cada fileira anda com a câmera: longe é claro e lento, perto é escuro e rápido
const TOPO = [112, 74, 40], ONDA = [26, 20, 13], LARGURA = [150, 110, 80]; // px: altura média, sobe e desce, e largura do morro
const altura = (x, i) => TOPO[i] + Math.sin(x / LARGURA[i] + i * 2) * ONDA[i] + Math.sin(x / LARGURA[i] * 2.7 + i) * ONDA[i] * 0.35;
/** De 0 a 1, e sempre o mesmo para o mesmo n: a árvore não muda de lugar quando a tela anda. */
export const acaso = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** l, a: tamanho da tela. chao: y do chão do jogo. camX: onde a câmera está. */
export function pintarFundo(ctx, l, a, chao, camX, p) {
  const degrade = (y0, y1, cores) => { const g = ctx.createLinearGradient(0, y0, 0, y1); cores.forEach((c, i) => g.addColorStop(i / (cores.length - 1), c)); return g; };
  const bola = (x, y, r) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); }; // sem o moveTo, sobra uma farpa entre as bolas
  ctx.fillStyle = degrade(0, chao, p.ceu); ctx.fillRect(0, 0, l, a);
  const sx = l * 0.78, sy = a * 0.2, halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 110);
  halo.addColorStop(0, `${p.astro}aa`); halo.addColorStop(1, `${p.astro}00`);
  ctx.fillStyle = halo; ctx.fillRect(sx - 110, sy - 110, 220, 220);
  ctx.fillStyle = p.astro; ctx.beginPath(); bola(sx, sy, 20); ctx.fill();
  ctx.fillStyle = p.nuvem;
  for (let i = 0; i < 4; i++) {
    const volta = l + 160, x = (((i + acaso(i)) * volta / 4 - camX * 0.02) % volta + volta) % volta - 80, y = a * (0.1 + acaso(i + 9) * 0.22), k = 0.7 + acaso(i + 5) * 0.5;
    ctx.beginPath(); ctx.roundRect(x - 34 * k, y, 68 * k, 11 * k, 5.5 * k); bola(x - 12 * k, y + 2 * k, 11 * k); bola(x + 8 * k, y, 15 * k); ctx.fill(); // um traço só: transparência não soma
  }
  for (let i = 0; i < 3; i++) {
    const anda = camX * RITMO[i], y = (x) => chao - altura(x + anda, i);
    ctx.fillStyle = degrade(chao - TOPO[i] - ONDA[i], chao + 20, [p.morros[i], p.morros[i], i < 2 ? p.nevoa : p.morros[i]]); // a névoa no pé separa um plano do outro
    ctx.beginPath(); ctx.moveTo(0, a);
    for (let x = 0; x <= l + 8; x += 8) ctx.lineTo(x, y(x));
    ctx.lineTo(l + 8, a);
    const passo = [0, 24, 40][i], k = [0, 0.6, 1][i];
    for (let n = Math.floor(anda / passo) - 1; passo && n * passo < anda + l + passo; n++) if (acaso(n + i * 50) > 0.35) { // silhueta de árvore, da cor do morro
      const x = (n + acaso(n) * 0.7) * passo - anda, r = (9 + acaso(n + 0.4) * 9) * k, base = y(x) + 4;
      if (acaso(n + 0.6) < 0.5) { ctx.moveTo(x - r * 0.75, base); ctx.lineTo(x, base - r * 3.4); ctx.lineTo(x + r * 0.75, base); }
      else { ctx.rect(x - r * 0.13, base - r * 1.4, r * 0.26, r * 1.4); ctx.moveTo(x + r, base - r * 1.9); ctx.ellipse(x, base - r * 1.9, r, r * 1.25, 0, 0, 7); }
    }
    ctx.fill();
  }
}
```

```js demo/desenho.js#chao
/** Quatro faixas, de baixo para cima: terra funda, terra, capim com franja e uma linha de luz. x0 e x1 em px do mundo. */
export function pintarChao(ctx, x0, x1, y, fundo, p) {
  const ondas = (y0, onda) => { ctx.beginPath(); ctx.moveTo(x1, fundo); ctx.lineTo(x0, fundo); for (let x = x0; x <= x1; x += 6) ctx.lineTo(x, y0 + onda(x)); ctx.lineTo(x1, y0 + onda(x1)); ctx.fill(); };
  ctx.fillStyle = p.terra; ctx.fillRect(x0, y, x1 - x0, fundo - y);
  ctx.fillStyle = p.funda; ondas(y + 40, (x) => Math.sin(x / 37) * 5 + Math.sin(x / 13) * 2);
  ctx.fillStyle = p.capim; ctx.fillRect(x0, y - 1, x1 - x0, 7);
  ctx.beginPath();
  for (let n = Math.ceil(x0 / 8); n * 8 < x1; n++) { // contado do mundo, e não de x0: a franja não pula quando a tela anda
    const x = n * 8, r = 3.4 + acaso(n) * 1.8; ctx.moveTo(x + r, y + 5); ctx.arc(x, y + 5, r, 0, Math.PI);
    if (acaso(n + 0.5) > 0.4) { ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 4 - acaso(n) * 5); ctx.lineTo(x + 3.4, y); } // fio de capim
  }
  ctx.fill();
  ctx.fillStyle = p.luz; ctx.fillRect(x0, y - 1.5, x1 - x0, 2.6);
}
```

### O que se toca

Primeiro o contorno de todas as peças, depois todas as cores. Peça por peça, cada emenda fica riscada:

```js demo/desenho.js#recorte
/**
 * Papel recortado: primeiro o contorno de TODAS as peças, depois as cores. As emendas somem, e o personagem fica com uma silhueta só.
 * pecas: de trás para a frente, [{ d: Path2D, cor, linha, x, y, giro, interna }]. Com linha, d é um traço dessa grossura; interna não leva contorno.
 */
export function recorte(ctx, pecas, contorno, grossura = 1.3) {
  const cada = (pintar) => { for (const p of pecas) { ctx.save(); ctx.translate(p.x ?? 0, p.y ?? 0); ctx.rotate(p.giro ?? 0); pintar(p); ctx.restore(); } };
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = contorno;
  cada((p) => { if (!p.interna) { ctx.lineWidth = (p.linha ?? 0) + grossura * 2; ctx.stroke(p.d); } }); // metade do traço fica por baixo da cor
  cada((p) => { if (p.linha) { ctx.strokeStyle = p.cor; ctx.lineWidth = p.linha; ctx.stroke(p.d); } else { ctx.fillStyle = p.cor; ctx.fill(p.d); } });
  ctx.restore();
}
```

```js demo/desenho.js#tocavel
/** Tudo que se toca tem três tons: a sombra embaixo, a cor no meio e um fio de luz em cima. Crie uma vez por plataforma. */
export function pecasDaPlataforma(l, a = 14, [sombra, cor, luz] = ['#d9791f', '#ffc043', '#fff0ae']) {
  const caixa = (largura, altura, raio) => { const d = new Path2D(); d.roundRect(0, 0, largura, altura, raio); return d; };
  return [{ d: caixa(l, a, 6), cor: sombra }, { d: caixa(l, a - 3, 5.5), cor, interna: true }, { d: caixa(l - 8, 2, 1), cor: luz, x: 4, y: 1.4, interna: true }];
}
```

Moeda, espinho e inimigo saem da mesma função, com 3 a 5 peças cada um.

### O herói

O pé é o ponto (0, 0). Quem chama guarda a fase, `fase += dx * lado * PASSADA`, com o `dx` que o corpo andou de verdade: encostado na parede, a perna para. Se você o desenha com `ctx.scale(k, k)`, some `dx * lado * PASSADA / k`: o herói tem 48 px de altura, e diminuído sem isso o pé patina.

```js demo/desenho.js#heroi
const COXA = 9, BOTA = 4.5, ABRE = 0.8, QUADRIL = COXA + BOTA; // px do quadril ao tornozelo, px da bota, quanto a perna abre, em radianos, e a altura do quadril
/** Quanto a fase anda por pixel de chão: em meia volta, o pé recua 2 × COXA × sen(ABRE) = 12,9 px. Com outro número, ele patina. */
export const PASSADA = Math.PI / (2 * COXA * Math.sin(ABRE));

const d = (texto) => new Path2D(texto), VERMELHO = '#e8484f', PELE = '#ffd9b3', ESCURO = '#2b1a24';
const PERNA = d(`M0 0 L0 ${COXA}`), CALCADO = d(`M-3.2 -1.5 H2 Q3 1 6.5 1.4 Q7.6 ${BOTA} 6 ${BOTA} H-3.2 Z`), BRACO = d('M0 0 L0 8'), MAO = d('M0 8 L0 9.4');
/** As peças nascem uma vez, com o eixo em (0, 0): é o ponto por onde elas giram. y para cima é negativo, e o pé do herói é (0, 0). */
const P = {
  ponta: { d: d('M2 -3 Q-9 -6 -19 -2 L-15 2 L-18 6 Q-8 5 2 3 Z'), cor: '#ffcf4d', x: -4 }, bracoTras: { d: BRACO, cor: '#b32f3b', linha: 5, x: 3 },
  pernaTras: { d: PERNA, cor: '#37446f', linha: 5, x: 2.4 }, botaTras: { d: CALCADO, cor: '#5b3527' }, perna: { d: PERNA, cor: '#4d61a0', linha: 5.4, x: -2.4 }, bota: { d: CALCADO, cor: '#7f4e36' },
  corpo: { d: d('M-6 -14 Q-10 -1 -9 1 Q0 4 9 1 Q9 -4 6 -14 Z'), cor: VERMELHO }, cinto: { d: d('M-8.4 -3 Q0 0 8.2 -3'), cor: '#8f2536', linha: 2.4, interna: true },
  braco: { d: BRACO, cor: '#ff6f6b', linha: 5.4, x: -2 }, mao: { d: MAO, cor: PELE, linha: 5, x: -2 },
  capuz: { d: d('M-13 -3 Q-20 -13 -17 -19 Q-9 -16 -3 -13.5 Q12 -15 12.5 -1 Q12 11 0 11 Q-12 11 -13 -3 Z'), cor: VERMELHO }, rosto: { d: d('M-3 0 Q-3 -8 5 -8.4 Q11 -7 11 0 Q10 8 4 8 Q-3 7 -3 0 Z'), cor: PELE, interna: true },
  olho: { d: d('M7.4 -2 L7.4 1'), cor: ESCURO, linha: 3.2, interna: true }, brilho: { d: d('M8 -2.2 L8 -2.1'), cor: '#ffffff', linha: 1.4, interna: true },
  gola: { d: d('M-6 0 Q1 3.4 8 0'), cor: '#ffcf4d', linha: 4.4 },
};
const ORDEM = Object.values(P), ABERTO = P.olho.d, FECHADO = d('M5.6 0 L9.2 0'); // de trás para a frente

/** x, y: o pé. o: { lado: 1 ou -1, ritmo: 0 parado a 1 correndo, fase: soma de dx × lado × PASSADA, noAr, vy: -1 a 1, t: segundos, mola: { x, y } } */
export function pintarHeroi(ctx, x, y, { lado = 1, ritmo = 0, fase = 0, noAr = false, vy = 0, t = 0, mola = { x: 1, y: 1 } }, contorno) {
  const giro = noAr ? 0.6 : -ABRE * ritmo * Math.sin(fase), respira = noAr ? 0 : Math.sin(t * 3) * 0.5 * (1 - ritmo);
  const desce = noAr ? 0 : COXA * (1 - Math.cos(giro)); // perna aberta é mais baixa: sem descer o corpo, o pé flutua
  [[P.perna, P.bota, giro, 0], [P.pernaTras, P.botaTras, -giro, Math.PI]].forEach(([perna, bota, g, meia], i) => {
    const ergue = noAr ? 4 - i * 2 : Math.max(0, Math.cos(fase + meia)) * 5 * ritmo; // o pé que vai para a frente sai do chão
    perna.giro = g; perna.y = desce - QUADRIL - ergue;
    bota.x = perna.x - Math.sin(g) * COXA; bota.y = perna.y + Math.cos(g) * COXA; bota.giro = noAr ? 0.3 : ergue * 0.08; // a sola fica paralela ao chão
  });
  P.braco.giro = P.mao.giro = noAr ? 1.9 : 0.1 - giro; P.bracoTras.giro = noAr ? -2.2 : giro - 0.1; // braço ao contrário da perna
  P.ponta.giro = Math.sin(t * 12) * 0.12 * Math.max(ritmo, +noAr) + (noAr ? vy * 0.7 : ritmo - 1.1); // parado, o cachecol cai; correndo, voa para trás
  P.olho.d = t % 3.4 < 0.12 ? FECHADO : ABERTO; P.brilho.cor = P.olho.d === ABERTO ? '#ffffff' : ESCURO; // pisca
  const tronco = desce - QUADRIL; // tudo daqui para cima conta do quadril
  P.corpo.y = P.cinto.y = tronco + 0.5; P.gola.y = P.ponta.y = tronco - 11.5 + respira; P.braco.y = P.mao.y = P.bracoTras.y = tronco - 8.5 + respira;
  P.capuz.y = P.rosto.y = P.olho.y = P.brilho.y = tronco + desce * 0.4 - 21.5 + respira; // a cabeça mexe um pouco mais que o corpo
  ctx.save(); ctx.translate(x, y); ctx.scale(lado * mola.x, mola.y); ctx.rotate(noAr ? vy * 0.2 : 0);
  recorte(ctx, ORDEM, contorno);
  ctx.restore();
}
```

Para fazer outro personagem, troque os caminhos e as cores de `P` e mantenha os eixos: quadril, ombro, pescoço. Mudou o tamanho da perna? Mude `COXA` e `BOTA`; o corpo e a passada se ajustam sozinhos. Acima de uns 130 px/s são 10 passos por segundo, e a perna vira um borrão: aumente `ABRE` ou `COXA`, e não mexa em `PASSADA`. `mola` é o achatamento de `game-feel`.

## Conferir

- Rode `conferirPaleta` em cada hora. Tem de voltar vazia.
- Ponha a tela em tons de cinza: herói, inimigo e plataforma saltam, e o fundo vira uma névoa.
- Pinte o herói todo de preto. A silhueta diz para que lado ele olha e se corre ou cai?
- Ponha uma marca no chão e ande devagar: o pé de apoio fica nela. No teste, em meia volta ele recuou 12,9 px, para 12,9 px andados.
- Ande com a câmera: nenhuma árvore pula de lugar, e o morro de trás quase não se mexe.

## Armadilhas

- **Cor pelo nome** (`green`, `red`, `#00ff00`). Tudo grita na mesma altura, e nada é o assunto.
- **Contorno em tudo.** A nuvem fica tão importante quanto o espinho.
- **Contorno preto puro.** Use o tom mais escuro da própria paleta.
- **Escurecer a cena para fazer noite.** Um véu por cima apaga o herói junto. Troque a paleta, e deixe o véu para a caverna (`lighting-2d`).
- **Sortear a cada quadro onde fica a árvore ou a flor.** O cenário ferve. Use `acaso(n)`, com `n` contado do mundo.
- **Criar `Path2D` e degradê para cada árvore, a cada quadro.** Junte a fileira toda em um caminho e um `fill`.
- **Perna que gira pelo relógio.** O pé patina. Conte a distância.
