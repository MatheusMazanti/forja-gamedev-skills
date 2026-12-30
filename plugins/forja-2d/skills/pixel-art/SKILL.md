---
name: pixel-art
description: Cria e prepara pixel art nítida, com paleta limitada, tamanho único de pixel, escala inteira e limpeza de sprite gerado por IA, com um verificador de PNG. Use quando o sprite sai borrado, os pixels têm tamanhos diferentes, a imagem treme ao andar, ou quando pedirem "pixel art", "sprite", "16-bit", "spritesheet" ou "retrô".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Pixel art

Pixel art é uma restrição: poucos pixels, poucas cores, todos do mesmo tamanho. O estilo quebra quando a regra quebra, e quase sempre quem quebra é a engine (filtro ligado, escala de 1,5) ou o gerador de IA, que desenha uma foto fingindo ser pixel.

## Quando usar

- Jogo 2D em estilo retrô, ou sprites que não parecem do mesmo jogo.

**Não é esta skill:** montar o cenário em blocos (`tilemaps`); luz e clima em 2D (`lighting-2d`).

## Peça assim

> Prepare os sprites de **[herói]**: **[32×32]**, paleta de **[24]** cores compartilhada com o cenário, contorno escuro só por fora, luz vinda de cima à esquerda. Animações: parado (4 quadros), correr (6), pular (3), atacar (4). Rode `scripts/conferir_pixel.py`. Se vier de IA, reduza para a grade real, limite as cores e refaça à mão rosto e mãos. Mostre em 1× e 4×, sobre o fundo do jogo.

## Como fazer

1. **Defina a resolução do jogo primeiro.** 320×180 multiplica por 4 em 720p, 6 em 1080p e 12 em 4K, sempre inteiro. 480×270 dá mais espaço, com 4 em 1080p.
2. **Um tamanho de pixel em tudo.** Personagem em 2× ao lado de fundo em 1× denuncia na hora.
3. **Paleta única** de 16 a 48 cores. Sombra desloca o matiz (para azul) e não só escurece.
4. **Silhueta antes do detalhe.** Preencha de preto: dá para reconhecer?
5. **Anime por poses.** Antecipação e exagero em 3 ou 4 quadros valem mais que 12 suaves.
6. **Configure a engine:**

| | Ajuste |
|---|---|
| Godot | *Textures → Default Texture Filter = Nearest*; *Stretch → Mode = viewport*, *Scale Mode = integer*; ligue *2D → Snap 2D Transforms to Pixel* |
| Unity (não executado aqui; confirme na sua versão) | *Filter Mode = Point*, *Compression = None*, *Pixel Perfect Camera* |
| Web | `image-rendering: pixelated`, `imageSmoothingEnabled = false`, posições arredondadas ao desenhar |

7. **Confira os arquivos:**

```bash
python3 scripts/conferir_pixel.py arte/*.png --cores 24 --grade 16
```

Ele encontra sprite salvo ampliado (e diz o tamanho verdadeiro), cores demais, borda semitransparente e tamanho fora da grade. Lê PNG de 1 a 16 bits, com ou sem paleta.

| Resultado | O que fazer |
|---|---|
| `ERRO ampliada 4x` | Salve no tamanho verdadeiro e deixe a engine ampliar |
| `ERRO ampliada 1.5x` | Escala quebrada: os pixels têm tamanhos diferentes. Volte ao arquivo original |
| `AVISO pode estar ampliada 1.33x; confira` | Amplie na tela e olhe. Se for desenho que se repete e as peças são iguais, está certo: não mexa |

**Por que tijolo dá só aviso.** Um azulejo de 8 px é igual, pixel por pixel, a um azulejo de 6 px ampliado 1,33×. A prova de ampliação vem do contorno irregular, e o que se repete fica de fora dela.

Medido com desenhos gerados por código (padrões, molduras, bonecos de 8 a 64 px) e 118 imagens de dois jogos abertos (BrowserQuest e Shattered Pixel Dungeon):

- **Em tamanho real,** 22.753 desenhos: nenhum ERRO falso. O AVISO saiu em 31% dos que se repetem (tijolo, grade, cerca, janelas) e em 9 dos 7.026 irregulares.
- **Ampliados,** 4.599 casos: 99 dessas imagens e 120 bonecos, em 7 escalas, com o sprite no arquivo inteiro, com margem em volta e recortado rente. A escala apontada no ERRO estava sempre certa:

| Escala | ERRO | AVISO | Escapou |
|---|---|---|---|
| 1,25× | 51% | 25% | 24% |
| 1,5× | 74% | 19% | 7% |
| 1,75× a 4× | 95% | 4% | menos de 1% |

Escapa mais o que é pequeno ou liso, com poucas trocas de cor: 17% dos sprites de até 16 px, contra 2% dos que passam de 24 px. Com margem ou recortado, só são testadas escalas simples, como 1,4 e 2,25. A medida é do arquivo inteiro: um sprite ampliado no meio de uma folha em tamanho real passa.

## Sprites de IA

O resultado parece pixel art de longe e não tem grade: cada "pixel" tem um tamanho. Reduza para a resolução real por vizinho mais próximo, force a paleta, apague pontos soltos e redesenhe rosto e mãos. Para animação, peça só a pose-chave e faça os quadros à mão, porque o personagem muda de um quadro para outro. Registre a origem em `asset-licensing`.

## Verifique

- O script passa sem ERRO em todos os sprites.
- Ande devagar com a câmera: nada treme nem muda de forma.
- Tire uma captura e amplie: todo quadrado tem o mesmo tamanho.
- Personagem e perigo se destacam do fundo em tons de cinza.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs pixel-art`.

## Armadilhas

- **Girar sprite em ângulo livre** cria pixels misturados. Gire em passos ou desenhe os ângulos.
- **Posição da câmera em fração de pixel** faz o cenário tremer. Arredonde ao desenhar, não na simulação.
- **Compressão de textura** mancha as cores. Deixe sem.
- **Fonte suave** sobre jogo em pixel. Use fonte bitmap, em tamanho múltiplo.

## Skills vizinhas

`tilemaps` usa a mesma grade. `character-controller` define a velocidade que a animação acompanha. `lighting-2d` aceita normal map de sprite. `sprite-animation-2d` corta a folha e toca os quadros.
