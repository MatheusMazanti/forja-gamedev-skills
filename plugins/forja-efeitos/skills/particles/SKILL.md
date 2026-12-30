---
name: particles
description: Cria neve, poeira, faísca, fumaça e fogo em 3D e em 2D, com milhares de partículas em poucas chamadas de desenho e bordas macias. Use quando a poeira parece bolinha, a explosão trava o jogo, o passo e a moeda não soltam nada, ou quando pedirem "partículas", "VFX", "fumaça", "faísca" ou "explosão".
metadata:
  forja-origem: reel
  forja-fontes: rally
  forja-verificacao: demo, script, godot
---

# Particles

Partículas ligam o jogador ao mundo: o pneu toca a neve, e a neve responde. Dois erros são comuns. Um é usar poucas esferas opacas, que parecem bolinhas. O outro é usar muitas transparências grandes, que derrubam o FPS. O certo são muitos retângulos macios, quase todos pequenos, em uma só chamada.

## Quando usar

- Contato, impacto, exaustão, clima, magia.
- O efeito existe, mas parece sólido, repete visivelmente ou custa caro.

**Não é esta skill:** efeito complexo com editor visual e camadas (`effekseer`); névoa contínua no ar (`volumetric-light`); a criação e destruição de objetos gera engasgos (`object-pooling`).

## Peça assim

> Crie o spray de **[neve]** nas **[rodas traseiras]** de **[carro]**: até **[1.600]** partículas em uma chamada, vida de **[0,9 s]**, tamanho entre 5 e 37 cm com a maioria pequena, crescendo e sumindo no fim. Emissão proporcional a velocidade × derrapagem, zero com o carro parado. Bordas macias, sem corte duro no chão. Movimento calculado no shader. Informe as chamadas de desenho.

## Como fazer

1. **Ligue a uma causa.** Taxa de emissão sai do jogo: velocidade, derrapagem, força do impacto.
2. **Componha em camadas:** névoa grande e fraca, pedaços médios, lascas pequenas e rápidas. Uma camada só parece genérica.
3. **Distribua os tamanhos de forma desigual** (`aleatorio³`). Muitas pequenas e poucas grandes, como na natureza.
4. **Calcule o movimento no shader** a partir do tempo de nascimento. A CPU não toca em cada partícula, e o mesmo instante gera sempre a mesma imagem.
5. **Anime alfa e tamanho pela vida:** entra em menos de 10% da vida, cresce, some devagar.
6. **Suavize o encontro com o chão** (soft particles): reduza o alfa quando a profundidade da cena está perto.
7. **Controle a sobreposição.** O custo não é a quantidade, é quantas vezes cada pixel é pintado. Dez camadas em tela cheia custam mais que 5 mil faíscas.

## Código

**Jogo 2D?** Abra [references/2d.md](references/2d.md) em vez do que vem abaixo. Ela traz a poeira do passo e do pouso, a faísca e a moeda prontas, para Canvas 2D ([scripts/particulas2d.mjs](scripts/particulas2d.mjs)) e Godot, tudo em pixels. O que segue é 3D, em metros.

### Three.js (testado na demo)

A posição é função do tempo, calculada no vertex shader, e o retângulo fica sempre de frente para a câmera:

