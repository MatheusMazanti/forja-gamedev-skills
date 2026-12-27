---
name: soft-shadows
description: Prende os objetos ao chão com sombra direcional de borda macia, sol baixo e shadow map bem enquadrado. Use quando carros ou personagens parecem flutuar, a sombra está serrilhada, listrada, descolada ou some ao longe, ou quando pedirem "sombra", "shadow map", "sombra suave" ou "cascaded shadows".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Soft shadows

Sem sombra, o cérebro não sabe a que altura o objeto está, e ele flutua. Um sol baixo faz mais: projeta a forma do cenário na pista e dá profundidade de graça. O trabalho real está em enquadrar o shadow map, porque quase todo defeito de sombra é resolução mal gasta.

## Quando usar

- Objetos parecem recortados e colados sobre o chão.
- Há sombra, mas serrilhada, com listras, descolada do pé ou cortada em linha reta.

**Não é esta skill:** falta a sombrinha difusa no encontro de duas superfícies (`ambient-occlusion`); o cenário é estático e a luz não muda (`light-baking`, mais barato).

## Peça assim

> Ative sombras da luz direcional em **[cena]**, com o sol a **[25°]** do horizonte, vindo de **[lado esquerdo, atrás]**. Shadow map de **[2048]**, com a câmera de sombra cobrindo só **[36 m]** em volta do jogador e acompanhando-o. Penumbra de uns **[7 cm]**. Sem listras e sem sombra descolada das rodas. Diga quantas chamadas de desenho a sombra acrescentou.

## Como fazer

1. **Baixe o sol** para 15 a 35°. A pino, a sombra se esconde embaixo do objeto.
2. **Enquadre.** Tamanho do texel = largura coberta ÷ resolução. Cobrir 36 m com 2048 dá 1,8 cm por texel; cobrir 500 m dá 24 cm, e a sombra vira escada.
3. **Siga o jogador em passos inteiros de texel.** Mover a câmera de sombra livremente faz a borda tremer.
4. **Corrija as listras com `normalBias`** antes de usar `bias`. O `normalBias` desloca pela normal e descola menos.
5. **Defina a penumbra** pelo raio em texels. Pequena para sol forte, maior para céu encoberto.
6. **Mundo grande usa cascatas:** um mapa detalhado perto e outros mais grossos longe.
7. **Escolha quem projeta sombra.** Cada objeto com `castShadow` é desenhado de novo. Pedrinha e grama não precisam.

## Código

### Three.js 0.188 (testado na demo)

```js
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap foi removido; o PCF atual já é suave
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 });
sol.shadow.camera.updateProjectionMatrix();   // esquecer isto mantém o enquadramento antigo
sol.shadow.radius = 4;         // em texels: 4 × 1,8 cm ≈ 7 cm
sol.shadow.normalBias = 0.03;  // em metros
objeto.castShadow = true;
chao.receiveShadow = true;
```

Para acompanhar o jogador sem tremer:

```js
const texel = 36 / 2048;
const passo = (v) => Math.round(v / texel) * texel;
sol.target.position.set(passo(jogador.x), 0, passo(jogador.z));
sol.position.copy(sol.target.position).add(direcaoDoSol); // sol.target precisa estar na cena
```

O arredondamento correto é nos eixos da câmera de sombra. Nos eixos do mundo, como acima, o tremor diminui muito, mas não zera. Para mundo aberto, prefira `SunLight` (`three/addons/lights/SunLight.js`), que já traz cascatas; ela não serve para cena pequena.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
sol.shadow_enabled = true
sol.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
sol.directional_shadow_max_distance = 80.0  # reduzir isto é o jeito mais barato de ganhar nitidez
sol.shadow_normal_bias = 1.0
sol.light_angular_distance = 0.5            # tamanho aparente do sol: penumbra cresce com a distância
```

`light_angular_distance` acima de zero liga o PCSS, que custa mais. Em celular, deixe 0 e use `shadow_blur`.

## Valores de partida

| Cena | Cobertura | Mapa | Texel |
|---|---|---|---|
| Sala, arena pequena | 20 m | 1024 | 2 cm |
| Corrida, terceira pessoa | 36 m + cascatas | 2048 | 1,8 cm |
| Celular | 25 m | 1024 | 2,4 cm |

## Verifique

- Olhe o ponto de contato: a sombra encosta na roda. Se há um vão, o bias está alto.
- Procure listras em parede quase paralela à luz. Se houver, o bias está baixo.
- Ande com a câmera devagar e veja a borda da sombra. Ela não pode tremer.
- Compare as chamadas de desenho. Na demo foram de 20 para 39: a cena é desenhada de novo do ponto de vista do sol.

Demo: `node bancada/visual.mjs soft-shadows`.

## Armadilhas

- **Sombra cortada em linha reta:** o objeto saiu da câmera de sombra. Visualize com `THREE.CameraHelper(sol.shadow.camera)`.
- **`near` e `far` exagerados** reduzem a precisão e trazem as listras de volta.
- **Folha ou cerca com transparência projeta um retângulo:** use `alphaTest` no material.
- **Sombra 100% preta:** falta luz ambiente. Resolva com `hdri-sky`, não clareando a sombra.

## Skills vizinhas

`hdri-sky` define cor e direção do sol. `ambient-occlusion` cobre o contato fino. `draw-call-batching` reduz o custo da segunda passada.
