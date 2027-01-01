# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Luz no centro da tocha, alcance, sombra atrás da parede e lado iluminado do relevo e tremor.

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

## Vermelho dividido por azul: acima de 1 é quente, abaixo de 1 é frio.
func tom(p: Vector2) -> float:
	var c := foto.get_pixelv(Vector2i(p))
	return c.r / c.b

## Pixels da borda da sombra, 90 px à direita da tocha: nem no escuro nem na luz.
func borda() -> int:
	var linha := range(120).map(func(y): return foto.get_pixel(int(TOCHA.x) + 90, int(TOCHA.y) - 100 + y).get_luminance())
	var claro: float = linha.slice(20, 60).max()
	var escuro: float = linha.min()
	return linha.slice(40, 100).filter(func(v): return v > lerpf(escuro, claro, 0.1) and v < lerpf(escuro, claro, 0.8)).size()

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
	var hud := CanvasLayer.new() # a vida do jogador, com a mesma cor do cenário
	root.add_child(hud)
	var vida := por(chapa(Color(0.5, 0.5, 0.5), Vector2i(32, 32)), Vector2(40, 40))
	await fotografar()
	var no_mundo := luz(vida.position)
	vida.reparent(hud)
	await fotografar()
	exigir(no_mundo < original * 0.6 and absf(luz(vida.position) - original) < 0.01, "a interface em um CanvasLayer não escurece", "%.3f no mundo e %.3f no CanvasLayer; original: %.3f" % [no_mundo, luz(vida.position), original])
	exigir(escuro < original * 0.6 and escuro > 0.02, "a cena escurece sem virar preto", "%.3f para %.3f" % [original, escuro])

	var tocha: PointLight2D = cena.criar_tocha(ALCANCE)
	tocha.position = TOCHA
	await fotografar()
	exigir(luz(TOCHA) > escuro * 2.0, "a tocha ilumina onde ela está", "%.3f contra %.3f sem tocha" % [luz(TOCHA), escuro])
	exigir(tom(TOCHA) > 1.2 and tom(Vector2(20, 340)) < 0.7, "luz quente e sombra fria", "vermelho sobre azul: %.2f na tocha e %.2f no canto escuro" % [tom(TOCHA), tom(Vector2(20, 340))])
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
	exigir(luz(TOCHA + Vector2(48, 0)) < escuro + 0.02, "a parede faz sombra sobre o próprio desenho", "dentro dela: %.3f; sem tocha: %.3f" % [luz(TOCHA + Vector2(48, 0)), escuro])
	var macia := borda()
	tocha.shadow_filter_smooth = 0.0
	await fotografar()
	var dura := borda()
	tocha.shadow_filter_smooth = 4.0
	exigir(macia >= 4 and dura <= 2, "a borda da sombra é macia", "%d px com shadow_filter_smooth em 4 e %d px com 0" % [macia, dura])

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
	var segunda: PointLight2D = cena.criar_tocha(ALCANCE)
	segunda.position = TOCHA + Vector2(0, 200)
	# Fotografa até pegar a primeira bem mais forte, e depois a segunda, ou o contrário. Dez fotos a cada tanto não servem: em máquina lenta, podem cair todas em instantes parecidos.
	var vez := {} # 1: a primeira mais forte; -1: a segunda. Guarda a claridade perto de cada uma
	var amostras := [[], []]
	var varia := [0.0, 0.0] # quanto cada uma mudou entre as fotos: se só uma treme, a outra fica em 0
	var fotos := 0
	var comeco := Time.get_ticks_msec()
	while (vez.size() < 2 or varia.min() < 0.005) and (fotos < 60 or Time.get_ticks_msec() - comeco < 5000): # no mesmo compasso, não acontece nunca
		await fotografar()
		fotos += 1
		for k in 2:
			amostras[k].append(luz(TOCHA + Vector2(-60, [-60, 170][k])))
			varia[k] = amostras[k].max() - amostras[k].min()
		var diferenca := tocha.energy - segunda.energy # ainda a desta foto: o _process do quadro seguinte não rodou
		if absf(diferenca) > 0.08:
			vez[int(signf(diferenca))] = [amostras[0][-1], amostras[1][-1]]
	var troca := 0.0 # quantas vezes a claridade da primeira sobre a da segunda é maior em uma foto que na outra
	if vez.size() == 2:
		troca = (vez[1][0] / vez[1][1]) / (vez[-1][0] / vez[-1][1])
	exigir(troca > 1.03 and varia.min() > 0.005, "com duas tochas, cada uma tremula no seu ritmo", "a primeira sobre a segunda muda %.3f vezes de uma foto para a outra; variação: %.3f e %.3f; %d fotos" % [troca, varia[0], varia[1], fotos])

	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
