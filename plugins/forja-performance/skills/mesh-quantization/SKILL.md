---
name: mesh-quantization
description: Reduz o peso das malhas trocando números de 32 bits por inteiros de 8 e 16 bits e aplicando meshopt, com erro medido em milímetros. Use quando os arquivos glTF ou GLB estão grandes, o carregamento web demora, ou quando pedirem "quantização", "comprimir modelo", "meshopt", "Draco" ou "gltfpack".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, fonte
---

# Mesh quantization

Um vértice comum gasta 48 bytes em números de 32 bits, com precisão de fração de mícron que ninguém vê. Em inteiros, são 20 bytes, e um objeto de 4 m erra no máximo 0,06 mm. Diferente de Draco, os dados quantizados vão direto para a GPU, sem descompactar.

## Quando usar

- Malha é uma fatia grande do download (confira antes; quase sempre é a textura).
- Muitos objetos detalhados ocupando memória de vídeo.

**Não é esta skill:** a imagem é que pesa (`texture-compression`); há triângulos demais na tela (`level-of-detail`: quantizar não reduz triângulos).

## Peça assim

> Comprima os modelos de **[pasta]**: remova duplicados e atributos sem uso, quantize posição em **[14]** bits, normal em 8, UV em 12, e aplique meshopt. Erro máximo de **[0,5 mm]** em objeto de **[4 m]**. Mostre o tamanho de cada arquivo antes e depois e uma captura de perto da peça mais detalhada.

## Como fazer

1. **Descubra onde está o peso.** `gltf-transform inspect modelo.glb` separa malha, textura e animação.
2. **Limpe antes:** vértice duplicado, segunda UV que ninguém usa, cor de vértice branca, animação esquecida.
3. **Escolha os bits pelo erro.** Passo = tamanho do objeto ÷ (2ᵇⁱᵗˢ − 1). Rode o script com a maior dimensão.
4. **Quantize e aplique meshopt**, que reordena e comprime o que sobrou.
5. **Olhe de perto** as juntas entre peças e as superfícies curvas brilhantes.

## Ferramentas

```bash
node scripts/quantizar.mjs --tamanho 4      # erro por número de bits, para um objeto de 4 m
npx @gltf-transform/cli inspect carro.glb
npx @gltf-transform/cli optimize carro.glb carro.opt.glb --compress meshopt
npx gltfpack -i carro.glb -o carro.opt.glb -cc -vp 14
```

Versões consultadas no npm em 27/12/2026: `@gltf-transform/cli` 4.5.1 e `gltfpack` 1.3.0. No `gltfpack`, `-vp` define os bits de posição e `-cc` a compressão mais forte. O `optimize` faz mais que comprimir: também junta e simplifica malhas. Confira com `--help` o que desligar, principalmente se o código procura nós pelo nome.

| Bits por eixo | Passo em objeto de 4 m |
|---|---|
| 10 | 3,9 mm |
| 12 | 1,0 mm |
| 14 | 0,24 mm |
| 16 | 0,06 mm |

Saída do script. As normais em octaedro de 8 bits erram menos de 1,5° (o autoteste confere).

## Carregar

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // sem isto, o arquivo com meshopt não abre
```

`KHR_mesh_quantization` é lido pelo `GLTFLoader` sem configuração. Unity e Unreal comprimem vértices na importação: *Mesh Compression* e *Vertex Compression* na Unity, *Use Full Precision UVs* desligado na Unreal. O Godot comprime malhas importadas por padrão, com opção de desligar por arquivo.

## Verifique

- O erro calculado é menor que um pixel na distância mais próxima da câmera.
- Junte duas peças modulares e procure frestas. Peças vizinhas quantizadas em caixas diferentes podem abrir vão: use a mesma escala ou o mesmo arquivo.
- Compare o tamanho já com gzip ou brotli do servidor.
- Abra no aparelho mais fraco e meça o tempo de carregamento.

## Armadilhas

- **Quantizar duas vezes** acumula erro. Guarde o original.
- **Personagem com pesos de ossos em 8 bits** que não somam 1 treme. A ferramenta renormaliza; exportador caseiro, não.
- **UV repetida além de 0 a 1** precisa de deslocamento e escala. Se a textura ficar errada, desligue a quantização de UV.
- **Draco** gera arquivo menor em alguns casos, mas cobra descompactação na CPU e carrega um decodificador.

## Skills vizinhas

`texture-compression` costuma render mais. `asset-pipeline-3d` coloca isto na importação automática. `tree-shaking` cuida do código.
