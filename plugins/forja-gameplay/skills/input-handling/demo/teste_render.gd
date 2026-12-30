# render: gl_compatibility
extends SceneTree
# Conta os pixels que os controles de toque desenham: sem isso, um botão que funciona e ninguém vê passaria no teste.gd.

const Toque := preload("res://demo/toque.gd")

func _initialize() -> void:
	for acao in ["esquerda", "direita", "cima", "baixo", "pular"]:
		InputMap.add_action(acao, 0.2)
	root.add_child(Toque.new())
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
	if desenhado(foto, 0, tela.x / 2).pixels < 500: falhas.append("o analógico não apareceu embaixo do dedo")
	if not Input.is_action_pressed("pular"): falhas.append("a área do pulo não passa do desenho")
	print("OK" if falhas.is_empty() else "FALHOU: %s" % "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)

func encostar(dedo: int, onde: Vector2) -> void:
	var e := InputEventScreenTouch.new()
	e.index = dedo
	e.position = onde
	e.pressed = true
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
