---
name: frustum-culling
description: Evita desenhar o que está fora do campo de visão, corrigindo os casos em que o culling automático falha, como lote instanciado gigante, malha única e bounding box errada. Use quando olhar para o chão não melhora o FPS, objetos somem na borda da tela, ou quando pedirem "frustum culling" ou "não renderizar o que está atrás".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Frustum culling

Toda engine já descarta os objetos fora da câmera. Pedir para "ligar o frustum culling" não muda nada. O que falta, em geral, é dar a ele pedaços que possa descartar: um lote de 6 mil pedras é um objeto só, e aparece inteiro se uma única pedra estiver na tela.

## Quando usar

- O número de triângulos quase não muda quando a câmera gira.
- Há `InstancedMesh`, `MultiMesh` ou malha fundida cobrindo o mapa inteiro.
- Objetos somem com a câmera perto da borda deles.

**Não é esta skill:** o que está escondido fica na frente da câmera, atrás de uma parede (`occlusion-culling`).

## Peça assim

> O lote **[pedras]** tem **[6 mil]** instâncias em um único `InstancedMesh` e é desenhado inteiro em qualquer direção. Divida em células de **[25 m]**, cada uma com a própria bounding sphere. Procure `frustumCulled = false` esquecido e bounding sphere desatualizada no projeto. Informe triângulos e chamadas olhando para 4 direções, antes e depois. A imagem precisa ser idêntica.

## Como fazer

1. **Meça girando.** Registre triângulos em 4 direções. Se são quase iguais, o culling não está funcionando.
2. **Divida em células.** Pequena demais gera chamadas; grande demais não descarta nada. Comece com 1/4 a 1/6 da distância de visão.
3. **Confira os limites.** Quem se deforma no shader (bandeira, água, vento) ou é animado por ossos sai da caixa original. Aumente a caixa, com o maior deslocamento em metros, em vez de desligar o culling.
4. **Lembre das outras câmeras.** Sombra e reflexo têm o próprio frustum. Um objeto fora da tela ainda pode projetar sombra nela.
5. **Combine com distância máxima** para objetos pequenos.

## Código

### Three.js (testado na demo)

```js demo/demo.js#celulas
function criarLote(THREE, geo, mat, lista) {
  const im = new THREE.InstancedMesh(geo, mat, lista.length);
  lista.forEach((p, i) => { im.setMatrixAt(i, p.m); im.setColorAt(i, p.c); });
  return im; // o limite do lote é calculado sozinho no primeiro quadro, com as instâncias já no lugar
}

function dividirEmCelulas(itens, lado) {
  const celulas = new Map();
  for (const p of itens) {
    const k = `${Math.floor(p.x / lado)},${Math.floor(p.z / lado)}`;
    (celulas.get(k) ?? celulas.set(k, []).get(k)).push(p);
  }
  return [...celulas.values()];
}

/** Aumenta o limite de uma malha que o shader desloca até `metros` para fora da forma original. */
function darFolga(geometry, metros) {
  geometry.computeBoundingSphere(); // em geometria nova o limite é null até alguém calcular
  geometry.boundingSphere.radius += metros;
}
```

Uso, com `CELULA` em metros (25 na demo). Cada item guarda posição (`x`, `z`), matriz (`m`) e cor (`c`):

```js demo/demo.js#uso
for (const lista of dividirEmCelulas(itens, CELULA)) scene.add(criarLote(THREE, geo, mat, lista)); // um InstancedMesh por célula, cada um com o próprio limite
```

Para a bandeira que o vento leva até 7 m para o lado, `darFolga(bandeira.geometry, 7)`. Mexeu em uma instância com o jogo rodando? Refaça o limite do lote:

```js demo/demo.js#mover
lote.setMatrixAt(i, matriz);
lote.instanceMatrix.needsUpdate = true;
lote.computeBoundingSphere(); // sem isto o limite continua no lugar antigo, e a pedra some com ele
```

Na demo, com 6 mil pedras e uma bandeira: 1.080.386 triângulos viraram 298.286, as chamadas foram de 3 para 42 e nenhum pixel mudou. A bandeira, presa fora da tela, continua aparecendo de frente e deixa de ser desenhada de costas. `BatchedMesh` já faz o culling por instância, com `perObjectFrustumCulled` ligado por padrão.

### Godot 4 (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#celulas
func criar_lote(malha: Mesh, pontos: Array) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = malha
	mm.instance_count = pontos.size()
	for i in pontos.size():
		mm.set_instance_transform(i, Transform3D(Basis(), pontos[i]))
	var no := MultiMeshInstance3D.new()
	no.multimesh = mm
	return no

func dividir_em_celulas(malha: Mesh, pontos: Array) -> Array[MultiMeshInstance3D]:
	var celulas := {}
	for p: Vector3 in pontos:
		celulas.get_or_add(Vector2i(floori(p.x / CELULA), floori(p.z / CELULA)), []).append(p)
	var lotes: Array[MultiMeshInstance3D] = []
	for lista: Array in celulas.values():
		lotes.append(criar_lote(malha, lista))  # cada célula ganha a própria caixa, e o culling pode descartá-la
	return lotes
```

`CELULA` é o lado em metros (25.0 no teste). Com 2 mil caixas em volta da câmera, 24.000 triângulos viraram 9.228 sem mudar nenhum pixel, e zero olhando para o céu.

Malha deformada no shader e objeto pequeno ao longe:

```gdscript demo/teste_render.gd#caixa
bandeira.custom_aabb = AABB(Vector3(-0.5, -0.5, -0.5), Vector3(13, 1, 1))  # a forma original mais 12 m em X
```

```gdscript demo/teste_render.gd#distancia
no.visibility_range_end = 120.0          # distância máxima
no.visibility_range_end_margin = 10.0    # some a 130 m e volta a 110 m, sem piscar na fronteira
```

`extra_cull_margin` aumenta a caixa por igual em todos os lados, quando você não sabe a direção do deslocamento.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `Graphics.RenderMeshInstanced` descarta o lote inteiro pelos `worldBounds`; divida você mesmo. `Renderer.localBounds` ajusta limites de malha deformada.
- **Unreal:** *Hierarchical Instanced Static Mesh* divide sozinho. *Bounds Scale* aumenta a caixa de quem é deformado por material.

## Verifique

- Olhar para o céu derruba os triângulos para perto de zero: `renderer.info.render.triangles` no three.js, *Debugger → Monitors* no Godot.
- A imagem antes e depois é idêntica (0,000% de diferença na demo).
- Congele o frustum e saia dele com uma câmera livre: só deve existir o que a câmera congelada via.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs frustum-culling` e `node bancada/godot.mjs frustum-culling`.

## Armadilhas

- **`frustumCulled = false`** usado um dia para "consertar" objeto que sumia. O defeito era a caixa.
- **Céu, água infinita e partículas no shader** têm caixa falsa. Nesses casos, desligar é correto.
- **Células demais:** 2 mil células com 3 pedras trocam um problema de GPU por um de CPU.

## Skills vizinhas

`occlusion-culling` é o passo seguinte em cidade e interior. `level-of-detail` trata do que está visível e longe. `procedural-instancing` cria os lotes.
