---
name: roughness-maps
description: Varia o brilho dentro da mesma superfície para separar pista molhada de seca, gelo de borracha, metal gasto de tinta. Use quando tudo brilha igual, o molhado não parece molhado, o material parece plástico, ou quando pedirem "roughness", "rugosidade", "poça", "gelo", "polido", "gasto" ou "specular".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Roughness maps

Roughness controla o quanto o reflexo se espalha, de espelho (0) a giz (1). Um número único por material é o que mais denuncia gráfico amador, porque superfície de verdade tem trechos polidos, molhados e gastos lado a lado.

## Quando usar

- A cor e o relevo já convencem, mas a superfície inteira brilha igual.
- A cena pede água, gelo, óleo, ferrugem ou desgaste de uso.

**Não é esta skill:** o molhado precisa refletir o cenário de forma reconhecível (`planar-reflections`); a peça tem verniz sobre a tinta (`clear-coat`); nada reflete porque não há ambiente (`hdri-sky`).

## Peça assim

> Crie um roughness map para **[pista]** em **[arquivo]**. Áreas molhadas em **[0,06]**, secas entre **[0,78]** e **[0,92]**, com transição estreita, de **[5 cm]**, seguindo os pontos baixos do height map. Só no molhado, escureça a cor para **[0,6]** do valor; no seco, a cor não muda. Confirme que existe environment map na cena, senão o molhado fica escuro em vez de brilhar. Mostre antes e depois contra a luz.

## Como fazer

1. **Garanta algo para refletir.** O molhado brilha porque reflete o céu. Sem environment map, ele escurece: na demo, a poça passa de 1,72 para 0,44 vez a luz do seco. Resolva `hdri-sky` antes. Se a poça é informação de jogo, veja também *A poça escurece perto da câmera*.
2. **Escolha a causa.** Água fica no fundo, desgaste fica na quina, gordura fica onde a mão toca. Derive o mapa da mesma altura que gerou a normal.
3. **Faça a transição curta.** Borda de poça tem centímetros: na demo, 17 cm da água ao seco. Um degradê longo parece mancha de tinta, não água.
4. **Escureça a cor onde molha.** Material poroso molhado reflete menos luz difusa: multiplique a cor por 0,5 a 0,7 no molhado. Asfalto, terra e tecido escurecem; plástico e metal não.
5. **Alise a normal onde há poça.** A água cobre o grão. Reduza a força do normal map para perto de zero ali.
6. **Grave como dado linear**, no canal verde se for usar o pacote ORM (padrão glTF: R oclusão, G roughness, B metal).

## Código

### Three.js (testado na demo)

`altura` e `grao` são funções `(u, v) => 0 a 1` que se repetem. Se você já tem o height map da pista, leia dele; senão, estas servem:

```js demo/demo.js#ruido
/** Ruído que se repete sem emenda: u e v de 0 a 1, celulas inteiro, saída de 0 a 1. */
export function ruido(u, v, celulas, semente = 1) {
  const sorte = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(semente, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const x = u * celulas, y = v * celulas, i = Math.floor(x), j = Math.floor(y), suave = (t) => t * t * (3 - 2 * t), a = suave(x - i), b = suave(y - j);
  const canto = (di, dj) => sorte((i + di) % celulas, (j + dj) % celulas); // a última célula olha para a primeira: é o que fecha a emenda
  return (canto(0, 0) * (1 - a) + canto(1, 0) * a) * (1 - b) + (canto(0, 1) * (1 - a) + canto(1, 1) * a) * b;
}
/** Cinco oitavas dele: manchas grandes de borda irregular. Serve de altura para a poça. */
export const relevo = (u, v) => [0, 1, 2, 3, 4].reduce((s, o) => s + ruido(u, v, 4 << o, 11 + o) * 0.5 ** o, 0) / 1.9375;
```

