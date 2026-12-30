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

> Ative sombras da luz direcional em **[cena]**, com o sol a **[25°]** do horizonte, vindo de **[lado esquerdo, atrás]**. Shadow map de **[2048]**, com a câmera de sombra cobrindo só **[36 m]** em volta do jogador e acompanhando-o. Penumbra de uns **[10 cm]**. Sem listras e sem sombra descolada das rodas. Diga quantas chamadas de desenho a sombra acrescentou.

## Como fazer

1. **Baixe o sol** para 15 a 35°. A pino, a sombra se esconde embaixo do objeto.
2. **Enquadre.** Tamanho do texel = largura coberta ÷ resolução. Cobrir 36 m com 2048 dá 1,8 cm por texel; cobrir 500 m dá 24 cm, e a sombra vira escada.
3. **Siga o jogador em passos inteiros de texel**, medidos nos eixos direita e cima da câmera de sombra. Mover a câmera de sombra livremente faz a borda tremer.
4. **Corrija as listras com `normalBias`** antes de usar `bias`. O `normalBias` desloca pela normal e descola menos. Comece em (raio + 1) × texel: borda mais larga pede mais. Cada centímetro também encurta a sombra, então não passe disso.
5. **Defina a penumbra** pelo raio em texels. Pequena para sol forte, maior para céu encoberto.
6. **Mundo grande usa cascatas:** um mapa detalhado perto e outros mais grossos longe.
7. **Escolha quem projeta sombra.** Cada objeto com `castShadow` é desenhado de novo. Pedrinha e grama não precisam.

## Código

### Three.js 0.188 (testado na demo)

```js demo/demo.js#sombra
renderer.shadowMap.enabled = true;
sol.castShadow = true;
for (const o of objetos) o.traverse((m) => { m.castShadow = m.receiveShadow = true; }); // em cada malha: marcar só o grupo não vale
chao.receiveShadow = true;     // sem estas duas linhas não aparece sombra nenhuma, e sem aviso
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
sol.shadow.radius = 4;         // em texels de 1,8 cm: a borda medida tem 10 cm
sol.shadow.normalBias = 0.08;  // em metros: perto de (radius + 1) × texel
scene.add(sol.target);         // sem isto, mover o alvo não tem efeito
const paraOSol = sol.position.clone().normalize();
acompanhar(THREE, sol, jogador.position, paraOSol); // repita a cada quadro
```

`sol` é a `DirectionalLight`, com `position` na direção do sol. `objetos` é a lista do que faz sombra, `chao` só recebe, e `jogador` é quem a câmera de sombra segue.

- O tipo padrão, `PCFShadowMap`, já tem borda suave. O `PCFSoftShadowMap` de tutoriais antigos saiu: a 0.188 avisa no console e usa o PCF.
- A câmera de sombra é lida quando o mapa nasce, no primeiro quadro com sombra. Se mudar `left`, `right`, `top` ou `bottom` depois disso, chame `sol.shadow.camera.updateProjectionMatrix()`, ou o enquadramento antigo continua.

Para acompanhar o jogador sem tremer, arredonde a posição nos eixos da câmera de sombra e chame a função a cada quadro:

```js demo/demo.js#acompanhar
/** Leva a câmera de sombra até o jogador em passos inteiros de texel, medidos nos eixos dela. paraOSol é unitário. */
export function acompanhar(THREE, sol, jogador, paraOSol, distancia = 30) {
  const { camera: cam, mapSize } = sol.shadow, largo = (cam.right - cam.left) / mapSize.width, alto = (cam.top - cam.bottom) / mapSize.height;
  const direita = new THREE.Vector3(0, 1, 0).cross(paraOSol).normalize(), cima = paraOSol.clone().cross(direita);
  const alvo = new THREE.Vector3(); // a grade de texels fica presa ao mundo, e a borda da sombra não muda de texel
  for (const [eixo, texel] of [[direita, largo], [cima, alto], [paraOSol, largo]]) alvo.addScaledVector(eixo, Math.round(jogador.dot(eixo) / texel) * texel);
  sol.target.position.copy(alvo);
  sol.position.copy(alvo).addScaledVector(paraOSol, distancia);
}
```

Arredondar nos eixos X e Z do mundo não resolve, porque o texel da sombra está inclinado com o sol. Medido na demo, com a câmera do jogo parada: nos eixos do mundo a borda desvia até 0,5 texel e 1.055 pixels piscam por quadro; nos eixos da luz o desvio é 0,00 a 5 e a 20 m/s, e só mudam 55 pixels, todos na beira do mapa. Com o sol exatamente a pino a conta falha: incline-o 1°.

