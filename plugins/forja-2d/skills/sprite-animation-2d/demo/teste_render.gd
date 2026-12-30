# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Uma folha recortada rente (como o --trim do Aseprite), com um quadro magro e outro com a espada para a frente. O pé é magenta.
# Mede onde o pé cai na tela em cada jeito de virar, e quanto da cor do vizinho aparece com filtro linear e zoom quebrado.

const Folha := preload("folha.gd")
const Heroi := preload("heroi.gd")
const Boneco := preload("boneco.gd") # o desenho por código
const Morros := preload("morros.gd")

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
	s.free()
	await desenho_por_codigo()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)

const CHAO := 240
const LINHA := Color("0a000a")

func pintados(b: Node2D, cor: Color, area: Rect2) -> Array[Vector2i]: # pixels daquela cor. area: em unidades do boneco, a partir do pé
	var img := await foto()
	var lista: Array[Vector2i] = []
	var r := Rect2i(Vector2i(b.position + area.position * absf(b.scale.y)), Vector2i(area.size * absf(b.scale.y)))
	for y in range(r.position.y, r.end.y):
		for x in range(r.position.x, r.end.x):
			var p := img.get_pixel(x, y)
			if absf(p.r - cor.r) + absf(p.g - cor.g) + absf(p.b - cor.b) < 0.12:
				lista.append(Vector2i(x, y))
	return lista

func meio(pontos: Array[Vector2i]) -> float:
	var xs := pontos.map(func(p): return p.x)
	return (xs.min() + xs.max()) / 2.0 if xs else NAN

func desenho_por_codigo() -> void:
	RenderingServer.set_default_clear_color(Color.WHITE)
	var b := Boneco.new()
	b.contorno = LINHA
	b.position = Vector2(320, CHAO)
	b.scale = Vector2.ONE * 4.0
	root.add_child(b)
	b.set_process(false)
	var posar := func(ritmo: float, fase: float) -> void:
		b.ritmo = ritmo
		b.fase = fase
		b.t = 1.0
		b._posar()
		b.queue_redraw()
	posar.call(0.0, 0.0)
	var riscos := (await pintados(b, LINHA, Rect2(-4.5, -21, 11, 8))).size() # o meio do peito, com o braço por cima
	var volta := (await pintados(b, LINHA, Rect2(-14, -26, 28, 26))).size()
	print("linha escura no meio do peito: %d pixels; em volta do corpo: %d" % [riscos, volta])
	exigir(riscos == 0 and volta > 300, "a emenda entre as peças do boneco apareceu, ou ele ficou sem contorno")
	var claros := 0 # pixels entre o branco do fundo e o escuro da linha
	var tela := await foto()
	for y in range(80, 240):
		for x in range(240, 400):
			var c := tela.get_pixel(x, y)
			claros += int(c.s < 0.12 and c.v > 0.25 and c.v < 0.85)
	print("pixels de borda suave: ", claros)
	exigir(claros > 150, "a borda do boneco ficou serrilhada")

	var bota := Color("7f4e36")
	var direita := meio(await pintados(b, bota, Rect2(-15, -6, 30, 6))) - 319.5
	b.scale.x = -4.0
	var esquerda := meio(await pintados(b, bota, Rect2(-15, -6, 30, 6))) - 319.5
	b.scale.x = 4.0
	exigir(absf(direita + esquerda) <= 1.0, "virar o boneco tirou o pé do lugar (%.1f e %.1f)" % [direita, esquerda])
	var solas := []
	for i in 12:
		posar.call(1.0, i * TAU / 12.0)
		var ys := (await pintados(b, LINHA, Rect2(-20, -8, 40, 14))).map(func(p): return p.y)
		solas.append(ys.max() - CHAO)
	print("sola abaixo do chão, em 12 pontos da passada: ", solas)
	exigir(solas.min() >= 3 and solas.max() <= 6, "o pé do boneco flutuou ou afundou no chão") # 1,3 px de linha, ampliada 4 vezes
	posar.call(1.0, PI / 2.0)
	var frente := meio(await pintados(b, bota, Rect2(-20, -6, 40, 6)))
	posar.call(1.0, PI * 1.5)
	var atras := meio(await pintados(b, bota, Rect2(-20, -6, 40, 6)))
	print("em meia volta, o pé recua %.1f px, para %.1f px de chão" % [(frente - atras) / 4.0, PI / Boneco.PASSADA])
	exigir(absf((frente - atras) / 4.0 - PI / Boneco.PASSADA) < 1.0, "o pé do boneco patina")
	b.set_process(true)
	b.ritmo = 0.0
	b.no_ar = true
	b.vy = -0.6
	var no_ar := (await pintados(b, LINHA, Rect2(-20, 0, 40, 4))).size()
	exigir(no_ar == 0, "no ar, o boneco continuou com o pé no chão")
	b.free()

	# Fase com o chão em y = 0, ou acima dele: a altura do céu não pode sair dali.
	var no_zero := Morros.new()
	no_zero.montar({ ceu = ["#4aa8d8", "#a5e0e2", "#fff1c9"], morros = ["#b4dcd4", "#86c4b8", "#5a9f92"], nevoa = "#f7efcf" }, 0.0)
	exigir((no_zero.get_child(0).get_child(0).texture as GradientTexture2D).height == 256, "com o chão em y = 0, o céu ficou sem degradê")
	no_zero.free()

	# Morros: uma cor por fileira e a câmera andando. A mais longe é vermelha.
	var m := Morros.new()
	root.add_child(m)
	m.montar({ ceu = ["#000000", "#000000", "#000000"], morros = ["#ff0000", "#00ff00", "#0000ff"], nevoa = "#ff0000" }, 280.0, 640.0)
	var camera := Camera2D.new()
	root.add_child(camera)
	var topos := func(x: float) -> Array:
		camera.position = Vector2(320.0 + x, 180)
		var img := await foto()
		return [0, 2].map(func(canal): return range(0, 640, 4).map(func(cx):
			for y in 360:
				if img.get_pixel(cx, y)[canal] > 0.5:
					return y
			return 999))
	var inicio: Array = await topos.call(0.0)
	var longe: Array = await topos.call(2000.0) # a 5%, a de trás anda 100 px; a 30%, a da frente anda 600
	var pares := [0, 1].map(func(k): return range(0, 100).map(func(i): return [inicio[k][(i + [25, 150][k]) % 160], longe[k][i]]).filter(func(q): return q.max() < 999)) # onde nenhuma da frente tapa
	var erro := pares.map(func(lista): return lista.map(func(q): return absi(q[0] - q[1])).max() if lista.size() > 30 else 999)
	print("diferença da silhueta deslocada: %d px na de trás, %d px na da frente, em %d e %d colunas" % [erro[0], erro[1], pares[0].size(), pares[1].size()])
	exigir(erro.max() <= 2, "uma fileira de morros não andou no ritmo dela")
	var degrau := 0
	for x in [0.0, 5000.0, 123456.0]:
		var linha: Array = (await topos.call(x))[1]
		for i in range(1, 160):
			degrau = maxi(degrau, absi(linha[i] - linha[i - 1]))
	print("maior degrau entre colunas vizinhas da fileira da frente: %d px" % degrau)
	exigir(degrau <= 6, "apareceu emenda ou buraco nos morros")
	m.free()
	camera.free()
