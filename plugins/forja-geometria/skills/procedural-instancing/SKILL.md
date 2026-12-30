---
name: procedural-instancing
description: Povoa rua, floresta e campo com milhares de peças em poucas chamadas, com InstancedMesh ou MultiMesh, e faz árvore, arbusto e capim por código. Use quando o cenário está vazio, peças iguais travam o jogo, ou quando pedirem "instancing", "MultiMesh", "vegetação", "grama", "cidade cheia" ou "clonar".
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
- Falta árvore, arbusto ou capim, e não há modelo: [references/vegetacao.md](references/vegetacao.md) faz os três por código, com vento.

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

O acumulador evita contar as peças antes. Crie um lote por tipo de peça, chame `por` para cada cópia e `construir` no fim. Para mexer em uma peça depois, use `moverPeca`:

```js demo/demo.js#lote
/** Acumula instâncias e cria um InstancedMesh por tipo de peça. */
export function criarLote(THREE, geo, material) {
  const itens = [], o = new THREE.Object3D(), cor = new THREE.Color();
  return {
    por(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, c = 0xffffff) { itens.push([x, y, z, sx, sy, sz, ry, c]); },
    total: () => itens.length,
    construir() {
      const lote = new THREE.InstancedMesh(geo, material, itens.length);
      itens.forEach(([x, y, z, sx, sy, sz, ry, c], i) => {
        o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry;
        o.updateMatrix();                // Object3D fora da cena não se atualiza sozinho
        lote.setMatrixAt(i, o.matrix);
        lote.setColorAt(i, cor.set(c));  // multiplica a cor do material: deixe-o branco
      });
      return lote;
    },
  };
}

/** Muda uma peça de lugar em um lote que já foi desenhado. */
export function moverPeca(lote, i, matriz) {
  lote.setMatrixAt(i, matriz);
  lote.instanceMatrix.needsUpdate = true; // sem isto, a placa de vídeo continua com a posição antiga
  lote.computeBoundingSphere();           // só a primeira conta é automática: sem refazer, o lote some quando o lugar antigo sai da tela
}
```

A rua completa está em [demo/demo.js](demo/demo.js).

### Vegetação por código, three.js e Godot (testado na demo)

![Campo com árvores, arbustos e capim feitos por código](demo/vegetacao.jpg)

Abra [references/vegetacao.md](references/vegetacao.md) para árvore de 204 triângulos, arbusto de 36 e tufo de capim de 9, com um material só, vento e a textura desenhada na hora.

### Godot 4 (testado em `demo/teste_render.gd`)

```gdscript demo/povoar.gd#povoar
static func povoar(malha: Mesh, posicoes: PackedVector3Array, semente: int) -> MultiMeshInstance3D:
	var rng := RandomNumberGenerator.new()
	rng.seed = semente
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true        # formato e cores ANTES de instance_count: depois, o Godot recusa a troca
	mm.mesh = malha
	mm.instance_count = posicoes.size()
	for i in posicoes.size():
		var giro := Basis.from_euler(Vector3(0, rng.randf() * TAU, 0))
		mm.set_instance_transform(i, Transform3D(giro, posicoes[i]))
		mm.set_instance_color(i, Color.WHITE * rng.randf_range(0.8, 1.0))
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true # sem isto, a cor por instância não aparece
	material.vertex_color_is_srgb = true       # sem isto, ela sai lavada no Forward+ e no Mobile, e certa no Compatibility
	var no := MultiMeshInstance3D.new()
	no.multimesh = mm
	no.material_override = material
	return no
```

Fora de ordem, o Godot recusa o formato 3D e as cores, mostra `Instance count must be 0` no console e as cópias não vão para o lugar. O teste desenha 500 cubos e confere cada posição na tela: eles custam a mesma chamada de um cubo só.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `Graphics.RenderMeshInstanced` ou `RenderMeshIndirect`. Para objetos comuns, o SRP Batcher já resolve muito; meça antes.
- **Unreal:** *Hierarchical Instanced Static Mesh* e o PCG Framework para as regras. Com Nanite, instâncias já são agrupadas.

## Verifique

- As chamadas sobem uma por tipo de peça, não por peça.
- Olhe de longe por 5 segundos. Se achar o padrão, aumente falhas e variação.
- Recarregue: a mesma semente gera a mesma rua.
- Nenhuma peça flutua, atravessa outra ou bloqueia o caminho do jogador.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs procedural-instancing` e, para o Godot, `node bancada/godot.mjs procedural-instancing`. O teste do Godot abre janela porque, sem ela, o Godot não guarda os dados das instâncias.

## Armadilhas

- **Metade das folhas sai preta:** com `side: DoubleSide`, o three.js vira a normal no verso da carta, e o Godot faz o mesmo com `cull_disabled`. Em copa com normal para fora, a folha vista pelas costas fica no escuro. No three.js, ponha `normal = nonPerturbedNormal = normalize(vNormal);` depois de `#include <normal_fragment_begin>`, por `onBeforeCompile`; no Godot, `if (!FRONT_FACING) { NORMAL = -NORMAL; }`. O código completo está em [references/vegetacao.md](references/vegetacao.md).
- **Peças somem ao virar a câmera:** elas mudaram de lugar depois do primeiro desenho, e a `boundingSphere` do lote ficou no lugar antigo. `moverPeca` refaz a conta.
- **Peça espelhada sai do avesso:** escala negativa em uma instância mostra as faces de dentro, no Godot e no three.js. Instancie uma malha já espelhada.
- **Colisão:** instância é só imagem. Crie corpos físicos apenas perto do jogador.
- **Interagir com uma peça:** guarde o índice, esconda a instância (escala zero) e crie um objeto real no lugar.
- **Transparência em instâncias** não é ordenada. Use recorte por alfa.

## Skills vizinhas

`frustum-culling` define o tamanho das células. `procedural-generation` decide o mapa. `trim-sheets` dá o material único às peças.
