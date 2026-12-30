---
name: draw-call-batching
description: Junta centenas de objetos em poucas chamadas de desenho com BatchedMesh, instancing, fusão de malhas e material compartilhado. Use quando há muitos objetos pequenos e a CPU é o gargalo, o contador de draw calls está alto, ou quando pedirem "batching", "draw calls", "juntar malhas" ou "reduzir chamadas".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Draw call batching

Cada chamada de desenho tem um custo fixo na CPU, não importa se são 10 ou 10 mil triângulos. Mil caixas soltas custam mil vezes esse preço. Agrupar resolve quando a CPU é o gargalo; se o limite é a GPU, não muda o FPS.

## Quando usar

- `performance-triage` apontou chamadas demais.
- Muitos objetos dividem, ou poderiam dividir, o mesmo material.

**Não é esta skill:** o mesmo objeto repetido com variação (`procedural-instancing`); cada peça com textura própria (`trim-sheets` primeiro, para haver um material comum).

## Peça assim

> A cena **[mercado]** gasta **[784]** chamadas com **[900]** objetos de **[3]** formatos e 6 cores, todos com o mesmo tipo de material. Agrupe em `BatchedMesh`, com a cor por instância. Os objetos que o jogador pega continuam individuais. A imagem precisa ficar idêntica. Mostre as chamadas antes e depois.

## Como fazer

1. **Conte por causa.** Agrupe os objetos por material. O número de materiais é o piso de chamadas.
2. **Unifique materiais.** Seis cores do mesmo plástico são um material com cor por instância.
3. **Escolha a forma de agrupar:**

| Situação | Técnica | O que se perde |
|---|---|---|
| Mesma malha, muitas cópias | instancing (`InstancedMesh`, `MultiMesh`) | culling por cópia |
| Malhas diferentes, mesmo material, podem se mover | `BatchedMesh` | não cresce sozinho; redimensione com `setInstanceCount` e `setGeometrySize` |
| Cenário parado, mesmo material | fundir malhas | mover ou esconder uma peça |
| Sprites 2D | atlas de textura | tamanho máximo do atlas |

4. **Agrupe por região**, não o mapa inteiro, para o culling continuar funcionando.
5. **Deixe fora** o que é interativo, animado por ossos ou transparente.

## Código

### Three.js (testado na demo)

`geos` são os três formatos e `objetos`, as 900 malhas soltas. Cada malha guarda em `userData.g` o número do formato dela. As malhas estão presas direto na cena; dentro de um grupo, use `matrixWorld` no lugar de `matrix`.

```js demo/demo.js#lote
const vert = (lista) => lista.reduce((s, g) => s + g.attributes.position.count, 0);
const ind = (lista) => lista.reduce((s, g) => s + g.index.count, 0);
const [caixa, cilindro, cone] = geos;
const lote = new THREE.BatchedMesh(256, vert([caixa, cilindro]), ind([caixa, cilindro]), material); // capacidade inicial: objetos, vértices, índices
const ids = [caixa, cilindro].map((g) => lote.addGeometry(g)); // cada formato entra uma vez
lote.setGeometrySize(vert(geos), ind(geos));                   // chegou um formato novo: abra espaço antes de adicionar
ids.push(lote.addGeometry(cone));
for (const o of objetos) {
  if (lote.instanceCount === lote.maxInstanceCount) lote.setInstanceCount(lote.maxInstanceCount * 2); // não cresce sozinho: addInstance daria erro
  o.updateMatrix();
  const i = lote.addInstance(ids[o.userData.g]);               // cada objeto aponta para um formato
  lote.setMatrixAt(i, o.matrix);
  lote.setColorAt(i, o.material.color);
  scene.remove(o);
}
scene.add(lote);
```

