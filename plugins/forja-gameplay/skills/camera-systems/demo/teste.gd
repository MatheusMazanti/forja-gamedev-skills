extends SceneTree
# mede: física
# Um personagem corre, vira, pula, sobe um degrau, cai de 1.600 px e pisa em um trampolim, a 30, 60 e 240 Hz.
# Mede onde ele aparece na tela de 480 × 270 px, e compara com a suavização de fábrica da Camera2D.
const Camera := preload("res://demo/camera_de_lado.gd")
const TELA := Vector2(480, 270)
var falhas: Array[String] = []

class Corpo extends CharacterBody2D:
	var direcao := 0.0
	func _physics_process(dt: float) -> void: # 220 px/s, pulo de 72 px em 0,36 s, queda até 720 px/s
		velocity.x = move_toward(velocity.x, direcao * 220.0, 2200.0 * dt)
		velocity.y = minf(velocity.y + (1111.0 if velocity.y < 0.0 else 1837.0) * dt, 720.0)
		move_and_slide()

func _initialize() -> void:
	await process_frame # antes disto, a câmera não consegue virar a atual
	for k in 3:
		var hz: int = [30, 60, 240][k]
		Engine.physics_ticks_per_second = hz
		await jogar(hz, k * 8000.0)
	await de_fabrica()
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)

func jogar(hz: int, x: float) -> void:
	bloco(Rect2(x - 3000, 0, 7000, 50))
	bloco(Rect2(x + 1000, -64, 400, 64))
	bloco(Rect2(x - 3000, -1600, 1000, 20))
	var eu := corpo(Vector2(x, -12.5))
	var cam := camera(eu)
	await passos(hz / 2)
	var parada := cam.get_screen_center_position().x
	eu.position.x += 6.0 # dentro da zona morta de 9,6 px
	await passos(hz / 2)
	conferir(cam.get_screen_center_position().x == parada, "a câmera andou com o personagem dentro da zona morta, a %d Hz" % hz)
	for lado: float in [1.0, -1.0]:
		eu.direcao = lado
		await passos(hz * 2)
		var a_frente := (cam.get_screen_center_position().x - eu.position.x) * lado / TELA.x
		conferir(absf(a_frente - 0.13) < 0.012, "fração da tela que a câmera vai à frente: %.3f a %d Hz, esperado 0,13" % [a_frente, hz])
	eu.direcao = 0.0
	await passos(hz)
	var antes := cam.get_screen_center_position().y
	eu.velocity.y = -400.0
	var mexeu := 0.0
	for i in hz:
		await physics_frame
		mexeu = maxf(mexeu, absf(cam.get_screen_center_position().y - antes))
	conferir(mexeu < 0.1, "o pulo mexeu a tela %.1f px, a %d Hz" % [mexeu, hz])
	# Pousa 64 px acima, longe dali: a câmera corta até lá, e sobe só no pouso.
	eu.position = Vector2(x + 960, -12.5)
	await passos(hz / 2)
	antes = cam.get_screen_center_position().y
	eu.direcao = 1.0
	eu.velocity.y = -400.0
	await passos(int(hz * 0.35))
	conferir(absf(cam.get_screen_center_position().y - antes) < 0.1, "a tela subiu antes do pouso, a %d Hz" % hz)
	eu.direcao = 0.0
	await passos(int(hz * 1.6))
	conferir(eu.is_on_floor() and absf(cam.get_screen_center_position().y - antes + 64.0) < 1.0, "depois do pouso 64 px acima, a tela subiu %.1f px, a %d Hz" % [antes - cam.get_screen_center_position().y, hz])
	# Queda longa: o pé fica onde estava na tela, em vez de sair por baixo.
	eu.position = Vector2(x - 2030, -1612.5)
	await passos(hz / 2)
	eu.direcao = 1.0
	var pes := []
	for i in int(hz * 3.2):
		await physics_frame
		pes.append(pe_na_tela(eu, cam))
	conferir(eu.is_on_floor() and eu.position.y > -13.0, "a queda do teste não chegou ao chão")
	conferir(pes.min() > 0.58 and pes.max() < 0.7, "na queda longa, o pé foi de %.2f a %.2f da altura da tela, a %d Hz, esperado 0,66" % [pes.min(), pes.max(), hz])
	eu.direcao = 0.0
	await passos(hz)
	eu.velocity.y = -800.0 # trampolim: sobe 288 px, mais que a tela
	pes.clear()
	for i in int(hz * 1.4):
		await physics_frame
		pes.append(pe_na_tela(eu, cam))
	# Depois da queda, a mola volta a ser calma: é como se ele acabasse de pousar 64 px acima.
	cam._chao += 64.0
	cam._onde.y += 64.0
	cam._v.y = 0.0
	var de: float = cam._onde.y
	await passos(int(hz / 10.0))
	conferir(cam._onde.y < de and de - cam._onde.y < 16.0, "depois de uma queda, a tela subiu depressa no pouso seguinte: %.0f de 64 px em 0,1 s, a %d Hz" % [de - cam._onde.y, hz])
	await passos(hz)
	cam.limit_left = int(eu.position.x)
	await passos(3)
	conferir(absf(cam.get_screen_center_position().x - cam.limit_left - TELA.x / 2.0) < 1.0, "o limite da Camera2D não segurou a tela na beira da fase, a %d Hz" % hz)
	conferir(pes.min() * TELA.y > 24.0, "no trampolim, a cabeça saiu da tela: pé a %.0f px do topo, a %d Hz" % [pes.min() * TELA.y, hz])
	eu.queue_free()
	cam.queue_free()

