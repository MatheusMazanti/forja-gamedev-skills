---
name: billboard-impostors
description: Substitui árvores, prédios e plateia distantes por retângulos com fotos do objeto em vários ângulos, cortando mais de 95% dos triângulos. Use quando a floresta ou o skyline distante pesa, o LOD mais simples ainda custa caro, ou quando pedirem "impostor", "billboard", "floresta densa" ou "cidade ao fundo".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo
---

# Billboard impostors

Longe o bastante, uma árvore e a foto dela são a mesma coisa. O impostor é essa foto: o jogo fotografa o modelo em 8 ângulos e desenha um retângulo que mostra o ângulo mais próximo. Na demo, uma floresta caiu de 756 mil para 24 mil triângulos, com 0,3% de diferença média na imagem.

## Quando usar

- Vegetação, prédios, multidão e pedras além de uns 30 a 50 m.
- Muitas cópias de poucos modelos.

**Não é esta skill:** objetos que passam perto da câmera (a parede chata aparece); objeto único e grande no horizonte (pinte no céu ou use malha simples).

## Peça assim

> Troque as árvores a mais de **[30 m]** por impostors. Fotografe o modelo em **[8]** ângulos, **[128 px]** cada, com fundo transparente e a mesma luz da fase. Desenhe tudo em um lote instanciado, girando só no eixo vertical, com recorte por alfa e névoa. Informe triângulos, chamadas e diferença média da imagem.

## Como fazer

1. **Defina a distância pela paralaxe.** Se o objeto muda de aparência com um passo do jogador, está perto demais.
2. **Fotografe com câmera ortográfica**, enquadrando a altura inteira, com a base do objeto na base da foto.
3. **Escolha a luz.** Foto já iluminada é simples e serve com sol fixo. Com ciclo de dia e noite, guarde cor e normal e ilumine no shader.
4. **Gire só no eixo vertical.** Girar para a câmera nos três eixos faz a árvore deitar quando se olha de cima.
5. **Recorte por alfa** em vez de transparência. Não precisa ordenar e grava profundidade.
6. **Subtraia o giro de cada árvore** ao escolher a foto, senão todas mostram o mesmo lado.
7. **Desenhe em um lote só**, dividido em células se o mapa for grande.

## Código

### Three.js (testado na demo)

O `Impostor` e o `ImpostorAtlas` dos addons da 0.188 funcionam só com `WebGPURenderer` e são experimentais. Para `WebGLRenderer`, [demo/demo.js](demo/demo.js) traz as duas funções completas: `capturarAtlas` fotografa e `criarImpostores` monta o lote. O centro do vertex shader, com `ANG` valendo 8.0 e `pos.w` como escala:

```glsl
vec2 paraCam = cameraPosition.xz - pos.xz; float a = atan(paraCam.x, paraCam.y);
vec3 lado = vec3(cos(a), 0., -sin(a)); // gira só no eixo vertical
vec3 p = pos.xyz + (lado * position.x + vec3(0., position.y, 0.)) * pos.w;
float quadro = mod(floor((a - giro) / 6.2831853 * ANG + .5), ANG); // foto mais próxima do ângulo de visão
vUv = vec2((quadro + uv.x) / ANG, uv.y);
```

E o fragment shader. Os três `#include` do fim aplicam a mesma curva, a mesma conversão de cor e a mesma névoa dos outros objetos:

```glsl
vec4 c = texture2D(atlas, vUv);
if (c.a < .5) discard; // recorte: não precisa ordenar
gl_FragColor = vec4(c.rgb / c.a, 1.); // na borda, a cor vem misturada com o fundo preto na proporção do alfa; dividir desfaz
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
```

### Godot, Unity e Unreal (não executado aqui; confirme na sua versão)

- **Godot:** `Sprite3D` com `billboard = BILLBOARD_FIXED_Y`, ou `MultiMesh` de quads com `billboard_mode` no material. Um ângulo só; para vários, use um shader como o acima. Combine com `visibility_range_begin`.
- **Unity:** o último nível do `LODGroup` pode ser um quad. Para captura em vários ângulos, existem pacotes de impostor octaédrico.
- **Unreal:** o plugin *Impostor Baker* gera atlas octaédrico. Com folhagem em Nanite, compare antes.

## Verifique

- Dê uma volta em torno de um impostor. A troca de foto pode ser notada, mas não pode saltar.
- Olhe do alto. Se a cena tem visão aérea, 8 ângulos horizontais não bastam: use atlas octaédrico.
- Compare a cor lado a lado com o modelo real, na mesma luz.
- Procure contorno escuro na borda do recorte. Teste com uma bola de cor lisa: sobre um fundo da mesma cor ela precisa sumir, e sobre outro fundo precisa aparecer inteira.

Demo: `node bancada/visual.mjs billboard-impostors`.

## Armadilhas

- **Borda escura:** no contorno, o pixel do atlas mistura o objeto com o fundo vazio, que é preto. Divida a cor pelo alfa no shader, como acima; sem a divisão, a borda ficou até 48% mais escura no teste da demo. Trocar a cor de limpeza não ajuda: o three.js a multiplica pelo alfa, e com alfa 0 qualquer cor vira preto.
- **Cor diferente do modelo:** tone mapping ou sRGB aplicado na captura e de novo na tela. Capture em linear, sem curva.
- **Sombra do impostor** gira junto com a câmera. Desligue a sombra deles ou use a malha simples só para sombra.
- **Atlas borrado:** 128 px bastam para objeto de até 60 px na tela. Acima disso, aumente.

## Skills vizinhas

`level-of-detail` cuida das distâncias médias. `volumetric-light` ajuda a esconder a troca com névoa. `procedural-instancing` monta o lote.
