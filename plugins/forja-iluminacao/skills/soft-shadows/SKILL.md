---
name: soft-shadows
description: Prende os objetos ao chão com sombra direcional de borda macia, sol baixo e shadow map bem enquadrado. Use quando carros ou personagens parecem flutuar, a sombra está serrilhada, listrada, descolada ou some ao longe, ou quando pedirem "sombra", "shadow map", "sombra suave" ou "cascaded shadows".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot, unity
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
7. **Escolha quem projeta sombra.** Cada objeto que projeta é desenhado de novo, uma vez por cascata em que aparece. Pedrinha e grama não precisam.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js) | [references/web.md](references/web.md) | executado |
| Godot | [references/godot.md](references/godot.md) | executado |
| Unity, em URP | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

Em todas, a conta é a mesma. Quem muda é o que você controla: no three.js, a largura coberta; no Godot e na Unity, o alcance a partir da câmera e as cascatas.

```text
texel = largura coberta ÷ resolução de cada mapa
normalBias, em metros = (raio da borda, em texels + 1) × texel
comprimento da sombra = altura do objeto ÷ tangente do ângulo do sol
```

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
- Ande devagar com o jogador e olhe a borda de uma sombra parada. Ela não pode tremer.
- Compare as chamadas de desenho. Na demo foram de 20 para 39: a cena é desenhada de novo do ponto de vista do sol.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs soft-shadows`, `node bancada/godot.mjs soft-shadows` e `node bancada/csharp.mjs soft-shadows`.

## Armadilhas

- **Sombra cortada em linha reta:** o objeto saiu da área coberta, ou do alcance. Aumente o alcance só até onde o jogador repara, porque o texel cresce junto.
- **Listras só no terreno, na folha ou no tecido:** são superfícies que projetam sombra nelas mesmas. Suba o `normalBias` até a regra (raio + 1) × texel, e não mais.
- **Sombra descolada do pé:** `bias` alto, posto para esconder listra. Volte ao padrão e use o `normalBias`.
- **Poste fino sem sombra ao longe:** lá o texel é maior que o poste. Aproxime a cascata, ou aceite.
- **Folha ou cerca com transparência projeta um retângulo:** use recorte por alfa (*alpha test*, *alpha clipping*) no material.
- **Sombra 100% preta:** falta luz ambiente. Resolva com `hdri-sky`, não clareando a sombra.

## Skills vizinhas

`hdri-sky` define cor e direção do sol. `ambient-occlusion` cobre o contato fino. `draw-call-batching` reduz o custo da segunda passada.
