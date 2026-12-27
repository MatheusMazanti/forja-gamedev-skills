---
name: draw-call-batching
description: Junta centenas de objetos em poucas chamadas de desenho com BatchedMesh, instancing, fusão de malhas e material compartilhado. Use quando há muitos objetos pequenos e a CPU é o gargalo, o contador de draw calls está alto, ou quando pedirem "batching", "draw calls", "juntar malhas" ou "reduzir chamadas".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo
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
| Mesma malha, muitas cópias | instancing | culling por cópia |
| Malhas diferentes, mesmo material, podem se mover | `BatchedMesh` | capacidade fixa na criação |
| Cenário parado, mesmo material | fundir malhas | mover ou esconder uma peça |
| Sprites 2D | atlas de textura | tamanho máximo do atlas |

4. **Agrupe por região**, não o mapa inteiro, para o culling continuar funcionando.
5. **Deixe fora** o que é interativo, animado por ossos ou transparente.

## Código

### Three.js (testado na demo)

```js
const vert = geos.reduce((s, g) => s + g.attributes.position.count, 0);
const ind = geos.reduce((s, g) => s + g.index.count, 0);
const lote = new THREE.BatchedMesh(objetos.length, vert, ind, material); // capacidade: objetos, vértices, índices
const ids = geos.map((g) => lote.addGeometry(g));    // cada formato entra uma vez
for (const o of objetos) {
  o.updateMatrix();
  const i = lote.addInstance(ids[o.userData.g]);     // cada objeto aponta para um formato
  lote.setMatrixAt(i, o.matrix);
  lote.setColorAt(i, o.material.color);
}
scene.add(lote);
// depois: lote.setVisibleAt(i, false), lote.setMatrixAt(i, m), lote.deleteInstance(i)
```

Na demo, 784 chamadas viraram 2, com imagem idêntica. Todas as geometrias precisam ter os mesmos atributos. O `BatchedMesh` usa a extensão `WEBGL_multi_draw`; onde ela falta, o navegador volta a fazer uma chamada por item.

Cenário parado: `mergeGeometries(listaDeGeometrias)` de `three/addons/utils/BufferGeometryUtils.js`, com `applyMatrix4` antes.

### Godot, Unity e Unreal (não executado aqui; confirme na sua versão)

- **Godot 4.8:** o Forward+ e o Mobile agrupam sozinhos malhas idênticas com o mesmo material; em 2D, itens que dividem textura são agrupados. Compartilhe `Mesh` e `Material` como recurso, sem duplicar por nó. Para o resto, `MultiMesh`.
- **Unity URP:** o SRP Batcher agrupa por shader, não por material, e barateia cada chamada em vez de reduzir o número. Usar `MaterialPropertyBlock` tira o objeto dele. *Static Batching* funde o que está marcado como estático.
- **Unreal:** *Merge Actors* e instâncias; com Nanite, o problema quase some para malhas estáticas.

## Verifique

- As chamadas caem para perto do número de materiais por região.
- A imagem é idêntica (0,000% na demo).
- O tempo de CPU cai. Se não cair, o gargalo era outro: volte à triagem.
- Mover um objeto do lote continua funcionando.

Demo: `node bancada/visual.mjs draw-call-batching`.

## Armadilhas

- **Fundir a cidade em uma malha:** uma chamada, com todos os triângulos em todo quadro.
- **Material clonado por objeto:** `material.clone()` em laço destrói o agrupamento.
- **Contar errado:** sombra e reflexo multiplicam as chamadas. Meça o quadro inteiro.
- **Memória:** cada malha fundida guarda uma cópia da geometria; instancing não.

## Skills vizinhas

`trim-sheets` cria o material único. `frustum-culling` define a região. `object-pooling` cuida do que nasce e morre.
