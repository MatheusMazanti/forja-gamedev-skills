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

> Crie uma trim sheet de **[2048×2048]** para **[fachadas da rua]**, com faixas de: reboco **[37,5%]**, tijolo **[25%]**, moldura, calçada, metal e friso. Cada faixa repete na horizontal, e a folha inteira cobre **[4 m × 4 m]**. Remapeie a UV das peças de **[pasta]** para as faixas em tamanho real (1 m de peça ocupa 1 m da folha), com 2% de folga nas bordas. Gire peças finas e verticais; corte em fiadas a peça mais alta que a faixa. Use um único material. Mostre texturas, chamadas e memória antes e depois. A imagem não pode mudar.

## Como fazer

1. **Liste as superfícies e meça-as.** O tamanho real define a altura da faixa. Com 512 px/m, uma moldura de 25 cm precisa de 128 px.
2. **Divida em potências de dois** (1/2, 1/4, 1/8, 1/16). Mipmaps e compressão trabalham em blocos e borram faixas quebradas.
3. **Faça tudo repetir em U.** O comprimento da peça vira repetição, sem esticar.
4. **Deixe folga vertical**, senão a faixa vizinha vaza na borda da peça. Ela precisa ter, em pixels, metade de quanto a folha encolhe na tela. Medido em uma faixa de 128 px: com 2% (2,6 px), a borda sai limpa até a folha aparecer 4 vezes menor; em 8 vezes, já mistura 18% da vizinha, e a folga precisa subir para 3,5%.
5. **Mapeie a UV em metros reais, nas duas direções.** Esticar a peça para preencher a faixa deforma o desenho: um poste de 1,9 m espremido em uma faixa de 25 cm estica quase 8 vezes. Peça fina e vertical gira 90° e corre ao longo da faixa. Peça mais alta que a faixa é cortada em fiadas.
6. **Quebre a repetição** com cor de vértice, decalque e sujeira por `procedural-noise` em coordenada de mundo. A folha é igual para todos; a variação vem de fora dela.
7. **Junte as malhas** que nunca se movem. É aí que o material único vira menos chamadas.

## Código

### Three.js (testado na demo)

As faixas, de baixo para cima da folha. Com 4 m por folha, o reboco tem 1,5 m de altura, o tijolo 1 m, a moldura e a calçada 50 cm, o metal e o friso 25 cm. Descontada a folga de 2% em cada borda, a peça pode ter até 96% dessa medida.

```js demo/demo.js#faixas
export const FAIXAS = { reboco: [0, 0.375], tijolo: [0.375, 0.625], moldura: [0.625, 0.75], calcada: [0.75, 0.875], metal: [0.875, 0.9375], friso: [0.9375, 1] };
```

```js demo/demo.js#mapear
// Projeta cada face da caixa na faixa em tamanho real: 1 m da peça ocupa 1 m da folha, em U e em V.
// escala: a da malha no mundo. Sem ela, a caixa esticada por mesh.scale recebe a textura esticada.
export function mapearFaixa(geo, [v0, v1], metrosPorFolha = 4, escala = { x: 1, y: 1, z: 1 }) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  const ler = { x: (i) => p.getX(i), y: (i) => p.getY(i), z: (i) => p.getZ(i) };
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, tamanho = (eixo) => (max[eixo] - min[eixo]) * Math.abs(escala[eixo]); // em metros de mundo; abs porque peça espelhada tem escala negativa
  const folga = 0.02 * (v1 - v0); // contra vazamento da faixa vizinha nos mipmaps
  const cabe = (v1 - v0 - 2 * folga) * metrosPorFolha + 1e-6;
  for (let i = 0; i < p.count; i++) {
    let [longo, curto] = Math.abs(n.getY(i)) > 0.5 ? ['x', 'z'] : Math.abs(n.getX(i)) > 0.5 ? ['z', 'y'] : ['x', 'y'];
    if (tamanho(curto) > cabe) [longo, curto] = [curto, longo]; // poste ou batente: gira 90° em vez de esticar
    if (tamanho(curto) > cabe) throw new Error(`peça com ${tamanho(curto).toFixed(2)} m não cabe na faixa de ${cabe.toFixed(2)} m: corte a peça ou use outra faixa`);
    const u = ler[longo](i) * Math.abs(escala[longo]) / metrosPorFolha;
    const v = v0 + folga + (ler[curto](i) - min[curto]) * Math.abs(escala[curto]) / metrosPorFolha;
    uv.setXY(i, u, v);
  }
  return geo;
}
```

