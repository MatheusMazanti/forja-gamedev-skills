# trecho: fase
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
# fim: fase
