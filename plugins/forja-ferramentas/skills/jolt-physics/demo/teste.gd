extends SceneTree
# Empilha caixas e atira um projétil rápido contra uma parede fina, para conferir o motor ativo e a CCD.

func _initialize() -> void:
	var ajuste: String = ProjectSettings.get_setting("physics/3d/physics_engine")
	var chao := _corpo(StaticBody3D.new(), Vector3(20, 1, 20), Vector3(0, -0.5, 0))
	var pilha: Array[RigidBody3D] = []
	for i in 6:
		pilha.append(_corpo(RigidBody3D.new(), Vector3.ONE, Vector3(0, 0.5 + i * 1.0, 0)))
	_corpo(StaticBody3D.new(), Vector3(0.1, 4, 4), Vector3(8, 2, 0))
	var bala: RigidBody3D = _corpo(RigidBody3D.new(), Vector3.ONE * 0.2, Vector3(3, 2, 0))
	bala.continuous_cd = true
	bala.gravity_scale = 0.0
	bala.linear_velocity = Vector3(200, 0, 0) # 3,3 m por passo: sem CCD atravessa a parede de 10 cm
	await physics_frame
	# O nome da classe do estado revela qual motor está de fato rodando.
	var motor := PhysicsServer3D.body_get_direct_state(bala.get_rid()).get_class()
	print("ajuste: ", ajuste, " | motor ativo: ", motor)
	for i in 120:
		await physics_frame
	var topo := pilha[5].global_position
	var estavel := absf(topo.x) < 0.1 and absf(topo.z) < 0.1 and absf(topo.y - 5.5) < 0.15
	var parou := bala.global_position.x < 8.0
	print("OK" if estavel and parou else "FALHOU: topo %s bala %s" % [topo, bala.global_position])
	chao.free()
	quit(0 if estavel and parou else 1)

func _corpo(corpo: PhysicsBody3D, tamanho: Vector3, pos: Vector3) -> PhysicsBody3D:
	var forma := CollisionShape3D.new()
	var caixa := BoxShape3D.new()
	caixa.size = tamanho
	forma.shape = caixa
	corpo.add_child(forma)
	corpo.position = pos
	root.add_child(corpo)
	return corpo