Na demo, 784 chamadas viraram 2, com imagem idêntica, e o lote cresceu de 256 para 1.024 lugares. Redimensionar copia os dados para um espaço novo: dobre a capacidade em vez de crescer de um em um, e já crie com o tamanho certo quando souber a conta. Todas as geometrias precisam ter os mesmos atributos: `addGeometry` recusa a que vier sem UV, por exemplo. O `BatchedMesh` usa a extensão `WEBGL_multi_draw`; onde ela falta, o navegador volta a fazer uma chamada por item.

Depois de pronto, com `i` e `j` devolvidos por `addInstance`:

```js demo/demo.js#mexer
lote.setMatrixAt(i, m);        // move
lote.setVisibleAt(i, false);   // esconde, sem sair do lote
lote.deleteInstance(j);        // tira do lote: a próxima addInstance usa este lugar
```

Cenário parado, com `mergeGeometries` de `three/addons/utils/BufferGeometryUtils.js`:

```js demo/demo.js#fundir
const pecas = objetos.map((o) => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); }); // a posição de cada peça vai para os vértices
const fundida = new THREE.Mesh(mergeGeometries(pecas), material);
```

### Godot 4 (testado em `demo/teste_render.gd`)

Só o Forward+ agrupa sozinho malhas iguais. No Mobile e no Compatibility, que são os de celular e web, use `MultiMesh`. Medido no 4.8 com 200 cubos da mesma `Mesh` e do mesmo `Material`:

| Método de render | 200 `MeshInstance3D` | 1 `MultiMesh` |
|---|---|---|
| Forward+ | 1 chamada | 1 |
| Mobile | 200 chamadas | 1 |
| Compatibility | 200 chamadas | 1 |

```gdscript demo/teste_render.gd#agrupar
func agrupar(nos: Array[MeshInstance3D]) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D  # antes de instance_count
	mm.mesh = nos[0].mesh.duplicate()  # a troca de material abaixo não pode chegar aos outros nós que usam esta malha
	for s in mm.mesh.get_surface_count():
		mm.mesh.surface_set_material(s, nos[0].get_active_material(s))  # o MultiMesh não enxerga o material posto no nó
	mm.instance_count = nos.size()
	for i in nos.size():
		mm.set_instance_transform(i, nos[i].global_transform)
		nos[i].queue_free()
	var lote := MultiMeshInstance3D.new()
	lote.multimesh = mm
	return lote
```

Passe só nós com a mesma `Mesh` e o mesmo material, já dentro da cena: o lote inteiro sai com a malha e o material do primeiro, estejam eles na malha ou no nó. A função apaga os nós e devolve o lote; ponha-o na cena com `add_child`, em um pai na origem.

Compartilhe `Mesh` e `Material` como recurso: com um material duplicado por nó, nem o Forward+ agrupa (200 chamadas no mesmo teste). Em 2D, os três métodos agrupam sozinhos sprites da mesma textura.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** o SRP Batcher agrupa por shader, não por material, e barateia cada chamada em vez de reduzir o número. Usar `MaterialPropertyBlock` tira o objeto dele. *Static Batching* funde o que está marcado como estático.
- **Unreal:** *Merge Actors* e instâncias; com Nanite, o problema quase some para malhas estáticas.

## Verifique

- As chamadas caem para perto do número de materiais por região: `renderer.info.render.calls` no three.js, *Debugger → Monitors* no Godot.
- A imagem é idêntica (0,000% na demo).
- O tempo de CPU cai. Se não cair, o gargalo era outro: volte à triagem.
- Mova, esconda e tire um objeto do lote. Os outros não podem mudar.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs draw-call-batching` e `node bancada/godot.mjs draw-call-batching`.

## Armadilhas

- **Fundir a cidade em uma malha:** uma chamada, com todos os triângulos em todo quadro.
- **Material clonado por objeto:** `material.clone()` em laço destrói o agrupamento.
- **Contar errado:** sombra e reflexo multiplicam as chamadas. Meça o quadro inteiro.
- **Memória:** cada malha fundida guarda uma cópia da geometria; instancing não.

## Skills vizinhas

`trim-sheets` cria o material único. `frustum-culling` define a região. `object-pooling` cuida do que nasce e morre.