## A suavização da própria Camera2D, com os valores de fábrica, seguindo o mesmo personagem.
func de_fabrica() -> void:
	Engine.physics_ticks_per_second = 60
	bloco(Rect2(30000, 0, 4000, 50))
	var eu := corpo(Vector2(30100, -12.5))
	var cam := Camera2D.new()
	cam.position_smoothing_enabled = true
	cam.process_callback = Camera2D.CAMERA2D_PROCESS_PHYSICS
	eu.add_child(cam)
	cam.make_current()
	eu.direcao = 1.0
	await passos(240)
	var atras := eu.position.x - cam.get_screen_center_position().x
	print("Camera2D com position_smoothing de fábrica (%.0f): %.1f px atrás de quem corre a 220 px/s" % [cam.position_smoothing_speed, atras])
	conferir(absf(atras - 40.0) < 3.0, "o texto diz que a suavização de fábrica deixa a câmera uns 40 px atrás: %.1f" % atras)

func pe_na_tela(eu: Corpo, cam: Camera2D) -> float:
	return (eu.position.y + 12.0 - cam.get_screen_center_position().y) / TELA.y + 0.5

func camera(eu: Corpo) -> Camera2D:
	var cam := Camera.new()
	cam.alvo = eu
	cam.zoom = root.get_visible_rect().size / TELA
	root.add_child(cam)
	cam.make_current()
	return cam

func corpo(onde: Vector2) -> Corpo:
	var forma := CollisionShape2D.new()
	forma.shape = RectangleShape2D.new()
	forma.shape.size = Vector2(16, 24)
	var novo := Corpo.new()
	novo.add_child(forma)
	novo.position = onde
	root.add_child(novo)
	return novo

func bloco(area: Rect2) -> void:
	var forma := CollisionShape2D.new()
	forma.shape = RectangleShape2D.new()
	forma.shape.size = area.size
	var novo := StaticBody2D.new()
	novo.add_child(forma)
	novo.position = area.get_center()
	root.add_child(novo)

func passos(n: int) -> void:
	for i in n:
		await physics_frame

func conferir(ok: bool, msg: String) -> void:
	if not ok:
		falhas.append(msg)
