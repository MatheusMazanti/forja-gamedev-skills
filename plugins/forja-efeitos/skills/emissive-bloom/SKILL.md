---
name: emissive-bloom
description: Faz letreiros, faróis, chamas, lava e magia brilharem de verdade, com emissivo acima de 1,0 e bloom só no que passa do limite. Use quando o neon parece adesivo, a chama parece plástico, o brilho borra a tela toda, ou quando pedirem "bloom", "glow", "neon", "emissive" ou "brilho".
metadata:
  forja-origem: reel
  forja-fontes: turbo, hover
  forja-verificacao: demo, godot
---

# Emissive bloom

Uma tela não emite mais que branco. O bloom simula o excesso espalhando luz em volta do que é forte demais. Só funciona se a engine souber o que é forte demais, e por isso são duas metades: emissivo com valor acima de 1,0 e um limite (threshold) perto de 1,0. Sem a primeira metade, o bloom borra a parede branca junto com o neon.

## Quando usar

- Fonte de luz visível parece pintada: letreiro, lanterna, propulsor, portal, brasa.
- O bloom existe, mas deixa tudo leitoso.

**Não é esta skill:** o facho no ar (`volumetric-light`); o letreiro precisa iluminar a calçada (é preciso uma luz de verdade ou `light-baking`); o céu está branco chapado (`tone-mapping`).

## Peça assim

> Dê brilho aos **[letreiros]** de **[cena]**: emissivo na cor do letreiro com intensidade **[4]**, e bloom com threshold **[1,0]**, força **[0,35]** e raio **[0,15]**. Renderize em HDR (half float), com o tone mapping depois do bloom. Paredes, chão e HUD não podem ganhar halo. Crie uma opção para reduzir o brilho.

## Como fazer

1. **Renderize em HDR.** Em buffer de 8 bits todo valor é cortado em 1,0, e nada passa do limite.
2. **Suba a intensidade só do que emite**, entre 2 e 10. Deixe a cor saturada; o brilho forte já empurra o centro para o branco.
3. **Threshold em 1,0.** Assim o material comum, por mais claro que seja, fica de fora.
4. **Comece com pouca força e raio curto.** Raio alto soma as versões mais borradas e cobre a tela com névoa colorida.
5. **Respeite a ordem:** cena HDR, bloom, tone mapping, conversão para sRGB, LUT. Bloom depois do tone mapping perde o que era mais forte.
6. **Dê contexto.** Um letreiro convence mais quando pinta a parede ao lado. Uma luz pontual fraca ou uma mancha assada resolve.

## Código

### Three.js 0.188 (testado na demo)

```js
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

letreiro.material.emissive.set(0x18e0ff);
letreiro.material.emissiveIntensity = 4;

renderer.toneMapping = THREE.AgXToneMapping;   // o OutputPass aplica
const composer = new EffectComposer(renderer); // alvos internos já são half float
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.15, 1.0)); // força, raio, threshold
composer.addPass(new OutputPass());            // tone mapping e sRGB, por último
// no laço: composer.render(dt), no lugar de renderer.render(...)
// ao redimensionar: composer.setSize(w, h)
```

No `WebGPURenderer`, use `bloom()` de `three/addons/tsl/display/BloomNode.js`.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
material.emission_enabled = true
material.emission = Color(0.1, 0.88, 1.0)
material.emission_energy_multiplier = 4.0
env.glow_enabled = true
env.glow_hdr_threshold = 1.0
env.glow_intensity = 0.4
env.glow_bloom = 0.0   # acima de 0, a tela inteira brilha, não só o que passou do limite
```

Em jogo 2D, ative *Project Settings → Rendering → Viewport → HDR 2D* e use `modulate` acima de 1.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** HDR ligado no *URP Asset*, *Post Processing* ligado na câmera, *Bloom* no *Volume* com *Threshold* 1. A cor de emissão precisa ser do tipo HDR.
- **Unreal:** multiplique a cor em *Emissive Color* por 5 a 20. O bloom padrão tem *Threshold* −1, que inclui tudo; suba para 1 se quiser controle por emissivo.

## Verifique

- Ponha uma parede branca bem iluminada ao lado do letreiro. Ela não pode ter halo.
- Meça o chão longe dos letreiros. Na demo ele ganhou 0,024 de luz, contra 0,25 na faixa dos letreiros.
- Desligue o bloom. O letreiro ainda deve parecer aceso. Se morrer, falta emissivo.

Demo: `node bancada/visual.mjs emissive-bloom`.

## Armadilhas

- **Tela inteira esverdeada ou amarelada:** raio alto com um letreiro grande perto da câmera. Foi o que reprovou a primeira versão desta demo, com raio 0,6.
- **Pixels piscando:** ponto especular minúsculo passa do limite em um quadro e não no outro. Suba a roughness mínima ou limite o valor máximo.
- **Flash forte repetido** é gatilho de epilepsia fotossensível. Veja `accessibility`.

## Skills vizinhas

`tone-mapping` vem logo depois na cadeia. `planar-reflections` duplica o efeito no chão molhado. `particles` usa o mesmo princípio em faíscas.
