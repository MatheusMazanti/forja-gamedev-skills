---
name: custom-shaders
description: Escreve shaders de jogo próprios, como dissolver, contorno, água com espuma, escudo e holograma, sem perder a luz do material padrão. Use quando pedirem "shader", "GLSL", "outline", "cel shading", "água", "dissolver inimigo", "holograma", ou quando o shader sai preto, rosa ou não compila.
metadata:
  forja-origem: complementar
  forja-verificacao: demo, godot
---

# Custom shaders

Shader é a forma mais barata de dar identidade: um inimigo que se desfaz em brasa conta mais que mil partículas. O segredo é partir do material pronto e injetar só o que muda. Quem escreve o shader do zero perde sombra, névoa e luz, e passa o dia refazendo.

## Quando usar

- Efeito que depende de tempo, posição ou profundidade: água, escudo, dissolver.
- Estilo próprio: contorno, cor em faixas, hachura.

**Não é esta skill:** variar a superfície (`procedural-noise`); brilho em volta (`emissive-bloom`); efeito em toda a tela (`color-grading` e as outras de `forja-efeitos`).

## Peça assim

> Escreva um shader de **[dissolver]** para **[inimigos]** em **[three.js 0.188]**: ruído em coordenada local, borda em brasa com emissivo acima de 1, parâmetro `quanto` de 0 a 1. Injete no `MeshStandardMaterial`, mantendo luz, sombra e névoa. A sombra precisa sumir junto. Mostre em 0, 0,4 e 0,8.

## Como fazer

1. **Escolha onde agir:** vértice (vento, onda, contorno), fragmento (cor, corte) ou tela (profundidade, borda).
2. **Injete no material da engine** sempre que ele precisar de luz.
3. **Monte aos poucos.** Devolva o valor intermediário como cor e olhe. É o `print` do shader.
4. **Exponha 2 ou 3 parâmetros** com nome claro e faixa de 0 a 1.
5. **Compare com a profundidade** para água, escudo e névoa macia: distância entre a superfície e o que está atrás.
6. **Trate a sombra.** Quem corta pixel na cor precisa cortar também no material de profundidade (`customDepthMaterial` no three.js).

## Código

### Three.js (testado na demo)

Dissolver, injetado no material padrão logo depois de `#include <emissivemap_fragment>` (o ruído `n3` está em [demo/demo.js](demo/demo.js)):

```glsl
float d = n3(vLocal * 5.) * .7 + n3(vLocal * 13.) * .3 - quanto;
if (d < 0.) discard;
totalEmissiveRadiance += brasa * smoothstep(.07, 0., d); // borda acesa
```

Contorno por casca invertida, com espessura constante em pixels. A malha é desenhada de novo com `side: THREE.BackSide`, e `px` é a espessura dividida pela altura da tela, então atualize-o quando a janela mudar:

```glsl
vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.);
vec2 aspecto = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);              // largura da tela dividida pela altura
vec2 n = normalize((projectionMatrix * vec4(normalMatrix * normal, 0.)).xy * aspecto); // direção da normal em pixels
c.xy += n / aspecto * px * 2. * c.w;                                                   // sem a divisão, o contorno engorda nas laterais
gl_Position = c;
```

Água com cor por profundidade e espuma na margem:

```glsl
float fundo = -perspectiveDepthToViewZ(texture2D(prof, gl_FragCoord.xy / tela).r, near, far);
float agua = max(0., fundo - vZ);                                                // metros de água na linha de visão
float espuma = step(agua, .16 + .34 * onda);                                     // só onde a água é rasa, com borda irregular
vec3 c = mix(vec3(.36, .78, .76), vec3(.03, .22, .38), 1. - exp(-agua * 1.1));   // rasa clara, funda escura
```

A água exige desenhar a cena antes, sem ela, para obter a profundidade. Isso dobra as chamadas; reaproveite a passada se já tiver uma.

### Godot 4 (testado em `demo/teste.gd`)

```glsl
shader_type spatial;
uniform float quanto : hint_range(0.0, 1.0) = 0.0;
uniform sampler2D ruido : repeat_enable;
uniform vec3 brasa : source_color = vec3(1.0, 0.4, 0.1);
void fragment() {
	float d = texture(ruido, UV * 2.0).r - quanto;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ALPHA = step(0.0, d);
	EMISSION = brasa * 6.0 * smoothstep(0.07, 0.0, d);
}
```

A sombra acompanha o corte. Para água, leia `uniform sampler2D prof : hint_depth_texture;`.

### Unity e Unreal (não executado aqui; confirme na sua versão)

Use Shader Graph e Material Editor. Os três efeitos têm a mesma lógica: ruído menos limite, casca invertida, diferença de profundidade.

## Verifique

- O console não tem erro de compilação. Teste também em celular: a precisão `mediump` quebra ruído com número grande.
- Meça o contorno na lateral e em cima do objeto. As espessuras precisam ser iguais. Na demo são 3,0 px nos quatro lados; sem corrigir o aspecto da tela, seriam 5,5 nas laterais.
- A sombra acompanha o efeito.
- Pause o jogo: o que depende do tempo do jogo para; o que é de interface continua.
- O efeito é lido em 0,3 s e não esconde informação.

Demo: `node bancada/visual.mjs custom-shaders`.

## Armadilhas

- **Contorno quebrado em quina viva:** normais separadas por face. Use normais suaves, guardadas em outro atributo.
- **Dois materiais com o mesmo `onBeforeCompile`** dividem o programa compilado. Defina `customProgramCacheKey`.
- **Duas técnicas no mesmo material:** a segunda apaga a primeira. Guarde o `onBeforeCompile` anterior, chame-o dentro do novo e some as duas chaves, como faz `dissolver` na demo.
- **`if` e textura dentro de laço** custam caro em celular.
- **Rosa na Unity:** shader do pipeline errado.

## Skills vizinhas

`emissive-bloom` acende a borda. `volumetric-light` e `ambient-occlusion` usam a mesma leitura de profundidade. `performance-triage` se o custo aparecer.
