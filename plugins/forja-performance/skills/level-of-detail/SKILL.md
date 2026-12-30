---
name: level-of-detail
description: Troca modelos distantes por versões mais simples com base no tamanho em pixels, sem salto visível. Use quando objetos ao longe têm mais triângulos que pixels, o jogo pesa em cenário aberto, o modelo "pula" ao se aproximar, ou quando pedirem "LOD", "level of detail", "simplificar malha" ou "HLOD".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Level of detail

Um carro a 200 metros ocupa 12 pixels e ainda pode custar 50 mil triângulos. O LOD mantém 3 ou 4 versões e usa a menor que ninguém nota. A decisão certa é pelo tamanho na tela, não pela distância: um prédio a 100 m é enorme e uma xícara a 5 m é minúscula.

## Quando usar

- Cenário com profundidade: estrada, cidade, floresta, campo.
- Em wireframe, os objetos distantes viram uma mancha sólida.

**Não é esta skill:** objetos com menos de uns 300 triângulos (não compensa); vegetação muito distante (`billboard-impostors`); peças pequenas somem sem ninguém notar (apenas esconda, com `frustum-culling`).

## Peça assim

> Crie **[4]** níveis para **[estátua]**: 100%, 20%, 5% e 1% dos triângulos. Troque quando a altura na tela passar de **[150, 70 e 32]** pixels, com 10% de histerese. Mantenha silhueta e materiais. Mostre os triângulos da cena antes e depois e a diferença média da imagem, que deve ficar abaixo de 0,6%.

## Como fazer

1. **Defina os limites em pixels** e converta para distância com o FOV. Mudou a resolução ou o zoom, refaça a conta.
2. **Reduza cerca de 75% por nível.** Metade por nível cria níveis demais com ganho pequeno.
3. **Preserve silhueta e cor.** Remova primeiro parafuso, vão interno e curva suave.
4. **Simplifique também o material** nos níveis finais: sem verniz, sem normal map, uma textura.
5. **Ponha histerese** de 10%. Sem ela, o objeto na fronteira pisca entre dois níveis.
6. **Esconda no fim.** Abaixo de 4 a 8 pixels, não desenhe.
7. **Agrupe o que está longe (HLOD).** Um quarteirão distante vira uma malha só, o que também reduz chamadas.

## Código

### Three.js (testado na demo)

```js demo/demo.js#lod
/** Distância a partir da qual um objeto de raio r ocupa menos que px pixels de altura. */
export const distanciaPara = (camera, alturaTela, r, px) => (2 * r * alturaTela) / (px * 2 * Math.tan((camera.fov * Math.PI) / 360));

const LIMITES = [0, 150, 70, 32], HISTERESE = 0.1; // troca abaixo de 150, 70 e 32 px de altura, com 10% de folga na volta

export function criarLOD(THREE, camera, alturaTela, raio, niveis, material) {
  const lod = new THREE.LOD();
  niveis.forEach((geo, i) => {
    const distancia = i ? distanciaPara(camera, alturaTela, raio, LIMITES[i]) : 0;
    lod.addLevel(new THREE.Mesh(geo, material), distancia, HISTERESE); // sem histerese, o objeto na fronteira pisca
  });
  return lod; // o renderer chama lod.update(camera) sozinho
}
```

Use assim: `scene.add(criarLOD(THREE, camera, innerHeight, 1.1, niveis, material))`, com `niveis` da malha mais detalhada para a mais simples e `1.1` como o raio do objeto em metros. Medido na troca de 150 pixels: o objeto estava com 152.

Na demo, 80 estátuas: 1.126.402 triângulos viraram 31.346, com 0,23% de diferença média na imagem. Com a câmera balançando 3% em torno da fronteira, houve 1 troca em 40 passagens; sem histerese, 40. Em um passeio de 20 m com 71 trocas, a pior mudou 0,46% da imagem, contra 6,25% de cada passo de 0,5 m da câmera.

Para gerar os níveis de um arquivo: `npx @gltf-transform/cli@4.5.1 simplify entrada.glb saida.glb --ratio 0.25 --error 0.01`. Confira as opções com `--help` na sua versão.

