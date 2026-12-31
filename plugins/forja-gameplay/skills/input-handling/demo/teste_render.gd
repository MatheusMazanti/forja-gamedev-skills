# render: gl_compatibility
extends SceneTree
# mede: pixels, entrada
# Conta os pixels que os controles de toque desenham: sem isso, um botão que funciona e ninguém vê passaria no teste.gd.

const Toque := preload("res://demo/toque.gd")

func _initialize() -> void:
	for acao in ["esquerda", "direita", "cima", "baixo", "pular"]:
		InputMap.add_action(acao, 0.2)
	var toque := Toque.new()
	root.add_child(toque)
	var falhas: Array[String] = []

	var foto := await fotografar()
	var tela := Vector2(foto.get_size())
	var botao := desenhado(foto, tela.x / 2, tela.x)
	print("botão de pulo: %d pixels em %s" % [botao.pixels, botao.area])
	if botao.pixels < 2000: falhas.append("o botão de pulo não aparece na tela: %d pixels" % botao.pixels)
	if desenhado(foto, 0, tela.x / 2).pixels > 0: falhas.append("o analógico apareceu sem dedo na tela")

	# Encosta logo fora da borda do desenho: tem de valer, porque o dedo cobre o botão e erra o alvo.
	var fora := Vector2(botao.area.position.x - tela.y * 0.02, botao.area.get_center().y)
	encostar(0, Vector2(tela.x * 0.2, tela.y * 0.6))
	encostar(1, fora)
	foto = await fotografar()
	var analogico := desenhado(foto, 0, tela.x / 2)
	print("analógico: %d pixels, com o centro a %.0f px do dedo" % [analogico.pixels, analogico.area.get_center().distance_to(tela * Vector2(0.2, 0.6))])
	if analogico.pixels < 500 or analogico.area.get_center().distance_to(tela * Vector2(0.2, 0.6)) > 5.0: falhas.append("o analógico não apareceu embaixo do dedo")
	if not Input.is_action_pressed("pular"): falhas.append("a área do pulo não passa do desenho")
	soltar(0, Vector2(tela.x * 0.2, tela.y * 0.6))
	soltar(1, fora)
	# É a textura que põe a área de toque no centro do desenho. Sem ela, o círculo fica em volta do canto do botão.
	for no in toque.get_children():
		if no is TouchScreenButton:
			no.texture_normal = null
	foto = await fotografar()
	var sem_textura: int = desenhado(foto, tela.x / 2, tela.x).pixels
	var aciona := []
	for onde: Vector2 in [botao.area.get_center(), botao.area.position]:
		encostar(1, onde)
		await fotografar()
		aciona.append(Input.is_action_pressed("pular"))
		soltar(1, onde)
		await fotografar()
	print("sem textura: %d pixels; o toque no centro aciona o pulo: %s; no canto: %s" % [sem_textura, aciona[0], aciona[1]])
	if sem_textura > 0 or aciona != [false, true]: falhas.append("sem textura, o botão deveria ficar invisível e com a área de toque no canto")
	print("OK" if falhas.is_empty() else "FALHOU: %s" % "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)

func soltar(dedo: int, onde: Vector2) -> void:
	encostar(dedo, onde, false)

func encostar(dedo: int, onde: Vector2, apertou := true) -> void:
	var e := InputEventScreenTouch.new()
	e.index = dedo
	e.position = onde
	e.pressed = apertou
	Input.parse_input_event(e)

func fotografar() -> Image:
	for i in 3:
		await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

## Quantos pixels diferem do fundo entre duas colunas, e o retângulo que ocupam.
func desenhado(foto: Image, de: float, ate: float) -> Dictionary:
	var fundo := foto.get_pixel(0, 0)
	var pixels := 0
	var area := Rect2()
	for y in foto.get_height():
		for x in range(int(de), int(ate)):
			if not foto.get_pixel(x, y).is_equal_approx(fundo):
				var p := Rect2(x, y, 1, 1)
				area = p if pixels == 0 else area.merge(p)
				pixels += 1
	return {"pixels": pixels, "area": area}
