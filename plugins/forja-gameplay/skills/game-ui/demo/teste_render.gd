extends SceneTree
# render: gl_compatibility
# mede: pixels
# O anel de foco aparece sobre fundo claro, médio e escuro? E uma cor trocada em um lugar só muda todos os botões?

const Tema := preload("res://demo/tema.gd")
var falhas: Array[String] = []

func confere(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, detalhe])

func contraste(a: Color, b: Color) -> float:
	var la := a.srgb_to_linear().get_luminance() + 0.05
	var lb := b.srgb_to_linear().get_luminance() + 0.05
	return maxf(la, lb) / minf(la, lb)

func foto() -> Image:
	for i in 3:
		await process_frame
	return root.get_texture().get_image()

func _initialize() -> void:
	await process_frame
	var fundo := ColorRect.new()
	fundo.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(fundo)
	var botoes: Array[Button] = []
	for i in 3:
		var b := Button.new()
		b.text = "Jogar"
		b.position = Vector2(60, 40 + i * 90)
		b.size = Vector2(200, 50)
		b.theme_type_variation = &"BotaoPerigo" if i == 2 else &""
		root.add_child(b)
		botoes.append(b)
	Tema.usar()
	for cor: Color in [Color.WHITE, Color("7f8c8d"), Color("ffc53d"), Color.BLACK]:
		fundo.color = cor
		for i in [0, 2]:
			botoes[i].grab_focus()
			var img: Image = await foto()
			var y := int(botoes[i].get_global_rect().get_center().y)
			var maior := 0.0
			for x in range(50, 61): # atravessa o anel, de fora para dentro do botão
				maior = maxf(maior, contraste(img.get_pixel(x, y), cor))
			confere(maior >= 3.0, "o anel de foco some no fundo", "fundo %s, contraste %.1f" % [cor.to_html(false), maior])
			var outro := img.get_pixel(57, int(botoes[1].get_global_rect().get_center().y))
			confere(contraste(outro, cor) < 1.2, "botão sem foco também tem anel", outro.to_html(false))
	var cores := Tema.CORES.duplicate()
	cores.botao = Color("00a000")
	Tema.usar(cores)
	fundo.color = Color.BLACK
	var img2: Image = await foto()
	for i in 2:
		var px := img2.get_pixelv(Vector2i(botoes[i].get_global_rect().position + Vector2(20, 8)))
		confere(px.g > 0.5 and px.r < 0.1, "um botão não seguiu a cor trocada no tema", "botão %d: %s" % [i, px.to_html(false)])
	for f in falhas:
		print("FALHOU: ", f)
	print("OK" if falhas.is_empty() else "%d falha(s)" % falhas.size())
	quit(0 if falhas.is_empty() else 1)
