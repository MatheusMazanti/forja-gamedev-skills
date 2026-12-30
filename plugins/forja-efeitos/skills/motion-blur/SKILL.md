---
name: motion-blur
description: Passa sensação de velocidade borrando o cenário na direção do movimento, com o veículo ou personagem nítido. Use quando 200 km/h parece 40, a corrida está sem emoção, o borrão atinge o carro junto, ou quando pedirem "motion blur", "sensação de velocidade" ou "borrão de movimento".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo
---

# Motion blur

Em uma foto de carro em alta velocidade, o fundo corre e o carro está nítido. O motion blur reproduz isso calculando, para cada pixel, onde aquele ponto estava no quadro anterior e borrando nesse caminho. É um tempero de velocidade: pouco funciona, muito cansa, e parte dos jogadores vai desligar.

## Quando usar

- Corrida, queda, dash, trem, voo: movimento rápido e contínuo da câmera.
- O número no velocímetro é alto, mas a imagem não acompanha.

**Não é esta skill:** o controle parece lento ou sem resposta (`game-feel`, `vehicle-handling`); o jogo está com FPS baixo (`performance-triage`: borrão não esconde travamento).

## Peça assim

> Adicione motion blur por reprojeção de câmera em **[corrida]**. O **[carro do jogador]** fica nítido por máscara. Limite de **[6%]** da largura da tela, 12 amostras, intensidade proporcional à velocidade a partir de **[80 km/h]**. Desligado em corte de câmera e no menu. Inclua uma opção de 0 a 100% nas configurações.

## Como fazer

1. **Esgote antes o que é barato.** Câmera mais baixa e próxima, FOV abrindo de 60 para 75 graus com a velocidade, objetos passando perto da lateral e linhas no chão dão mais sensação de velocidade que o borrão.
2. **Calcule a velocidade por pixel:** profundidade vira posição no mundo, que é projetada com a matriz do quadro anterior.
3. **Proteja quem anda com a câmera.** A reprojeção supõe que o mundo está parado. O carro do jogador se move junto e não deveria borrar, então entra em uma máscara.
4. **Impeça o vazamento.** Ao borrar o asfalto, ignore amostras que caem sobre o carro, senão aparece um fantasma azul no chão.
5. **Limite o comprimento** a uns 6% da tela.
6. **Zere nos cortes.** Em teleporte ou troca de câmera, copie a matriz atual para a anterior. No código abaixo, é `desenhar.corte()`.
7. **Normalize pelo tempo.** A 30 FPS o deslocamento entre quadros é o dobro do de 60. Multiplique por `exposição / dt`, com exposição fixa de 1/60 s, para o borrão não variar com o FPS.

## Código

### Three.js (testado na demo)

Os addons da 0.188 trazem `tsl/display/MotionBlur.js` para o `WebGPURenderer`. Para o `WebGLRenderer`, o passe é este shader e a função que o alimenta:

```js demo/demo.js#shader
const EXPOSICAO = 1 / 60; // tempo de obturador aberto, em segundos: é ele que define o tamanho do borrão, e não o FPS

export const BLUR = /* glsl */`
varying vec2 vUv; uniform sampler2D cor, prof, mascara; uniform mat4 invVP, vpAnterior; uniform float obturador;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  float fixo = texture2D(mascara, vUv).r, peso = 0., j = ign(gl_FragCoord.xy) - .5; vec3 soma = vec3(0.);
  vec4 mundo = invVP * vec4(vec3(vUv, texture2D(prof, vUv).r) * 2. - 1., 1.); mundo /= mundo.w;
  vec4 ant = vpAnterior * mundo;                                   // onde este ponto estava no quadro anterior
  vec2 vel = (vUv - (ant.xy / ant.w * .5 + .5)) * obturador;       // obturador = exposição / dt
  vel *= min(1., .06 / max(1e-5, length(vel)));                    // teto de 6% da tela
  for (int i = 0; i < 12; i++) {
    vec2 uv = vUv + vel * ((float(i) + .5 + j) / 12. - .5);
    float w = 1. - texture2D(mascara, uv).r;                       // o carro não vaza para o asfalto
    soma += texture2D(cor, uv).rgb * w; peso += w;
  }
  vec3 nitido = texture2D(cor, vUv).rgb;
  gl_FragColor = vec4(mix(peso > 0. ? soma / peso : nitido, nitido, fixo), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
```

```js demo/demo.js#passe
/** Devolve desenhar(dt), para usar no lugar de renderer.render. fixo: o objeto que anda junto com a câmera e fica nítido; pode ser filho de qualquer nó. */
export function criarMotionBlur({ THREE, renderer, scene, camera }, fixo, w, h) {
  const alvo = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
  const cena = alvo(), mascara = alvo(), vp = new THREE.Matrix4(), so = new THREE.Scene();
  cena.depthTexture = new THREE.DepthTexture(w, h);
  const material = new THREE.ShaderMaterial({ fragmentShader: BLUR, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    uniforms: { cor: { value: cena.texture }, prof: { value: cena.depthTexture }, mascara: { value: mascara.texture }, invVP: { value: new THREE.Matrix4() }, vpAnterior: { value: new THREE.Matrix4() }, obturador: { value: 0 } } });
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), u = material.uniforms;
  tela.frustumCulled = false;
  so.background = new THREE.Color(0x000000); so.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }); // máscara: só o objeto fixo, em branco
  so.children.push(fixo); // e não so.add(fixo), que tiraria o objeto do pai dele e da posição certa
  let cortou = true;
  const desenhar = (dt) => {
    u.obturador.value = dt > 0 ? EXPOSICAO / dt : 0; // sem isto, a 30 FPS o borrão dobra; jogo pausado tem dt 0
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (cortou) { u.vpAnterior.value.copy(vp); cortou = false; } // primeiro quadro: não há de onde vir
    u.invVP.value.copy(vp).invert();
    renderer.setRenderTarget(cena); renderer.render(scene, camera);
    renderer.setRenderTarget(mascara); renderer.render(so, camera);
    renderer.setRenderTarget(null); renderer.render(tela, camera);
    u.vpAnterior.value.copy(vp);
  };
  desenhar.corte = () => { cortou = true; }; // chame em teleporte e em troca de câmera
  return desenhar;
}
```

```js demo/demo.js#uso
const desenhar = criarMotionBlur(ctx, carro, w, h); // ctx reúne THREE, renderer, scene e camera
ctx.render = (dt) => desenhar(dt);                  // dt real do quadro, em segundos
```

`EXPOSICAO` é o tempo de obturador aberto, em segundos. A demo usa 1/60; o cinema, a 24 quadros com obturador de 180°, usa 1/48. A opção de intensidade do jogador multiplica esse valor. Se a cena já tem um composer, leve o shader para um passe antes do `OutputPass`: dentro de um alvo, os dois `#include` do fim não fazem nada, e a curva entra só no fim da cadeia.

### Godot, Unity e Unreal (não executado aqui; confirme na sua versão)

- **Godot 4.8** não tem motion blur nativo. Faça com um `CompositorEffect` ou com um shader de tela que leia a profundidade e receba a matriz anterior por uniform.
- **Unity URP:** *Motion Blur* no *Volume*. O modo *Camera and Objects* usa vetores de movimento e trata objetos que se mexem.
- **Unreal:** já vem ligado. Ajuste [*Amount*, *Max*, *Target FPS* e *Per Object Size*](https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine) no *Post Process Volume* (documentação da 5.9, aberta em 29/12/2026). O carro que a câmera segue fica nítido porque anda junto com ela: quase não se move na tela, e o mapa de velocidade registra isso. Por isso ele precisa **continuar** nesse mapa. Se sair, a engine o trata como cenário parado e o borra. *Per Object Size* tira do mapa os objetos com raio na tela menor que 4% da largura: baixe o valor se um carro distante borrar errado.

## Verifique

- Na demo, a nitidez do chão cai a um terço (de 10,2 para 3,3) e a do carro não cai. Meça assim no seu jogo também.
- Pare o carro. O borrão precisa ser zero.
- Troque de câmera e capture o primeiro quadro. Ele não pode sair borrado. Na demo, com `corte()`, o chão sai com nitidez 10,0; sem avisar, com 3,2.
- Compare 30, 60 e 120 FPS na mesma velocidade. O borrão deve ter o mesmo tamanho. Meça devagar: em alta velocidade tudo bate no teto de 6% e o erro se esconde. Na demo, a 40 km/h, a nitidez do chão dá 4,6 a 30 FPS e 4,5 a 60 e a 120. Sem o passo 7, dá 3,4, 4,5 e 6,0.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs motion-blur`.

## Armadilhas

- **Câmera de primeira pessoa girando com o mouse:** borrar a rotação causa enjoo e atrapalha a mira. Use só a translação, ou deixe desligado.
- **Carros rivais borrados errado:** a reprojeção não sabe que eles andam. Só vetores de movimento por objeto resolvem.
- **Céu:** a profundidade máxima vira posição muito distante. Com a câmera só avançando, ele quase não borra, o que está certo.

## Skills vizinhas

`camera-systems` cuida de FOV e distância. `vehicle-handling` dá a velocidade real. `accessibility` lista esta opção entre as obrigatórias.
