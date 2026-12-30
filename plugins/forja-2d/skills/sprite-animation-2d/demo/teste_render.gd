# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Uma folha recortada rente (como o --trim do Aseprite), com um quadro magro e outro com a espada para a frente. O pé é magenta.
# Mede onde o pé cai na tela em cada jeito de virar, e quanto da cor do vizinho aparece com filtro linear e zoom quebrado.

const Folha := preload("folha.gd")
const Heroi := preload("heroi.gd")

var falhas: Array[String] = []

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func foto() -> Image:
	for i in 2:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func achar(cor: Color) -> Rect2i: # caixa dos pixels daquela cor
	var img := await foto()
	var r := Rect2i()
	for y in range(100, 260):
		for x in range(200, 440):
			var p := img.get_pixel(x, y)
			if absf(p.r - cor.r) + absf(p.g - cor.g) + absf(p.b - cor.b) < 0.1:
				r = Rect2i(x, y, 1, 1) if r.size == Vector2i.ZERO else r.merge(Rect2i(x, y, 1, 1))
	return r

func _initialize() -> void:
	await process_frame
	RenderingServer.set_default_clear_color(Color.BLACK)
	var img := Image.create(64, 32, false, Image.FORMAT_RGBA8)
	img.fill_rect(Rect2i(0, 0, 10, 20), Color.WHITE)     # quadro magro: corpo de 10 px
	img.fill_rect(Rect2i(0, 18, 10, 2), Color.MAGENTA)   # o pé
	img.fill_rect(Rect2i(10, 0, 24, 20), Color.WHITE)    # quadro do golpe: o mesmo corpo e 14 px de espada
	img.fill_rect(Rect2i(20, 0, 14, 20), Color.WEB_GREEN)
	img.fill_rect(Rect2i(10, 18, 10, 2), Color.MAGENTA)
	var quadro := func(x: int, w: int): return { frame = { x = x, y = 0, w = w, h = 20 }, spriteSourceSize = { x = 11, y = 4, w = w, h = 20 }, sourceSize = { w = 40, h = 24 }, duration = 100 }
	var json := { frames = [quadro.call(0, 10), quadro.call(10, 24)], meta = { frameTags = [{ name = "parado", from = 0, to = 0, direction = "forward" }, { name = "golpe", from = 1, to = 1, direction = "forward" }] } }
	var sf := Folha.do_aseprite(ImageTexture.create_from_image(img), json)
	var h := Heroi.new()
	h.sprite_frames = sf
	h.ancora = Vector2(16, 24)
	h.position = Vector2(320, 200)
	h.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	root.add_child(h)
	await process_frame
	h.set_process_internal(false)

	var pes := {}
	for nome in [&"parado", &"golpe"]:
		for esquerda in [false, true]:
			h.animation = nome
			h.postura(esquerda)
			pes["%s %s" % [nome, "esquerda" if esquerda else "direita"]] = await achar(Color.MAGENTA)
	print("pé pela âncora: ", pes)
	exigir(pes.values().all(func(r): return r == Rect2i(315, 198, 10, 2)), "o pé saiu do lugar ao virar ou ao golpear")
	h.postura(true, Vector2(1.2, 0.8))
	var achatado := await achar(Color.MAGENTA)
	exigir(achatado.end.y == 200 and achatado.size.x == 12 and absi(achatado.get_center().x - 320) <= 1, "achatar tirou o pé do chão, ou não alargou o corpo (%s)" % achatado)

	# Os dois jeitos comuns, para o texto: nó centralizado com offset e flip_h, e quadro sem a margem do recorte
	h.postura(false)
	h.animation = &"golpe"
	h.flip_h = true
	var com_flip := await achar(Color.MAGENTA)
	h.flip_h = false
	h.centered = true
	h.offset = Vector2(0, -12)
	var centros := []
	for i in 2:
		h.animation = [&"parado", &"golpe"][i]
		sf.get_frame_texture(h.animation, 0).margin = Rect2()
		centros.append((await achar(Color.MAGENTA)).get_center().x)
	print("flip_h com offset: o pé anda %d px; centralizado e sem a margem do recorte: %d px" % [com_flip.position.x - 315, centros[1] - centros[0]])
	exigir(com_flip.position.x != 315 and centros[0] != centros[1], "o jeito comum também acertou o pé, e o aviso do texto está errado")
	h.free()

	# Sangria: um quadro branco colado em um vizinho vermelho
	img = Image.create(32, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color.RED)
	img.fill_rect(Rect2i(0, 0, 16, 16), Color.WHITE)
	var s := Sprite2D.new()
	s.texture = Folha.recorte(ImageTexture.create_from_image(img), Rect2(0, 0, 16, 16))
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	s.position = Vector2(320.4, 180.3)
	s.scale = Vector2.ONE * 5.37
	root.add_child(s)
	var sangria := []
	for vez in 2: # como a skill monta, e depois sem o filter_clip
		if vez == 1:
			s.texture.filter_clip = false
		var tela := await foto()
		var n := 0
		for y in range(150, 210):
			for x in range(340, 380):
				var p := tela.get_pixel(x, y)
				n += int(p.r > 0.3 and p.g < p.r * 0.9)
		sangria.append(n)
	print("pixels com a cor do vizinho: %d com filter_clip, %d sem" % sangria)
	exigir(sangria[0] == 0, "a cor do quadro vizinho vazou")
	exigir(sangria[1] > 50, "sem filter_clip também não vazou, e o aviso do texto está errado")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