```js demo/demo.js#spray
/** origem: onde o pneu toca o chão. a, 4 números por partícula: quanto ela nasce para o lado e a velocidade (vx, vy, vz). b, 3 números: nascimento, tamanho e giro. */
export function criarSpray(THREE, a, b, { vida, g, origem }) {
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  geo.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('b', new THREE.InstancedBufferAttribute(b, 3));
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, // com depthWrite, os retângulos recortam uns aos outros
    uniforms: { tempo: { value: 0 }, vida: { value: vida }, g: { value: g }, origem: { value: origem }, luz: { value: new THREE.Color(1, 0.96, 0.9) }, sombra: { value: new THREE.Color(0.62, 0.7, 0.85) } },
    vertexShader: /* glsl */`
      attribute vec4 a; attribute vec3 b; uniform float tempo, vida, g; uniform vec3 origem; varying vec2 vUv; varying float vAlfa;
      void main(){
        float t = mod(tempo + vida - b.x, vida), k = t / vida;                           // idade em segundos e de 0 a 1
        vec3 p = origem + vec3(a.x + a.y * t, a.z * t - g * t * t * .5, a.w * t);
        p.y = max(.03, p.y);                                                             // o chão é o y = 0 da malha: nada afunda nele
        float s = b.y * (1. + 2.2 * k), c = cos(b.z + t * 2.), n = sin(b.z + t * 2.);   // cresce e gira
        vec4 v = viewMatrix * modelMatrix * vec4(p, 1.);
        v.xy += mat2(c, n, -n, c) * position.xy * s;                                     // sempre de frente para a câmera
        vAlfa = smoothstep(0., .08, k) * pow(1. - k, 1.5) * mix(1., .35, step(.16, b.y)); // as grandes são mais fracas
        vUv = uv;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vAlfa; uniform vec3 luz, sombra;
      void main(){
        vec2 q = vUv - .5; float d = 1. - smoothstep(.08, .5, length(q)); if (d * vAlfa < .01) discard; // círculo que some na borda
        gl_FragColor = vec4(mix(sombra, luz, smoothstep(-.3, .3, q.y - q.x * .5)), d * vAlfa);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const spray = new THREE.Mesh(geo, material);
  spray.frustumCulled = false; // a caixa calculada é a do retângulo 1×1 na origem: fora da tela, o jato todo sumiria
  return spray;
}
```

Preencha as listas com `particula` da [demo](demo/demo.js): sorteio desigual no tamanho (`aleatorio³`) e nascimentos espalhados pela vida. A cada quadro, só `material.uniforms.tempo.value` muda. O laço contínuo serve para emissão constante; para emissão variável, grave o nascimento de cada partícula em um buffer circular.

### Godot 4, 3D (testado em `demo/teste_render.gd`, nos três renderizadores)

São três peças: o emissor, o movimento e a malha com material. `derrapagem` vai de 0 a 1.

```gdscript demo/spray.gd#spray
# 1. Quantas partículas nascem
var p := GPUParticles3D.new()
p.amount = 1600
p.lifetime = 0.9
p.amount_ratio = clampf(derrapagem, 0.0, 1.0)  # varia a emissão sem reiniciar o sistema
p.visibility_aabb = AABB(Vector3(-4, -1, -1), Vector3(8, 4, 8))  # caixa que cobre o jato inteiro: quando ela sai da tela, tudo some

# 2. Como cada uma se move, cresce e some
var m := ParticleProcessMaterial.new()
m.direction = Vector3(0, 0.6, 1)
m.spread = 35.0
m.initial_velocity_min = 2.0
m.initial_velocity_max = 6.0
m.gravity = Vector3(0, -7, 0)
m.scale_min = 0.2
var cresce := Curve.new()
cresce.add_point(Vector2(0, 0.3))
cresce.add_point(Vector2(1, 1))
m.scale_curve = CurveTexture.new()
m.scale_curve.curve = cresce
var some := Gradient.new()
some.offsets = [0.0, 0.08, 1.0]
some.colors = [Color(1, 1, 1, 0), Color(1, 1, 1, 0.8), Color(1, 1, 1, 0)]
m.color_ramp = GradientTexture1D.new()
m.color_ramp.gradient = some
p.process_material = m

# 3. O que é desenhado: sem malha em draw_pass_1, o sistema roda e nada aparece
var mancha := GradientTexture2D.new()            # círculo que some na borda
mancha.gradient = Gradient.new()
mancha.gradient.colors = [Color.WHITE, Color(1, 1, 1, 0)]
mancha.fill = GradientTexture2D.FILL_RADIAL
mancha.fill_from = Vector2(0.5, 0.5)
mancha.fill_to = Vector2(1.0, 0.5)
var material := StandardMaterial3D.new()
material.albedo_texture = mancha
material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
material.vertex_color_use_as_albedo = true       # sem isto, color_ramp é ignorado
material.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
material.billboard_keep_scale = true             # sem isto, scale_min e scale_curve são ignorados
material.proximity_fade_enabled = true           # borda macia contra o chão
material.proximity_fade_distance = 0.3
var quad := QuadMesh.new()
quad.size = Vector2(0.4, 0.4)
quad.material = material
p.draw_pass_1 = quad
```

Falta pôr o emissor na cena. Use `carro.add_child(p)` e ponha `p.position` onde o pneu toca o chão. Não o prenda à malha da roda: ela gira, e o jato giraria junto. O jato sai para o +Z do carro. A cada quadro, atualize `p.amount_ratio` com a derrapagem. Não mexa em `amount`: trocar esse número apaga as partículas vivas e recomeça o jato.

No teste, o spray acende de 33 mil a 39 mil dos 230 mil pixels, conforme o renderizador, em uma chamada. Se você aumentar a velocidade ou a vida, aumente a caixa: a padrão tem 8 m de lado, e o fim deste jato já passa dela.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** *Particle System* (CPU) até alguns milhares e *VFX Graph* (GPU) acima disso. *Soft Particles* pede a textura de profundidade ligada no URP.
- **Unreal:** *Niagara*, com simulação em GPU para volume e *Fixed Bounds* definidos.

## Verifique

- Uma chamada de desenho por camada. Na demo, 400 malhas soltas gastavam 334 chamadas a mais que 1.600 partículas instanciadas.
- Pare o carro: a emissão cessa e as partículas vivas terminam o movimento.
- Encoste a câmera no efeito e meça. É o pior caso de sobreposição.
- Mostre a silhueta em preto. O formato geral deve dizer o que é: neve, fumaça ou faísca.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs particles`, `node bancada/scripts.mjs particles` e `node bancada/godot.mjs particles`.

## Armadilhas

- **`depthWrite` ligado em transparência:** retângulos recortam uns aos outros. Na demo, sobra menos de um terço da neve.
- **Partículas aditivas em cena clara** somem. Aditivo é para fogo e magia no escuro; neve e poeira usam mistura normal.
- **Godot: nada aparece, e sem erro:** falta a malha em `draw_pass_1` ou faltou o `add_child`.
- **Efeito some na borda da tela:** a caixa de visibilidade é menor que o alcance das partículas. No three.js, é a falta de `frustumCulled = false`.
- **Poeira sorteada a cada quadro** dobra em tela de 120 Hz. Solte por distância percorrida ou por acontecimento.
- **Ordem errada entre camadas transparentes:** defina `renderOrder`.

## Skills vizinhas

`object-pooling` para partículas com lógica de jogo. `emissive-bloom` para faíscas que brilham. `game-feel` diz quando disparar.
