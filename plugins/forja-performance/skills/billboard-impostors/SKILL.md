---
name: billboard-impostors
description: Substitui árvores, prédios e plateia distantes por retângulos com fotos do objeto em vários ângulos, cortando mais de 95% dos triângulos. Use quando a floresta ou o skyline distante pesa, o LOD mais simples ainda custa caro, ou quando pedirem "impostor", "billboard", "floresta densa" ou "cidade ao fundo".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo
---

# Billboard impostors

Longe o bastante, uma árvore e a foto dela são a mesma coisa. O impostor é essa foto: o jogo fotografa o modelo em 8 ângulos e desenha um retângulo que mostra o ângulo mais próximo. Na demo, uma floresta caiu de 756 mil para 24 mil triângulos, com 0,2% de diferença média na imagem.

## Quando usar

- Vegetação, prédios, multidão e pedras além de uns 30 a 50 m.
- Muitas cópias de poucos modelos.

**Não é esta skill:** objetos que passam perto da câmera (a parede chata aparece); objeto único e grande no horizonte (pinte no céu ou use malha simples).

## Peça assim

> Troque as árvores a mais de **[30 m]** por impostors. Fotografe o modelo em **[8]** ângulos, **[128 px]** cada, com fundo transparente, guardando cor e normal. Desenhe tudo em um lote instanciado, girando só no eixo vertical, com o sol e o céu da fase, recorte por alfa e névoa. Informe triângulos, chamadas e diferença média da imagem.

## Como fazer

1. **Defina a distância pela paralaxe.** Se o objeto muda de aparência com um passo do jogador, está perto demais.
2. **Fotografe com câmera ortográfica**, enquadrando a altura inteira, com a base do objeto na base da foto.
3. **Guarde cor e normal, e ilumine no shader.** Foto já iluminada só serve se nenhuma cópia girar: a luz vem colada na foto e gira junto com ela. Medido: em uma caixa girada 225°, o lado que no modelo tinha brilho 229 de 255 saiu preto no impostor, e o lado preto saiu com 246. Com a normal, o sol fica no lugar, e o ciclo de dia e noite só muda as cores e a direção no shader.
4. **Gire só no eixo vertical.** Girar para a câmera nos três eixos faz a árvore deitar quando se olha de cima.
5. **Recorte por alfa** em vez de transparência. Não precisa ordenar e grava profundidade.
6. **Subtraia o giro de cada árvore** ao escolher a foto, senão todas mostram o mesmo lado. Some o giro de volta à normal antes de iluminar.
7. **Desenhe em um lote só**, dividido em células se o mapa for grande.

## Código

### Three.js (testado na demo)

O `Impostor` e o `ImpostorAtlas` dos addons da 0.188 funcionam só com `WebGPURenderer` e são experimentais. Para `WebGLRenderer`, [demo/demo.js](demo/demo.js) traz as duas funções completas: `capturarAtlas` fotografa cor e normal, uma em cima da outra no mesmo atlas, e `criarImpostores` monta o lote com o sol e o céu da cena. O centro do vertex shader, com `ANG` valendo 8.0 e `pos.w` como escala:

```glsl demo/demo.js#vertice
vec2 paraCam = cameraPosition.xz - pos.xz; float a = atan(paraCam.x, paraCam.y);
vec3 lado = vec3(cos(a), 0., -sin(a)); // gira só no eixo vertical
vec3 p = pos.xyz + (lado * position.x + vec3(0., position.y, 0.)) * pos.w;
float quadro = mod(floor((a - giro) / 6.2831853 * ANG + .5), ANG); // foto mais próxima do ângulo de visão
vUv = vec2((quadro + uv.x) / ANG, .5 + .5 * uv.y); // a cor está na metade de cima do atlas
vAngulo = giro + quadro / ANG * 6.2831853; // de que lado do mundo esta foto foi tirada
```

E o fragment shader. `solCor`, `ceuCor` e `chaoCor` são cor vezes intensidade. Os três `#include` do fim aplicam a mesma curva, a mesma conversão de cor e a mesma névoa dos outros objetos:

```glsl demo/demo.js#fragmento
vec4 c = texture2D(atlas, vUv), n = texture2D(atlas, vUv - vec2(0., .5));
if (c.a < .5) discard; // recorte: não precisa ordenar
vec3 v = normalize(n.rgb / n.a * 2. - 1.); // normal como a câmera da foto a viu
vec3 normal = vec3(v.x * cos(vAngulo) + v.z * sin(vAngulo), v.y, v.z * cos(vAngulo) - v.x * sin(vAngulo)); // de volta ao mundo
vec3 luz = mix(chaoCor, ceuCor, .5 + .5 * normal.y) + solCor * max(dot(normal, solDir), 0.);
gl_FragColor = vec4(c.rgb / c.a * luz / 3.14159265, 1.); // na borda, a cor vem misturada com o fundo preto na proporção do alfa; dividir desfaz
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
```

