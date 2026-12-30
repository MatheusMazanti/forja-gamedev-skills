extends SceneTree
# mede: física
# Assa o navmesh de um cenário fora da origem e conduz um CharacterBody3D com gravidade: ele cai no chão,
# contorna uma parede de 12 m, sobe uma rampa e para no alvo com os pés no piso.
# Depois manda outros dois ao mesmo lugar: um alvo no piso, com a chegada em 5 cm, e um alvo tirado do navmesh, que fica no ar.

const Inimigo := preload("res://demo/inimigo.gd")
const ORIGEM := Vector3(30, 5, -12) # fora do zero: o navmesh sai no espaço do cenário, e não no do mundo
const ALVO := ORIGEM + Vector3(0, 1.0, 6.0) # no meio da rampa
var falhas: Array[String] = []

# trecho: navmesh
func assar(cenario: Node3D) -> NavigationRegion3D:
	var nav := NavigationMesh.new()
	nav.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS
	nav.agent_radius = 0.5
	nav.agent_height = 1.75      # múltiplo de cell_height; outro valor é arredondado, com aviso
	nav.agent_max_climb = 0.25
	nav.agent_max_slope = 45.0
	nav.cell_size = 0.25
	nav.cell_height = 0.25       # igual a navigation/3d/default_cell_height; se for menor, o Godot avisa
	var geometria := NavigationMeshSourceGeometryData3D.new()
	NavigationServer3D.parse_source_geometry_data(nav, geometria, cenario)
	NavigationServer3D.bake_from_source_geometry_data(nav, geometria)
	var regiao := NavigationRegion3D.new()
	regiao.navigation_mesh = nav
	cenario.add_child(regiao)    # o navmesh sai no espaço do cenário: em outro pai, fica fora do lugar
	return regiao
# fim: navmesh

# trecho: agente
func criar_agente() -> NavigationAgent3D:
	var agente := NavigationAgent3D.new()
	agente.name = "Agente"
	agente.path_height_offset = 0.4      # desconta a folga entre o navmesh e o piso
	agente.path_desired_distance = 0.4   # medida em 3D: precisa ser maior que a folga que sobrar
	agente.target_desired_distance = 0.6
	return agente
# fim: agente

func criar_inimigo(posicao: Vector3) -> CharacterBody3D:
	var corpo := Inimigo.new()
	corpo.position = posicao
	var forma := CollisionShape3D.new()
	var capsula := CapsuleShape3D.new()
	capsula.radius = 0.4
	capsula.height = 1.75
	forma.shape = capsula
	forma.position.y = 0.875
	corpo.add_child(forma)
	corpo.add_child(criar_agente())
	return corpo

