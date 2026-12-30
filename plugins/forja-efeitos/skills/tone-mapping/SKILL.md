---
name: tone-mapping
description: Comprime a luz HDR para caber na tela sem estourar céu, sol e fogo, escolhendo entre ACES, AgX e Neutral e acertando a exposição. Use quando o céu fica branco chapado, as cores estouram, a imagem está lavada ou escura demais, ou quando pedirem "tone mapping", "ACES", "exposição", "HDR" ou "visual de filme".
metadata:
  forja-origem: reel
  forja-fontes: turbo
  forja-verificacao: demo, godot
---

# Tone mapping

A cena calculada vai de 0,01 na sombra a 300 no sol; a tela vai de 0 a 1. Sem uma curva, tudo que passa de 1 vira branco ou uma cor primária chapada. O tone mapping decide como esse excesso se dobra para dentro. Ele equilibra bloom, sol e emissivo, e por isso vem no fim da lista dos vídeos.

## Quando usar

- Há áreas brancas ou amarelas sem detalhe.
- Você acabou de ligar céu HDR, emissivo forte ou bloom.

**Não é esta skill:** quer mudar o clima da cor (`color-grading`, depois desta); a cena está escura porque faltam luzes (`hdri-sky`).

## Peça assim

> Configure o tone mapping de **[projeto]** com **[AgX]** e exposição calibrada para que um cinza de 18% iluminado pelo sol apareça perto de **[46%]** na tela. Aplique uma única vez, depois do bloom e antes do sRGB. HUD fora do tone mapping. Mostre a mesma cena com ACES, AgX e Neutral e a porcentagem de pixels com algum canal no máximo.

## Como fazer

1. **Confirme que o render é HDR** até este ponto. A curva não recupera o que o buffer de 8 bits já cortou.
2. **Escolha a curva pelo jogo**, não pela moda:

| Curva | Comportamento | Boa para | Exposição calibrada na demo | Canal no máximo / saturação |
|---|---|---|---|---|
| Sem curva | corta em 1,0 | pixel art, UI | 0,49 | 27% / 0,322 |
| ACES | contraste alto; luz forte muda de matiz | ação, cinema | 0,43 | 1,4% / 0,331 |
| AgX | suave, cor forte vai para o branco sem virar neon | luz natural, realismo | 0,40 | 1,1% / 0,285 |
| Neutral | preserva a cor base | estilizado, produto, marca | 0,60 | 3,0% / 0,448 |

Cada linha foi medida com a exposição em que o cinza de 18% ao sol aparece com 46%. A exposição depende da sua luz: calibre de novo, não copie o número. A linha sem curva usa `LinearToneMapping`; com `NoToneMapping`, o three.js ignora a exposição, então não há o que calibrar.

3. **Calibre a exposição** com um cartão ou esfera cinza de 18% na luz principal. Trocar de curva pede nova exposição: comparar com o mesmo número é injusto.
4. **Aplique uma vez só.** No three.js, deixe a curva em `renderer.toneMapping`, com ou sem composer. O renderer só a aplica ao desenhar direto na tela; com `EffectComposer`, quem a aplica é o `OutputPass`, que lê esse mesmo campo. Desligá-la no renderer deixa a imagem sem curva nenhuma.
5. **Deixe a interface de fora.** Texto branco com tone mapping vira cinza.

Os vídeos recomendam ACES. É uma escolha válida para corrida ao pôr do sol, mas não um padrão universal: azul puxa para o roxo e laranja forte para o amarelo. Para cor de marca ou visual estilizado, comece por Neutral ou AgX.

## Código

### Three.js (testado na demo)

```js
/** Exposição que faz um cartão cinza de 18%, virado para o sol, aparecer com 46% na tela. */
export function calibrarExposicao({ THREE, renderer, scene }, sol, curva) {
  const cartao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.18, 0.18, 0.18), roughness: 1 }));
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 5), frente = sol.position.clone().sub(sol.target.position).normalize();
  cartao.position.set(0, 500, 0); cam.position.copy(cartao.position).add(frente); // longe da cena, com a mesma luz
  cartao.lookAt(cam.position); cam.lookAt(cartao.position); scene.add(cartao);
  const gl = renderer.getContext(), px = new Uint8Array(4), tela = renderer.getDrawingBufferSize(new THREE.Vector2());
  renderer.toneMapping = curva;
  let min = 0.01, max = 100;
  for (let i = 0; i < 16; i++) { // busca binária: 16 fotos do cartão, uma vez por fase
    renderer.toneMappingExposure = Math.sqrt(min * max); renderer.render(scene, cam);
    gl.readPixels(tela.x >> 1, tela.y >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const claro = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2] > 0.46 * 255;
    if (claro) max = renderer.toneMappingExposure; else min = renderer.toneMappingExposure;
  }
  scene.remove(cartao);
  return renderer.toneMappingExposure;
}
```

```js
renderer.toneMapping = THREE.ACESFilmicToneMapping; // ou AgXToneMapping, NeutralToneMapping
renderer.toneMappingExposure = calibrarExposicao(ctx, sol, renderer.toneMapping);
```

Com `EffectComposer`, a curva só entra no `OutputPass`; sem ele, a imagem sai escura e crua:

```js
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass()); // aplica renderer.toneMapping e converte para sRGB
```

Para excluir um material, use `material.toneMapped = false`. Isso só vale ao desenhar direto na tela: o `OutputPass` age na imagem inteira.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
env.tonemap_mode = Environment.TONE_MAPPER_AGX
env.tonemap_exposure = 1.0
env.tonemap_agx_white = 16.29   # brilho que vira branco
env.tonemap_agx_contrast = 1.25
```

O Godot não tem a curva Neutral. A interface em `CanvasLayer` já fica fora do tone mapping do 3D.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** *Tonemapping* no *Volume*, com *Neutral* ou *ACES*; exige HDR no *URP Asset*.
- **Unreal:** a curva filmic já vem ligada. Ajuste a exposição em *Post Process Volume → Exposure*; em jogo, limite o alcance da exposição automática.

## Verifique

- Conte os pixels com algum canal em 254 ou mais. Acima de 5% fora do disco do sol, há perda de detalhe.
- Olhe as chamas: o miolo é claro, mas a borda ainda tem cor.
- Fotografe o cartão cinza de 18%. Ele deve aparecer com 46%, ou 118 de 255.
- Com composer, compare com o render direto na mesma câmera. Na demo, só 1,4% dos pixels diferem, nas bordas serrilhadas. Isso vale com céu HDR. Fundo de cor única ou de imagem sRGB não passa pela curva no render direto, mas passa no `OutputPass`: o céu muda de cor, sem que a curva tenha entrado duas vezes. Nesse caso, compare só os objetos e escolha de novo a cor do fundo com o composer ligado.

Demo: `node bancada/visual.mjs tone-mapping` imprime a tabela acima.

## Armadilhas

- **Imagem lavada:** curva ou sRGB aplicados duas vezes. Acontece com dois `OutputPass`, ou com um passe seu depois dele que inclui `tonemapping_fragment`. Na demo, o segundo `OutputPass` mudou 99% dos pixels.
- **Preto acinzentado no AgX:** é o normal da curva. Devolva contraste no `color-grading`.
- **Céu em imagem comum (LDR) muda de cor** ao passar pela curva: em uma esfera de céu, sempre; em `scene.background`, só com composer. Use céu HDR. Sem composer, `toneMapped = false` no material da esfera também resolve.

## Skills vizinhas

`emissive-bloom` vem antes na cadeia. `color-grading` vem depois. `hdri-sky` é o que torna esta skill obrigatória.
