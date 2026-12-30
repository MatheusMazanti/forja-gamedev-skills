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
4. **Calcule o movimento no shader** a partir de onde, quando e com que velocidade cada partícula nasceu. A CPU escreve cada uma só uma vez, ao nascer, em um buffer circular. Com uma origem única para todas, as que já estão no ar andam junto com o carro.
5. **Anime alfa e tamanho pela vida:** entra em menos de 10% da vida, cresce, some devagar.
6. **Suavize o encontro com o chão** (soft particles): reduza o alfa quando a profundidade da cena está perto.
7. **Controle a sobreposição.** O custo não é a quantidade, é quantas vezes cada pixel é pintado. Dez camadas em tela cheia custam mais que 5 mil faíscas.

## Código

**Jogo 2D?** Abra [references/2d.md](references/2d.md) em vez do que vem abaixo. Ela traz a poeira do passo e do pouso, a faísca e a moeda prontas, para Canvas 2D ([scripts/particulas2d.mjs](scripts/particulas2d.mjs)) e Godot, tudo em pixels. O que segue é 3D, em metros.

### Three.js (testado na demo)

![A mesma derrapagem com uma origem só e com o buffer circular](demo/rastro.jpg)

O emissor anda e o que está no ar fica no mundo. O retângulo fica sempre de frente para a câmera:

```js demo/demo.js#spray
/** Spray em um buffer circular: cada partícula guarda onde, quando e com que velocidade nasceu. O emissor anda, e o que já está no ar fica no mundo. */
export function criarSpray(THREE, { max = 1600, vida = 0.9, g = 7, abre = 1.5, rng = Math.random } = {}) { // s, m/s², m/s
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const lista = (nome) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(nome, a); return a; };
  const onde = lista('onde'), vai = lista('vai'); // onde: x, y, z e a hora em que nasceu. vai: velocidade e tamanho
  const tempo = { value: 0 }, p = new THREE.Vector3();
  let vez = 0, dt = 0;
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, // com depthWrite, os retângulos recortam uns aos outros
    uniforms: { tempo, vida: { value: vida }, g: { value: g }, luz: { value: new THREE.Color(1, 0.96, 0.9) }, sombra: { value: new THREE.Color(0.62, 0.7, 0.85) } },
    vertexShader: /* glsl */`
      attribute vec4 onde, vai; uniform float tempo, vida, g; varying vec2 vUv; varying float vAlfa;
      void main(){
        float t = tempo - onde.w, k = t / vida, giro = float(gl_InstanceID) * 2.4 + t * 2.; // idade em segundos e de 0 a 1
        if (k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }                      // já morreu: vai para fora da tela
        vec3 p = onde.xyz + vai.xyz * t - vec3(0., g * t * t * .5, 0.);
        p.y = max(onde.y - .12, p.y);                                                    // não afunda no chão de onde saiu
        float s = vai.w * (1. + 2.2 * k), c = cos(giro), n = sin(giro);                  // cresce e gira
        vec4 v = viewMatrix * vec4(p, 1.);                                               // sem modelMatrix: a conta já está no mundo
        v.xy += mat2(c, n, -n, c) * position.xy * s;                                     // sempre de frente para a câmera
        vAlfa = smoothstep(0., .08, k) * pow(1. - k, 1.5) * mix(1., .35, step(.16, vai.w)); // as grandes são mais fracas
        vAlfa *= smoothstep(.5, 2.5, -v.z);                                              // colada na câmera, uma só cobriria a tela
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
  return {
    spray,
    passo(s) { dt = s; tempo.value += s; }, // uma vez por quadro, antes de emitir
    /** Um por roda. parte: quanto do buffer é dele. */
    emissor(parte = 1) {
      const antes = new THREE.Vector3(Infinity); let sobra = 0;
      return (forca, lugar, vel) => { // forca de 0 a 1; lugar e vel, em metros e m/s do mundo
        if (antes.distanceTo(lugar) > 5) antes.copy(lugar); // primeiro quadro, ou teleporte: não risque o caminho
        sobra += Math.min(1, Math.max(0, forca)) * parte * max / vida * dt; // na força total, o buffer dá uma volta por vida: ninguém é apagado antes da hora
        const n = Math.floor(sobra); sobra -= n;
        for (let i = 0; i < n; i++, vez = (vez + 1) % max) {
          const f = (i + rng()) / n, torto = () => (rng() * 2 - 1) * abre;
          p.lerpVectors(antes, lugar, f); // espalhadas pelo caminho deste quadro: a 100 km/h são 46 cm, e juntas fariam tufos
          onde.setXYZW(vez, p.x, p.y, p.z, tempo.value - dt * (1 - f));
          vai.setXYZW(vez, vel.x + torto(), vel.y + torto(), vel.z + torto(), 0.05 + rng() ** 3 * 0.32); // muitas pequenas, poucas grandes
        }
        if (n) onde.needsUpdate = vai.needsUpdate = true;
        antes.copy(lugar);
      };
    },
  };
}
```

No jogo, um emissor por roda:

```js demo/demo.js#uso
const { spray, passo, emissor } = criarSpray(THREE, { max: 1600, vida: 0.9, g: 7, rng });
scene.add(spray); // na cena, e não no carro
const rodas = [-1, 1].map((lado) => ({ emitir: emissor(0.5), lugar: new THREE.Vector3(lado * 0.85, 0.15, 1.4), vel: new THREE.Vector3(lado * 1.1, 2.5, 3) }));
const cadaQuadro = (dt, forca) => { // mova lugar e vel de cada roda antes de chamar
  passo(dt);
  for (const { emitir, lugar, vel } of rodas) emitir(forca, lugar, vel);
};
```

- **`forca`** sai do jogo, de 0 a 1. Ponto de partida para derrapagem: `(velocidade lateral do pneu − 2) ÷ 8`, em m/s, zero com a roda no ar.
- **`vel`** é do mundo, e não do carro: some ao jato de 0,2 a 0,4 da velocidade do carro (ponto de partida). Com 1, a poeira parece presa nele.
- **O número de partículas não muda com o FPS.** Medido: 1.600 vivas a 30, 60 e 120 FPS com força 1, e 800 com força 0,5.
- **Várias cores ou tipos** cabem na mesma chamada com um terceiro atributo de cor e força.

### Godot 4, 3D (testado em `demo/teste_render.gd`, nos três renderizadores)

São três peças: o emissor, o movimento e a malha com material. `derrapagem` vai de 0 a 1.

```gdscript demo/spray.gd#caixa
const CAIXA := AABB(Vector3(-4, -1, -1), Vector3(8, 4, 8)) # cobre o jato inteiro com o carro parado, em metros
```

```gdscript demo/spray.gd#spray
# 1. Quantas partículas nascem
var p := GPUParticles3D.new()
p.amount = 1600
p.lifetime = 0.9
p.amount_ratio = clampf(derrapagem, 0.0, 1.0)  # varia a emissão sem reiniciar o sistema
p.visibility_aabb = CAIXA                      # quando a caixa sai da tela, tudo some

# 2. Como cada uma se move, cresce e some
var m := ParticleProcessMaterial.new()
m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX # a caixa onde elas nascem, que acompanhar() estica
m.emission_box_extents = Vector3(0.1, 0, 0.1)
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

Falta pôr o emissor na cena. Use `carro.add_child(p)` e ponha `p.position` onde o pneu toca o chão. Não o prenda à malha da roda: ela gira, e o jato giraria junto. O jato sai para o +Z do carro. Com o carro andando, chame isto a cada quadro:

```gdscript demo/spray.gd#acompanhar
## A cada quadro, com o carro andando. forca: de 0 a 1. vel: a velocidade do carro no mundo, em m/s.
static func acompanhar(jato: GPUParticles3D, forca: float, vel: Vector3) -> void:
	jato.amount_ratio = clampf(forca, 0.0, 1.0)
	var local := jato.global_basis.inverse() * vel
	var passo := local * maxf(1.0 / jato.fixed_fps, jato.get_process_delta_time())
	var m: ParticleProcessMaterial = jato.process_material
	m.emission_box_extents = passo.abs() / 2.0 + Vector3(0.1, 0, 0.1) # nascem no caminho todo, e não em um ponto por passo
	m.emission_shape_offset = -passo / 2.0
	jato.visibility_aabb = CAIXA.merge(AABB(CAIXA.position - local * jato.lifetime, CAIXA.size)) # o que está no ar ficou para trás
```

- **`local_coords` já nasce `false`:** a partícula fica no mundo quando o carro anda. Com `true`, o jato inteiro vai junto.
- **Sem a caixa de nascimento esticada, o rastro vira tufos.** O sistema solta 30 vezes por segundo (`fixed_fps`), todas no ponto em que o emissor está: a 100 km/h, um tufo a cada 0,9 m, com 64% a 79% do caminho vazio. Com ela, até 3%.
- **A caixa de visibilidade precisa cobrir o que ficou para trás:** a 100 km/h são 25 m em 0,9 s. Com a caixa parada, o rastro some da tela assim que o carro sai dela.
- **Não mexa em `amount`:** trocar esse número apaga as partículas vivas e recomeça o jato. Quem varia é `amount_ratio`.

No teste, o spray acende de 32 mil a 39 mil dos 230 mil pixels, conforme o renderizador, em uma chamada. Se você aumentar a velocidade ou a vida, aumente a caixa: a padrão tem 8 m de lado, e o fim deste jato já passa dela.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** *Particle System* (CPU) até alguns milhares e *VFX Graph* (GPU) acima disso. *Soft Particles* pede a textura de profundidade ligada no URP.
- **Unreal:** *Niagara*, com simulação em GPU para volume e *Fixed Bounds* definidos.

## Verifique

- Uma chamada de desenho por camada. Na demo, 400 malhas soltas gastavam 329 chamadas a mais que 1.600 partículas instanciadas.
- Pare o carro: a emissão cessa e as partículas vivas terminam o movimento.
- Ande em curva, olhando de cima: a neve desenha o caminho do pneu, sem buracos e sem ir atrás do carro.
- Encoste a câmera no efeito e meça. É o pior caso de sobreposição.
- Mostre a silhueta em preto. O formato geral deve dizer o que é: neve, fumaça ou faísca.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs particles`, `node bancada/scripts.mjs particles` e `node bancada/godot.mjs particles`.

## Armadilhas

- **`depthWrite` ligado em transparência:** retângulos recortam uns aos outros. Na demo, sobra um quarto da neve.
- **Partículas aditivas em cena clara** somem. Aditivo é para fogo e magia no escuro; neve e poeira usam mistura normal.
- **Godot: nada aparece, e sem erro:** falta a malha em `draw_pass_1` ou faltou o `add_child`.
- **O jato anda colado no carro:** há uma origem só para todas as partículas (three.js) ou `local_coords` ligado (Godot).
- **Tufos em intervalos iguais quando o carro corre:** todas as do quadro nasceram no mesmo ponto. Espalhe-as entre a posição de antes e a de agora.
- **Efeito some na borda da tela:** a caixa de visibilidade é menor que o alcance das partículas. No three.js, é a falta de `frustumCulled = false`.
- **Poeira sorteada a cada quadro** dobra em tela de 120 Hz. Solte por distância percorrida ou por acontecimento.
- **Ordem errada entre camadas transparentes:** defina `renderOrder`.

## Skills vizinhas

`object-pooling` para partículas com lógica de jogo. `emissive-bloom` para faíscas que brilham. `game-feel` diz quando disparar.
