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
3. **Alinhe a luz direcional.** O céu não projeta sombra nítida; a luz direcional projeta. Se as duas discordam, a sombra cai para o lado errado e o olho percebe. Ache o pixel mais claro e tire a média só da mancha em volta dele: na demo, usar só o pixel errou 2°, e a média errou 0,1°. Somar o céu inteiro também erra, porque um brilho na água ou uma nuvem clara puxa a média para longe do sol.
4. **Ajuste a proporção** entre `environmentIntensity` e a luz direcional. Uma sombra externa em dia claro tem de 1/5 a 1/10 da luz do sol.
5. **Use tone mapping.** Sem ele, o céu HDR estoura.
6. **Cuide do peso.** Um HDRI 2K em `.hdr` tem por volta de 6 MB. Para iluminar, 256 a 512 px bastam; a resolução alta só importa no fundo. Outra saída é gerar o céu por código, como na demo.

## Código

### Three.js (testado na demo)

```js demo/demo.js#direcao
/** Direção do sol em um equiretangular float, na convenção do three.js: o meio da mancha em volta do pixel mais claro. */
export function direcaoDoSol(THREE, textura) {
  const { data, width: w, height: h } = textura.image; // precisa ser FloatType
  const luz = (n) => 0.2126 * data[n * 4] + 0.7152 * data[n * 4 + 1] + 0.0722 * data[n * 4 + 2];
  let claro = 0;
  for (let n = 1; n < w * h; n++) if (luz(n) > luz(claro)) claro = n;
  const minimo = luz(claro) / 2, fila = [claro], visto = new Uint8Array(w * h), soma = new THREE.Vector3(), p = new THREE.Vector3();
  while (fila.length) { // anda de vizinho em vizinho: nuvem, janela ou brilho na água, longe do sol, ficam de fora
    const n = fila.pop(), x = n % w, v = (Math.floor(n / w) + 0.5) / h;
    if (visto[n] || !(luz(n) > minimo)) continue;
    visto[n] = 1; fila.push(n - w, n + w, n - x + (x + 1) % w, n - x + (x + w - 1) % w); // a imagem emenda nos lados
    const fi = ((x + 0.5) / w) * 2 * Math.PI - Math.PI, lat = ((textura.flipY ? 1 - v : v) - 0.5) * Math.PI; // .hdr carregado vem com flipY
    soma.addScaledVector(p.set(Math.cos(lat) * Math.cos(fi), Math.sin(lat), Math.cos(lat) * Math.sin(fi)), Math.cos(lat));
  }
  return soma.normalize();
}
```

`ceu` é a textura do céu, `ambiente` a luz ambiente fixa que havia na cena, e `luz` a `DirectionalLight`:

```js demo/demo.js#uso
ceu.mapping = THREE.EquirectangularReflectionMapping; // sem isto a imagem vira papel de parede plano
scene.background = scene.environment = ceu;           // o renderer gera o PMREM sozinho
scene.remove(ambiente);                               // o céu substitui a luz ambiente fixa
luz.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(30);
luz.color.set(0xffb066); luz.intensity = 3;
```

Para arquivo, use `HDRLoader` (`three/addons/loaders/HDRLoader.js`; `RGBELoader` é o nome antigo, já marcado como obsoleto). Para ler os pixels com a função acima, carregue com `.setDataType(THREE.FloatType)`: o padrão é half float, os números saem codificados, e no teste o sol foi parar a 80° do lugar. Em céu encoberto não há sol para achar: escolha a direção à mão. Se o arquivo corta o sol no mesmo valor de uma nuvem, confira com a esfera espelhada.

### Godot 4 (testado em `demo/teste_render.gd`)

`env` é o `Environment` do `WorldEnvironment`, e `sol` a `DirectionalLight3D`:

```gdscript demo/teste_render.gd#ceu
var ceu := Sky.new()
ceu.sky_material = PhysicalSkyMaterial.new() # o sol do céu segue a DirectionalLight3D sozinho
env.background_mode = Environment.BG_SKY     # o fundo e o reflexo passam a vir do céu
env.sky = ceu
env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY # se havia uma cor fixa, sem isto ela continua e o céu não ilumina
sol.rotation_degrees = Vector3(-9, 40, 0)    # 9° acima do horizonte
sol.light_angular_distance = 0.5             # com 0, o padrão, o céu só clareia em volta: o disco do sol não é desenhado
```

No teste, o sol do céu cai a menos de 0,1° de onde a luz aponta, com o sol a 9° e a 35° do horizonte. Só o céu deixa o chão na sombra com 7% da luz que ele recebe ao sol; sem céu, a sombra é preta.

- **Compatibility:** ali o `PhysicalSkyMaterial` sai quase preto com sol baixo, e a 9° a sombra mediu zero. Use `ProceduralSkyMaterial`: no teste ele ilumina igual nos três renderizadores. O sol dele também segue a `DirectionalLight3D`. Em troca, o céu não muda de cor com a altura do sol: escolha as cores.
- **Arquivo `.hdr`:** use `PanoramaSkyMaterial` e a propriedade `panorama`. O sol da imagem não segue a luz: gire a luz à mão até a sombra concordar com ele.
- **Não esconda a luz para ver só o céu.** O céu físico precisa dela e fica preto junto. Para isso, `sol.sky_mode = DirectionalLight3D.SKY_MODE_SKY_ONLY` tira a luz da cena e mantém o céu.

## Verifique

- Aponte a câmera para onde a luz direcional vem e tire uma captura. O sol do céu precisa estar no centro, a menos de 1°.
- A esfera espelhada mostra o sol no mesmo lado em que a sombra **não** cai.
- A esfera cinza fosca tem um lado quente e um lado frio. Se está uniforme, sobrou luz ambiente fixa. Na demo, o vermelho dividido pelo azul dá 2,7 do lado do sol e 1,2 do outro.
- Desligue a luz direcional. A cena ainda deve ter volume, só sem sombra nítida: na demo, o lado do sol continua 3 vezes mais claro.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs hdri-sky` e `node bancada/godot.mjs hdri-sky`.

## Armadilhas

- **Imagem LDR (JPG/PNG) como céu:** o sol vale 1,0, igual à nuvem. A luz fica chapada. Precisa ser `.hdr`, `.exr` ou gerado em ponto flutuante.
- **Sol contado duas vezes:** o disco já está no environment e a luz direcional soma outro. Limite o brilho máximo do environment ou reduza a direcional.
- **Pontos brancos piscando em superfície lisa:** o sol muito forte num environment de baixa resolução. Limite o valor máximo a 50 ou 100.
- **Interior iluminado pelo céu:** o environment não sabe que há teto. Use sondas de reflexo ou luz assada no interior (`light-baking`).

## Skills vizinhas

`soft-shadows` completa o sol. `tone-mapping` traz o HDR para a tela. `clear-coat` e `roughness-maps` dependem deste céu para ter o que refletir.
