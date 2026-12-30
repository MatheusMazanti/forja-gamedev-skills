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

Dissolver, injetado no material padrão:

```js demo/demo.js#dissolver
const RUIDO = /* glsl */`
  float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

/** Dissolve com borda em brasa, sem perder a luz do material. quanto: 0 inteiro, 1 sumiu. Serve também no material de profundidade, que faz a sombra. */
export function dissolver(material, uniforms) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} dissolver`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // outra técnica pode usar o mesmo material
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocal; uniform float quanto; uniform vec3 brasa;\n${RUIDO}`)
      .replace('#include <alphatest_fragment>', /* glsl */`#include <alphatest_fragment>
        float d = n3(vLocal * 5.) * .7 + n3(vLocal * 13.) * .3 - mix(-.07, 1., quanto); // começa em -0,07 para o objeto inteiro não ter brasa
        if (d < 0.) discard; // neste ponto porque o material de profundidade também passa por ele
        `)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        totalEmissiveRadiance += brasa * (1. - smoothstep(0., .07, d)); // borda acesa; só existe no material com luz
        `);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais com técnicas anteriores diferentes dividem o mesmo programa
  material.needsUpdate = true;
  return material;
}
```

O uso, em que `a` é a malha do inimigo e a brasa passa de 1. A sombra sai de outro material, que precisa do mesmo corte:

```js demo/demo.js#uso-dissolver
const quanto = { value: 0.46 }, brasa = { value: new THREE.Color(6, 2, 0.4) }; // mude quanto.value a cada quadro
dissolver(a.material, { quanto, brasa }).side = THREE.DoubleSide;               // para ver o lado de dentro pelos furos
a.customDepthMaterial = dissolver(new THREE.MeshDepthMaterial(), { quanto, brasa }); // sem isto, a sombra continua inteira
```

Para `PointLight`, a propriedade é `customDistanceMaterial`, com um `MeshDistanceMaterial`. Na demo, a sombra do nó cai 13% com `quanto` em 0,46 e some em 1, com os dois tipos de luz.

Contorno por casca invertida, com espessura constante em pixels. `altura` é a altura da tela, então refaça a conta de `px` quando a janela mudar:

```js demo/demo.js#contorno
/** Contorno: a mesma malha, inflada pela normal e vista por dentro. px é a espessura em pixels, igual em toda direção. */
export function contorno(THREE, malha, px, altura, cor = 0x10131a) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { cor: { value: new THREE.Color(cor) }, px: { value: px / altura } },
    vertexShader: /* glsl */`
      uniform float px;
      void main(){
        vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        vec2 aspecto = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);              // largura da tela dividida pela altura
        vec2 n = normalize((projectionMatrix * vec4(normalMatrix * normal, 0.)).xy * aspecto); // direção da normal em pixels
        c.xy += n / aspecto * px * 2. * c.w;                                                   // sem a divisão, o contorno engorda nas laterais
        gl_Position = c;
      }`,
    fragmentShader: 'uniform vec3 cor; void main(){ gl_FragColor = vec4(cor, 1.);\n#include <colorspace_fragment>\n}' });
  const casca = new THREE.Mesh(malha.geometry, m); malha.add(casca); return casca;
}
```

Água com cor por profundidade e espuma na margem. Usa o mesmo `RUIDO` do dissolver:

```js demo/demo.js#agua
/** Água com cor e espuma pela profundidade. fundo: alvo com depthTexture, onde a cena foi desenhada sem a água. */
export function materialDeAgua(THREE, camera, fundo) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { prof: { value: fundo.depthTexture }, tela: { value: new THREE.Vector2(fundo.width, fundo.height) }, near: { value: camera.near }, far: { value: camera.far }, t: { value: 0 } },
    vertexShader: 'varying vec3 vM; varying float vZ; void main(){ vec4 m = modelMatrix * vec4(position, 1.); vM = m.xyz; vec4 v = viewMatrix * m; vZ = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */`#include <packing>
      uniform sampler2D prof; uniform vec2 tela; uniform float near, far, t; varying vec3 vM; varying float vZ; ${RUIDO}
      void main(){
        float onda = n3(vec3(vM.xz * 3., t * .6));
        float fundo = -perspectiveDepthToViewZ(texture2D(prof, gl_FragCoord.xy / tela).r, near, far);
        float agua = max(0., fundo - vZ);                                                // metros de água na linha de visão
        float espuma = step(agua, .16 + .34 * onda);                                     // só onde a água é rasa, com borda irregular
        vec3 c = mix(vec3(.36, .78, .76), vec3(.03, .22, .38), 1. - exp(-agua * 1.1));   // rasa clara, funda escura
        espuma *= step(.07, n3(vec3(vM.xz * 7., t))); c = mix(c + .10 * smoothstep(.62, .7, onda), vec3(1.), espuma);
        gl_FragColor = vec4(c, mix(clamp(.25 + agua * .7, 0., .94), 1., espuma));
        #include <colorspace_fragment>
      }` });
}
```

Ela exige desenhar a cena antes, sem a água, para obter a profundidade. Isso dobra as chamadas; reaproveite a passada se já tiver uma. Chame `desenhar` a cada quadro, no lugar de `renderer.render`:

```js demo/demo.js#uso-agua
const fundo = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
agua.material = materialDeAgua(THREE, camera, fundo);
const { t, tela } = agua.material.uniforms;
const desenhar = (segundos) => {
  t.value = segundos; // tempo do jogo: sem ele, a água fica parada
  renderer.getDrawingBufferSize(tela.value); fundo.setSize(tela.value.x, tela.value.y); // pixels reais, que mudam com a janela e com setPixelRatio
  agua.visible = false; renderer.setRenderTarget(fundo); renderer.render(scene, camera); // sem a água: ela não pode ler a profundidade em que é desenhada
  agua.visible = true; renderer.setRenderTarget(null); renderer.render(scene, camera);
};
```

