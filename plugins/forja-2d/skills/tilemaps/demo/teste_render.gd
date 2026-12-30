# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Um chão de blocos brancos, com vizinho vermelho no atlas, visto com zoom e posição quebrados. Conta os pixels que não
# são brancos: vermelho é o vizinho vazando, escuro é fresta entre os blocos.

const Fase := preload("fase.gd")

var cam := Camera2D.new()

func manchas() -> int:
	var soma := 0
	for olhar in [[1.0, 0.48], [1.37, 0.59], [2.0, 0.92], [2.63, 0.03]]:
		cam.zoom = Vector2.ONE * olhar[0]
		cam.position = Vector2(400 + olhar[1], 300.61)
		for i in 2:
			await process_frame
		await RenderingServer.frame_post_draw
		var foto := root.get_texture().get_image()
		for y in foto.get_height():
			for x in range(0, foto.get_width(), 3):
				soma += int(foto.get_pixel(x, y).g < 0.95)
	return soma

func _initialize() -> void:
	RenderingServer.set_default_clear_color(Color.BLACK)
	root.add_child(cam)
	var img := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	img.fill(Color.RED)
	img.fill_rect(Rect2i(0, 0, 16, 16), Color.WHITE)
	var fase := Fase.new()
	fase.textura = ImageTexture.create_from_image(img)
	fase.mapa = "\n".join(range(45).map(func(_y): return "#".repeat(60)))
	root.add_child(fase)
	fase.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	var normal := await manchas()
	fase.tile_set.get_source(0).use_texture_padding = false
	var sem_margem := await manchas()
	fase.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	var vizinho := await manchas()
	print("pixels fora da cor: %d com o filtro linear; %d sem use_texture_padding; %d sem ele e com filtro Nearest" % [normal, sem_margem, vizinho])
	var falhas: Array[String] = []
	if normal > 0:
		falhas.append("não há linha entre os blocos")
	if sem_margem < 1000 or vizinho > 0:
		falhas.append("a linha só aparece com filtro linear e sem use_texture_padding")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
