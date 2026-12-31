---
name: clear-coat
description: Adiciona a camada de verniz transparente sobre a tinta, com reflexo nítido por cima de uma base fosca ou metálica. Use para pintura de carro, capacete, madeira envernizada, unha, fibra de carbono, ou quando pedirem "clear coat", "verniz", "brilho de carro" ou "a pintura parece plástico".
metadata:
  forja-origem: reel
  forja-fontes: turbo
  forja-verificacao: demo, godot, fonte
---

# Clear coat

Pintura automotiva tem duas camadas: tinta com flocos embaixo e verniz liso em cima. Com uma camada só, é preciso escolher entre tinta fosca e plástico espelhado. O clear coat calcula os dois reflexos separados, e o preço é um segundo lóbulo de brilho por luz e por pixel.

## Quando usar

- O objeto de destaque tem acabamento envernizado e aparece de perto.
- Baixar a roughness deixou a peça com cara de brinquedo.

**Não é esta skill:** a forma está quadrada (`high-poly-hero`, resolva antes: verniz realça defeito de malha); o chão molhado reflete o carro (`planar-reflections`); o objeto é metal nu (`pbr-textures`).

## Peça assim

> Aplique clear coat na pintura de **[veículo]**, em **[arquivo ou nó]**. Base: cor **[azul]**, metalness **[0,55]**, roughness **[0,5]**, com flocos finos por normal map. Verniz: clearcoat 1,0 e clearcoat roughness **[0,05]**, sem os flocos. Use um ambiente com fontes de luz nítidas para refletir. Vidro, borracha e plástico ficam de fora.

## Como fazer

1. **Separe os materiais.** Só a lataria pintada recebe verniz. Pneu e para-choque plástico com verniz entregam o truque.
2. **Prepare o ambiente.** O verniz só se vê pelo que reflete. Painéis de luz, horizonte ou prédios desenham as linhas do carro. Num céu liso, ele vira um véu claro por cima da tinta: na demo, o contorno mais nítido do reflexo cai de 191 para 52, em 255.
3. **Ajuste a base sem verniz.** Tinta metálica fica entre 0,4 e 0,6 de roughness. Se a base já for lisa, o verniz quase não acrescenta: com 0,1 na demo, o contorno mais nítido vai só de 213 para 218.
4. **Coloque os flocos na normal da base, não na do verniz.** O verniz real é liso por cima dos flocos.
5. **Ligue o verniz** e compare com a mesma câmera.
6. **Com bloom no jogo, ponha um teto no brilho.** O sol baixo refletido no verniz passa de 65 mil, o máximo do buffer. O bloom transforma esse ponto em uma mancha que cobre o carro, e no meio dela pode aparecer um furo preto. O código está abaixo.
7. **Suje.** Poeira nas partes baixas sobe a `clearcoatRoughness`; carro inteiro sem poeira parece render de catálogo.

## Código

### Three.js (testado na demo)

A tinta, com `flocos` sendo um normal map de ruído fino, como o que `normal-maps` gera:

```js demo/demo.js#tinta
const tinta = new THREE.MeshPhysicalMaterial({ // MeshStandardMaterial não tem clearcoat
  color: 0x0b3fc4, metalness: 0.55, roughness: 0.5,
  normalMap: flocos, // só na base; o verniz teria o clearcoatNormalMap dele
});
```

O verniz por cima dela:

```js demo/demo.js#verniz
tinta.clearcoat = 1;
tinta.clearcoatRoughness = 0.05;
```

Não precisa de `needsUpdate`: o `MeshPhysicalMaterial` recompila sozinho quando `clearcoat` sai de 0.

Se o jogo tem bloom, chame isto na tinta, com o mesmo threshold dele:

```js demo/demo.js#teto
/** Para jogo com bloom: corta o brilho da peça em 4 vezes o threshold dele, antes de gravar no buffer. Chamar de novo troca o número. */
export function limitarBrilho(material, threshold) {
  const antes = material.onBeforeCompile.semTeto ?? { compilar: material.onBeforeCompile, chave: material.customProgramCacheKey() };
  material.onBeforeCompile = (sh, renderer) => {
    antes.compilar.call(material, sh, renderer); // mantém o que outra técnica já injetou nesta tinta
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(${(4 * threshold).toFixed(2)}));`);
  };
  material.onBeforeCompile.semTeto = antes;
  material.customProgramCacheKey = () => `${antes.chave} teto ${threshold}`; // sem isto, dois tetos diferentes dividiriam o mesmo shader
  material.needsUpdate = true;
}
```

![O carro contra o sol baixo, sem e com o teto](demo/sol-no-verniz.jpg)

Medido com sol de intensidade 6 e bloom de força 0,35 e threshold 2,6: a parte estourada da tela cai de 1,0% para 0,2%, o véu azulado some, e o reflexo continua com halo. `emissive-bloom` põe o mesmo teto em todos os materiais de uma vez e mostra como medir o threshold. Use um dos dois, e não os dois na mesma peça.

### Godot 4 (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#verniz
# roughness: na mesma escala da tinta e da tabela, de 0,04 a 0,31
func envernizar(material: StandardMaterial3D, roughness: float) -> void:
	material.clearcoat_enabled = true # a força, clearcoat, já começa em 1.0
	material.clearcoat_roughness = (roughness * roughness - 0.001) / 0.099 # o Godot usa outra escala aqui
```

