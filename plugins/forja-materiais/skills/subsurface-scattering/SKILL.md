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

> Adicione dispersão subsuperficial ao material **[neve]** em **[arquivo]**. Suavize a transição para a sombra (wrap de **[0,5]**) e acenda as bordas finas contra o sol, com tom **[azul claro: 0,32 0,62 1,0]** e força **[0,9]**. Use a direção real da luz do sol. A fração de pixels estourados não pode passar de 1%. Mostre antes e depois na contraluz.

## Como fazer

1. **Coloque o sol atrás do objeto** para calibrar. É a condição em que o erro aparece.
2. **Escolha a cor pelo que sobra da luz.** Gelo e neve absorvem vermelho e devolvem azul. Pele e folha devolvem, em ordem, vermelho-alaranjado e verde-amarelo.
3. **Suavize o terminador (wrap).** Some só a diferença para a luz normal, para clarear pouco o lado que já estava iluminado.
4. **Some a transmissão** onde a câmera olha contra a luz e a espessura é pequena. Espessura vem de um mapa assado ou, de graça, do ângulo com a câmera.
5. **Meça o estouro.** Esta técnica soma luz. Se o branco satura, reduza a força, não a exposição da cena.

## Código

### Three.js (testado na demo)

O three.js não traz SSS no material padrão, e o antigo `SubsurfaceScatteringShader` dos addons não existe mais na 0.188. `MeshPhysicalMaterial.transmission` simula vidro, não neve. A aproximação:

```js demo/demo.js#dispersao
// Aproximação barata: wrap lighting na sombra + transmissão contra a luz, limitada pela espessura.
export function dispersao(material, { cor, forca = 0.9, wrap = 0.5, nitidez = 3 }) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} sss`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    Object.assign(sh.uniforms, { sssCor: { value: cor }, sssForca: { value: forca }, sssWrap: { value: wrap }, sssNitidez: { value: nitidez } });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sssCor; uniform float sssForca, sssWrap, sssNitidez;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color;
        float ndl = dot(normal, L);
        float envolto = max(0., (ndl + sssWrap) / (1. + sssWrap)) - max(0., ndl); // luz que vaza para o lado escuro
        float contra = pow(clamp(dot(geometryViewDir, -normalize(L + normal * .35)), 0., 1.), sssNitidez); // o sol visto através
        float fino = pow(1. - clamp(dot(normal, geometryViewDir), 0., 1.), 1.5); // borda = espessura pequena
        // Multiplica pela cor do material (mapa, ruído): sem isso, as áreas escuras da textura também acendem.
        reflectedLight.directDiffuse += diffuseColor.rgb * Lc * sssCor * sssForca * (envolto * .35 + contra * fino) * RECIPROCAL_PI * 3.;
      }
      #endif`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, outro material com ruído diferente receberia este shader
  material.needsUpdate = true;
}
```

```js demo/demo.js#uso
dispersao(neve, { cor: new THREE.Color(0.32, 0.62, 1), forca: 0.9, wrap: 0.5, nitidez: 3 });
```

A função pode dividir o material com outra injeção, como a de `procedural-noise`, em qualquer ordem: cada uma chama o `onBeforeCompile` anterior e soma a própria chave. A demo confere as duas ordens. Chame uma vez por material.

O trecho ignora sombra projetada: uma área na sombra de outro objeto também acende. Para corrigir, multiplique pelo valor da sombra da luz.

### Godot 4 (testado em `demo/teste_render.gd`)

A luz que atravessa, na contraluz. Só existe no renderizador Forward+:

```gdscript demo/teste_render.gd#transmissao
# material: neve, cera ou pele. sol: a luz que fica atrás da peça.
func acender_na_contraluz(material: StandardMaterial3D, sol: DirectionalLight3D) -> void:
	if RenderingServer.get_current_rendering_method() != "forward_plus":
		return # só existe no Forward+; no Mobile da 4.8 o shader não compila e a peça perde a cor
	material.subsurf_scatter_enabled = true
	material.subsurf_scatter_strength = 1.0 # também multiplica a transmissão
	material.subsurf_scatter_transmittance_enabled = true
	material.subsurf_scatter_transmittance_color = Color(0.32, 0.62, 1.0)
	material.subsurf_scatter_transmittance_depth = 1.0 # a luz cai à metade a um décimo disso: 10 cm
	sol.shadow_enabled = true # a espessura sai do mapa de sombra: sem ele, nada atravessa
	sol.shadow_transmittance_bias = 0.0 # o padrão, 0,05, estraga a conta da espessura no sol
