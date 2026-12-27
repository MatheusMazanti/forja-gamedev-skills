---
name: trim-sheets
description: Cobre uma rua, prédio ou nave inteira com uma única textura dividida em faixas, posicionando a UV de cada peça na faixa certa. Use quando há textura demais, cada objeto tem material próprio, o build está pesado por causa de imagens, ou quando pedirem "trim sheet", "atlas", "kit modular" ou "reaproveitar textura".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo
---

# Trim sheets

Uma trim sheet é uma textura com faixas horizontais (reboco, tijolo, moldura, metal), cada uma repetível na largura. As peças do cenário apontam a UV para a faixa que precisam. Com um material só, a rua inteira cabe em uma chamada de desenho e em uma textura na memória.

## Quando usar

- Cenário modular: fachada, corredor, calçada, trilho, casco, móvel.
- Muitas texturas únicas de baixa reutilização inflando memória ou download.

**Não é esta skill:** objetos repetidos idênticos (`procedural-instancing`); juntar malhas que já dividem material (`draw-call-batching`); reduzir o tamanho de cada arquivo (`texture-compression`).

## Peça assim

> Crie uma trim sheet de **[2048×2048]** para **[fachadas da rua]**, com faixas de: reboco **[37,5%]**, tijolo **[25%]**, moldura, calçada, metal e friso. Cada faixa repete na horizontal, a **[4 m]** por folha. Remapeie a UV das peças de **[pasta]** para as faixas, com 2% de folga nas bordas, e use um único material. Mostre a contagem de texturas e de chamadas antes e depois. A imagem não pode mudar.

## Como fazer

1. **Liste as superfícies e meça-as.** O tamanho real define a altura da faixa. Com 512 px/m, uma moldura de 25 cm precisa de 128 px.
2. **Divida em potências de dois** (1/2, 1/4, 1/8, 1/16). Mipmaps e compressão trabalham em blocos e borram faixas quebradas.
3. **Faça tudo repetir em U.** O comprimento da peça vira repetição, sem esticar.
4. **Deixe folga vertical.** Uns 2% da faixa, ou 4 px no mipmap mais usado. Sem isso, a faixa vizinha vaza ao longe.
5. **Mapeie a UV por código ou no modelador.** U acompanha o metro real; V ocupa a faixa.
6. **Quebre a repetição** com cor de vértice, decalque e sujeira por `procedural-noise` em coordenada de mundo. A folha é igual para todos; a variação vem de fora dela.
7. **Junte as malhas** que nunca se movem. É aí que o material único vira menos chamadas.

## Código

### Three.js (testado na demo)

```js
const FAIXAS = { reboco: [0, 0.375], tijolo: [0.375, 0.625], moldura: [0.625, 0.75],
                 calcada: [0.75, 0.875], metal: [0.875, 0.9375], friso: [0.9375, 1] };

function mapearFaixa(geo, [v0, v1], metrosPorFolha = 4) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  for (let i = 0; i < p.count; i++) {
    const topo = Math.abs(n.getY(i)) > 0.5, lado = Math.abs(n.getX(i)) > 0.5;
    const u = (lado ? p.getZ(i) : p.getX(i)) / metrosPorFolha;
    const t = topo ? (p.getZ(i) - min.z) / (max.z - min.z) : (p.getY(i) - min.y) / (max.y - min.y);
    uv.setXY(i, u, v0 + (v1 - v0) * (0.02 + 0.96 * t)); // folga contra vazamento nos mipmaps
  }
  return geo;
}

const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
const geos = malhas.map((m) => { m.updateMatrixWorld(); return m.geometry.clone().applyMatrix4(m.matrixWorld); });
const rua = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: folha }));
```

Na demo, 7 peças passaram de 7 texturas de cor e 7 chamadas para 1 e 1, com diferença de imagem igual a zero.

### Outras engines

A técnica é só UV e material, e funciona igual em Godot, Unity e Unreal. Faça o mapeamento no Blender e exporte em glTF ou FBX. Na Unity, o material único já permite o SRP Batcher e o static batching. No Godot, um material compartilhado reduz trocas de estado; para reduzir chamadas, junte as malhas.

## Verifique

- Olhe a uma distância grande. Uma linha de cor errada na borda da peça é vazamento de faixa: aumente a folga.
- Aplique uma textura quadriculada na folha. Os quadrados devem ter o mesmo tamanho em todas as peças vizinhas.
- Conte texturas e chamadas antes e depois. A diferença média da imagem deve ficar abaixo de 0,5%.

Demo: `node bancada/visual.mjs trim-sheets`.

## Armadilhas

- **Peça mais alta que a faixa:** esticar borra. Use outra faixa ou corte a peça.
- **Anisotropia desligada:** a faixa some em ângulo raso, justamente na calçada.
- **Tudo parece igual:** faltou o passo 6.
- **Juntar a cidade toda em uma malha:** o frustum culling deixa de descartar qualquer coisa. Junte por quarteirão.

## Skills vizinhas

`pbr-textures` define os mapas da folha. `draw-call-batching` e `frustum-culling` decidem o tamanho dos grupos. `texture-compression` reduz a folha final.
