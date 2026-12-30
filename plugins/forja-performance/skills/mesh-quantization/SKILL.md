---
name: mesh-quantization
description: Reduz o peso das malhas trocando números de 32 bits por inteiros de 8 e 16 bits e aplicando meshopt, com erro medido em milímetros. Use quando os arquivos glTF ou GLB estão grandes, o carregamento web demora, ou quando pedirem "quantização", "comprimir modelo", "meshopt", "Draco" ou "gltfpack".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, fonte
---

# Mesh quantization

Um vértice comum gasta 48 bytes em números de 32 bits, com precisão de fração de mícron que ninguém vê. Em inteiros, são 20 bytes, e a posição em 16 bits erra até 0,03 mm em um objeto de 4 m. Diferente de Draco, os dados quantizados vão direto para a GPU, sem descompactar.

## Quando usar

- Malha é uma fatia grande do download (confira antes; quase sempre é a textura).
- Muitos objetos detalhados ocupando memória de vídeo.

**Não é esta skill:** a imagem é que pesa (`texture-compression`); há triângulos demais na tela (`level-of-detail`: quantizar não reduz triângulos).

## Peça assim

> Comprima os modelos de **[pasta]**: remova duplicados e atributos sem uso, quantize posição em **[14]** bits, normal em 8, UV em 12, e aplique meshopt. Confira com `scripts/quantizar.mjs` que o erro fica abaixo de **[0,5 mm]** em cada malha. Mostre o tamanho de cada arquivo antes e depois e uma captura de perto da peça mais detalhada.

## Como fazer

1. **Descubra onde está o peso.** `node scripts/quantizar.mjs modelo.glb` separa atributos, *morph targets*, índices, imagens e o resto (animação, esqueleto, dado sem uso), e avisa quando nenhum vértice é compartilhado.
2. **Limpe antes:** vértice duplicado, tangente que a engine recalcula, segunda UV que ninguém usa, cor de vértice branca, animação esquecida. É o passo que mais rende (veja a tabela).
3. **Escolha os bits pelo erro.** Passo = tamanho do objeto ÷ (2ᵇⁱᵗˢ − 1), e o erro é até meio passo. Rode o script no arquivo com `--bits`, de 1 a 16: ele prevê o erro de cada malha em milímetros, já com a escala do nó. Deixe folga, porque a ferramenta arredonda mais uma vez: no capacete abaixo, com 14 bits, o script previu 0,09 mm e o `gltf-transform quantize` errou 0,12 mm em cada eixo.
4. **Quantize e aplique meshopt**, que reordena e comprime o que sobrou.
5. **Olhe de perto** as juntas entre peças e as superfícies curvas brilhantes.

## Ferramentas

```bash
node scripts/quantizar.mjs carro.glb --bits 14   # peso por atributo e erro em mm, malha por malha
node scripts/quantizar.mjs --tamanho 4           # só a conta, para um objeto de 4 m
npx @gltf-transform/cli@4.5.1 optimize carro.glb carro.opt.glb --compress meshopt --simplify false --join false --texture-compress false
npx gltfpack@1.3.0 -i carro.glb -o carro.opt.glb -cc -vp 14 -kn
```

O `optimize` faz mais que comprimir: por padrão também junta e simplifica malhas e mexe nas texturas. As três opções com `false` desligam isso. No `gltfpack`, `-vp` define os bits de posição, `-cc` a compressão mais forte e `-kn` guarda os nomes dos nós, de que o código pode depender.

Medido em 29/12/2026 com `@gltf-transform/cli` 4.5.1 e `gltfpack` 1.3.0, no [SciFiHelmet](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SciFiHelmet) da Khronos (CC0, 23.358 triângulos, 2,9 m), com as texturas trocadas por imagens mínimas para sobrar só a malha:

| Arquivo | Tamanho | Com gzip |
|---|---|---|
| Original, com 3 vértices próprios por triângulo | 3.646 KB | 1.092 KB |
| `gltf-transform quantize` | 2.244 KB | 827 KB |
| `gltf-transform optimize` com meshopt | 781 KB | 578 KB |
| `gltfpack -cc -vp 14` | 665 KB | 537 KB |
| Sem as tangentes, `gltf-transform optimize` | 166 KB | 127 KB |
| Sem as tangentes, `gltfpack` | 149 KB | 119 KB |

Quantizar cortou 38%; com meshopt, 79%. As tangentes diferentes em cada triângulo impediam soldar os vértices: sem elas, 70.074 vértices viraram 14.085 e o corte chegou a 95%. O three.js calcula a tangente no shader e o Godot na importação, então exporte sem ela, salvo se o normal map mostrar emenda.

| Bits por eixo | Passo em objeto de 4 m |
|---|---|
| 10 | 3,9 mm |
| 12 | 1,0 mm |
| 14 | 0,24 mm |
| 16 | 0,06 mm |

Saída do script com `--tamanho 4`; o erro por eixo é até metade do passo. As normais em octaedro de 8 bits erram menos de 1,5° (0,94° no capacete acima).

## Carregar

```js bancada
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // sem isto, o arquivo com meshopt não abre
```

`KHR_mesh_quantization` é lido pelo `GLTFLoader` sem configuração. O Godot comprime malhas importadas por padrão, com opção de desligar por arquivo.

### Unity e Unreal (não executado aqui; confirme na sua versão)

**Unity:** são dois ajustes que [não se somam na mesma malha](https://docs.unity.com/en-us/engine/6000.0/manual/analysis/graphics-performance-profiling/compressing-mesh-data-optimization/types-of-mesh-data-compression) (manual da 6.0, aberto em 29/12/2026).

| Ajuste | Onde fica | O que reduz |
|---|---|---|
| *Vertex Compression* | Player Settings, para o projeto todo | memória de vídeo; um pouco do arquivo |
| *Mesh Compression* | importação do modelo, por malha | só o arquivo: a malha volta ao tamanho cheio na memória |

Ligar *Mesh Compression* em uma malha desliga *Vertex Compression* nela, e a memória de vídeo pode subir. Para FPS e memória, use *Vertex Compression*. Para download, *Mesh Compression*.

**Unreal:** deixe *Use Full Precision UVs* desligado na malha.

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
