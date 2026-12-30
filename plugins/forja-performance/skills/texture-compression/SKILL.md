---
name: texture-compression
description: Reduz a memória de vídeo e o download das texturas escolhendo entre KTX2, BC7, ASTC, ETC2 e WebP conforme a plataforma. Use quando o jogo estoura memória no celular, demora a carregar imagens, a aba do navegador fecha sozinha, ou quando pedirem "comprimir textura", "KTX2", "Basis", "ASTC" ou "VRAM".
metadata:
  forja-origem: complementar
  forja-verificacao: demo, script, fonte
---

# Texture compression

Um JPG de 400 KB vira 21 MB na placa de vídeo, porque a GPU não lê JPG: ele é aberto pixel a pixel. Só os formatos de GPU (BC, ASTC, ETC2) continuam comprimidos na memória. São dois problemas diferentes, download e VRAM, e quase todo mundo só trata do primeiro.

## Quando usar

- Celular ou navegador fecha o jogo sem erro claro.
- Textura é a maior fatia do build (o caso comum).

**Não é esta skill:** há textura demais para pouca variedade (`trim-sheets`); pixel art pequena, em que compressão estraga a cor e economiza pouco; build da Unity grande sem saber o que pesa (`unity-addressables-build-size`).

## Peça assim

> Audite as texturas de **[pasta]** com `scripts/vram.py --pasta`. Reduza o que passa de **[512 px por metro]**, converta a cor para KTX2 (ETC1S para fundo, UASTC para destaque) e o normal map e a ORM (oclusão, rugosidade e metal em uma textura só) para UASTC, com mipmaps. Interface e pixel art ficam em PNG. Informe disco e VRAM antes e depois e mostre a peça principal ampliada.

## Como fazer

1. **Audite.** `python3 scripts/vram.py --pasta assets/` compara disco e VRAM. Lê o cabeçalho de PNG, JPG, WebP, AVIF, GIF, BMP, TGA, PSD, HDR, EXR, KTX2, DDS e ASTC, e lista o que ficou fora da conta.
2. **Corte resolução primeiro.** Metade do lado é um quarto da memória. Uma pedra de cenário não precisa de 4K.
3. **Escolha o formato por plataforma:**

| Plataforma | Cor e ORM | Normal map |
|---|---|---|
| PC, console | BC7 (BC1 se não houver alfa e a qualidade permitir) | BC5 |
| Android, iOS atuais | ASTC 6×6 | ASTC 4×4 ou 5×5 |
| Web, todas | KTX2, aberto no carregamento: ETC1S ou UASTC para cor, UASTC para ORM | KTX2 UASTC |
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

## O que foi medido

Uma placa de metal de 512×512 com mipmaps, convertida com o `ktx` 4.4.2 da Khronos em 29/12/2026, e a ORM dela, com tinta lascada, em 30/12/2026. O erro compara o nível 0 descomprimido com o original:

| Versão | Disco | VRAM | Erro |
|---|---|---|---|
| Cor em PNG | 141 KB | 1,33 MB | – |
| Cor em ETC1S | 24 KB | 0,33 MB | 5,6 de 255 (RMS) |
| Cor em UASTC com Zstandard | 245 KB | 0,33 MB | 0,2 de 255 (RMS) |
| Normal map em PNG | 185 KB | 1,33 MB | – |
| Normal map em ETC1S | 20 KB | 0,33 MB | 1,7° em média, p99 de 25° |
| Normal map em UASTC, RDO e Zstandard | 144 KB | 0,33 MB | 0,4° em média, p99 de 2,0° |
| ORM em PNG | 96 KB | 1,33 MB | – |
| ORM em ETC1S | 26 KB | 0,33 MB | rugosidade: 16 de 255 (RMS), p99 de 103 |
| ORM em UASTC, RDO e Zstandard | 125 KB | 0,33 MB | rugosidade: 0,9 de 255 (RMS), p99 de 4 |