### Godot 4 (testado em `demo/teste_render.gd`)

Ao importar cenas 3D, o Godot gera LOD sozinho e troca por tamanho na tela. No teste, uma rosca caiu de 2.048 triângulos a 3 m para 128 a 40 m. Dois ajustes:

```gdscript demo/teste_render.gd#limite
root.mesh_lod_threshold = 2.0  # em pixels de erro; maior = mais agressivo (padrão 1.0)
```

```gdscript demo/teste_render.gd#bias
malha.lod_bias = 0.5  # por objeto: menor = simplifica antes (padrão 1.0)
```

Em um nó comum, use `get_viewport()` no lugar de `root`. A 10 m, cada ajuste sozinho cortou metade dos triângulos.

Malha criada por código não ganha níveis: a mesma rosca, sem eles, continua com 2.048 triângulos a 40 m. Gere assim:

```gdscript demo/teste_render.gd#niveis
## Gera os níveis de uma malha feita por código. A importação de cenas 3D faz isto sozinha.
func com_niveis(malha: Mesh) -> ArrayMesh:
	var importada := ImporterMesh.new()
	for s in malha.get_surface_count():
		importada.add_surface(Mesh.PRIMITIVE_TRIANGLES, malha.surface_get_arrays(s), [], {}, malha.surface_get_material(s))
	importada.generate_lods(60, 25, [])
	return importada.get_mesh()
```

Para trocar uma malha detalhada por outra, feita à mão:

```gdscript demo/teste_render.gd#trocar
## HLOD manual: a malha detalhada até `fronteira` metros e a simples depois, com folga contra piscar.
func trocar_em(detalhado: GeometryInstance3D, simples: GeometryInstance3D, fronteira: float, folga: float) -> void:
	detalhado.visibility_range_end = fronteira
	detalhado.visibility_range_end_margin = folga
	simples.visibility_range_begin = fronteira
	simples.visibility_range_begin_margin = folga
```

A folga faz a malha detalhada sumir a 63 m e voltar a 57 m, com fronteira de 60 m e folga de 3 m. Balançando 1 m em torno dos 60 m, foram 0 trocas em 12 passagens; com folga zero, 12.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `LODGroup` usa a porcentagem da altura da tela. O *Mesh LOD* automático na importação chegou no [Unity 6.2](https://docs.unity3d.com/6000.2/Documentation/Manual/WhatsNewUnity62.html); no 6.0 ele não existe. Escolha um dos dois por objeto: o manual [não recomenda](https://docs.unity3d.com/6000.2/Documentation/Manual/lod/mesh-lod-introduction.html) usar *Mesh LOD* junto com `LODGroup`.
- **Unreal:** Nanite faz isso por grupo de triângulos em malha estática e, [a partir da 5.5](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine?application_version=5.5), também em malha com esqueleto. Na página da 5.5 essa parte é experimental; na da 5.9, o aviso não aparece mais. Teste na sua versão antes de abandonar os LODs do personagem. *Morph targets* não funcionam com Nanite. Para rosto com *morph*, versão anterior à 5.5 ou celular, gere LODs no editor da malha.

Páginas abertas em 29/12/2026.

## Verifique

- Ande em linha reta até o objeto. A troca não pode ser vista. Os triângulos da cena caem ao se afastar: `renderer.info.render.triangles` no three.js, *Debugger → Monitors* no Godot.
- Pare exatamente na fronteira e balance a câmera. Não pode piscar: conte as trocas de nível, que devem ficar em no máximo uma.
- Compare capturas: diferença média abaixo de 0,6%.
- Mude para 4K e confira os limites.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs level-of-detail` e `node bancada/godot.mjs level-of-detail`.

## Armadilhas

- **Sombra com LOD diferente** do objeto gera listras. Use o mesmo nível nos dois.
- **Simplificação automática em malha de poucos triângulos** destrói a forma. Faça à mão.
- **Animação:** o nível simples precisa do mesmo esqueleto, ou de menos ossos.
- **Cada nível é uma malha a mais** no download.

## Skills vizinhas

`billboard-impostors` é o último nível. `high-poly-hero` é o primeiro. `mesh-quantization` compensa o peso dos níveis extras.
