---
name: hdri-sky
description: Ilumina a cena com um céu HDR, que dá luz ambiente, reflexo e hora do dia de uma vez, e alinha o sol da engine com o sol do céu. Use quando a luz está chapada, o metal aparece preto, a cena não tem clima, ou quando pedirem "HDRI", "skybox", "environment map", "IBL", "entardecer" ou "luz natural".
metadata:
  forja-origem: reel
  forja-fontes: rally, turbo
  forja-verificacao: demo, godot
---

# HDRI sky

Um céu HDR guarda valores de luz acima de 1,0, então o sol da imagem é de fato centenas de vezes mais forte que a nuvem ao lado. A engine usa essa imagem como fonte de luz em todas as direções. É a mudança única que mais altera a cena: ambiente, reflexo e cor da hora do dia vêm juntos.

## Quando usar

- A cena tem uma cor de fundo e uma luz ambiente branca.
- Metal, vidro, verniz ou poça aparecem pretos ou cinza.

**Não é esta skill:** objetos parecem flutuar (`soft-shadows`); cantos estão claros demais (`ambient-occlusion`); a imagem estoura no céu (`tone-mapping`).

## Peça assim

> Ilumine a cena de **[arquivo]** com um céu HDR de **[entardecer com sol a 9° do horizonte]**. Use a mesma imagem como fundo e como environment. Remova a luz ambiente fixa. Encontre o sol na imagem e alinhe a luz direcional com ele, com cor **[laranja]**. Coloque uma esfera espelhada e uma cinza fosca na cena para eu conferir a direção, e remova-as depois.

## Como fazer

1. **Escolha o céu pela altura do sol.** Sol a 5 a 15° dá sombra longa e cor quente. Sol a pino achata tudo.
2. **Remova a luz ambiente fixa.** Somada ao céu, ela lava as sombras. É o esquecimento mais comum.
3. **Alinhe a luz direcional.** O céu não projeta sombra nítida; a luz direcional projeta. Se as duas discordam, a sombra cai para o lado errado e o olho percebe.
4. **Ajuste a proporção** entre `environmentIntensity` e a luz direcional. Uma sombra externa em dia claro tem de 1/5 a 1/10 da luz do sol.
5. **Use tone mapping.** Sem ele, o céu HDR estoura.
6. **Cuide do peso.** Um HDRI 2K em `.hdr` tem por volta de 6 MB. Para iluminar, 256 a 512 px bastam; a resolução alta só importa no fundo. Outra saída é gerar o céu por código, como na demo.

## Código

### Three.js (testado na demo)

```js
// Direção do pixel mais claro, na convenção de equiretangular do three.js.
function direcaoDoSol(THREE, textura) {
  const { data, width: w, height: h } = textura.image; // precisa ser FloatType
  let max = -1, ix = 0, iy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    if (l > max) { max = l; ix = x; iy = y; }
  }
  const fi = ((ix + 0.5) / w) * 2 * Math.PI - Math.PI, v = (iy + 0.5) / h, lat = ((textura.flipY ? 1 - v : v) - 0.5) * Math.PI; // .hdr carregado vem com flipY
  return new THREE.Vector3(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi));
}

ceu.mapping = THREE.EquirectangularReflectionMapping; // sem isto a imagem vira papel de parede plano
scene.background = scene.environment = ceu;           // o renderer gera o PMREM sozinho
scene.remove(luzAmbiente);
sol.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(30);
```

Para arquivo, use `HDRLoader` (`three/addons/loaders/HDRLoader.js`; `RGBELoader` é o nome antigo, já marcado como obsoleto). Para ler os pixels com a função acima, carregue com `.setDataType(THREE.FloatType)`: o padrão é half float, e os números sairiam codificados.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
var ceu := Sky.new()
var material := PhysicalSkyMaterial.new()   # segue a DirectionalLight3D automaticamente
ceu.sky_material = material                 # para arquivo .hdr: PanoramaSkyMaterial.panorama
env.background_mode = Environment.BG_SKY
env.sky = ceu
env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
sol.rotation_degrees = Vector3(-9, 40, 0)   # 9° acima do horizonte
```

Com `PhysicalSkyMaterial` ou `ProceduralSkyMaterial`, o sol do céu acompanha a luz. Com `PanoramaSkyMaterial`, o alinhamento é manual.

## Verifique

- A esfera espelhada mostra o sol no mesmo lado em que a sombra **não** cai.
- A esfera cinza fosca tem um lado quente e um lado frio. Se está uniforme, sobrou luz ambiente fixa.
- Desligue a luz direcional. A cena ainda deve ter volume, só sem sombra nítida.

Demo: `node bancada/visual.mjs hdri-sky`.

## Armadilhas

- **Imagem LDR (JPG/PNG) como céu:** o sol vale 1,0, igual à nuvem. A luz fica chapada. Precisa ser `.hdr`, `.exr` ou gerado em ponto flutuante.
- **Sol contado duas vezes:** o disco já está no environment e a luz direcional soma outro. Limite o brilho máximo do environment ou reduza a direcional.
- **Pontos brancos piscando em superfície lisa:** o sol muito forte num environment de baixa resolução. Limite o valor máximo a 50 ou 100.
- **Interior iluminado pelo céu:** o environment não sabe que há teto. Use sondas de reflexo ou luz assada no interior (`light-baking`).

## Skills vizinhas

`soft-shadows` completa o sol. `tone-mapping` traz o HDR para a tela. `clear-coat` e `roughness-maps` dependem deste céu para ter o que refletir.