Na demo, uma caixa com uma cor em cada lado e o sol de lado, em 8 giros, sai com a cor do modelo real: diferença de até 2 em 255, com névoa e tone mapping ligados. Ampliada 1,4 vez e vista de frente, de quina e de lado, ocupa os mesmos pixels do modelo, com até 1,2% de diferença.

Se a copa é feita de cartas de folha, a foto da normal precisa sair do material da própria árvore, com o recorte dele:

```js demo/demo.js#normal
/** Cópia do material que grava a normal no lugar da cor. Parte dele mesmo, e não de um MeshNormalMaterial, para manter o recorte da folha e o que o onBeforeCompile dele faz com a normal. */
function gravarNormal(THREE, material) {
  if (material.isMeshBasicMaterial) return new THREE.MeshNormalMaterial({ side: material.side }); // este não calcula normal
  const m = material.clone();
  m.onBeforeCompile = (sh, renderer) => { material.onBeforeCompile(sh, renderer); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(normalize(normal) * .5 + .5, 1.);'); };
  m.customProgramCacheKey = () => `normal ${material.customProgramCacheKey()}`;
  return m;
}
```

Com um `MeshNormalMaterial` para tudo, o vazio da folha entra na foto e as cartas vistas pelas costas gravam a normal virada. Medido em uma copa com o sol de lado: o modelo tem brilho médio 10 em uma metade e 46 na outra; o impostor saía com 18 e 23, e com o código acima sai com 10 e 47.

### Godot, Unity e Unreal (não executado aqui; confirme na sua versão)

- **Godot:** `Sprite3D` com `billboard = BILLBOARD_FIXED_Y`, ou `MultiMesh` de quads com `billboard_mode` no material. Um ângulo só; para vários, use um shader como o acima. Combine com `visibility_range_begin`.
- **Unity:** o último nível do `LODGroup` pode ser um quad. Para captura em vários ângulos, existem pacotes de impostor octaédrico.
- **Unreal:** o plugin *Impostor Baker* gera atlas octaédrico. Com folhagem em Nanite, compare antes.

## Verifique

- Dê uma volta em torno de um impostor. A troca de foto pode ser notada, mas não pode saltar.
- Olhe do alto. Se a cena tem visão aérea, 8 ângulos horizontais não bastam: use atlas octaédrico.
- Ponha o modelo real ao lado do impostor dele, os dois girados para o mesmo lado, com o sol baixo. O lado claro precisa ser o mesmo.
- Procure contorno escuro na borda do recorte. Teste com uma bola de cor lisa: sobre um fundo da mesma cor ela precisa sumir, e sobre outro fundo precisa aparecer inteira.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs billboard-impostors`.

## Armadilhas

- **Borda escura:** no contorno, o pixel do atlas mistura o objeto com o fundo vazio, que é preto. Divida a cor pelo alfa no shader, como acima; sem a divisão, a borda ficou até 48% mais escura no teste da demo. Trocar a cor de limpeza não ajuda: o three.js a multiplica pelo alfa, e com alfa 0 qualquer cor vira preto.
- **Cor diferente do modelo:** tone mapping ou sRGB aplicado na captura e de novo na tela. Capture em linear, sem curva e sem luz.
- **Metade das folhas preta, já na árvore 3D:** com `side: DoubleSide`, o three.js vira a normal no verso da carta. Conserte no material da árvore antes de fotografar, com `onBeforeCompile`: depois de `#include <normal_fragment_begin>`, `normal = nonPerturbedNormal = normalize(vNormal);`.
- **Floresta com luz trocada:** metade das árvores clara do lado errado. A foto foi tirada já com o sol e girou com a cópia. Guarde a normal.
- **Sombra do impostor** gira junto com a câmera. Desligue a sombra deles ou use a malha simples só para sombra.
- **Atlas borrado:** 128 px bastam para objeto de até 60 px na tela. Acima disso, aumente.

## Skills vizinhas

`level-of-detail` cuida das distâncias médias. `volumetric-light` ajuda a esconder a troca com névoa. `procedural-instancing` monta o lote e traz árvore, arbusto e capim feitos por código.
