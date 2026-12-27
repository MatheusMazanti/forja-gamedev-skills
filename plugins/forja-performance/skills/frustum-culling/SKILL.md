---
name: frustum-culling
description: Evita desenhar o que está fora do campo de visão, corrigindo os casos em que o culling automático falha, como lote instanciado gigante, malha única e bounding box errada. Use quando olhar para o chão não melhora o FPS, objetos somem na borda da tela, ou quando pedirem "frustum culling" ou "não renderizar o que está atrás".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Frustum culling

Three.js, Godot, Unity e Unreal já descartam objetos fora da câmera. Pedir para "ligar o frustum culling" não muda nada. O que falta, em geral, é dar a ele pedaços que possa descartar: um lote de 6 mil pedras é um objeto só, e aparece inteiro se uma única pedra estiver na tela.

## Quando usar

- O número de triângulos quase não muda quando a câmera gira.
- Há `InstancedMesh`, `MultiMesh` ou malha fundida cobrindo o mapa inteiro.
- Objetos somem com a câmera perto da borda deles.

**Não é esta skill:** o que está escondido fica na frente da câmera, atrás de uma parede (`occlusion-culling`).

## Peça assim

> O lote **[pedras]** tem **[6 mil]** instâncias em um único `InstancedMesh` e é desenhado inteiro em qualquer direção. Divida em células de **[25 m]**, cada uma com a própria bounding sphere. Procure `frustumCulled = false` esquecido e bounding sphere desatualizada no projeto. Informe triângulos e chamadas olhando para 4 direções, antes e depois. A imagem precisa ser idêntica.

## Como fazer

1. **Meça girando.** Registre triângulos em 4 direções. Se são quase iguais, o culling não está funcionando.
2. **Divida em células.** Pequena demais gera chamadas; grande demais não descarta nada. Comece com 1/4 a 1/6 da distância de visão.
3. **Confira os limites.** Quem se deforma no shader (bandeira, água, vento) ou é animado por ossos sai da caixa original. Aumente a caixa em vez de desligar o culling.
4. **Lembre das outras câmeras.** Sombra e reflexo têm o próprio frustum. Um objeto fora da tela ainda pode projetar sombra nela.
5. **Combine com distância máxima** para objetos pequenos.

## Código

### Three.js (testado na demo)

```js
const CELULA = 25, celulas = new Map();
for (const p of itens) {
  const k = `${Math.floor(p.x / CELULA)},${Math.floor(p.z / CELULA)}`;
  (celulas.get(k) ?? celulas.set(k, []).get(k)).push(p);
}
for (const lista of celulas.values()) scene.add(criarLote(lista)); // um InstancedMesh por célula

lote.computeBoundingSphere();               // depois de posicionar as instâncias, e a cada mudança
malhaComVento.geometry.boundingSphere.radius *= 1.3; // folga para deslocamento no shader
```

Na demo, com 6 mil pedras: 1.080.002 triângulos viraram 297.902, as chamadas foram de 2 para 41 e nenhum pixel mudou. `BatchedMesh` já faz isso por instância, com `perObjectFrustumCulled` ligado por padrão.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
# Um MultiMeshInstance3D por célula. Limites manuais para quem é deformado no shader:
no.custom_aabb = AABB(Vector3(-13, 0, -13), Vector3(26, 6, 26))
no.extra_cull_margin = 2.0
no.visibility_range_end = 120.0          # some depois de 120 m
no.visibility_range_end_margin = 10.0    # folga contra piscar na fronteira
```

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `Graphics.RenderMeshInstanced` descarta o lote inteiro pelos `worldBounds`; divida você mesmo. `Renderer.localBounds` ajusta limites de malha deformada.
- **Unreal:** *Hierarchical Instanced Static Mesh* divide sozinho. *Bounds Scale* aumenta a caixa de quem é deformado por material.

## Verifique

- Olhar para o céu derruba os triângulos para perto de zero.
- A imagem antes e depois é idêntica (0,000% de diferença na demo).
- Congele o frustum e saia dele com uma câmera livre: só deve existir o que a câmera congelada via.

Demo: `node bancada/visual.mjs frustum-culling`.

## Armadilhas

- **`frustumCulled = false`** usado um dia para "consertar" objeto que sumia. O defeito era a caixa.
- **Céu, água infinita e partículas no shader** têm caixa falsa. Nesses casos, desligar é correto.
- **Células altas demais em número:** 2 mil células com 3 pedras trocam um problema de GPU por um de CPU.

## Skills vizinhas

`occlusion-culling` é o passo seguinte em cidade e interior. `level-of-detail` trata do que está visível e longe. `procedural-instancing` cria os lotes.
