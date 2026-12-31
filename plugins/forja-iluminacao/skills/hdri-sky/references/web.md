# HDRI sky no three.js

**Prova:** executado no three.js 0.188, na demo (`demo/demo.js`): o céu por código, e a direção da luz contra o sol que aparece no céu, com brilho forte na água, com o sol partido na emenda da imagem e com o céu lido de um arquivo `.hdr`.

Sem arquivo de céu, use a primeira seção e pronto. Com um `.hdr`, pule para *Achar o sol*.

## Céu por código (testado na demo)

```js demo/demo.js#ceu
/** Céu equiretangular HDR sem arquivo nenhum: degradê, halo e disco do sol. direcao aponta da cena para o sol; as cores são lineares e podem passar de 1. */
export function ceuPorCodigo(THREE, { direcao = [0.55, 0.16, -0.8], topo = [0.16, 0.22, 0.5], horizonte = [1.5, 0.75, 0.4], chao = [0.35, 0.33, 0.4], corSol = [1, 0.62, 0.32], sol = 60, w = 512, h = 256, tipo = THREE.HalfFloatType } = {}) {
  const paraOSol = new THREE.Vector3(...direcao).normalize(), v = new THREE.Vector3(), px = new Float32Array(w * h * 4).fill(1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const giro = ((x + 0.5) / w - 0.5) * 2 * Math.PI, alto = ((y + 0.5) / h - 0.5) * Math.PI; // o meio da imagem é +X, e a linha de baixo vem primeiro
    v.set(Math.cos(alto) * Math.cos(giro), Math.sin(alto), Math.cos(alto) * Math.sin(giro));
    const perto = Math.max(0, v.dot(paraOSol)), subida = Math.sqrt(Math.max(0, v.y)); // a raiz junta o degradê perto do horizonte
    const brilho = 0.8 * perto ** 24 + sol * THREE.MathUtils.clamp((perto - 0.9965) / 0.0025, 0, 1); // halo largo mais o disco
    const fundo = v.y < 0 ? chao : topo, quanto = v.y < 0 ? Math.min(1, -v.y * 10) : subida; // o chão entra em 6°: de uma vez, sobra um risco entre a névoa e o céu
    for (let k = 0; k < 3; k++) px[(y * w + x) * 4 + k] = THREE.MathUtils.lerp(horizonte[k], fundo[k], quanto) + corSol[k] * brilho;
  }
  const dados = tipo === THREE.HalfFloatType ? new Uint16Array(px.map((x) => THREE.DataUtils.toHalfFloat(x))) : px;
  const ceu = new THREE.DataTexture(dados, w, h, THREE.RGBAFormat, tipo);
  return Object.assign(ceu, { mapping: THREE.EquirectangularReflectionMapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
}
```

As cores do padrão são de um fim de tarde. Para trocar a hora, mexa em `direcao` e nas três cores do céu. Uso, em que `luz` é a `DirectionalLight`:

```js demo/demo.js#por-codigo
const direcao = [0.55, 0.16, -0.8];                       // da cena para o sol, 9° acima do horizonte
scene.background = scene.environment = ceuPorCodigo(THREE, { direcao });
luz.position.set(...direcao).multiplyScalar(30);          // a luz sai do mesmo lugar: não é preciso procurar o sol na imagem
```

- **Ele sai em half float**, que todo aparelho com WebGL 2 filtra. Em `FloatType`, muito celular cai no filtro por vizinho, e o céu vira degraus. Por isso, não passe este céu para `direcaoDoSol`: a direção você já tem.
- **512 × 256 custa 1 MB** e basta para iluminar. Se o disco do sol aparecer serrilhado no fundo, use 1024 × 512 só em `scene.background`.
- **Não há nuvem.** Para fundo com nuvem, desenhe o mesmo degradê em um shader, some `fbm` de `procedural-noise` e pinte em um `WebGLRenderTarget` equiretangular, uma vez.
- **A névoa usa as mesmas cores:** `horizonte`, `corSol` e `direcao` entram direto em `nevoaPorAltura`, de `volumetric-light`.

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
- **Com o céu em arquivo,** use `HDRLoader` (`three/addons/loaders/HDRLoader.js`). `RGBELoader` é o nome antigo, já marcado como obsoleto.
- **Para ler os pixels com a função acima,** carregue com `.setDataType(THREE.FloatType)`. O padrão é half float, os números saem codificados, e no teste o sol foi parar a 80° do lugar.
