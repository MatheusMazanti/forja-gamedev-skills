---
name: emissive-bloom
description: Faz letreiros, faróis, chamas, lava e magia brilharem de verdade, com emissivo acima de 1,0 e bloom só no que passa do limite. Use quando o neon parece adesivo, a chama parece plástico, o brilho borra a tela toda, ou quando pedirem "bloom", "glow", "neon", "emissive" ou "brilho".
metadata:
  forja-origem: reel
  forja-fontes: turbo, hover
  forja-verificacao: demo, godot
---

# Emissive bloom

Uma tela não emite mais que branco. O bloom simula o excesso espalhando luz em volta do que é forte demais. São duas metades: um emissivo bem mais forte que qualquer superfície iluminada, e um limite (threshold) entre os dois. O limite não é um número fixo: uma parede branca sob sol forte passa de 1,0 e ganha halo junto com o neon.

## Quando usar

- Fonte de luz visível parece pintada: letreiro, lanterna, propulsor, portal, brasa.
- O bloom existe, mas deixa tudo leitoso.

**Não é esta skill:** o facho no ar (`volumetric-light`); o letreiro precisa iluminar a calçada (é preciso uma luz de verdade ou `light-baking`); o céu está branco chapado (`tone-mapping`).

## Peça assim

> Dê brilho aos **[letreiros]** de **[cena]**: meça a luminância de um branco fosco no ponto mais iluminado da cena e ponha o threshold do bloom **[20%]** acima dela, nunca abaixo de 1,0. O emissivo de cada letreiro deve ter **[1,2 vez]** a luminância do threshold, e cor quase pura, como azul ou vermelho, ganha um pouco de branco antes. Bloom com força **[0,35]** e raio **[0,15]**. Renderize em HDR (half float), com o tone mapping depois do bloom. Paredes, chão e HUD não podem ganhar halo. Crie uma opção para reduzir o brilho.

## Como fazer

1. **Renderize em HDR.** Em buffer de 8 bits todo valor é cortado em 1,0, e nada passa do limite.
2. **Meça o branco mais iluminado antes de escolher o threshold.** Renderize a cena inteira pintada de branco fosco e leia a maior luminância. O threshold fica uns 20% acima dela, e nunca abaixo de 1,0. Na demo, o sol leva o branco a 1,89, e o threshold fica em 2,27. Com 1,0, a parede branca ganharia um halo de até 230 níveis de 255. Não meça com os materiais originais: o reflexo do sol em uma esfera de metal polido levaria o threshold a 41, e o brilho dos letreiros cobriria a rua de névoa branca. Meça de novo quando a força do sol mudar.
3. **Suba só o que emite, contando a cor.** O three.js compara luminância, e azul, roxo e vermelho puros têm pouca. Com a mesma intensidade 4 para todos, o letreiro roxo da demo fica em 0,89 e nunca brilha. Divida pela luminância da cor e fique perto de 1,2 vez o threshold: força a mais não acende melhor, só engorda o halo.
4. **Clareie a cor quase pura antes de subir.** Azul puro pediria intensidade 38 na demo, e o halo leva a cor toda, não só a luminância: a rua inteira fica azul. Misture branco até a luminância da cor chegar a 0,35. São 30% de branco no azul puro e 17% no vermelho, e a intensidade cai para 7,8. O halo continua colorido.
5. **Limite o valor máximo de cada material, antes de gravar no buffer.** O sol baixo refletido em verniz, metal ou água molhada passa de 10 mil, e o bloom de um ponto desses vira uma mancha branca: na demo, clareia 62% da tela, e 16% com o teto. Ponha o teto em 4 vezes o threshold. Fica acima de qualquer letreiro do passo 3, e o reflexo continua brilhando.
6. **Comece com pouca força e raio curto.** Raio alto soma as versões mais borradas e cobre a tela com névoa colorida.
7. **Respeite a ordem:** cena HDR, bloom, tone mapping, conversão para sRGB, LUT. Bloom depois do tone mapping perde o que era mais forte.
8. **Dê contexto.** Um letreiro convence mais quando pinta a parede ao lado. Uma luz pontual fraca ou uma mancha assada resolve.

## Código

### Three.js 0.188 (testado na demo)

`EffectComposer`, `RenderPass`, `UnrealBloomPass` e `OutputPass` vêm de `three/addons/postprocessing/`. Primeiro, a medida e a força de cada letreiro:

