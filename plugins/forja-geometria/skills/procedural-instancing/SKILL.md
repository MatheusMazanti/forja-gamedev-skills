---
name: procedural-instancing
description: Povoa ruas, florestas e fachadas com milhares de peças variadas em poucas chamadas de desenho, usando InstancedMesh ou MultiMesh e regras de distribuição. Use quando o cenário está vazio, há centenas de objetos iguais travando o jogo, ou quando pedirem "instancing", "MultiMesh", "espalhar árvores", "cidade cheia" ou "clonar".
metadata:
  forja-origem: reel
  forja-fontes: hover
  forja-verificacao: demo, godot
---

# Procedural instancing

A GPU recebe a malha uma vez e uma lista de posições, e desenha todas as cópias em uma chamada. Isso muda a economia do cenário: na demo, uma rua de 24 caixas ganhou cerca de 3 mil peças e só 4 chamadas. A parte difícil não é clonar, é fazer as cópias não parecerem cópias.

## Quando usar

- Repetição com variação: janelas, postes, árvores, pedras, letreiros, plateia.
- O cenário parece vazio e detalhar à mão não cabe no prazo.

**Não é esta skill:** poucas unidades de muitos formatos (`draw-call-batching`); decidir onde ficam ruas e salas (`procedural-generation`); árvores muito distantes (`billboard-impostors`).

## Peça assim

> Povoe **[a rua]** com peças instanciadas a partir de regras: janelas a cada **[1,16 m]** com 6% de falhas e 14% acesas, ar-condicionado em 20% delas, sacadas em 10%, um letreiro por prédio com chance de 75%. Varie cor, escala e giro por instância, com semente **[21]**. Um `InstancedMesh` por tipo de peça. Orçamento: **[4]** chamadas novas. Informe peças e chamadas.

## Como fazer

1. **Liste poucas peças boas.** De 4 a 8 tipos cobrem uma rua. Variedade vem da combinação.
2. **Escreva regras com motivo.** Janela segue o andar, lixo encosta na parede, árvore evita a estrada. Espalhar ao acaso parece erro.
3. **Quebre a grade.** Falhas de 5 a 10%, giro, escala de 0,8 a 1,3, cor variando de 10 a 20%.
4. **Evite sobreposição** com distância mínima (disco de Poisson), não com sorteio uniforme, que cria amontoados.
5. **Alinhe ao terreno:** altura e, em parte, a inclinação.
6. **Use semente.** A rua precisa ser igual no próximo carregamento e no computador do colega.
7. **Divida em células** se o conjunto passar do campo de visão. Um lote só é desenhado inteiro ou não é (`frustum-culling`).

## Código

### Three.js (testado na demo)

```js
const lote = new THREE.InstancedMesh(geo, material, total);
const o = new THREE.Object3D(), cor = new THREE.Color();
pecas.forEach((p, i) => {
  o.position.set(p.x, p.y, p.z); o.scale.set(p.sx, p.sy, p.sz); o.rotation.y = p.giro;
  o.updateMatrix();                    // Object3D fora da cena não se atualiza sozinho
  lote.setMatrixAt(i, o.matrix);
  lote.setColorAt(i, cor.set(p.cor));  // multiplica a cor do material: deixe-o branco
});
lote.instanceMatrix.needsUpdate = true;
lote.computeBoundingSphere();          // refaça sempre que mover instâncias
```

Em [demo/demo.js](demo/demo.js) há um acumulador, `criarLote`, que evita contar as peças antes.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
var mm := MultiMesh.new()
mm.transform_format = MultiMesh.TRANSFORM_3D
mm.use_colors = true        # defina formato e cores ANTES de instance_count
mm.mesh = malha
mm.instance_count = 500
for i in mm.instance_count:
	mm.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(0, rng.randf() * TAU, 0)), pos))
	mm.set_instance_color(i, Color(1, 1, 1) * rng.randf_range(0.8, 1.1))
no.multimesh = mm           # MultiMeshInstance3D
```

O material precisa de `vertex_color_use_as_albedo = true` para a cor aparecer.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `Graphics.RenderMeshInstanced` ou `RenderMeshIndirect`. Para objetos comuns, o SRP Batcher já resolve muito; meça antes.
- **Unreal:** *Hierarchical Instanced Static Mesh* e o PCG Framework para as regras. Com Nanite, instâncias já são agrupadas.

## Verifique

- As chamadas sobem uma por tipo de peça, não por peça.
- Olhe de longe por 5 segundos. Se achar o padrão, aumente falhas e variação.
- Recarregue: a mesma semente gera a mesma rua.
- Nenhuma peça flutua, atravessa outra ou bloqueia o caminho do jogador.

Demo: `node bancada/visual.mjs procedural-instancing`.

## Armadilhas

- **Peças somem ao virar a câmera:** `boundingSphere` calculada antes de posicionar.
- **Colisão:** instância é só imagem. Crie corpos físicos apenas perto do jogador.
- **Interagir com uma peça:** guarde o índice, esconda a instância (escala zero) e crie um objeto real no lugar.
- **Transparência em instâncias** não é ordenada. Use recorte por alfa.

## Skills vizinhas

`frustum-culling` define o tamanho das células. `procedural-generation` decide o mapa. `trim-sheets` dá o material único às peças.
