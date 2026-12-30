---
name: planar-reflections
description: Reflete o cenário em piso molhado, lago, gelo ou espelho, com máscara de poça, ondulação e reforço em ângulo raso. Use quando a pista molhada não reflete, o lago parece tinta, o reflexo do carro não aparece embaixo dele, ou quando pedirem "reflexo", "planar reflection", "espelho", "SSR" ou "chão molhado".
metadata:
  forja-origem: reel
  forja-fontes: turbo, hover, rally
  forja-verificacao: demo, godot
---

# Planar reflections

A cena é desenhada uma segunda vez, de uma câmera espelhada pelo plano do chão, e o resultado vira a textura do reflexo. Mostra tudo, até o que está fora da tela, com nitidez total. O preço é claro: na demo, as chamadas foram de 20 para 41. Vale para um plano importante por cena.

## Quando usar

- Uma superfície plana e grande domina a tela: pista na chuva, lago, piso de mármore.
- O reflexo precisa mostrar objetos reconhecíveis, como a traseira do carro.

**Não é esta skill:** superfície curva ou reflexo difuso (`hdri-sky`); só falta separar molhado de seco (`roughness-maps`, faça antes); não há orçamento para desenhar a cena de novo (veja as alternativas).

## Peça assim

> Adicione reflexo planar na **[pista]** de **[cena]**, visível só onde o roughness map indica poça. Reflexo com **[metade]** da resolução, ondulação leve e intensidade por Fresnel: 2% olhando de cima, quase total de raspão. Deixe partículas, HUD e folhagem distante fora da segunda passada. Informe as chamadas antes e depois.

## Como fazer

1. **Escolha a técnica pelo caso:**

| Técnica | Mostra fora da tela | Custo | Use em |
|---|---|---|---|
| Planar | sim | desenha a cena de novo | um plano importante |
| SSR | não, falha na borda | um passe de tela | muitos pisos, PC e console |
| Sonda (cubemap) | sim, desalinhado | quase zero se estática | sala, brilho geral |
| Cópia espelhada do carro | só o objeto | um objeto | celular |

2. **Mascare pela poça.** A pista inteira espelhada parece gelo. O que convence é a borda irregular entre molhado e seco.
3. **Aplique Fresnel.** Água reflete perto de 2% vista de cima e quase 100% de raspão. Reflexo constante parece adesivo.
4. **Distorça um pouco**, com um ruído de 1 a 2% da tela. Água parada perfeita só existe em render.
5. **Corte a segunda passada:** resolução pela metade, sem sombra nova, sem partículas, com LOD mais baixo e distância menor.
6. **Desligue quando o plano sai da tela.**

## Código

### Three.js (testado na demo)

O `Reflector`, de `three/addons/objects/Reflector.js`, só funciona no `WebGLRenderer` e cobre o plano inteiro com reflexo opaco. Passe um shader próprio e deixe-o transparente, 1 cm acima da pista:

```js demo/demo.js#shader
export const SHADER_POCA = {
  name: 'PocaRefletora',
  // color, tDiffuse e textureMatrix são preenchidos pelo Reflector e precisam existir
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, mascara: { value: null }, ondas: { value: null } },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; varying vec4 vProj; varying vec2 vUv2; varying vec3 vMundo;
    void main(){ vProj = textureMatrix * vec4(position, 1.); vUv2 = uv; vMundo = (modelMatrix * vec4(position, 1.)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, mascara, ondas; varying vec4 vProj; varying vec2 vUv2; varying vec3 vMundo;
    void main(){
      float poca = texture2D(mascara, vUv2 * vec2(2., 4.)).r;
      vec2 onda = (texture2D(ondas, vUv2 * vec2(5., 10.)).rg - .5) * .02;       // a água nunca é um espelho perfeito
      vec3 refl = texture2D(tDiffuse, vProj.xy / vProj.w + onda).rgb;
      float cosV = max(0., normalize(cameraPosition - vMundo).y);
      float fresnel = .02 + .98 * pow(1. - cosV, 5.);                            // água: 2% de frente, quase 100% de raspão
      gl_FragColor = vec4(refl, poca * clamp(fresnel * 1.6 + .12, 0., 1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
```

O `Reflector` vem de `three/addons/objects/Reflector.js`, e `width` e `height` são o tamanho da tela em pixels:

```js demo/demo.js#uso
const poca = new Reflector(new THREE.PlaneGeometry(12, 24), { textureWidth: width, textureHeight: height, shader: SHADER_POCA });
poca.material.transparent = true;                // o Reflector cria o material opaco
poca.material.uniforms.mascara.value = mascara;  // atribua depois: o construtor clona os uniforms
poca.material.uniforms.ondas.value = ondas;
for (const t of [mascara, ondas]) t.wrapS = t.wrapT = THREE.RepeatWrapping; // o shader passa da borda delas: sem repetir, viram listras
poca.rotation.x = -Math.PI / 2;                  // a normal local precisa ser +Z
poca.position.set(0, 0.012, -6);                 // 1 cm acima da pista: na mesma altura, as duas brigam e o reflexo some
scene.add(poca);
```