### Godot 4 (testado em `demo/teste_render.gd`, nos três renderizadores)

Dissolver:

```glsl demo/dissolver.gdshader#dissolver
shader_type spatial;
uniform float quanto : hint_range(0.0, 1.0) = 0.0;         // 0 inteiro, 1 sumiu
uniform sampler2D ruido : repeat_enable;                   // sem textura aqui, nada some
uniform vec3 cor : source_color = vec3(0.5, 0.35, 0.8);    // ou a textura do personagem
uniform vec3 brasa : source_color = vec3(1.0, 0.4, 0.1);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
const float FORCA = 2.26; // aqui a conta é feita em sRGB: 2,26 brilha o mesmo que 6
#else
const float FORCA = 6.0;
#endif
void fragment() {
	float d = texture(ruido, UV * 2.0).r - mix(-0.07, 1.0, quanto); // começa em -0,07 para o objeto inteiro não ter brasa
	ALBEDO = cor;
	ALPHA = step(0.0, d);
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	EMISSION = brasa * FORCA * (1.0 - smoothstep(0.0, 0.07, d));
}
```

```gdscript demo/teste_render.gd#uso
var material := ShaderMaterial.new()
material.shader = load("res://demo/dissolver.gdshader")
material.set_shader_parameter("ruido", ruido)
material.set_shader_parameter("quanto", 0.4)
```

`ruido` pode ser uma `NoiseTexture2D` com `seamless` ligado. A sombra acompanha o corte: com 27% do objeto furado, 28% da sombra sumiu. Isso pede um mapa de sombra com resolução. Longe da câmera, ou com `directional_shadow_max_distance` alto, os furos se perdem, e a sombra fica inteira até sumir de uma vez.

Água, com a profundidade que o Godot já tem pronta:

```glsl demo/agua.gdshader#agua
shader_type spatial;
uniform sampler2D prof : hint_depth_texture, repeat_disable, filter_nearest;
uniform vec3 rasa : source_color = vec3(0.36, 0.78, 0.76);
uniform vec3 funda : source_color = vec3(0.03, 0.22, 0.38);
void fragment() {
	vec3 ndc = vec3(SCREEN_UV * 2.0 - 1.0, texture(prof, SCREEN_UV).r);
	#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	ndc.z = ndc.z * 2.0 - 1.0; // só neste renderizador a profundidade vai de -1 a 1
	#endif
	vec4 fundo = INV_PROJECTION_MATRIX * vec4(ndc, 1.0);
	float agua = max(0.0, VERTEX.z - fundo.z / fundo.w); // metros de água na linha de visão
	float espuma = step(agua, 0.25);                     // margem: água rasa
	ALBEDO = mix(mix(rasa, funda, 1.0 - exp(-agua * 1.1)), vec3(1.0), espuma);
}
```

No Compatibility, `ALBEDO` e `EMISSION` recebem valores em sRGB, e não lineares. Uma emissão multiplicada por 6 sai branca lá e laranja nos outros dois. Por isso a constante `FORCA`: 6 elevado a 1/2,2 dá 2,26.

### Unity e Unreal (não executado aqui; confirme na sua versão)

Use Shader Graph e Material Editor. Os três efeitos têm a mesma lógica: ruído menos limite, casca invertida, diferença de profundidade.

## Verifique

- O console não tem erro de compilação. Teste também em celular: a precisão `mediump` quebra ruído com número grande.
- Meça o contorno na lateral e em cima do objeto. As espessuras precisam ser iguais. Na demo são 3,0 px nos quatro lados; sem corrigir o aspecto da tela, seriam 5,5 nas laterais.
- Com `quanto` em 1, não sobra sombra no chão. Se ela continua inteira, falta o corte no material de profundidade.
- A água não muda de cor nem de espuma quando a janela muda de tamanho ou com `renderer.setPixelRatio(2)`.
- Pause o jogo: o que depende do tempo do jogo para; o que é de interface continua.
- O efeito é lido em 0,3 s e não esconde informação.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs custom-shaders`.

## Armadilhas

- **Contorno quebrado em quina viva:** normais separadas por face. Use normais suaves, guardadas em outro atributo.
- **Dois materiais com o mesmo `onBeforeCompile`** dividem o programa compilado, mesmo que um deles já tivesse outra técnica. Defina `customProgramCacheKey`.
- **Duas técnicas no mesmo material:** a segunda apaga a primeira. Guarde o `onBeforeCompile` anterior, chame-o dentro do novo e some as duas chaves, como faz `dissolver`.
- **Água com a espuma fora do lugar em celular:** o alvo de profundidade está no tamanho da janela, e `gl_FragCoord` conta pixels reais. Use `getDrawingBufferSize`, como em `desenhar`.
- **`if` e textura dentro de laço** custam caro em celular.
- **`smoothstep` com os limites trocados** (`smoothstep(0.07, 0.0, d)`) não tem resultado definido em GLSL. Funciona em muita placa e falha em outras: use `1.0 - smoothstep(0.0, 0.07, d)`.
- **Rosa na Unity** (não executado aqui; confirme na sua versão)**:** o shader é de outro pipeline.

## Skills vizinhas

`emissive-bloom` acende a borda. `volumetric-light` e `ambient-occlusion` usam a mesma leitura de profundidade. `performance-triage` se o custo aparecer.
