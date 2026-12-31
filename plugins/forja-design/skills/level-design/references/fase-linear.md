# Fase linear em letras

**Prova:** executado em Node, em `scripts/fase.mjs --teste`: o leitor, a saída do exemplo e os defeitos plantados nele, com o personagem de `character-controller` jogando de verdade.

Serve para plataforma 2D que vai da esquerda para a direita, sala após sala. Quando a pessoa volta a lugares antigos com habilidade nova, é metroidvania: aí o arquivo é o mundo de `genre-recipes`, conferido por `progresso.mjs`.

## O arquivo

```json
{ "bloco": 16, "corpo": { "l": 16, "a": 32 },
  "salas": [
    { "nome": "vão raso", "pergunta": "atravesso sem cair? E se cair, saio de lá?", "mapa": [
      "....................",
      ".........o..........",
      "....................",
      "P..................F",
      "#######.....########",
      "####################" ] } ] }
```

| Letra | O que é | | Letra | O que é |
|---|---|---|---|---|
| `#` | bloco cheio | | `i` | ponto de volta |
| `=` | plataforma vazada: segura só quem vem de cima | | `P` | começo |
| `^` | espinho | | `F` | fim |
| `o` | moeda | | `.` | nada |

- **Uma sala, uma pergunta.** `pergunta` não vai para a tela: é o que você confere quando alguém joga.
- **As salas ficam lado a lado,** todas com o mesmo número de linhas. O chão de uma emenda no da outra. Com a tela mostrando 270 px de altura, 17 linhas de 16 px a enchem; com menos, sobra céu em cima.
- **`bloco` e `corpo`** ficam na unidade do jogo, pixels ou metros. O corpo é a caixa de colisão, e não o desenho.
- **`ajustes`,** opcional, troca números do personagem só para o teste: `"ajustes": { "altura": 80, "velocidade": 180 }`. Use quando o jogo não é em JavaScript, com os números do seu controlador; em metros, troque também `alturaMinima` e `quedaMaxima`.

## O leitor (testado em `scripts/fase.mjs`)

Leve [scripts/fase.mjs](../scripts/fase.mjs) para o projeto e importe `lerFase` no jogo. Se o jogo e o teste lerem arquivos diferentes, o teste confere a fase errada.

```js scripts/fase.mjs#ler-fase
/** Letras: "#" bloco cheio, "=" plataforma vazada, "^" espinho, "o" moeda, "i" ponto de volta, "P" começo, "F" fim, "." nada.
 *  As salas ficam lado a lado. Tudo sai na unidade de `bloco`; y cresce para baixo, e os lugares apontam para o chão, no meio da letra. */
export function lerFase({ bloco, salas }) {
  const linhas = salas[0].mapa.length, a = linhas * bloco;
  const fase = { l: 0, a, blocos: [], espinhos: [], moedas: [], voltas: [], salas: [], inicio: null, fim: null };
  for (const { nome, mapa } of salas) {
    const colunas = mapa[0].length;
    if (mapa.length !== linhas || mapa.some((linha) => linha.length !== colunas)) throw new Error(`sala "${nome}": são ${linhas} linhas, todas do mesmo tamanho`);
    for (const [j, linha] of mapa.entries()) for (const { 0: letras, index } of linha.matchAll(/#+|=+|[^#=.]/g)) {
      const x = fase.l + index * bloco, y = j * bloco, l = letras.length * bloco, lugar = { x: x + bloco / 2, y: y + bloco };
      const emCima = letras[0] === '#' && fase.blocos.find((b) => !b.vazada && b.x === x && b.l === l && b.y + b.a === y);
      if (emCima) emCima.a += bloco; // menos retângulos para a colisão percorrer
      else if (letras[0] === '#') fase.blocos.push({ x, y, l, a: bloco });
      else if (letras[0] === '=') fase.blocos.push({ x, y, l, a: bloco / 4, vazada: true });
      else if (letras === '^') fase.espinhos.push({ x: x + bloco / 4, y: y + bloco / 2, l: bloco / 2, a: bloco / 2 }); // menor que o desenho: raspar não mata
      else if (letras === 'o') fase.moedas.push({ x, y, l: bloco, a: bloco });
      else if (letras === 'i') fase.voltas.push(lugar);
      else if (letras === 'P') fase.inicio = lugar;
      else if (letras === 'F') fase.fim = lugar;
      else throw new Error(`sala "${nome}", linha ${j + 1}: a letra "${letras}" não existe`);
    }
    fase.salas.push({ nome, x: fase.l, l: colunas * bloco });
    fase.l += colunas * bloco;
  }
  if (!fase.inicio || !fase.fim) throw new Error('falta o começo (P) ou o fim (F)');
  for (const x of [-bloco, fase.l]) fase.blocos.push({ x, y: -9 * a, l: bloco, a: 11 * a }); // paredes invisíveis nas pontas
  return fase;
}
```

`fase.blocos` entra direto em `moverEmBlocos`, de `character-controller`, e `{ l, a }` da fase, na câmera de `camera-systems`. Encostar em `espinhos` ou passar de `fase.a` devolve o personagem à última volta tocada, em menos de 1 s.

**Já tem a fase no formato de `tilemaps`?** As letras são as mesmas, e o `lerMapa` de lá pode continuar no jogo, com o desenho em pedaços e o bloco que quebra. Para conferir, ponha o texto como uma sala só: `salas: [{ nome: 'fase 1', mapa: texto.trim().split('\n') }]`.

## Conferir que é possível

```bash
node scripts/fase.mjs fase.json --controle src/plataforma.mjs
```

```text
4 salas, 80 × 10 blocos, 2 pontos de volta, 3 moedas
dá para terminar, até com 75% do pulo
```

O teste parte do começo e tenta, de cada lugar em que se fica de pé: andar, cair, pular curto e inteiro, soltar a direção ou frear no meio do pulo, correr até a beira e pular no último passo de chão, e descer da vazada. Depois repete tudo com 75% da altura e da velocidade. `--folga 0.9` aperta mais. A tolerância de borda não entra: fase que só fecha com ela é fase no limite.

| Mensagem | O que fazer |
|---|---|
| não dá para terminar: quem joga para em... | o vão ou o degrau logo depois daquela coluna é maior que o pulo |
| há um pulo obrigatório acima de 75% do alcance | dá, mas é difícil: diminua, ou deixe para um caminho opcional |
| dá para ficar preso em... | ponha um degrau para sair, ou um espinho que devolva |
| ninguém alcança a moeda em... | abaixe a moeda, ou o caminho até ela não existe |

**O que ele não vê:** inimigo, plataforma que anda, chão que cai e regra própria do seu jogo. Com eles, quem joga é o bot `procura`, de `automated-playtest`, que usa a simulação do jogo. Ele diz que a fase é possível, não que ela é boa. E "não dá para terminar" quer dizer que nenhuma dessas jogadas chegou: em 250 fases sorteadas, cheias de teto e espinho, uma busca mais fina achou passagem em 1 que ele recusou.