```js demo/demo.js#medida
const luminancia = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Luminância de um branco fosco no ponto mais iluminado que a câmera vê. É acima dela que o threshold do bloom precisa ficar. */
export function brancoMaisClaro({ THREE, renderer, scene, camera }) {
  const w = 160, h = 90, alvo = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4);
  const fundo = scene.background, pintados = [];
  scene.background = null; // sobra só o que o sol e o céu iluminam
  scene.traverse((o) => { // tudo branco, fosco e apagado: letreiro e reflexo do sol em metal não entram na conta, luz assada entra
    if (!o.material) return;
    const { lightMap = null, lightMapIntensity = 1, emissive, emissiveMap } = [o.material].flat()[0];
    pintados.push([o, o.material]); o.material = new THREE.MeshStandardMaterial({ roughness: 1, lightMap, lightMapIntensity });
    if (!emissiveMap && Math.max(0, ...(emissive ?? [])) > 0.5) o.material = new THREE.MeshBasicMaterial({ color: 0 }); // o letreiro fica preto: a lâmpada que pinta a parede está colada nele, e ele contaria como o ponto mais claro
    o.material.fog = false; // a névoa tem a cor do céu, que também não conta
    o.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(outgoingLight, 1.);'); }; // mede sem o teto de limitarBrilho
  });
  renderer.setRenderTarget(alvo); renderer.render(scene, camera); renderer.setRenderTarget(null);
  renderer.readRenderTargetPixels(alvo, 0, 0, w, h, px); alvo.dispose();
  scene.background = fundo; for (const [o, material] of pintados) { o.material.dispose(); o.material = material; }
  let max = 0;
  for (let i = 0; i < px.length; i += 4) { const l = luminancia(px[i], px[i + 1], px[i + 2]); if (l > max) max = l; } // ponto e linha não têm normal e dão NaN, que não passa no if
  return max;
}

/** Threshold do bloom: 20% acima da parede branca ao sol, e nunca abaixo de 1, nem de noite. */
export const limiteDoBloom = (ctx) => Math.max(1, 1.2 * brancoMaisClaro(ctx));

/** Acende um letreiro 20% acima do threshold. Cor quase pura ganha branco antes: azul puro pediria tanta força que o halo pintaria a rua. */
export function acender(m, limite) {
  const l = luminancia(m.emissive.r, m.emissive.g, m.emissive.b), minimo = 0.35;
  if (l < minimo) m.emissive.lerp({ r: 1, g: 1, b: 1 }, (minimo - l) / (1 - l)); // só o branco que falta para chegar ao mínimo
  m.emissiveIntensity = 1.2 * limite / Math.max(l, minimo);
}
```

`brancoMaisClaro` só vê o que a câmera vê: aponte-a para a superfície mais ensolarada. A função troca todos os materiais por branco fosco e os devolve no fim; deles, só a luz assada em `lightMap` entra na conta. O letreiro, que é o material com `emissive` acima de 0,5 e sem `emissiveMap`, fica preto: senão a lâmpada do passo 8, colada nele, multiplicaria o threshold. Como ela lê pixels da GPU e trava o quadro, chame ao carregar a fase e quando a luz mudar, nunca a cada quadro. Em `acender`, parta de uma cor com um canal em 255: quem dá a força é a intensidade, e cor escura receberia branco demais.

O teto do passo 5, que vale para todos os materiais do three.js de uma vez:

```js demo/demo.js#teto
/** Teto de brilho em todo material do three.js, 4 vezes o threshold: acima de qualquer letreiro de acender(), abaixo do sol refletido em verniz, metal ou água, que passa de 10 mil. */
export function limitarBrilho({ THREE, scene }, limite) {
  const { ShaderChunk } = THREE, linha = `gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(${(4 * limite).toFixed(2)}));`;
  ShaderChunk.opaque_fragment = `${ShaderChunk.opaque_fragment.split('// teto')[0]}// teto\n${linha}\n`; // entra antes de gravar no buffer; chamar de novo só troca o número
  scene.traverse((o) => { for (const m of [o.material].flat()) m?.dispose(); }); // quem já foi desenhado guarda o shader antigo: assim ele compila de novo
}
```

![O sol baixo refletido em um capô envernizado, sem e com o teto](demo/sol-no-verniz.jpg)

Um teto só no passe do bloom não basta: valor acima de 65.504 já entra no buffer half float como infinito e sai na tela como um furo preto no meio do reflexo. O `ShaderMaterial` seu não passa por aqui; ponha a mesma linha no fim dele.

Depois, o bloom, em que `letreiros` é a lista dos materiais emissivos:

```js demo/demo.js#uso
const limite = limiteDoBloom(ctx);
for (const m of letreiros) acender(m, limite);
limitarBrilho(ctx, limite); // depois de medir, e outra vez se a força do sol mudar

