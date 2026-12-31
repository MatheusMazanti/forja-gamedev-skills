---
name: normal-maps
description: Cria relevo fino (rachaduras, sulcos de pneu, poros, costuras) sem adicionar polígonos, gerando e aplicando normal maps. Use quando a superfície parece lisa, de plástico ou de papel, quando a luz rasante não revela textura, ou quando pedirem "mais detalhe", "relevo", "rachadura", "marca de pneu", "normal map" ou "bump".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Normal maps

Um normal map muda a direção para onde cada pixel da superfície "olha". A luz passa a revelar rachaduras e sulcos que não existem na malha. O contorno do objeto continua o mesmo, e por isso a técnica serve para relevo raso, não para volumes.

## Quando usar

- A cor já está boa, mas a superfície parece plástico ou papel quando a luz bate de lado.
- O detalhe tem menos de uns 2 cm de profundidade: rachadura, sulco de pneu, reboco, tecido, rebite.

**Não é esta skill:** falta variação de cor (`procedural-noise`); o brilho é uniforme demais (`roughness-maps`); a silhueta está quadrada (`high-poly-hero`).

## Peça assim

> Adicione normal maps ao material **[asfalto]** em **[arquivo ou nó]**. O relevo é **[rachaduras finas e grão]**, com profundidade aparente de **[5 mm]**, e se repete a cada **[2 m]**. Gere o mapa a partir de um height map procedural, no espaço tangente, no padrão OpenGL (Y+). Não mude a malha nem a cor base. Mostre antes e depois com o sol a cerca de 15° do horizonte.

## Como fazer

1. **Confira a luz antes do mapa.** Normal map só aparece com luz direcional ou ambiente variado. Com `AmbientLight` pura, o resultado é idêntico ao material liso. Se a cena só tem luz ambiente, resolva isso primeiro (`soft-shadows`, `hdri-sky`).
2. **Parta de um height map.** É mais fácil descrever altura (0 é fundo, 1 é topo) do que escrever vetores. A mesma altura ainda serve para gerar roughness e oclusão coerentes com o relevo.
3. **Converta altura em normal** com diferença central. Trate as bordas de forma circular, senão aparece uma emenda a cada repetição.
4. **Calcule a força pela medida real**, sem chutar: `profundidade × pixels / (2 × metros por repetição)`. Para 5 mm a cada 2 m em 512 px, dá 0,64. A mesma força em outra resolução ou outra repetição vira outro relevo: com 4, essa textura mostraria 31 mm.
5. **Marque a textura como dado, não como cor.** Normal map em sRGB deforma todos os vetores. No three.js é `NoColorSpace`. O nome disso em cada engine está na seção de código.
6. **Ligue mipmaps e anisotropia.** Sem mipmaps, o chão ao longe cintila: na demo, a uns 8 texels por pixel, meio pixel de câmera muda o brilho em 19%, contra 5% com eles. Sem anisotropia, os mipmaps borram o chão visto de raspão: a 7°, o contraste do relevo cai de 7,4% para 4,6%.
7. **Ajuste no `normalScale`, sempre com a luz final.** Em 1,0 vale a profundidade calculada; em 2,0, o dobro. Se só ficar bom acima disso, corrija a profundidade ou a luz.

## Código

### Three.js (testado na demo)

```js demo/demo.js#normal
// altura: Float32Array n×n, de 0 (fundo) a 1 (topo). forca: calcule com forcaDoRelevo.
export function normalDeAltura(THREE, altura, n, forca) {
  const px = new Uint8Array(n * n * 4);
  const h = (x, y) => altura[((y + n) % n) * n + ((x + n) % n)]; // % n faz o mapa repetir sem emenda
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h(x - 1, y) - h(x + 1, y)) * forca;
    const dy = (h(x, y - 1) - h(x, y + 1)) * forca;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const i = (y * n + x) * 4;
    px[i] = (dx * inv * 0.5 + 0.5) * 255;
    px[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
    px[i + 2] = (inv * 0.5 + 0.5) * 255;
    px[i + 3] = 255;
  }
  const t = new THREE.DataTexture(px, n, n);
  t.colorSpace = THREE.NoColorSpace; // é dado, não cor
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Força que dá ao relevo a profundidade real. metros: tamanho de uma repetição. O 2 vem dos dois texels da diferença central.
export const forcaDoRelevo = (profundidade, metros, n) => profundidade * n / (2 * metros);
```