Remapear e juntar. `malhas` são os `Mesh` parados do cenário. Marque cada um antes com um nome de `FAIXAS`, como `poste.userData.faixa = 'metal'`. `folha` é a textura com as faixas acima, gerada ou lida com `TextureLoader`. `mergeGeometries` vem de `three/addons/utils/BufferGeometryUtils.js`.

```js demo/demo.js#juntar
// Junta as peças em uma malha só, em coordenadas do mundo. Cada uma diz a sua faixa em userData.faixa.
export function juntarNaFolha(THREE, mergeGeometries, malhas, folha) {
  folha.wrapS = THREE.RepeatWrapping; // o U passa de 1; no padrão do three.js a borda da folha viraria listras
  folha.colorSpace = THREE.SRGBColorSpace; // é cor
  const geos = malhas.map((m) => {
    const geo = m.geometry.clone(); // outra malha pode usar a mesma geometria com outra faixa
    // getWorldScale também atualiza a matrixWorld, mesmo em malha que nunca foi desenhada
    return mapearFaixa(geo, FAIXAS[m.userData.faixa], 4, m.getWorldScale(new THREE.Vector3())).applyMatrix4(m.matrixWorld);
  });
  return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: folha, roughness: 0.85 }));
}
```

```js demo/demo.js#uso
const rua = juntarNaFolha(THREE, mergeGeometries, malhas, folha);
scene.add(rua);
for (const m of malhas) m.removeFromParent(); // senão a rua é desenhada duas vezes
```

Na demo, 10 peças de 6 superfícies começam com uma textura e um material por superfície. Passaram de 6 texturas e 10 chamadas para 1 e 1, com diferença média de imagem de 0,02%. A memória caiu de 2,0 para 1,3 MB na mesma densidade de pixels, porque a folha guarda só a altura que cada superfície usa.

### Outras engines

A técnica é só UV e material, e funciona igual em Godot, Unity e Unreal. Faça o mapeamento no Blender e exporte em glTF ou FBX. Na Unity (não executado aqui; confirme na sua versão), o [SRP Batcher](https://docs.unity.com/en-us/engine/6000.0/manual/analysis/graphics-performance-profiling/in-urp/reduce-draw-calls-urp/srpbatcher/srpbatcher) já agrupa materiais diferentes com a mesma variante de shader. O material único faz falta para o [static batching](https://docs.unity.com/en-us/engine/6000.0/manual/analysis/graphics-performance-profiling/reduce-draw-calls/draw-call-batching/draw-call-batching) e para juntar malhas (manual da 6.0, aberto em 29/12/2026). No Godot, um material compartilhado reduz trocas de estado; para reduzir chamadas, junte as malhas.

## Verifique

- Olhe a uma distância grande. Uma linha de cor errada na borda da peça é vazamento de faixa: aumente a folga.
- Aplique uma textura quadriculada na folha. Os quadrados devem continuar quadrados e ter o mesmo tamanho em todas as peças. Na demo, 1 m de peça ocupa 1,00 m de textura em todas as faces; como ponto de partida, refaça o que sair de 0,8 a 1,25.
- Conte texturas e chamadas antes e depois. A diferença média da imagem deve ficar abaixo de 0,5%.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs trim-sheets`.

## Armadilhas

- **Peça mais alta que a faixa:** esticar deforma, e passar da borda mostra a faixa vizinha. Use outra faixa ou corte a peça. A função acima acusa erro nesse caso.
- **Anisotropia desligada:** a faixa some em ângulo raso, justamente na calçada. Use `folha.anisotropy = 8`.
- **Peça espelhada (escala negativa):** depois de juntar, as faces ficam do avesso e somem. Aplique o espelho no Blender antes de exportar.
- **Tudo parece igual:** faltou o passo 6.
- **Juntar a cidade toda em uma malha:** o frustum culling deixa de descartar qualquer coisa. Junte por quarteirão.

## Skills vizinhas

`pbr-textures` define os mapas da folha. `draw-call-batching` e `frustum-culling` decidem o tamanho dos grupos. `texture-compression` reduz a folha final.
