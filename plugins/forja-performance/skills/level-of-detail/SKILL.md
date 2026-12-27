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

```js
// Distância em que um objeto de raio r passa a ocupar menos que px pixels de altura
const distanciaPara = (camera, alturaTela, r, px) =>
  (2 * r * alturaTela) / (px * 2 * Math.tan((camera.fov * Math.PI) / 360));

const limites = [0, 150, 70, 32]; // em pixels
const lod = new THREE.LOD();
niveis.forEach((geo, i) => lod.addLevel(new THREE.Mesh(geo, material),
  i ? distanciaPara(camera, innerHeight, 1.1, limites[i]) : 0,
  0.1));                          // histerese de 10%
scene.add(lod);                   // o renderer chama lod.update(camera) sozinho
```

Na demo, 80 estátuas: 1.126.402 triângulos viraram 31.346, com 0,23% de diferença média na imagem.

Para gerar os níveis de um arquivo: `npx @gltf-transform/cli simplify entrada.glb saida.glb --ratio 0.25 --error 0.01`. Confira as opções com `--help` na sua versão.

### Godot 4 (testado em `demo/teste.gd`)

Ao importar cenas 3D, o Godot gera LOD sozinho e troca por tamanho na tela. Ajustes:

```gdscript
get_viewport().mesh_lod_threshold = 2.0  # em pixels de erro; maior = mais agressivo (padrão 1.0)
malha.lod_bias = 0.5                     # por objeto: menor = simplifica antes
# HLOD manual: dois nós com faixas complementares
detalhado.visibility_range_end = 60.0
simples.visibility_range_begin = 60.0
```

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `LODGroup` usa a porcentagem da altura da tela. O Unity 6 traz *Mesh LOD* automático na importação.
- **Unreal:** Nanite faz isso por grupo de triângulos em malha estática. Para personagem e celular, gere LODs no editor da malha.

## Verifique

- Ande em linha reta até o objeto. A troca não pode ser vista.
- Pare exatamente na fronteira e balance a câmera. Não pode piscar.
- Compare capturas: diferença média abaixo de 0,6%.
- Mude para 4K e confira os limites.

Demo: `node bancada/visual.mjs level-of-detail`.

## Armadilhas

- **Sombra com LOD diferente** do objeto gera listras. Use o mesmo nível nos dois.
- **Simplificação automática em malha de poucos triângulos** destrói a forma. Faça à mão.
- **Animação:** o nível simples precisa do mesmo esqueleto, ou de menos ossos.
- **Cada nível é uma malha a mais** no download.

## Skills vizinhas

`billboard-impostors` é o último nível. `high-poly-hero` é o primeiro. `mesh-quantization` compensa o peso dos níveis extras.
