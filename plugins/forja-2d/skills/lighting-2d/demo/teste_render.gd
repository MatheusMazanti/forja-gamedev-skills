# render: forward_plus, gl_compatibility
extends SceneTree
# Mede pixels: luz no centro da tocha, alcance, sombra atrás da parede e lado iluminado do relevo.

const Caverna := preload("caverna.gd")
const TOCHA := Vector2(320, 180)
const ALCANCE := 160.0

var falhas := PackedStringArray()
var foto: Image

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	if not ok:
		falhas.append(caso)

func fotografar() -> void:
	for i in 3:
		await RenderingServer.frame_post_draw
	foto = root.get_texture().get_image()

## Claridade média, de 0 a 1, de um quadrado de 8 px em volta do ponto.
func luz(p: Vector2) -> float:
	var soma := 0.0
	for y in 8:
		for x in 8:
			soma += foto.get_pixelv(Vector2i(p) + Vector2i(x - 4, y - 4)).get_luminance()
	return soma / 64.0

func chapa(cor: Color, tamanho: Vector2i) -> ImageTexture:
	var img := Image.create(tamanho.x, tamanho.y, false, Image.FORMAT_RGBA8)
	img.fill(cor)
	return ImageTexture.create_from_image(img)

func por(textura: Texture2D, centro: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = textura
	s.position = centro
	root.add_child(s)
	return s

## Normal map de um telhado: metade esquerda virada para a esquerda, metade direita para a direita.
func telhado(tamanho: int) -> ImageTexture:
	var img := Image.create(tamanho, tamanho, false, Image.FORMAT_RGBA8)
	for y in tamanho:
		for x in tamanho:
			var n := Vector3(-0.7 if x < tamanho / 2 else 0.7, 0.0, 0.714)
			img.set_pixel(x, y, Color(n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, n.z * 0.5 + 0.5))
	return ImageTexture.create_from_image(img)

func _initialize() -> void:
	por(chapa(Color(0.5, 0.5, 0.5), Vector2i(640, 360)), TOCHA)
	await fotografar()
	var original := luz(TOCHA)

	var cena := Caverna.new()
	root.add_child(cena)
	cena.escurecer()
	await fotografar()
	var escuro := luz(TOCHA)
	exigir(escuro < original * 0.6 and escuro > 0.02, "a cena escurece sem virar preto", "%.3f para %.3f" % [original, escuro])

	var tocha: PointLight2D = cena.criar_tocha(ALCANCE)
	tocha.position = TOCHA
	await fotografar()
	exigir(luz(TOCHA) > escuro * 2.0, "a tocha ilumina onde ela está", "%.3f contra %.3f sem tocha" % [luz(TOCHA), escuro])
	var lados := [Vector2.LEFT, Vector2.RIGHT, Vector2.UP, Vector2.DOWN].map(func(d): return luz(TOCHA + d * 80.0))
	exigir(lados.max() - lados.min() < 0.02 and lados.min() > escuro * 1.3, "a luz fica centrada na tocha", "a 80 px, nos quatro lados: %.3f a %.3f" % [lados.min(), lados.max()])
	var perto := luz(TOCHA + Vector2(ALCANCE - 20.0, 0))
	var longe := luz(TOCHA + Vector2(ALCANCE + 8.0, 0))
	exigir(perto > escuro + 0.02 and absf(longe - escuro) < 0.01, "a luz acaba no alcance pedido", "a 140 px: %.3f; a 168 px: %.3f; sem tocha: %.3f" % [perto, longe, escuro])

	cena.criar_parede(Rect2(TOCHA + Vector2(40, -16), Vector2(16, 32)))
	await fotografar()
	var sombra := luz(TOCHA + Vector2(90, 0))
	var aberto := luz(TOCHA + Vector2(-90, 0))
	exigir(sombra < escuro + 0.02 and aberto > escuro * 1.3, "a parede projeta sombra", "atrás dela: %.3f; do outro lado, na mesma distância: %.3f" % [sombra, aberto])

	var pedra := chapa(Color(0.5, 0.5, 0.5), Vector2i(48, 48))
	var lisa := por(pedra, TOCHA + Vector2(-80, 0))
	await fotografar()
	var sem_relevo := luz(TOCHA + Vector2(-68, 0)) - luz(TOCHA + Vector2(-92, 0))
	lisa.texture = cena.com_relevo(pedra, telhado(48))
	await fotografar()
	var com_relevo := luz(TOCHA + Vector2(-68, 0)) - luz(TOCHA + Vector2(-92, 0))
	lisa.texture = cena.com_relevo(pedra, chapa(Color(0.5, 0.5, 1.0), Vector2i(48, 48)))
	await fotografar()
	var plano := luz(lisa.position)
	tocha.height = 0.0
	await fotografar()
	exigir(plano > escuro * 1.4 and luz(lisa.position) < escuro + 0.02, "a altura da luz acende o sprite com normal map", "%.3f com altura 24 e %.3f com 0; sem tocha: %.3f" % [plano, luz(lisa.position), escuro])
	exigir(com_relevo > sem_relevo + 0.1, "o relevo acende o lado virado para a tocha", "diferença entre os lados: %.3f sem normal map, %.3f com" % [sem_relevo, com_relevo])

	tocha.height = 24.0
	cena.criar_tocha(ALCANCE).position = TOCHA + Vector2(0, 200)
	var amostras := [[], [], []] # claridade perto de cada tocha, e a diferença entre as duas
	for i in 10:
		await create_timer(0.07).timeout
		await fotografar()
		var par := [luz(TOCHA + Vector2(-60, -60)), luz(TOCHA + Vector2(-60, 170))]
		for k in 3:
			amostras[k].append(par[k] if k < 2 else par[0] - par[1])
	var varia := amostras.map(func(a): return a.max() - a.min())
	exigir(varia.min() > 0.005, "com duas tochas, cada uma tremula no seu ritmo", "variação da primeira: %.3f; da segunda: %.3f; da diferença entre elas: %.3f" % varia)

	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