```

No teste, com o sol atrás, uma placa de neve de 2 cm ganha 0,85 de luz azul, uma de 10 cm ganha 0,42 e uma de 40 cm não ganha nada. As duas linhas do sol são obrigatórias. Sem sombra, nada atravessa. Com o `shadow_transmittance_bias` de fábrica, a espessura medida sai errada: nada acende, ou a placa grossa acende mais que a fina.

O borrão que amacia a linha da sombra é outro efeito, ligado pelo mesmo `subsurf_scatter_enabled`. O alcance dele vale para o projeto inteiro:

```gdscript demo/teste_render.gd#escala
# O padrão, 0,05, espalha a luz por milímetros e não aparece em um objeto de 1 m.
RenderingServer.sub_surface_scattering_set_scale(0.5, 0.01)
```

Em uma bola de 1 m com o sol de lado, a luz 2 cm depois da linha da sombra vai de 0,002 para 0,042. Dá para fixar isso em *Project Settings > Rendering > Environment > Subsurface Scattering*. Valor alto demais deixa faixas visíveis; suba a qualidade na mesma tela.

Folha e tecido finos pedem o `backlight`, que é mais barato e funciona nos três renderizadores:

```gdscript demo/teste_render.gd#folha
material.cull_mode = BaseMaterial3D.CULL_DISABLED # a folha é um plano: precisa dos dois lados
material.backlight_enabled = true
material.backlight = Color(0.35, 0.5, 0.1)
if RenderingServer.get_current_rendering_method() == "gl_compatibility":
	material.backlight = material.backlight.srgb_to_linear() # ele não converte esta cor, e a folha estoura
```

O `backlight` não mede espessura e respeita a sombra. Em corpo fechado com sombra ligada, o lado de trás está na sombra do próprio corpo, e o efeito some.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unreal:** *Shading Model* **Subsurface** (cera, neve), **Subsurface Profile** (pele) ou **Two Sided Foliage** (folha).
- **Unity:** o HDRP tem *Subsurface Scattering* com *Diffusion Profile*. O URP não traz SSS no *Lit*; use a aproximação acima no Shader Graph.

## Valores de partida

| Material | Cor da dispersão | Força | Wrap | Cor base típica (sRGB) |
|---|---|---|---|---|
| Neve, gelo | 0,32 0,62 1,0 | 0,6 a 1,0 | 0,5 | 223, 230, 240 |
| Pele | 1,0 0,35 0,2 | 0,5 a 0,9 | 0,3 | 224, 172, 150 |
| Folha | 0,5 0,8 0,15 | 4 a 6 | 0,4 | 90, 130, 50 |
| Cera, mármore | 1,0 0,8 0,6 | 0,6 a 1,0 | 0,5 | 235, 215, 180 |

São pontos de partida para o código de three.js. O brilho sai multiplicado pela cor base, por isso a folha, que é escura, pede mais força. Se a sua cor base for mais escura que a da tabela, aumente a força. A conta é em luz linear: metade do valor sRGB pede cerca de 4 vezes a força (medido em uma esfera com a linha da folha).

## Verifique

- Na contraluz, a borda fina fica mais clara e mais colorida que o centro.
- Com o sol atrás da câmera, a imagem quase não muda. Na demo, a neve ganha 10,2 pontos percentuais de brilho na contraluz e só 3,3 com o sol de frente. Se o ganho na contraluz for menor que 2,5 vezes o de frente, o que subiu foi a luz ambiente ou o wrap.
- A fração de pixels estourados continua abaixo de 1%.
- Em textura com áreas escuras (sobrancelha, nervura da folha), elas continuam escuras na contraluz.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs subsurface-scattering`.

## Armadilhas

- **Tudo leitoso:** força alta em objeto grosso. Rocha coberta de neve não acende no miolo.
- **Cor da dispersão igual à cor base:** o material parece emissivo. A dispersão é mais saturada que a cor base.
- **Aplicar em muitos materiais:** guarde para neve, personagem e folhagem de perto.

## Skills vizinhas

`soft-shadows` fornece a sombra que limita o efeito. `volumetric-light` cuida da luz no ar, não no material. `tone-mapping` absorve o excesso de brilho.
