extends SceneTree
# Confere que o motor ativo é mesmo o Jolt, empilha caixas e atira um projétil rápido contra uma parede fina.
# Quem liga o Jolt é demo/override.cfg, que a bancada copia para a raiz do projeto.

func _initialize() -> void:
	var ajuste: String = ProjectSettings.get_setting("physics/3d/physics_engine")
	var chao := _corpo(StaticBody3D.new(), Vector3(20, 1, 20), Vector3(0, -0.5, 0))
	var pilha: Array[RigidBody3D] = []
	for i in 6:
		pilha.append(_corpo(RigidBody3D.new(), Vector3.ONE, Vector3(0, 0.5 + i * 1.0, 0)))
	_corpo(StaticBody3D.new(), Vector3(0.1, 4, 4), Vector3(8, 2, 0))
	var bala: RigidBody3D = _corpo(RigidBody3D.new(), Vector3.ONE * 0.2, Vector3(3, 2, 0))
	bala.gravity_scale = 0.0
	disparar(bala, Vector3(200, 0, 0))
	await physics_frame
	var motor := motor_ativo(bala)
	print("ajuste: ", ajuste, " | motor ativo: ", motor)
	for i in 120:
		await physics_frame
	var topo := pilha[5].global_position
	var estavel := absf(topo.x) < 0.1 and absf(topo.z) < 0.1 and absf(topo.y - 5.5) < 0.15
	var parou := bala.global_position.x < 8.0
	var jolt := motor.begins_with("Jolt")
	if not jolt:
		print("FALHOU: o motor ativo não é o Jolt (", motor, ")")
	if not (estavel and parou):
		print("FALHOU: a pilha ou o projétil saiu do lugar. topo %s bala %s" % [topo, bala.global_position])
	chao.free()
	print("OK" if jolt and estavel and parou else "FALHOU")
	quit(0 if jolt and estavel and parou else 1)

func motor_ativo(corpo: PhysicsBody3D) -> String:
	# Chame depois do primeiro passo de física. O nome da classe entrega o motor:
	# JoltPhysicsDirectBodyState3D com o Jolt, GodotPhysicsDirectBodyState3D com o motor antigo.
	return PhysicsServer3D.body_get_direct_state(corpo.get_rid()).get_class()

func disparar(bala: RigidBody3D, velocidade: Vector3) -> void:
	bala.continuous_cd = true # a 200 m/s são 3,3 m por passo: sem CCD ela atravessa a parede de 10 cm
	bala.linear_velocity = velocidade

func _corpo(corpo: PhysicsBody3D, tamanho: Vector3, pos: Vector3) -> PhysicsBody3D:
	var forma := CollisionShape3D.new()
	var caixa := BoxShape3D.new()
	caixa.size = tamanho
	forma.shape = caixa
	corpo.add_child(forma)
	corpo.position = pos
	root.add_child(corpo)
	return corpo