```js demo/demo.js#pocas
const LIMITE = 0.47, BORDA = 0.06; // altura em que a água para e largura da transição
// altura e grao: funções (u, v) => 0 a 1. A poça fica onde a altura é baixa.
export function mapaDePocas(THREE, altura, grao, n = 512) {
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const seco = THREE.MathUtils.clamp((altura(x / n, y / n) - LIMITE) / BORDA, 0, 1); // 0 na água, 1 no asfalto
    const r = 0.06 + (0.72 + 0.14 * grao(x / n, y / n)) * seco; // água 0,06; asfalto de 0,78 a 0,92
    px.set([0, r * 255, 0, 255], (y * n + x) * 4); // o three.js lê roughness do canal VERDE
  }
  const mapa = new THREE.DataTexture(px, n, n);
  mapa.colorSpace = THREE.NoColorSpace; // é dado, não cor
  mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping;
  mapa.magFilter = THREE.LinearFilter;
  mapa.minFilter = THREE.LinearMipmapLinearFilter;
  mapa.generateMipmaps = true;
  mapa.anisotropy = 8;
  mapa.needsUpdate = true;
  return mapa;
}
```

```js demo/demo.js#uso
const mapa = mapaDePocas(THREE, relevo, (u, v) => ruido(u, v, 96));
mapa.repeat.set(2, 4); // quantas vezes o mapa cabe na pista: o mesmo da cor, senão a água sai do lugar
material.roughnessMap = mapa;
material.roughness = 1; // multiplica o mapa; deixar em 0,5 corta tudo pela metade
material.needsUpdate = true;
```

A demo muda só a roughness, para a diferença ser toda dela. Para aplicar os passos 4 e 5, use o mesmo valor `seco` como máscara na cor e na normal.

#### A poça escurece perto da câmera

Vista de longe, a água reflete muito e reflete o horizonte, que é claro. De perto o olhar desce, e as duas coisas pioram juntas: ela devolve perto de 4% da luz e reflete o alto do céu, que ao entardecer é escuro. O resultado é mais escuro que o asfalto, porque o passo 4 ainda baixou a cor dela. É o certo pela física e ruim para quem precisa desviar da poça. Medido na demo, com a câmera a 2,2 m do chão, luz da poça dividida pela do seco:

| Olhar, medido do chão | Distância | Água de verdade (4%) | `clarearAgua` em 0,2 | em 0,42 |
|---|---|---|---|---|
| 10° | 13 m | 4,40 | 5,88 | 7,92 |
| 20° | 6 m | 1,85 | 3,49 | 5,74 |
| 40° | 2,6 m | 0,78 | 1,95 | 3,56 |

```js demo/demo.js#agua-visivel
/** Faz a água refletir mais do que a de verdade, para a poça ser vista também de perto. forca: a fração refletida de frente; a física é 0,04. */
export function clarearAgua(material, forca = 0.2) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} água ${forca}`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor = material.specularColorBlended = mix(material.specularColor, vec3(${forca.toFixed(3)}), 1. - smoothstep(.1, .5, roughnessFactor)); // só onde o mapa diz água`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais diferentes dividem o mesmo shader
  material.needsUpdate = true;
}
```

```js demo/demo.js#uso-agua
clarearAgua(material, 0.2); // uma vez, depois de pôr o roughnessMap
```

Comece em 0,2 e suba até 0,42 se o alto do céu for quase preto. A função acha a água pela própria roughness e não toca no seco. O antes e o depois estão em [demo/poca-de-perto.jpg](demo/poca-de-perto.jpg). Com `planar-reflections` por cima, ela é dispensável: o shader de lá já soma uma parte fixa ao reflexo.

### Godot 4 (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#roughness
# mapa: textura com a roughness no canal verde, de 0 (espelho) a 1 (fosco)
func aplicar_roughness(material: StandardMaterial3D, mapa: Texture2D) -> void:
	material.roughness = 1.0 # multiplica a textura; deixar em 0,5 corta tudo pela metade
	material.roughness_texture = mapa
	material.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN # o padrão é o vermelho, que no ORM guarda a oclusão
```

No teste, com sol e céu, a faixa de água fica 1,5 vez mais clara que o asfalto contra a luz, e cada faixa sai igual à de um material de roughness fixa com o mesmo valor. O `mapa` pode ser o ORM do pacote inteiro: só o verde é lido aqui.