ETC1S serve para cor e estraga o normal map: na [imagem da demo](demo/antes-depois.jpg), o rebite vira um borrão de blocos. Estraga também a ORM, porque cada bloco só guarda uma cor-base clareada ou escurecida, e ali os três canais não andam juntos: em 1% dos pixels, na borda da tinta lascada, a rugosidade errou mais de 40%. É a mesma divisão que a Khronos recomenda no [guia de KTX para artistas](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md), aberto em 30/12/2026: ETC1S para cor, UASTC para ORM e normal. UASTC pode ficar **maior** que o PNG no disco; o ganho dele está na VRAM. Textura real, com mais ruído que esta placa, dá arquivos maiores.

## Ferramentas

```bash
python3 scripts/vram.py 2048x2048
python3 scripts/vram.py --pasta assets/

# uma imagem por vez, com o ktx do KTX-Software da Khronos (os comandos da tabela acima)
ktx create --format R8G8B8_SRGB --assign-tf srgb --generate-mipmap --encode basis-lz cor.png cor.ktx2
ktx create --format R8G8B8_UNORM --assign-tf linear --generate-mipmap --encode uastc --uastc-rdo --uastc-rdo-l 0.5 --zstd 18 normal.png normal.ktx2

# um GLB inteiro: primeiro o normal map e a ORM, depois o resto
npx @gltf-transform/cli@4.5.1 uastc entrada.glb meio.glb --slots "{normal,occlusion,metallicRoughness}Texture" --rdo --zstd 18
npx @gltf-transform/cli@4.5.1 etc1s meio.glb saida.glb
```

Os dois últimos foram executados com a versão 4.5.1 e chamam o programa `ktx`, que precisa estar instalado e no `PATH`. Sem `--slots`, o `uastc` converte todas as texturas e o arquivo cresce.

### Three.js (testado na demo)

```js demo/demo.js#carregar
// transcoder: pasta com uma cópia de three/examples/jsm/libs/basis/
export async function carregarKTX2(THREE, KTX2Loader, renderer, transcoder, arquivos) {
  const ktx2 = new KTX2Loader().setTranscoderPath(transcoder).detectSupport(renderer); // escolhe BC, ASTC ou ETC2 conforme o aparelho
  const texturas = await Promise.all(arquivos.map((a) => ktx2.loadAsync(a)));
  for (const t of texturas) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  ktx2.dispose(); // encerra os workers; as texturas continuam valendo
  return texturas;
}
```

Para GLB, passe o `ktx2` ao carregador com `gltfLoader.setKTX2Loader(ktx2)` e só chame `dispose()` depois do último modelo.

### Godot, Unity e Unreal (não executado aqui; confirme na sua versão)

- **Godot:** na importação, *Compress → Mode = VRAM Compressed*. Para exportar para celular, ative `rendering/textures/vram_compression/import_etc2_astc`, que vem desligado no 4.8. *Basis Universal* gera um arquivo menor para várias plataformas.
- **Unity:** defina por plataforma em *Texture Importer* (ASTC no celular, BC7 no PC). *Crunch* reduz o disco, não a VRAM.
- **Unreal:** *Compression Settings* por tipo de textura e grupos de LOD por plataforma.

## Verifique

- Rode `python3 scripts/vram.py --pasta` antes e depois. Se aparecer "fora da conta", confira esses arquivos à mão.
- A soma de VRAM cabe no orçamento do aparelho mais fraco. Para navegador em celular, mire em menos de 200 MB no total.
- Amplie um degradê de céu e um rosto. Blocos visíveis pedem formato melhor.
- O normal map comprimido não mostra degraus em superfície lisa brilhante.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs texture-compression`.

## Armadilhas

- **WebP e AVIF não reduzem VRAM.** São ótimos para download e iguais ao PNG na placa.
- **Normal map em BC1 ou ETC1S** cria degraus no brilho. ORM em ETC1S borra a divisa entre metal e tinta.
- **Normal map convertido como sRGB** entorta todos os vetores. Use `--assign-tf linear` e um formato `UNORM`.
- **Lado que não é múltiplo de 4** é recusado ou redimensionado. Use potências de 2.
- **Atlas de interface comprimido** borra texto e ícone fino.

## Skills vizinhas

`trim-sheets` reduz a quantidade. `mesh-quantization` trata das malhas. `asset-pipeline-3d` automatiza a conversão.
