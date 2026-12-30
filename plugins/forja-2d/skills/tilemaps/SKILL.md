---
name: tilemaps
description: Monta fases 2D em blocos com camadas, colisão, autotile e mapas em texto que o agente lê e escreve, com código de Godot testado. Use quando o personagem engancha entre blocos, aparecem linhas entre os tiles, o mapa é trabalhoso de editar, ou quando pedirem "tilemap", "tileset", "autotile", "Tiled", "LDtk" ou "fase 2D".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Tilemaps

Um mapa em blocos é uma tabela, e tabela é texto: o agente desenha uma fase inteira em caracteres, você ajusta no editor, e um teste confere se dá para terminar. É o formato de fase mais produtivo para trabalhar com IA.

## Quando usar

- Plataforma, vista de cima, tático, masmorra em grade.

**Não é esta skill:** o que pôr na fase e em que ritmo (`level-design`); gerar por semente (`procedural-generation`); desenhar os blocos (`pixel-art`).

## Peça assim

> Crie a **[fase 1]** em texto, com **[60×17]** blocos de 16 px: `#` chão, `.` vazio, `^` espinho, `o` moeda, `P` início, `F` fim. Respeite o alcance do pulo do meu controlador (vão normal de até 6 blocos). Gere o `TileMapLayer` no Godot 4.8 a partir do texto, com colisão, e teste sem janela que o personagem pousa e que existe caminho até `F`.

## Como fazer

1. **Separe em camadas:** fundo, terreno com colisão, enfeite da frente, objetos. Só uma colide.
2. **Escreva o mapa em texto** no repositório. Diferença de fase vira diferença de linha.
3. **Deixe o autotile** escolher cantos e bordas: 47 peças no conjunto completo, 16 no simples.
4. **Objetos não são blocos.** `P`, `o` e inimigos viram cenas.
5. **Colisão contínua.** Junte blocos vizinhos em retângulos grandes. O Godot junta sozinho, mas em pedaços de 16×16 blocos.
6. **Valide:** início e fim existem, há caminho, nenhum objeto dentro da parede.
7. **Varie:** 2 ou 3 versões do bloco mais comum, sorteadas por posição.

## Código

### Godot 4.8 (testado em `demo/teste.gd` e `demo/teste_render.gd`)

`TileMap` com camadas é o antigo; agora é um nó `TileMapLayer` por camada. Este script fica no nó que colide:

```gdscript demo/fase.gd#fase
extends TileMapLayer
# Monta a fase a partir do texto, com colisão. Ponha em um nó TileMapLayer e preencha a textura no Inspector.

@export var textura: Texture2D # o bloco do chão é o primeiro, no canto de cima à esquerda
@export_multiline var mapa := "............\n............\n....##......\n############"

func _ready() -> void:
	var bloco := Vector2i(16, 16)
	var fonte := TileSetAtlasSource.new()
	fonte.texture = textura
	fonte.texture_region_size = bloco
	fonte.create_tile(Vector2i.ZERO)
	tile_set = TileSet.new()
	tile_set.tile_size = bloco
	tile_set.add_physics_layer()  # estas duas linhas vêm antes do polígono: depois dele, o bloco fica sem colisão
	tile_set.add_source(fonte, 0)
	var dado := fonte.get_tile_data(Vector2i.ZERO, 0)
	var m := bloco / 2.0
	dado.add_collision_polygon(0)
	dado.set_collision_polygon_points(0, 0, PackedVector2Array([-m, Vector2(m.x, -m.y), m, Vector2(-m.x, m.y)])) # a origem é o centro do bloco
	physics_quadrant_size = 128   # em blocos: os vizinhos viram uma forma só. Com 16, o padrão, uma caixa ainda engancha nas divisas
	var linhas := mapa.split("\n")
	for y in linhas.size():
		for x in linhas[y].length():
			if linhas[y][x] == "#":
				set_cell(Vector2i(x, y), 0, Vector2i.ZERO)
```

O teste solta corpos sobre o degrau e sobre o chão e confere que eles pousam na altura exata. Depois empurra 24 caixas (`RigidBody2D`) por 120 blocos em linha reta e conta as que param sozinhas em uma emenda:

| `physics_quadrant_size` | Corpos de física | Caixas presas |
|---|---|---|
| 1, um corpo por bloco | 120 | 22 |
| 16, o padrão | 8 | 4 |
| 128, como no código | 1 | 0 |

O `CharacterBody2D`, com `move_and_slide()`, não enganchou em nenhum dos três. Trocar o retângulo por uma cápsula também resolve no valor padrão: nenhuma das 24 ficou presa. O preço do pedaço grande é que `get_coords_for_body_rid()` deixa de apontar o bloco exato da batida; use `local_to_map()` com o ponto de contato.

### Outras engines

Não executado aqui; confirme na sua versão.

- **Phaser e web:** exporte do Tiled em JSON, ou leia o texto direto.
- **Unity:** *Tilemap* com *Composite Collider 2D*, que junta os blocos, e *Rule Tile* para autotile.
- **Editores:** Tiled e LDtk salvam em JSON, que o agente também lê.

## Verifique

- Ande de ponta a ponta encostado no chão e nas paredes, e empurre uma caixa pelo mesmo caminho: nada engancha.
- Mude o zoom e ande: nenhuma linha entre os blocos.
- O caminho do início ao fim existe com o alcance real do pulo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs tilemaps`.

## Armadilhas

- **Linhas finas entre blocos:** a textura vizinha vaza quando o filtro é linear. No Godot 4.8 isso só acontece com `use_texture_padding` desligado na fonte do TileSet: medido com zoom quebrado, dá zero pixel vazado com ele ligado, que é o padrão, ou com o filtro *Nearest*. Em engine sem esse ajuste, repita a borda de cada bloco 1 a 2 px para fora no atlas.
- **Caixa ou inimigo com física engancha no chão plano:** é a emenda entre dois corpos. Suba o `physics_quadrant_size`, ou use cápsula no lugar do retângulo.
- **Mapa enorme em um nó só:** divida em salas e carregue as próximas.
- **Editar o mesmo mapa no texto e no editor** gera conflito. Escolha um como fonte.

## Skills vizinhas

`level-design` calcula vãos com o mesmo bloco. `pixel-art` fornece os desenhos. `procedural-generation` pode gerar o texto.
