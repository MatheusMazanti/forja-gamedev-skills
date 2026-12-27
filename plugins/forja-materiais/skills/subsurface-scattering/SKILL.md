---
name: subsurface-scattering
description: Faz a luz parecer entrar no material e sair em outro ponto, dando vida a neve, pele, cera, folha, mármore e gelatina. Use quando a neve parece gesso, a pele parece borracha, a folha contra o sol fica preta, ou quando pedirem "SSS", "subsurface", "translúcido" ou "luz atravessando".
metadata:
  forja-origem: reel
  forja-fontes: rally
  forja-verificacao: demo, godot
---

# Subsurface scattering

Em neve, pele e cera, parte da luz entra, espalha e sai ao lado, tingida pelo material. O efeito aparece em dois lugares: a passagem de luz para sombra fica macia e colorida, e as partes finas acendem na contraluz. Em jogo quase sempre se usa uma aproximação, e as duas daqui custam poucas instruções.

## Quando usar

- O material é orgânico, gelado ou ceroso e aparece grande na tela.
- Há contraluz ou sol baixo. Sem isso, o efeito quase não se vê.

**Não é esta skill:** o objeto é vidro ou água, onde se enxerga através (`custom-shaders`); a neve está sem variação (`procedural-noise`); a sombra inteira está preta (`hdri-sky` ou `ambient-occlusion`).

## Peça assim

> Adicione dispersão subsuperficial ao material **[neve]** em **[arquivo]**. Suavize a transição para a sombra (wrap de **[0,5]**) e acenda as bordas finas contra o sol, com tom **[azul claro: 0,32 0,62 1,0]** e força **[0,7]**. Use a direção real da luz do sol. A fração de pixels estourados não pode passar de 1%. Mostre antes e depois na contraluz.

## Como fazer

1. **Coloque o sol atrás do objeto** para calibrar. É a condição em que o erro aparece.
2. **Escolha a cor pelo que sobra da luz.** Gelo e neve absorvem vermelho e devolvem azul. Pele e folha devolvem, em ordem, vermelho-alaranjado e verde-amarelo.
3. **Suavize o terminador (wrap).** Some só a parte que passou do limite normal, para não clarear o lado que já estava iluminado.
4. **Some a transmissão** onde a câmera olha contra a luz e a espessura é pequena. Espessura vem de um mapa assado ou, de graça, do ângulo com a câmera.
5. **Meça o estouro.** Esta técnica soma luz. Se o branco satura, reduza a força, não a exposição da cena.

## Código

### Three.js (testado na demo)

O three.js não traz SSS no material padrão, e o antigo `SubsurfaceScatteringShader` dos addons não existe mais na 0.188. `MeshPhysicalMaterial.transmission` simula vidro, não neve. A aproximação:

```js
function dispersao(material, { cor, forca = 0.9, wrap = 0.5, nitidez = 3 }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { sssCor: { value: cor }, sssForca: { value: forca }, sssWrap: { value: wrap }, sssNitidez: { value: nitidez } });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sssCor; uniform float sssForca, sssWrap, sssNitidez;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color;
        float ndl = dot(normal, L);
        float envolto = max(0., (ndl + sssWrap) / (1. + sssWrap)) - max(0., ndl);
        float contra = pow(clamp(dot(geometryViewDir, -normalize(L + normal * .35)), 0., 1.), sssNitidez);
        float fino = pow(1. - clamp(dot(normal, geometryViewDir), 0., 1.), 1.5);
        reflectedLight.directDiffuse += Lc * sssCor * sssForca * (envolto * .35 + contra * fino) * RECIPROCAL_PI * 3.;
      }
      #endif`);
  };
  material.customProgramCacheKey = () => 'sss';
  material.needsUpdate = true;
}
dispersao(neve, { cor: new THREE.Color(0.32, 0.62, 1), forca: 0.7, wrap: 0.5, nitidez: 3 });
```

O trecho ignora sombra projetada: uma área na sombra de outro objeto também acende. Para corrigir, multiplique pelo valor da sombra da luz.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
material.subsurf_scatter_enabled = true
material.subsurf_scatter_strength = 0.4
material.subsurf_scatter_transmittance_enabled = true          # contraluz
material.subsurf_scatter_transmittance_color = Color(0.32, 0.62, 1.0)
material.subsurf_scatter_transmittance_depth = 0.3
# Folha e tecido finos: mais barato e funciona em qualquer renderizador
folha.backlight_enabled = true
folha.backlight = Color(0.35, 0.5, 0.1)
```

O `subsurf_scatter` do Godot é um efeito de tela e só existe no renderizador Forward+.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unreal:** *Shading Model* **Subsurface** (cera, neve), **Subsurface Profile** (pele) ou **Two Sided Foliage** (folha).
- **Unity:** o HDRP tem *Subsurface Scattering* com *Diffusion Profile*. O URP não traz SSS no *Lit*; use a aproximação acima no Shader Graph.

## Valores de partida

| Material | Cor da dispersão | Força | Wrap |
|---|---|---|---|
| Neve, gelo | 0,32 0,62 1,0 | 0,5 a 0,8 | 0,5 |
| Pele | 1,0 0,35 0,2 | 0,3 a 0,5 | 0,3 |
| Folha | 0,5 0,8 0,15 | 0,8 a 1,2 | 0,4 |
| Cera, mármore | 1,0 0,8 0,6 | 0,4 a 0,7 | 0,5 |

## Verifique

- Na contraluz, a borda fina fica mais clara e mais colorida que o centro.
- Com o sol atrás da câmera, a imagem quase não muda. Se mudou muito, o wrap está somando no lado iluminado.
- A fração de pixels estourados continua abaixo de 1%.

Demo: `node bancada/visual.mjs subsurface-scattering`.

## Armadilhas

- **Tudo leitoso:** força alta em objeto grosso. Rocha coberta de neve não acende no miolo.
- **Cor da dispersão igual à cor base:** o material parece emissivo. A dispersão é mais saturada que a cor base.
- **Aplicar em muitos materiais:** guarde para neve, personagem e folhagem de perto.

## Skills vizinhas

`soft-shadows` fornece a sombra que limita o efeito. `volumetric-light` cuida da luz no ar, não no material. `tone-mapping` absorve o excesso de brilho.
