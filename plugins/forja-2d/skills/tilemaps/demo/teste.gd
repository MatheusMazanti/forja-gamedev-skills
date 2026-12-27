extends SceneTree
# Cria um TileSet com colisão por código, desenha um chão a partir de texto e confere que um corpo pousa nele.

const MAPA := ["............", "............", "....##......", "############"]

func _initialize() -> void:
	var img := Image.create(16, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color.WHITE)
	var fonte := TileSetAtlasSource.new()
	fonte.texture = ImageTexture.create_from_image(img)
	fonte.texture_region_size = Vector2i(16, 16)
	fonte.create_tile(Vector2i.ZERO)
	var tiles := TileSet.new()
	tiles.tile_size = Vector2i(16, 16)
	tiles.add_physics_layer() # antes de acrescentar a fonte e definir polígonos
	tiles.add_source(fonte, 0)
	var dado := fonte.get_tile_data(Vector2i.ZERO, 0)
	dado.add_collision_polygon(0)
	dado.set_collision_polygon_points(0, 0, PackedVector2Array([Vector2(-8, -8), Vector2(8, -8), Vector2(8, 8), Vector2(-8, 8)]))
	var camada := TileMapLayer.new()
	camada.tile_set = tiles
	for y in MAPA.size():
		for x in MAPA[y].length():
			if MAPA[y][x] == "#":
				camada.set_cell(Vector2i(x, y), 0, Vector2i.ZERO)
	root.add_child(camada)
	var corpo := CharacterBody2D.new()
	var forma := CollisionShape2D.new()
	forma.shape = RectangleShape2D.new()
	forma.shape.size = Vector2(10, 10)
	corpo.add_child(forma)
	corpo.position = Vector2(80, 0) # em cima do degrau de duas peças
	root.add_child(corpo)
	for i in 120:
		await physics_frame
		corpo.velocity.y += 10
		corpo.move_and_slide()
	var ok := camada.get_used_cells().size() == 14 and corpo.is_on_floor() and absf(corpo.position.y - 27) < 0.5
	ok = ok and camada.local_to_map(Vector2(80, 40)) == Vector2i(5, 2)
	print("OK" if ok else "FALHOU: %s células, y=%.2f" % [camada.get_used_cells().size(), corpo.position.y])
	quit(0 if ok else 1)
