extends SceneTree
# Pegar, arremessar, girar, teleportar e sentar, com uma cabeça e dois controles de mentira. Nenhum aparelho, nenhum runtime.
# mede: física, tempo
const Falso = preload("res://demo/aparelho_falso.gd")
const Corpo = preload("res://demo/corpo_xr.gd")
const Mao = preload("res://demo/mao_xr.gd")
const Memoria = preload("res://demo/arremesso.gd")
const Inicio = preload("res://demo/inicio_xr.gd")

var falhas: Array[String] = []


func conferir(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas.push_back("%s (%s)" % [caso, detalhe])


func _initialize() -> void:
	rodar.call_deferred()


func pronto() -> void:
	if falhas.is_empty():
		print("OK")
	for f in falhas:
		print("FALHOU: ", f)
	quit(0 if falhas.is_empty() else 1)


func rodar() -> void:
	Engine.physics_ticks_per_second = 90
	Engine.max_fps = 90
	# Sem headset e sem runtime, o jogo segue na tela comum e avisa.
	var inicio: Node = Inicio.new()
	var avisos := [0]
	inicio.sem_aparelho.connect(func() -> void: avisos[0] += 1)
	root.add_child(inicio)
	await process_frame
	conferir(avisos[0] == 1 and not root.use_xr, "sem headset, o jogo avisa e segue na tela comum", str(avisos[0]))
	conferir(inicio.escolher_taxa([72.0, 80.0, 90.0, 120.0], 72.0) == 90.0 and inicio.escolher_taxa([120.0, 144.0], 144.0) == 120.0 and inicio.escolher_taxa([], 72.0) == 72.0, "pediu a taxa certa", str(inicio.escolher_taxa([72.0, 80.0, 90.0, 120.0], 72.0)))

	var aparelho := Falso.new()
	root.add_child(Camera3D.new())  # a câmera atual: sem um aparelho, a XRCamera3D não sabe a projeção e acusa erro a cada quadro
	var corpo: XROrigin3D = Corpo.new()
	corpo.cabeca = XRCamera3D.new()
	corpo.add_child(corpo.cabeca)
	var mao: XRController3D = Mao.new()
	mao.tracker = &"right_hand"
	mao.pose = &"grip"
	corpo.add_child(mao)
	root.add_child(corpo)
	aparelho.por_cabeca(Transform3D(Basis.IDENTITY, Vector3(0.6, 1.6, -0.4)))
	await process_frame
	conferir(corpo.cabeca.position.is_equal_approx(Vector3(0.6, 1.6, -0.4)), "a câmera obedece ao aparelho falso", str(corpo.cabeca.position))

	# Girar em volta da cabeça, um passo por empurrão.
	corpo.global_position = Vector3(1, 0, 2)
	var antes: Vector3 = corpo.cabeca.global_position
	for x: float in [0.5, 0.8, 1.0, 0.6, 0.8]:
		corpo.girar_em_passos(Vector2(x, 0))
	conferir(absf(rad_to_deg(corpo.rotation.y) + 30.0) < 0.01, "um empurrão girou um passo só", str(rad_to_deg(corpo.rotation.y)))
	conferir(corpo.cabeca.global_position.distance_to(antes) < 1e-4, "a cabeça ficou no lugar ao girar", str(corpo.cabeca.global_position - antes))
	corpo.girar_em_passos(Vector2.ZERO)
	corpo.girar_em_passos(Vector2(0.72, 0.9))
	conferir(absf(rad_to_deg(corpo.rotation.y) + 30.0) < 0.01, "empurrar para a frente não gira", str(rad_to_deg(corpo.rotation.y)))
	corpo.teleportar(Vector3(5, 0.5, -3))
	conferir(corpo.cabeca.global_position.distance_to(Vector3(5, 2.1, -3)) < 1e-4, "o teleporte pôs a cabeça em cima do alvo", str(corpo.cabeca.global_position))
	aparelho.por_cabeca(Transform3D(Basis.IDENTITY, Vector3(0, 1.2, 0)))
	await process_frame
	corpo.ajustar_altura(true, 0.5)
	conferir(absf(corpo.cabeca.global_position.y - 2.15) < 1e-4, "sentado, vê da altura do jogo", str(corpo.cabeca.global_position.y))
	corpo.ajustar_altura(false, 0.5)
	conferir(absf(corpo.cabeca.global_position.y - 1.7) < 1e-4, "em pé, vê da própria altura", str(corpo.cabeca.global_position.y))

	# Arremessar uma espada de verdade, com o corpo virado e um teleporte no meio do gesto. O centro de massa está a 0,4 m do cabo.
	corpo.global_transform = Transform3D(Basis(Vector3.UP, PI / 2), Vector3(2, 0, 1))
	aparelho.por_mao(&"right_hand", Transform3D(Basis.IDENTITY, Vector3(0, 1.2, -0.3)))
	var espada := RigidBody3D.new()
	var forma := CollisionShape3D.new()
	forma.shape = BoxShape3D.new()
	forma.shape.size = Vector3(0.05, 0.05, 1.0)
	forma.position.z = -0.4
	espada.add_child(forma)
	espada.gravity_scale = 0.0
	espada.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	espada.angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	espada.add_to_group(&"pegavel")
	root.add_child(espada)
	for i in 3:
		await physics_frame
	espada.global_transform = corpo.global_transform * Transform3D(Basis.IDENTITY, Vector3(0, 1.2, -0.3))
	for i in 3:
		await physics_frame
	aparelho.apertar(&"right_hand", &"grip", 0.5)
	await process_frame
	await process_frame
	conferir(mao.presa == null, "meio aperto não pega", str(mao.presa))
	aparelho.apertar(&"right_hand", &"grip", 0.9)
	await process_frame
	await process_frame
	conferir(mao.presa == espada, "a mão pegou a espada", str(mao.presa))
	aparelho.apertar(&"right_hand", &"grip", 0.5)
	await process_frame
	await process_frame
	conferir(mao.presa == espada, "o gatilho que treme não larga", str(mao.presa))
	# Gira o pulso a 8 rad/s em volta do ombro (0,3 m atrás da mão): a mão vai a 2,4 m/s e o centro da espada, a 5,6.
	var t := 0.0
	var pulou := false
	while t < 0.3:
		t += root.get_process_delta_time()
		var giro := Basis(Vector3.RIGHT, 8.0 * minf(t, 0.3))
		aparelho.por_mao(&"right_hand", Transform3D(giro, Vector3(0, 1.2, 0) + giro * Vector3(0, 0, -0.3)))
		if t > 0.22 and not pulou:
			pulou = true
			corpo.teleportar(Vector3(-4, 0, 7))
		await process_frame
	aparelho.apertar(&"right_hand", &"grip", 0.1)
	await process_frame
	await process_frame
	conferir(mao.presa == null, "abrir a mão largou", str(mao.presa))
	await physics_frame
	await physics_frame
	conferir(absf(espada.linear_velocity.length() - 5.6) < 0.25, "a espada saiu com a velocidade do centro de massa dela", str(espada.linear_velocity))
	conferir(absf(espada.linear_velocity.z) < 0.15, "a espada saiu para o lado em que o corpo está virado", str(espada.linear_velocity))
	conferir(absf(espada.angular_velocity.length() - 8.0) < 0.3 and absf(espada.angular_velocity.x) < 0.2, "a espada saiu girando a 8 rad/s", str(espada.angular_velocity))
	var de: Vector3 = espada.to_global(forma.position)
	var quanto := 0
	while quanto < 18:
		await physics_frame
		quanto += 1
	conferir(absf(espada.to_global(forma.position).distance_to(de) / (18.0 / 90.0) - 5.6) < 0.35, "a espada anda pelo mundo nessa velocidade", str(espada.to_global(forma.position).distance_to(de) / 0.2))

	# O dedo abre 70 ms depois do pico, e a memória ainda acha o pico.
	var m := Memoria.new()
	for i in 30:
		var s := i / 90.0
		m.guardar(s, Vector3(minf(s, 0.26) * 3.0, 0, 0), Basis.IDENTITY)
	conferir(absf(m.soltar()[0].x - 3.0) < 0.05, "o dedo atrasado ainda arremessa", str(m.soltar()[0]))
	for i in 30:
		m.guardar(1.0 + i / 90.0, Vector3(9, 0, 0), Basis.IDENTITY)
	conferir(m.soltar()[0].length() < 1e-3, "quem parou a mão não arremessa", str(m.soltar()[0]))
	aparelho.remover()
	conferir(XRServer.get_trackers(XRServer.TRACKER_CONTROLLER).is_empty(), "o aparelho falso saiu", str(XRServer.get_trackers(XRServer.TRACKER_CONTROLLER)))
	pronto()
