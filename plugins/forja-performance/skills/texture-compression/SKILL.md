---
name: texture-compression
description: Reduz a memória de vídeo e o download das texturas escolhendo entre KTX2, BC7, ASTC, ETC2 e WebP conforme a plataforma. Use quando o jogo estoura memória no celular, demora a carregar imagens, a aba do navegador fecha sozinha, ou quando pedirem "comprimir textura", "KTX2", "Basis", "ASTC" ou "VRAM".
metadata:
  forja-origem: complementar
  forja-verificacao: script, fonte
---

# Texture compression

Um JPG de 400 KB vira 21 MB na placa de vídeo, porque a GPU não lê JPG: ele é aberto pixel a pixel. Só os formatos de GPU (BC, ASTC, ETC2) continuam comprimidos na memória. São dois problemas diferentes, download e VRAM, e quase todo mundo só trata do primeiro.

## Quando usar

- Celular ou navegador fecha o jogo sem erro claro.
- Textura é a maior fatia do build (o caso comum).

**Não é esta skill:** há textura demais para pouca variedade (`trim-sheets`); pixel art pequena, em que compressão estraga a cor e economiza pouco.

## Peça assim

> Audite as texturas de **[pasta]** com `scripts/vram.py --pasta`. Reduza o que passa de **[512 px por metro]**, converta cor e ORM para KTX2 (ETC1S para fundo, UASTC para destaque) e normal map para UASTC, com mipmaps. Interface e pixel art ficam em PNG. Informe disco e VRAM antes e depois e mostre a peça principal ampliada.

## Como fazer

1. **Audite.** `python3 scripts/vram.py --pasta assets/` compara disco e VRAM.
2. **Corte resolução primeiro.** Metade do lado é um quarto da memória. Uma pedra de cenário não precisa de 4K.
3. **Escolha o formato por plataforma:**

| Plataforma | Cor e ORM | Normal map |
|---|---|---|
| PC, console | BC7 (BC1 se não houver alfa e a qualidade permitir) | BC5 |
| Android, iOS atuais | ASTC 6×6 | ASTC 4×4 ou 5×5 |
| Web, todas | KTX2 com Basis Universal, convertido no carregamento | KTX2 UASTC |
| Interface nítida, pixel art | sem compressão | – |

4. **Gere mipmaps** no arquivo. Somam um terço de memória e evitam cintilação.
5. **Compare ampliado**, em degradê e borda de cor forte, onde blocos aparecem.

Uma textura 2048×2048 com mipmaps, calculada pelo script:

| Formato | VRAM |
|---|---|
| PNG, JPG, WebP ou AVIF | 21,3 MB |
| BC7, ASTC 4×4, ETC2 com alfa | 5,3 MB |
| BC1, ETC2 sem alfa | 2,7 MB |
| ASTC 6×6 | 2,4 MB |

## Ferramentas

```bash
python3 scripts/vram.py 2048x2048
python3 scripts/vram.py --pasta assets/
npx @gltf-transform/cli uastc entrada.glb saida.glb   # normal map e destaque
npx @gltf-transform/cli etc1s entrada.glb saida.glb   # cor de fundo, arquivo bem menor
```

Os dois últimos dependem do programa `toktx` ou `ktx`, do KTX-Software da Khronos, instalado à parte.

```js
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
const ktx2 = new KTX2Loader()
  .setTranscoderPath('/basis/')     // copie os arquivos de three/examples/jsm/libs/basis/
  .detectSupport(renderer);         // escolhe BC, ASTC ou ETC2 conforme o aparelho
gltfLoader.setKTX2Loader(ktx2);
```

- **Godot:** na importação, *Compress → Mode = VRAM Compressed*. Para exportar para celular, ative `rendering/textures/vram_compression/import_etc2_astc`, que vem desligado no 4.8. *Basis Universal* gera um arquivo menor para várias plataformas.
- **Unity:** defina por plataforma em *Texture Importer* (ASTC no celular, BC7 no PC). *Crunch* reduz o disco, não a VRAM.
- **Unreal:** *Compression Settings* por tipo de textura e grupos de LOD por plataforma.

## Verifique

- A soma de VRAM cabe no orçamento do aparelho mais fraco. Para navegador em celular, mire em menos de 200 MB no total.
- Amplie um degradê de céu e um rosto. Blocos visíveis pedem formato melhor.
- O normal map comprimido não mostra degraus em superfície lisa brilhante.

## Armadilhas

- **WebP e AVIF não reduzem VRAM.** São ótimos para download e iguais ao PNG na placa.
- **Normal map em BC1 ou ETC1S** cria degraus no brilho.
- **Lado que não é múltiplo de 4** é recusado ou redimensionado. Use potências de 2.
- **Atlas de interface comprimido** borra texto e ícone fino.

## Skills vizinhas

`trim-sheets` reduz a quantidade. `mesh-quantization` trata das malhas. `asset-pipeline-3d` automatiza a conversão.