`mascara` vale 1 no vermelho onde há poça, e `ondas` é um ruído nos canais vermelho e verde. O mapa de `roughness-maps` é diferente: traz a roughness no verde, baixa na água, e zero no vermelho. Usado direto, ele apaga o reflexo inteiro, sem aviso. Para aproveitá-lo como máscara, troque a linha da `poca` no shader:

```glsl demo/demo.js#mascara
float poca = 1. - smoothstep(.1, .5, texture2D(mascara, vUv2 * vec2(2., 4.)).g); // água perto de 0,06; seco de 0,78 para cima
```

O `vec2(2., 4.)` é o `repeat` do mapa na pista. Ponha o mesmo da sua, porque este shader ignora o `repeat` da textura. A repetição (`wrapS` e `wrapT`) continua valendo, e o `TextureLoader` entrega a textura sem ela. Dê também à poça o tamanho e a posição da pista.

A demo usa a resolução cheia; metade costuma bastar, porque a ondulação esconde a perda. O 0,12 somado ao Fresnel é liberdade artística, para o carro logo à frente aparecer refletido; tire-o se quiser o físico. No `WebGPURenderer`, use `reflector()` de `three/tsl`.

### Godot 4 (testado em `demo/teste_render.gd`)

O Godot não traz reflexo planar pronto. O caminho nativo é SSR, com uma `ReflectionProbe` cobrindo o que falta. `env` é o `Environment` do `WorldEnvironment`, e `piso` o `StandardMaterial3D` da superfície:

```gdscript demo/teste_render.gd#ssr
env.ssr_enabled = true  # só existe no Forward+
piso.roughness = 0.1    # o reflexo enfraquece até 0,6 e some em 0,7
```

O SSR só reflete o que está na tela. No teste, com o painel logo acima da borda, o reflexo dele some do piso. A sonda não tem esse limite e funciona também no Mobile e no Compatibility:

```gdscript demo/teste_render.gd#sonda
var sonda := ReflectionProbe.new()
sonda.size = sala + Vector3.ONE * 0.02 # a sala por dentro, mais 1 cm de cada lado: com a medida exata, o piso fica sem reflexo
sonda.position = centro                # no meio da sala, também na altura
sonda.box_projection = true            # sem isto, o reflexo cai no lugar errado
sonda.blend_distance = 0.0             # com 1, o padrão, a sonda perde a força a 1 m da borda, e o piso fica sem reflexo
mundo.add_child(sonda)
```

`sala` é um `Vector3` com as medidas internas, e `centro` o meio dela. Os três ajustes falham sem aviso: medida exata, `blend_distance` no padrão ou `box_projection` desligado deixam o piso sem o reflexo no lugar. Caixa folgada também erra: 2 m a mais deslocaram o reflexo em 14 px, contra 2 px na medida certa. A sonda fotografa a sala uma vez, ao entrar na cena. Se algo mudar, mova-a um pouco para atualizar.

Para planar de verdade, posicione uma segunda `Camera3D` espelhada em um `SubViewport` e use a textura dele no shader da pista (não executado aqui).

### Unreal (não executado aqui; confirme na sua versão)

O ator *Planar Reflection* exige ativar *Support global clip plane for Planar Reflections* nas configurações do projeto, com custo em toda a cena. Com Lumen, teste os reflexos dele antes.

## Verifique

- Tire uma captura com um objeto encostado no chão. Ele e o reflexo se encontram no mesmo ponto. Se há vão, a altura do plano está errada: na demo, 5 cm de erro já deslocam o reflexo em 7 px.
- Suba a câmera: o reflexo enfraquece. Desça até o chão: ele domina. A demo mede 15% olhando a 70° do chão e 90% a 8°.
- O número de chamadas quase dobra. Se dobrou e o plano está fora da tela, faltou o passo 6.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs planar-reflections` e `node bancada/godot.mjs planar-reflections`.

## Armadilhas

- **Objeto abaixo do chão aparece no reflexo:** falta cortar a segunda câmera no plano da água. O `Reflector` já corta. Nele, a causa é um `clipBias` alto: com 0,5, uma bola 30 cm abaixo do chão da demo apareceu refletida; com 0, o padrão, não.
- **Dois `Reflector` de frente um para o outro** desenham a cena em cadeia.
- **Reflexo com brilho diferente do resto da cena:** faltam os chunks `tonemapping_fragment` e `colorspace_fragment` no fim do shader. Sem o segundo, o reflexo da demo cai para metade do brilho. Com composer, pode deixá-los: dentro de um render target eles não fazem nada, e a curva entra uma vez só, no `OutputPass`.
- **Terreno com relevo:** o planar supõe um plano. Em estrada inclinada, use SSR.

## Skills vizinhas

`roughness-maps` gera a máscara, lida pelo canal verde. `emissive-bloom` cria os letreiros que ficam bonitos refletidos. `frustum-culling` e `level-of-detail` barateiam a segunda passada.
