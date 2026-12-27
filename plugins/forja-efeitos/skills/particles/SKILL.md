---
name: particles
description: Cria neve, poeira, faísca, fumaça e fogo com milhares de partículas em uma chamada de desenho, bordas macias e orçamento de sobreposição. Use quando a poeira parece bolinha, a explosão trava o jogo, o pneu não levanta nada, ou quando pedirem "partículas", "VFX", "fumaça", "faísca" ou "explosão".
metadata:
  forja-origem: reel
  forja-fontes: rally
  forja-verificacao: demo, godot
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

### Three.js (testado na demo)

```js
const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
geo.index = base.index;
geo.setAttribute('position', base.attributes.position);
geo.setAttribute('uv', base.attributes.uv);
geo.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); // x inicial, vx, vy, vz
geo.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); // nascimento, tamanho, giro, sorteio
geo.instanceCount = 1600;
const spray = new THREE.Mesh(geo, material); // transparent: true, depthWrite: false
spray.frustumCulled = false;                 // a caixa calculada é a do retângulo 1×1
```

```glsl
// vertex: posição como função do tempo, retângulo sempre de frente para a câmera
float t = mod(tempo + vida - b.x, vida), k = t / vida;
vec3 p = vec3(a.x + a.y * t, max(.03, .15 + a.z * t - g * t * t * .5), 1.4 + a.w * t);
vec4 v = viewMatrix * modelMatrix * vec4(p, 1.);
v.xy += mat2(c, n, -n, c) * position.xy * b.y * (1. + 2.2 * k);  // c e n: cosseno e seno do giro
vAlfa = smoothstep(0., .08, k) * pow(1. - k, 1.5);
```

O shader inteiro está em [demo/demo.js](demo/demo.js). O laço contínuo serve para emissão constante; para emissão variável, grave o nascimento de cada partícula em um buffer circular.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
var p := GPUParticles3D.new()
p.amount = 1600
p.lifetime = 0.9
p.amount_ratio = clampf(derrapagem, 0.0, 1.0)  # varia a emissão sem reiniciar o sistema
p.visibility_aabb = AABB(Vector3(-4, -1, -1), Vector3(8, 4, 8))  # sem isto, some quando a origem sai da tela
var m := ParticleProcessMaterial.new()
m.direction = Vector3(0, 0.6, 1)
m.spread = 35.0
m.initial_velocity_min = 2.0
m.initial_velocity_max = 6.0
m.gravity = Vector3(0, -7, 0)
p.process_material = m
material_do_quad.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
material_do_quad.proximity_fade_enabled = true  # borda macia contra o chão
material_do_quad.proximity_fade_distance = 0.3
```

Mudar `amount` em jogo reinicia o sistema; use `amount_ratio`.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** *Particle System* (CPU) até alguns milhares e *VFX Graph* (GPU) acima disso. *Soft Particles* pede a textura de profundidade ligada no URP.
- **Unreal:** *Niagara*, com simulação em GPU para volume e *Fixed Bounds* definidos.

## Verifique

- Uma chamada de desenho por camada. Na demo, 400 malhas soltas gastavam 334 chamadas a mais que 1.600 partículas instanciadas.
- Pare o carro: a emissão cessa e as partículas vivas terminam o movimento.
- Encoste a câmera no efeito e meça. É o pior caso de sobreposição.
- Mostre a silhueta em preto. O formato geral deve dizer o que é: neve, fumaça ou faísca.

Demo: `node bancada/visual.mjs particles`.

## Armadilhas

- **`depthWrite` ligado em transparência:** retângulos recortam uns aos outros.
- **Partículas aditivas em cena clara** somem. Aditivo é para fogo e magia no escuro; neve e poeira usam mistura normal.
- **Efeito some na borda da tela:** a caixa de visibilidade está errada.
- **Ordem errada entre camadas transparentes:** defina `renderOrder`.

## Skills vizinhas

`object-pooling` para partículas com lógica de jogo. `emissive-bloom` para faíscas que brilham. `game-feel` diz quando disparar.
