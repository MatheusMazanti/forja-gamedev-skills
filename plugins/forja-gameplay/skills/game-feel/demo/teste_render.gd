# render: gl_compatibility
extends SceneTree
# mede: pixels
# Quantas lascas aparecem e para que lado vão, e o tremor de um jogo de interface, que a câmera não alcança.

const Impacto := preload("impacto.gd")
var falhas: Array[String] = []
var no := Impacto.new()

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func foto() -> Image:
	await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

# Pixels claros à esquerda e à direita da coluna x.
func contar(x: int) -> Vector2i:
	var img: Image = await foto()
	var lados := Vector2i.ZERO
	for i in img.get_width():
		for j in img.get_height():
			if img.get_pixel(i, j).g > 0.5:
				lados[int(i >= x)] += 1
	return lados

## Passa o tempo em passos certos, com a máquina rápida ou lenta. Entre uma chamada e outra tudo fica parado, e a foto pode demorar.
func passar(segundos: float, passo := 1.0 / 60.0) -> void:
	for i in roundi(segundos / passo):
		await process_frame
		for p: CPUParticles2D in root.find_children("*", "CPUParticles2D", true, false):
			p.speed_scale = Engine.time_scale * passo / root.get_process_delta_time() # o delta que elas vão receber neste quadro sai da conta
		no._process(Engine.time_scale * passo)
	await RenderingServer.frame_post_draw # o último passo também anda
	for p: CPUParticles2D in root.find_children("*", "CPUParticles2D", true, false):
		p.speed_scale = 0.0

func _initialize() -> void:
	root.size = Vector2i(640, 360)
	RenderingServer.set_default_clear_color(Color.BLACK)
	var camera := Camera2D.new()
	camera.position = Vector2(320, 180)
	root.add_child(camera)
	var alvo := Node2D.new()
	alvo.position = Vector2(320, 180)
	root.add_child(alvo)
	no.camera = camera
	no.forca = 0.0
	root.add_child(no)
	await process_frame
	no.set_process(false) # só depois do _ready, que liga de novo: daqui em diante quem chama _process é passar()
	seed(7) # as partículas usam a sorte global
	no.impacto(0, alvo)
	await passar(0.2)
	exigir(await contar(320) == Vector2i.ZERO, "sem direção, o golpe não deveria soltar lascas")
	var claros: Array[Vector2i] = []
	for nivel in 3:
		no.impacto(nivel, alvo, Vector2.RIGHT)
		await passar(0.3)
		claros.append(await contar(320))
		await passar(1.0, 0.05)
	print("pixels de lasca à esquerda e à direita, por nível: ", claros)
	exigir(claros[2].y > 200 and claros[2].y > claros[1].y and claros[1].y > claros[0].y and claros[0].y > 0, "as lascas não aparecem, ou não crescem com o nível: %s" % [claros])
	exigir(claros[2].x * 5 < claros[2].y, "as lascas não foram para o lado do golpe: %s" % claros[2])
	exigir(await contar(320) == Vector2i.ZERO and not root.get_children().any(func(n): return n is CPUParticles2D), "as lascas ficaram na tela, ou o nó delas na memória")
	no.impacto(2, alvo, Vector2.LEFT, Vector2(100, 100))
	await passar(0.25)
	var do_ponto: Vector2i = await contar(110)
	exigir(do_ponto.x > 50 and do_ponto.x > do_ponto.y * 5, "as lascas não saíram do ponto do golpe: %s" % do_ponto)
	await passar(1.0, 0.05)
	# O golpe que mata: o inimigo está virado para a esquerda e sai da cena no mesmo quadro. As lascas ficam.
	var inimigo := Node2D.new()
	inimigo.position = Vector2(320, 180)
	inimigo.scale.x = -1.0
	inimigo.add_child(Node2D.new())
	root.add_child(inimigo)
	no.impacto(2, inimigo.get_child(0), Vector2.RIGHT)
	inimigo.queue_free()
	await passar(0.3)
	var da_morte: Vector2i = await contar(320)
	exigir(da_morte.y > 200 and da_morte.x * 5 < da_morte.y, "o inimigo morreu no golpe e levou as lascas, ou elas foram para trás: %s" % da_morte)
	await passar(1.0, 0.05)

	# Uma mesa de cartas, em um CanvasLayer.
	var camada := CanvasLayer.new()
	var palco := Control.new()
	palco.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var carta := ColorRect.new()
	carta.position = Vector2(300, 100)
	carta.size = Vector2(40, 60)
	carta.pivot_offset = Vector2(20, 60)
	palco.add_child(carta)
	camada.add_child(palco)
	root.add_child(camada)
	no.palco = palco
	no.forca = 1.0
	var borda := func() -> int: # a coluna em que a carta começa
		var img: Image = await foto()
		for x in 640:
			if img.get_pixel(x, 150).g > 0.5:
				return x
		return -1
	var andou: Array[int] = []
	for quem_treme: Camera2D in [camera, null]:
		no.camera = quem_treme
		no.impacto(2, alvo)
		var maior := 0
		for i in 20:
			await passar(1.0 / 60.0)
			maior = maxi(maior, absi(await borda.call() - 300))
		andou.append(maior)
		await passar(0.8, 0.05)
	print("a carta andou %d px com a câmera, e %d px com o palco" % andou)
	exigir(andou[0] == 0, "a câmera passou a mexer no CanvasLayer: palco ficou sobrando")
	exigir(andou[1] >= 2 and andou[1] <= 7, "com palco, a mesa não tremeu o que a tabela diz: %d px" % andou[1])
	exigir(await borda.call() == 300, "a mesa não voltou para o lugar")
	no.impacto(2, carta)
	await passar(0.08)
	exigir(carta.scale.y < 0.9 and carta.scale.x > 1.05, "o golpe não achatou a carta, que é um Control: %s" % carta.scale)
	no.free()
	for f in falhas:
		print("FALHOU: ", f)
	print("OK" if falhas.is_empty() else "%d falha(s)" % falhas.size())
	quit(0 if falhas.is_empty() else 1)