Uso, com `n` em pixels e o resto em metros (na demo: 512, repetição de 2 m, profundidade de 0,012):

```js demo/demo.js#uso
const mapa = normalDeAltura(THREE, altura, n, forcaDoRelevo(profundidade, metros, n));
mapa.repeat.set(largura / metros, comprimento / metros);
material.normalMap = mapa;
material.needsUpdate = true; // o shader precisa ser recompilado ao ganhar o primeiro normalMap
```

### Godot 4 (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#relevo
var ruido := FastNoiseLite.new()
ruido.frequency = 0.03
var profundidade := 0.005      # 5 mm do fundo ao topo
var metros := 2.0              # tamanho de uma repetição
var textura := NoiseTexture2D.new()
textura.width = 512
textura.height = 512
textura.noise = ruido
textura.seamless = true
textura.as_normal_map = true   # o Godot converte a altura em normal
textura.bump_strength = profundidade * textura.width / metros
material.normal_enabled = true # sem esta linha o mapa é ignorado em silêncio
material.normal_texture = textura
material.normal_scale = 1.0
```

A altura do ruído já vem de 0 a 1. A conta não divide por 2, porque o Godot compara cada pixel só com o vizinho seguinte. Ajuste a UV (ou `uv1_scale`) para a textura repetir de fato a cada 2 m.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity (URP Lit):** importe a textura com *Texture Type = Normal map*, atribua em `_BumpMap` e ative a keyword: `mat.EnableKeyword("_NORMALMAP")`. Sem a keyword, um material criado por código não mostra o mapa.
- **Unreal:** use *Compression Settings = Normalmap* e *Sampler Type = Normal*. A Unreal espera o padrão DirectX (Y−). Para um mapa OpenGL, marque *Flip Green Channel* na importação.

## Valores de partida

| Superfície | Repetição | Profundidade | Resolução | `forca` resultante |
|---|---|---|---|---|
| Asfalto | 2 m | 5 mm | 512 | 0,64 |
| Rocha | 3 m | 20 mm | 1024 | 3,4 |
| Neve com sulco de pneu | 1 m | 20 mm | 512 | 5,1 |
| Pintura automotiva | não use | 0 | | use `clear-coat` |

As medidas são pontos de partida; a força sai da conta.

## Verifique

- Compare capturas com a luz a 15° e a 80° do horizonte. O relevo precisa ser bem mais visível a 15°.
- Ponha uma saliência conhecida (uma cúpula) no height map e ilumine primeiro de lado, depois de cima. O lado voltado para o sol precisa ser o claro nos dois casos. Se só falhar com a luz de cima, o canal verde está invertido.
- Triângulos e chamadas de desenho não mudam: `renderer.info.render.triangles` é igual antes e depois.
- Ande com a câmera rente ao chão. Se cintilar, faltam mipmaps ou a profundidade está alta demais. Se o relevo sumir a poucos metros, falta anisotropia.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs normal-maps`.

## Armadilhas

- **Relevo invertido:** o mapa DirectX foi usado em engine OpenGL, ou o contrário. Inverta o verde (`normalScale.y = -1` no three.js).
- **Malha importada sem tangentes** com UV espelhada mostra uma emenda no meio do objeto. Exporte com tangentes (MikkTSpace).
- **Relevo forte em peça que aparece de perfil:** a silhueta lisa entrega o truque. Acima de uns 2 cm, use geometria.

## Skills vizinhas

`procedural-noise` gera a altura. `roughness-maps` faz o fundo da rachadura brilhar diferente. `mesh-quantization` e `texture-compression` reduzem o peso dos arquivos.
