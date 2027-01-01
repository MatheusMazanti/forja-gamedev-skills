extends SceneTree
# mede: tempo
# Um golpe de cada nível, em pixels, pela câmera de verdade: quanto o mundo anda na tela, quanto o jogo segura e quanto o alvo achata.

const Impacto := preload("impacto.gd")
var falhas: Array[String] = []

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func _initialize() -> void:
	var tela := SubViewport.new() # sem janela, a tela principal tem 64 px e não muda de tamanho
	tela.size = Vector2i(960, 540)
	root.add_child(tela)
	await process_frame
	var camera := Camera2D.new()
	camera.position = Vector2(700, 270)
	camera.position_smoothing_enabled = true
	tela.add_child(camera)
	var alvo := Node2D.new()
	alvo.position = Vector2(700, 270)
	alvo.scale.x = -1.0
	tela.add_child(alvo)
	var no := Impacto.new()
	no.camera = camera
	root.add_child(no)
	no.set_process(false)
	for i in 5:
		await process_frame
	var onde := func() -> Vector2: # onde o alvo cai na tela
		camera.force_update_scroll()
		return tela.canvas_transform * alvo.position
	var parado: Vector2 = onde.call()

	var golpe := func(nivel: int, forca := 1.0) -> Dictionary: # 1 s a 60 FPS, com o relógio na mão
		var r := { treme = 0.0, gira = 0.0, baixo = 1.0, largo = 0.0 }
		no.forca = forca
		no._t = 0.0
		no.impacto(nivel, alvo)
		for i in 60:
			no._process(no._escala / 60.0)
			r.treme = maxf(r.treme, absf(onde.call().x - parado.x))
			r.gira = maxf(r.gira, absf(tela.canvas_transform.get_rotation()))
			r.baixo = minf(r.baixo, alvo.scale.y)
			r.largo = maxf(r.largo, absf(alvo.scale.x * alvo.scale.x * alvo.scale.y - 1.0))
		return r
	var medio: Dictionary = golpe.call(1)
	var forte: Dictionary = golpe.call(2)
	print("médio: ", medio, "\nforte: ", forte)
	exigir(absf(medio.treme - 1.0) < 0.2 and absf(forte.treme - 6.4) < 0.7, "o tremor em pixels não é o da tabela, em uma tela de 540 px")
	exigir(forte.gira > 0.004 and forte.gira < 0.04, "o giro do tremor não chegou à tela")
	exigir(absf(medio.baixo - 0.85) < 0.01 and absf(forte.baixo - 0.73) < 0.01 and forte.largo < 0.001, "o alvo não achatou o que a tabela diz, ou mudou de volume")
	exigir(alvo.scale.x < 0.0, "o golpe virou o alvo para o outro lado")
	for i in 20:
		golpe.call(2)
	exigir(onde.call().is_equal_approx(parado) and camera.offset == Vector2.ZERO and camera.rotation == 0.0, "a câmera não voltou para o lugar depois de 20 golpes")
	exigir(golpe.call(2, 0.0).treme < 0.01, "com o tremor em 0 no menu, a câmera tremeu")
	alvo.scale = Vector2(-0.5, 0.5) # sprite que o jogo já usa pela metade
	forte = golpe.call(2)
	exigir(absf(forte.baixo - 0.5 * 0.73) < 0.01, "o alvo com escala 0,5 não achatou a partir dela: %.2f" % forte.baixo)
	exigir(alvo.scale == Vector2(-0.5, 0.5) and no._molas.is_empty(), "depois do golpe, o alvo não voltou para a escala que tinha: %s" % alvo.scale)
	alvo.scale = Vector2(-1, 1)
	forte = golpe.call(2)
	camera.zoom = Vector2(2, 2)
	exigir(absf(golpe.call(2).treme - forte.treme) < 0.1, "com zoom, o tremor na tela mudou de tamanho")

	# Quanto o jogo anda em 1 s, com dois golpes fortes no mesmo quadro. O delta vai multiplicado pela escala, como a engine faz.
	var andou := 0.0
	for fps: int in [30, 144, 60]: # a pausa é em segundos, e não em quadros
		no.impacto(2, alvo)
		no.impacto(2, alvo)
		andou = 0.0
		for i in fps:
			var dt := Engine.time_scale / fps
			no._process(dt)
			andou += dt
		exigir(absf(1.0 - andou - 0.12 * 0.95) < 0.02, "a pausa do golpe não segurou o jogo por 0,12 s, ou os golpes somaram: %.3f s a %d FPS" % [1.0 - andou, fps])

	# Agora com a engine e o relógio de verdade: na pausa, o delta que ela entrega já vem multiplicado.
	no.forca = 1.0
	no.set_process(true)
	for i in 3:
		await process_frame
	no.impacto(2, alvo)
	var comeco := Time.get_ticks_usec()
	var lento := 0.0
	for i in 1000:
		await process_frame
		if Engine.time_scale == 1.0:
			break
		lento += root.get_process_delta_time()
	var durou := (Time.get_ticks_usec() - comeco) / 1e6
	print("em 1 s com dois golpes fortes, o jogo andou %.3f s. Na engine, a pausa de um golpe durou %.3f s de verdade e %.3f s de jogo" % [andou, durou, lento])
	exigir(lento > 0.0 and lento < durou * 0.2, "na pausa, o delta da engine não veio multiplicado pela escala: %.3f s de jogo em %.3f s" % [lento, durou])
	exigir(Engine.time_scale == 1.0, "o tempo não voltou ao normal")
	no.impacto(2, alvo) # o golpe que mata: a árvore pausa no meio dele
	await process_frame
	await process_frame
	paused = true
	await create_timer(0.4, true, false, true).timeout
	exigir(Engine.time_scale == 1.0, "a árvore pausou no meio do golpe, e o menu ficou em câmera lenta")
	paused = false
	no.impacto(1, alvo)
	alvo.free()
	await process_frame
	await process_frame
	exigir(no._molas.is_empty(), "o alvo que morreu no golpe continuou na lista")
	no.impacto(2, camera)
	await process_frame
	await process_frame
	no.free()
	exigir(Engine.time_scale == 1.0, "a cena saiu no meio da pausa e deixou o jogo em câmera lenta")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