const composer = new EffectComposer(renderer); // alvos internos já são half float e guardam valores acima de 1
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.15, limite); // força, raio, threshold
composer.addPass(bloom);
composer.addPass(new OutputPass());            // tone mapping e sRGB, por último
ctx.render = (dt) => composer.render(dt);      // no lugar de renderer.render(...)
```

`ctx` reúne `THREE`, `renderer`, `scene` e `camera`. A curva escolhida em `renderer.toneMapping` é aplicada pelo `OutputPass`. Ao redimensionar, chame `composer.setSize(w, h)`.

No `WebGPURenderer`, use `bloom()` de `three/addons/tsl/display/BloomNode.js`.

### Godot 4 (testado em `demo/teste_render.gd`, nos três renderizadores)

```gdscript demo/teste_render.gd#brilho
# O branco de frente para o sol brilha tanto quanto a energia dele, mais o ambiente. O limite fica 20% acima disso.
var limite := 1.2 * (sol.light_energy + env.ambient_light_energy)
material.emission_enabled = true
material.emission = Color(0.1, 0.88, 1.0)
material.emission_energy_multiplier = 2.5 * limite
env.glow_enabled = true
env.glow_hdr_threshold = limite
env.glow_intensity = 0.4
```

`sol` é a `DirectionalLight3D` principal, `env` é o `Environment` da cena e `material` é o `StandardMaterial3D` do letreiro.

- **O limite importa.** No teste, com sol de energia 2, o limite de 1,0 somou 0,53 de brilho em volta da parede branca. Com o cálculo acima, somou zero.
- **Deixe `glow_bloom` em 0**, o padrão. Ele faz a tela inteira brilhar, e não só o que passou do limite: em 0,2, a parede ganhou 0,35.
- **Azul puro não precisa de compensação.** O Godot compara o canal mais forte, e não a luminância. O glow cresce aos poucos, do limite até limite + `glow_hdr_scale` (2,0).
- **O teto já vem ligado:** `glow_hdr_luminance_cap`, em 12. No teste, sem ele o sol refletido em um capô envernizado clareia 3,0% da tela no Forward+ e 2,4% no Mobile; com ele, 0,0% e 0,4%. Não o suba.
- **No Mobile, ligue o HDR 2D** (`rendering/viewport/hdr_2d`). Sem ele, a imagem 3D é cortada em 2,0: o limite de 2,64 do teste fica fora de alcance, e nada brilha.

Em jogo 2D, as quatro linhas são necessárias. Faltando uma, não há brilho nenhum, e nada avisa:

```gdscript demo/teste_render.gd#brilho-2d
viewport.use_hdr_2d = true                  # em um nó, viewport é get_viewport(); o ajuste de projeto é rendering/viewport/hdr_2d
env.background_mode = Environment.BG_CANVAS # sem isto, o glow ignora o que é 2D
env.glow_enabled = true
letreiro.modulate = Color(4, 4, 4)          # só o que passa de 1 brilha
```

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** HDR ligado no *URP Asset*, *Post Processing* ligado na câmera, *Bloom* no *Volume* com *Threshold* acima do branco mais iluminado. A cor de emissão precisa ser do tipo HDR. O teto é o campo *Clamp* do próprio *Bloom*.
- **Unreal:** multiplique a cor em *Emissive Color* por 5 a 20. O bloom padrão tem *Threshold* −1, que inclui tudo. Para brilhar só o emissivo, suba até passar do branco mais iluminado.

## Verifique

- Ponha uma parede branca sob o sol mais forte do jogo e apague os letreiros. Ligar e desligar o bloom não pode mudar nenhum pixel. A demo confere isso. Metal polido e verniz são a exceção: o reflexo do sol neles passa do limite e brilha, como deve, mas só até o teto do passo 5.
- Ponha o carro ou a peça mais lustrosa contra o sol baixo e olhe o reflexo. Ele é um ponto claro com halo, e não uma mancha que esconde a peça.
- Meça o chão longe dos letreiros. Na demo ele ganhou 0,02 de luz, contra 0,20 na faixa dos letreiros.
- Repita com todos os letreiros em azul puro e olhe canal por canal: o azul pesa só 7% na luminância, e a média esconde a névoa. Na demo, o azul do alto da imagem sobe 39 de 255; sem o passo 4, subiria 98.
- Desligue o bloom. O letreiro ainda deve parecer aceso. Se morrer, falta emissivo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs emissive-bloom`.

## Armadilhas

- **Parede, neve ou camisa branca com halo de dia:** o threshold ficou abaixo do branco iluminado. Volte ao passo 2. Baixar a força só esconde.
- **Letreiros viram manchas brancas quando entra uma peça de metal:** o threshold foi medido com o reflexo do sol nela. Volte ao passo 2 e meça com tudo em branco fosco.
- **Tela inteira esverdeada ou amarelada:** raio alto com um letreiro grande perto da câmera. Foi o que reprovou a primeira versão desta demo, com raio 0,6.
- **Mancha branca no carro, no metal ou na poça com sol baixo:** faltou o teto do passo 5.
- **Pixels piscando:** ponto especular minúsculo passa do limite em um quadro e não no outro. O teto do passo 5 tira a força do ponto; se ainda piscar, suba a roughness mínima.
- **Flash forte repetido** é gatilho de epilepsia fotossensível. Veja `accessibility`.

## Skills vizinhas

`tone-mapping` vem logo depois na cadeia. `clear-coat` é quem mais precisa do teto. `planar-reflections` duplica o efeito no chão molhado. `particles` usa o mesmo princípio em faíscas.