func _initialize() -> void:
	var cenario := Node3D.new()
	cenario.position = ORIGEM
	root.add_child(cenario)
	bloco(cenario, Vector3(20, 0.2, 20), Vector3(0, -0.1, 0))
	bloco(cenario, Vector3(12, 3, 1), Vector3(0, 1.5, 0))
	bloco(cenario, Vector3(20, 0.2, 7), Vector3(0, 0.9, 6), 18.0)
	await process_frame # ler a colisão exige a cena dentro da árvore
	var regiao := assar(cenario)
	var corpo := criar_inimigo(ORIGEM + Vector3(0, 1.0, -5))
	root.add_child(corpo)
	var agente: NavigationAgent3D = corpo.get_node("Agente")
	agente.target_position = ALVO # antes de o mapa ficar pronto, de propósito: o agente refaz o pedido sozinho
	var espera := 0
	while agente.get_current_navigation_path().is_empty() and espera < 60:
		conferir(not agente.is_navigation_finished() and not agente.is_target_reachable(), "sem mapa, o agente não diz que chegou nem que alcança o alvo")
		await physics_frame
		espera += 1
		agente.get_next_path_position()
	print("o primeiro caminho saiu %d passos de física depois de assar" % espera)
	Engine.physics_ticks_per_second = 240 # com time_scale de 4, cada passo continua valendo 1/60 s: o teste só anda mais rápido
	Engine.time_scale = 4.0
	var altura := folga_do_navmesh(regiao)
	print("o navmesh fica de %.2f a %.2f m acima do piso" % [altura.x, altura.y])
	conferir(altura.y - agente.path_height_offset < agente.path_desired_distance, "nenhum ponto do caminho fica alto demais para ser alcançado")
	var desvio := 0.0
	var no_ar := 0
	var folga := 0.0
	var mais_lento := INF
	for i in 900:
		await physics_frame
		if agente.is_navigation_finished():
			break
		desvio = maxf(desvio, absf(corpo.global_position.x - ORIGEM.x))
		if i > 40: # os primeiros quadros são a queda de 1 m
			no_ar += int(not corpo.is_on_floor())
			folga = maxf(folga, altura_do_piso(corpo))
			mais_lento = minf(mais_lento, Vector2(corpo.velocity.x, corpo.velocity.z).length())
	for i in 30: # o corpo precisa ficar parado no alvo, sem escorregar nem flutuar
		await physics_frame
	var distancia := Vector2(corpo.global_position.x - ALVO.x, corpo.global_position.z - ALVO.z).length()
	print("desvio %.2f m, %d quadros no ar, folga máxima %.3f m, a %.2f m do alvo, y=%.2f, nunca abaixo de %.2f m/s" % [desvio, no_ar, folga, distancia, corpo.global_position.y - ORIGEM.y, mais_lento])
	conferir(no_ar == 0 and folga < 0.1, "o inimigo anda com os pés no piso")
	conferir(corpo.is_on_floor() and corpo.velocity.length() < 0.1, "o corpo chega ao destino pela física")
	conferir(mais_lento > 3.95, "a altura do próximo ponto não rouba velocidade")
	conferir(distancia < 0.7 and desvio > 6.1, "contorna a parede, sobe a rampa e chega")
	var piso := ORIGEM + Vector3(7, 0, -6)
	var no_ar_do_navmesh := NavigationServer3D.map_get_closest_point(regiao.get_navigation_map(), piso)
	var perto := await ir(piso, 0.05)
	var suspenso := await ir(no_ar_do_navmesh, 0.45)
	print("alvo no piso, chegada de 0,05: %s; alvo do navmesh, %.0f cm acima do piso, chegada de 0,45: %s" % [perto, 100.0 * (no_ar_do_navmesh.y - piso.y), suspenso])
	conferir(perto.andando == 0 and perto.distancia > 0.2 and not perto.alcanca, "com chegada de 0,05 o corpo para antes, no último ponto do caminho")
	conferir(suspenso.andando == 30 and suspenso.distancia < 0.1, "com o alvo acima de target_desired_distance, o corpo vai e volta sem parar")
	print("OK" if falhas.is_empty() else "FALHOU")
	quit(0 if falhas.is_empty() else 1)

func ir(alvo: Vector3, chegada: float) -> Dictionary: # anda 4 m até o alvo e conta os quadros em movimento, muito depois de ter chegado
	var corpo := criar_inimigo(ORIGEM + Vector3(3, 0.1, -6))
	root.add_child(corpo)
	var agente: NavigationAgent3D = corpo.get_node("Agente")
	agente.target_desired_distance = chegada
	agente.target_position = alvo
	for i in 180:
		await physics_frame
	var andando := 0
	for i in 30:
		await physics_frame
		andando += int(corpo.velocity.length() > 0.1)
	var r := { andando = andando, distancia = Vector2(corpo.global_position.x - alvo.x, corpo.global_position.z - alvo.z).length(), alcanca = agente.is_target_reachable() }
	corpo.free()
	return r

func bloco(pai: Node3D, tamanho: Vector3, posicao: Vector3, graus := 0.0) -> void:
	var corpo := StaticBody3D.new()
	var forma := CollisionShape3D.new()
	var caixa := BoxShape3D.new()
	caixa.size = tamanho
	forma.shape = caixa
	corpo.add_child(forma)
	corpo.position = posicao
	corpo.rotation_degrees.x = -graus
	pai.add_child(corpo)

func folga_do_navmesh(regiao: NavigationRegion3D) -> Vector2: # menor e maior altura sobre o piso, em 231 pontos de cada triângulo
	var malha := regiao.navigation_mesh
	var v := malha.get_vertices()
	var folga := Vector2(INF, 0.0)
	for k in malha.get_polygon_count():
		var p := malha.get_polygon(k)
		for a in 21:
			for b in 21 - a:
				var ponto := regiao.to_global((v[p[0]] * a + v[p[1]] * b + v[p[2]] * (20 - a - b)) / 20.0)
				var toque := regiao.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(ponto, ponto + Vector3.DOWN * 5))
				if toque:
					folga = Vector2(minf(folga.x, ponto.y - toque.position.y), maxf(folga.y, ponto.y - toque.position.y))
	return folga

func altura_do_piso(corpo: CharacterBody3D) -> float:
	var p := corpo.global_position
	var raio := PhysicsRayQueryParameters3D.create(p + Vector3.UP, p + Vector3.DOWN * 5, 0xffffffff, [corpo.get_rid()])
	var toque := corpo.get_world_3d().direct_space_state.intersect_ray(raio)
	return p.y - toque.position.y if toque else 5.0

func conferir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)
		print("FALHOU: ", caso)
