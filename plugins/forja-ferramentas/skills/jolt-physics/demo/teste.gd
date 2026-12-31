extends SceneTree
# mede: física
# Confere o motor ativo pelo que ele faz, e não só pelo nome: uma caixa de 100 kg em cima de uma de 1 kg fica no lugar
# com o Jolt e desaba com o motor antigo, e uma torre de 20 caixas ainda está em pé aos 4 s, quando no antigo já caiu.
# Depois atira cinco balas com CCD e cinco sem contra uma parede de 10 cm,
# e solta duas roscas iguais, uma de malha côncava e uma convexa, em um chão que também é malha.
# Quem liga o Jolt é demo/override.cfg, que a bancada copia para a raiz do projeto.

const PAREDE := 100.0
const VELOCIDADE := Vector3(200, 0, 0)
var falhas: Array[String] = []

# trecho: jogo
func motor_ativo(corpo: PhysicsBody3D) -> String:
	# Chame depois do primeiro passo de física: antes dele, a leitura devolve null.
	# O nome da classe entrega o motor: JoltPhysicsDirectBodyState3D ou GodotPhysicsDirectBodyState3D, o antigo.
	return PhysicsServer3D.body_get_direct_state(corpo.get_rid()).get_class()

func disparar(bala: RigidBody3D, velocidade: Vector3) -> void:
	bala.continuous_cd = true # a 200 m/s são 3,3 m por passo: sem CCD, quase toda bala pula a parede de 10 cm
	bala.linear_velocity = velocidade
# fim: jogo

func _initialize() -> void:
	corpo(StaticBody3D.new(), Vector3(400, 1, 400), Vector3(0, -0.5, 0))
	var pilha: Array[RigidBody3D] = []
	for i in 6:
		pilha.append(corpo(RigidBody3D.new(), Vector3.ONE, Vector3(0, 0.5 + i, 0)))
	var torre: Array[RigidBody3D] = []
	for i in 20:
		torre.append(corpo(RigidBody3D.new(), Vector3.ONE, Vector3(0, 0.5 + i, -80)))
	var leve: RigidBody3D = corpo(RigidBody3D.new(), Vector3.ONE, Vector3(5, 0.5, 0))
	var pesada: RigidBody3D = corpo(RigidBody3D.new(), Vector3.ONE, Vector3(5, 1.5, 0))
	pesada.mass = 100.0
	corpo(StaticBody3D.new(), Vector3(0.1, 20, 40), Vector3(PAREDE, 5, 0))
	var com_ccd: Array[RigidBody3D] = []
	var sem_ccd: Array[RigidBody3D] = []
	for i in 10: # distâncias diferentes até a parede: sem CCD, só a sorte de cair em cima dela para a bala
		var bala: RigidBody3D = corpo(RigidBody3D.new(), Vector3.ONE * 0.2, Vector3(PAREDE - 8.0 + (i % 5) * 0.66, 5, i * 2 - 9))
		bala.gravity_scale = 0.0
		if i < 5:
			disparar(bala, VELOCIDADE)
			com_ccd.append(bala)
		else: # controle: o mesmo tiro, sem CCD
			bala.linear_velocity = VELOCIDADE
			sem_ccd.append(bala)
	var piso := PlaneMesh.new()
	piso.size = Vector2(20, 20)
	com_forma(StaticBody3D.new(), piso.create_trimesh_shape(), Vector3(-50, 20, 0))
	var concava := com_forma(RigidBody3D.new(), TorusMesh.new().create_trimesh_shape(), Vector3(-53, 21, 0))
	var convexa := com_forma(RigidBody3D.new(), TorusMesh.new().create_convex_shape(), Vector3(-47, 21, 0))
	conferir(PhysicsServer3D.body_get_direct_state(leve.get_rid()) == null, "antes do primeiro passo ainda não dá para ler o motor")
	await physics_frame
	var motor := motor_ativo(leve)
	for i in 120:
		await physics_frame
	var topo := pilha[5].global_position
	var atravessaram := func(balas: Array[RigidBody3D]) -> int:
		return balas.filter(func(b: RigidBody3D) -> bool: return b.global_position.x > PAREDE).size()
	var pararam := com_ccd.filter(func(b: RigidBody3D) -> bool: return b.global_position.x > PAREDE - 0.5 and b.global_position.x < PAREDE).size()
	print("motor ativo: %s; topo da pilha a %.1f cm do lugar; centro da caixa de 100 kg a %.2f m do chão" % [motor, 100.0 * topo.distance_to(Vector3(0, 5.5, 0)), pesada.global_position.y])
	print("atravessam a parede: %d de 5 com CCD, %d de 5 sem; param encostadas nela, com CCD: %d" % [atravessaram.call(com_ccd), atravessaram.call(sem_ccd), pararam])
	print("rosca em chão de malha a 20 m: a convexa está a %.1f m, a côncava a %.1f m" % [convexa.global_position.y, concava.global_position.y])
	conferir(motor.begins_with("Jolt"), "o motor ativo não é o Jolt")
	conferir(topo.distance_to(Vector3(0, 5.5, 0)) < 0.1, "a pilha de 6 caixas fica no lugar")
	conferir(pesada.global_position.y > 1.4, "a caixa de 100 kg fica em cima da de 1 kg")
	conferir(pararam == 5 and atravessaram.call(sem_ccd) >= 3, "o CCD segura o projétil na parede fina")
	conferir(convexa.global_position.y > 20.0 and concava.global_position.y < 20.0, "a malha côncava dinâmica cai através do chão de malha, e a convexa não")
	for i in 120:
		await physics_frame
	print("torre de 20 caixas: topo a %.1f m aos 4 s" % torre[19].global_position.y)
	conferir(torre[19].global_position.y > 19.0, "a torre de 20 caixas está em pé aos 4 s")
	print("OK" if falhas.is_empty() else "FALHOU")
	quit(0 if falhas.is_empty() else 1)

func corpo(novo: PhysicsBody3D, tamanho: Vector3, posicao: Vector3) -> PhysicsBody3D:
	var caixa := BoxShape3D.new()
	caixa.size = tamanho
	return com_forma(novo, caixa, posicao)

func com_forma(novo: PhysicsBody3D, figura: Shape3D, posicao: Vector3) -> PhysicsBody3D:
	var forma := CollisionShape3D.new()
	forma.shape = figura
	novo.add_child(forma)
	novo.position = posicao
	root.add_child(novo)
	return novo

func conferir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)
		print("FALHOU: ", caso)