A cobertura pode ser mais larga que alta, para gastar melhor o mapa. O texel deixa de ser quadrado, e por isso a função mede um passo para cada eixo. Com um passo só, uma cobertura de 36 × 28 m desviaria 0,43 texel, e 436 pixels piscariam por quadro.

A `distancia` precisa pôr a câmera de sombra atrás dos objetos altos do lado do sol, com `far` no dobro dela. Curta demais, o `near` corta a copa de uma árvore, e a sombra dela pisca no meio da pista enquanto o jogador anda. Na demo, com pinheiros de até 11 m, 20 m é pouco e 30 m basta.

Para mundo aberto, prefira `SunLight` (`three/addons/lights/SunLight.js`), que já traz cascatas; ela não serve para cena pequena.

### Godot 4 (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#sombra
sol.shadow_enabled = true
sol.directional_shadow_max_distance = 80.0  # em metros: a mesma textura de sombra se espalha por esta distância
sol.light_angular_distance = 0.5            # tamanho aparente do sol, em graus: a borda abre com a distância. Só no Forward+
```

As 4 cascatas já vêm ligadas, e o `shadow_normal_bias` já vem em 2. Largura da borda, de 10% a 90% da luz, medida com uma placa de 3 m de altura, o sol a 25° e a 5,5 m do pé. Da segunda linha em diante, `light_angular_distance` está em 0 e só um ajuste muda por vez:

| Ajuste | Forward+ | Mobile | Compatibility |
|---|---|---|---|
| Como no código acima | 6 cm (2 cm no pé) | 4 cm | 4 cm |
| `light_angular_distance` em 0, o padrão | 5 cm | 5 cm | 4 cm |
| `shadow_blur` em 3 | 11 cm | 11 cm | 4 cm, não muda |
| Alcance de 400 m | 16 cm | 16 cm | 13 cm |
| Sem cascatas (`SHADOW_ORTHOGONAL`) | 16 cm | 16 cm | 13 cm |

- **Encurte o alcance antes de mexer no resto.** É de graça, e a sombra ganha nitidez perto da câmera.
- **`light_angular_distance`** acima de zero liga o PCSS: a borda nasce fina no pé e abre com a distância. Pesa na GPU e só funciona no Forward+. No Mobile, alargue a borda com `shadow_blur`.
- **Não baixe o `shadow_normal_bias`.** Com 1, o Compatibility encheu de listras 45% do chão ao sol.

## Valores de partida

| Cena | Cobertura | Mapa | Texel |
|---|---|---|---|
| Sala, arena pequena | 20 m | 1024 | 2 cm |
| Corrida, terceira pessoa | 36 m + cascatas | 2048 | 1,8 cm |
| Celular | 25 m | 1024 | 2,4 cm |

## Verifique

- Olhe o ponto de contato: a sombra encosta na roda. Se há um vão, o bias está alto.
- Meça a sombra de um caixote de 1 m. Ela deve ter altura ÷ tangente do ângulo do sol. Na demo são 2,06 m contra 2,26 m calculados, e a diferença é o preço do `normalBias`.
- Procure listras no terreno e em folhas. Se houver, o bias está baixo.
- Pare a câmera do jogo e ande só com a de sombra. A borda não pode tremer.
- Compare as chamadas de desenho. Na demo foram de 20 para 39: a cena é desenhada de novo do ponto de vista do sol.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs soft-shadows` e `node bancada/godot.mjs soft-shadows`.

## Armadilhas

- **Sombra cortada em linha reta:** o objeto saiu da câmera de sombra. Visualize com `THREE.CameraHelper(sol.shadow.camera)`.
- **Listras só no terreno, na folha ou no tecido:** com material de um lado só, o three.js desenha no mapa as faces de trás, e objeto fechado não ganha listra. Com `DoubleSide`, ganha. Na demo, um terreno assim ficou 92% listrado com `normalBias` de 3 cm e limpo com 8 cm.
- **`far` curto demais:** a sombra do que está mais longe do sol some. Na demo, com 25 m, sumiu quase toda. O excesso não custa: `near` em 0,01 e `far` em 5000 deram as mesmas medidas que 1 e 60.
- **Folha ou cerca com transparência projeta um retângulo:** use `alphaTest` no material.
- **Sombra 100% preta:** falta luz ambiente. Resolva com `hdri-sky`, não clareando a sombra.

## Skills vizinhas

`hdri-sky` define cor e direção do sol. `ambient-occlusion` cobre o contato fino. `draw-call-batching` reduz o custo da segunda passada.
