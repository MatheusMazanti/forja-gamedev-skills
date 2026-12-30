# trecho: fase
extends TileMapLayer
# Monta a fase a partir do texto: "#" é chão com colisão, "." é vazio, e cada outra letra vira uma cena. Ponha em um nó TileMapLayer e preencha no Inspector.

@export var textura: Texture2D # o bloco do chão é o primeiro, no canto de cima à esquerda
@export var cenas: Dictionary[String, PackedScene] # letra e cena: "P" o herói, "o" a moeda. A origem da cena fica no pé, no meio do bloco
@export_multiline var mapa := "............\n............\n....##......\n############"

## Todos os problemas do mapa, com linha e coluna a partir de 1. Vazio quando está certo. Use também no teste da fase.
static func conferir(texto: String, letras: Array) -> String:
	var linhas := texto.strip_edges().split("\n")
	var erros := PackedStringArray()
	for y in linhas.size():
		if linhas[y].length() != linhas[0].length():
			erros.append("linha %d: tem %d letras, e a primeira tem %d" % [y + 1, linhas[y].length(), linhas[0].length()])
		for x in linhas[y].length():
			if linhas[y][x] not in ["#", "."] + letras:
				erros.append("linha %d, coluna %d: letra '%s' desconhecida" % [y + 1, x + 1, linhas[y][x]])
	return "\n".join(erros)

func _ready() -> void:
	var erros := conferir(mapa, cenas.keys())
	if erros:
		push_error("mapa de %s:\n%s" % [name, erros]) # sem isto, a letra trocada some da fase, e ninguém sabe por quê
		return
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
	var linhas := mapa.strip_edges().split("\n")
	for y in linhas.size():
		for x in linhas[y].length():
			if linhas[y][x] == "#":
				set_cell(Vector2i(x, y), 0, Vector2i.ZERO)
			elif linhas[y][x] in cenas:
				var objeto: Node2D = cenas[linhas[y][x]].instantiate()
				objeto.position = map_to_local(Vector2i(x, y)) + Vector2(0, m.y)
				add_child(objeto)
# fim: fase