A poça de perto escurece do mesmo jeito: com céu de entardecer e o olhar a 40° do chão, ela fica com 0,7 a 0,8 da luz do asfalto. `metallic_specular` não resolve, porque vale para o material inteiro: em 1, o asfalto clareou 1,7 vez e a poça sumiu mais. O que resolve cabe nas texturas:

```gdscript demo/teste_render.gd#agua-visivel
# Poça que se vê também de perto. Na água, o material vira metal, e a cor passa a ser a força do reflexo em qualquer ângulo.
# cor: a textura de cor, com cinza 0,68 na água (0,42 em linear). orm: roughness no verde; no azul, 1 na água e 0 no seco
func clarear_agua(material: StandardMaterial3D, cor: Texture2D, orm: Texture2D) -> void:
	aplicar_roughness(material, orm)
	material.albedo_texture = cor
	material.albedo_color = Color.WHITE # multiplica a textura
	material.metallic = 1.0             # idem
	material.metallic_texture = orm
	material.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
```

Assim a poça ficou com 1,3 a 1,5 vez a luz do asfalto, que não mudou. Ela reflete 0,44 da luz do céu, perto dos 0,42 pedidos. O mesmo truque de metal serve em qualquer engine com ORM.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity (URP/HDRP Lit)** usa *smoothness*, o inverso: `smoothness = 1 - roughness`. No URP ela fica no alfa do mapa metálico ou da cor, conforme *Source*.
- **Unreal** lê *Roughness* direto. Desmarque *sRGB* na textura.

## Valores de partida

| Material | Roughness |
|---|---|
| Água parada, gelo liso | 0,02 a 0,08 |
| Metal polido | 0,1 a 0,25 |
| Tinta acetinada, couro | 0,35 a 0,55 |
| Asfalto seco, concreto | 0,75 a 0,95 |
| Borracha, tecido | 0,85 a 1,0 |

São pontos de partida. O three.js trata qualquer valor abaixo de 0,045 como 0,045 (`lights_physical_fragment.glsl.js`, na 0.188), então 0,02 e 0,04 dão a mesma imagem nele.

## Verifique

- Compare um ponto dentro da poça e outro no seco, antes e depois, olhando contra a luz. A poça clareia, porque reflete o céu, e o seco quase não muda (na demo, 1,47 e 0,92 vez a luz de antes). Se for o seco que clareia, o mapa está invertido.
- Veja o mapa sozinho, em tons de cinza. Se ele não conta onde está molhado ou gasto, a cena final também não vai contar.
- Olhe rente ao chão e depois de cima. Rente, a poça se destaca (na demo, 1,72 vez a luz do seco); de cima ela quase some (1,03), porque a água reflete muito pouco nesse ângulo. Se a diferença também some rente ao chão, falta roughness baixa ou falta céu.
- Procure áreas lisas mais escuras que o resto. Rente ao chão, é sinal de environment map ausente. Só perto da câmera, é a água de verdade sob céu escuro: decida se o jogo precisa vê-la.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs roughness-maps` e `node bancada/godot.mjs roughness-maps`.

## Armadilhas

- **Mapa salvo como sRGB:** 0,5 vira 0,21 e tudo fica brilhante demais.
- **Mapa de *smoothness* usado como roughness:** o seco brilha e o molhado fica fosco. Inverta o mapa.
- **Cintilação em superfície lisa com normal forte:** ligue primeiro os mipmaps do normal map. Se sobrar, reduza o `normalScale` ou suba a roughness mínima para 0,1 a 0,2. Medido em uma esfera de metal girando devagar: ao longe, 8,6% dos pixels piscam sem mipmaps e nenhum com eles; de perto, os 0,06% que sobram caem para 0,01% com 0,1 e somem com 0,2. No three.js, 0,05 não resolve, porque ele já segura em 0,045.
- **`roughness = 0` cravado** em engine sem limite mínimo: a luz pontual vira um ponto menor que um pixel e pisca. O three.js já segura em 0,045.

## Skills vizinhas

`normal-maps` fornece a altura. `planar-reflections` usa este mapa como máscara do espelho, com a linha de shader que lê o verde. `pbr-textures` empacota roughness com oclusão e metal.