Chame `envernizar(tinta, 0.05)` depois de dar à tinta o `metallic` e a `roughness` da base. A conta converte a escala: o Godot espreme de 0 a 1 em uma faixa só de brilho nítido, então 0,05 vira 0,015; 0,1 vira 0,09; 0,2 vira 0,39 (tirada do [shader da 4.8](https://github.com/godotengine/godot/blob/4.8-stable/servers/rendering/renderer_rd/shaders/scene_forward_lights_inc.glsl#L212), lido em 29/12/2026). No teste, o brilho do verniz cobre os mesmos 21, 89 e 274 pixels que o de uma peça sem verniz com essa roughness. Escrever 0,05 direto espalha o brilho por 2,5 vezes mais pixels.

No Godot, o teto já existe: `glow_hdr_luminance_cap`, em 12, no `Environment`. Só confira que ninguém o subiu.

O verniz do Godot ignora o normal map: os flocos em `normal_texture` mexem só na tinta, como na peça real.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** shader *Complex Lit*, opção *Clear Coat*. O *Lit* comum não tem a camada. O [Complex Lit](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.0/manual/shader-complex-lit.html) só traz máscara e *Smoothness* para o verniz: a normal da base vale para as duas camadas, e os flocos aparecem também no verniz. Deixe os flocos fracos, ou ponha o brilho deles na cor e na *Smoothness* da base.
- **Unreal:** *Shading Model = Clear Coat*, que libera as entradas *Clear Coat* e *Clear Coat Roughness*. Por padrão, a normal também vale para as duas camadas. Para separar, ligue [*Clear Coat Enable Second Normal*](https://dev.epicgames.com/documentation/en-us/unreal-engine/rendering-settings-in-the-unreal-engine-project-settings) nas configurações do projeto, ligue os flocos no nó *ClearCoatBottomNormal* e deixe a entrada *Normal* para o verniz.

Páginas abertas em 29/12/2026. O nome do nó *ClearCoatBottomNormal* é de memória: confira na busca do editor de materiais.

## Valores de partida

| Acabamento | Metalness | Roughness | Clearcoat | Roughness do verniz |
|---|---|---|---|---|
| Tinta metálica | 0,5 a 0,7 | 0,4 a 0,55 | 1,0 | 0,05 a 0,1 |
| Tinta sólida | 0 | 0,5 a 0,7 | 1,0 | 0,05 a 0,1 |
| Fibra de carbono | 0 | 0,5 | 1,0 | 0,05 |
| Madeira envernizada | 0 | 0,6 | 0,6 a 1,0 | 0,1 a 0,2 |

São pontos de partida. O three.js trata qualquer `clearcoatRoughness` abaixo de 0,045 como 0,045: na demo, 0 e 0,045 dão imagens idênticas, e ir de 0,05 a 0,1 e de 0,1 a 0,2 muda 6% e 48% da lataria.

## Verifique

- Na mesma imagem, precisa haver dois brilhos: um largo e colorido, da tinta, e um estreito e branco, do verniz. Clarear o ambiente não cria o segundo: na demo, o ponto mais branco da lataria vai de 120 (de 255) a 149 com o ambiente 60% mais forte, e a 255 com o verniz.
- Gire o carro devagar. O reflexo deve correr contínuo pelo painel. Se quebrar em facetas, o problema é a malha ou as normais.
- Com bloom, ponha o carro entre a câmera e o sol baixo. O reflexo precisa ser um ponto claro com halo, com a lataria ainda visível em volta.
- Compare as chamadas de desenho: não mudam. O custo está no shader.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs clear-coat`.

## Armadilhas

- **Verniz invisível, ou só um véu claro:** a cena só tem luz ambiente, ou o ambiente refletido não tem contraste.
- **Mancha branca ou azulada em volta do carro, só com sol baixo:** é o bloom em cima do reflexo do sol. Baixar a força do bloom apaga também os faróis; ponha o teto do passo 6.
- **Verniz em todos os carros do trânsito:** gasta pixel onde ninguém nota. Deixe no jogador e no rival mais próximo; os outros usam o material comum.
- **`clearcoat` acima de 1:** não faz nada (no three.js, 3 dá a mesma imagem que 1). Para mais brilho, aumente o contraste do ambiente.

## Skills vizinhas

`hdri-sky` dá o que refletir. `emissive-bloom` mede o threshold que o teto usa. `high-poly-hero` prepara as curvas. `level-of-detail` troca o material a distância.
