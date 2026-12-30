# HDRI sky no three.js

**Prova:** executado no three.js 0.188, na demo (`demo/demo.js`): a direção da luz contra o sol que aparece no céu, com brilho forte na água, com o sol partido na emenda da imagem e com o céu lido de um arquivo `.hdr`.

## Achar o sol (testado na demo)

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

## Ligar o céu e o sol (testado na demo)

`ceu` é a textura do céu, `ambiente` a luz ambiente fixa que havia na cena, e `luz` a `DirectionalLight`:

```js demo/demo.js#uso
ceu.mapping = THREE.EquirectangularReflectionMapping; // sem isto a imagem vira papel de parede plano
scene.background = scene.environment = ceu;           // o renderer gera o PMREM sozinho
scene.remove(ambiente);                               // o céu substitui a luz ambiente fixa
luz.position.copy(direcaoDoSol(THREE, ceu)).multiplyScalar(30);
luz.color.set(0xffb066); luz.intensity = 3;
```

## Só no three.js

- **Proporção entre céu e sol:** a luz do céu se regula em `scene.environmentIntensity`, que vale 1 de fábrica, e a do sol em `luz.intensity`. Mexa nelas até a sombra ficar com 1/10 a 1/5 da luz do sol. `scene.backgroundIntensity` muda só o fundo.
- **Céu em arquivo:** use `HDRLoader` (`three/addons/loaders/HDRLoader.js`). `RGBELoader` é o nome antigo, já marcado como obsoleto.
- **Para ler os pixels com a função acima,** carregue com `.setDataType(THREE.FloatType)`. O padrão é half float, os números saem codificados, e no teste o sol foi parar a 80° do lugar.
