extends SceneTree
# Assa um navmesh com uma parede no meio, calcula o caminho em volta dela e conduz um agente até o alvo.

func _initialize() -> void:
	var nav := NavigationMesh.new()
	nav.agent_radius = 0.5
	nav.agent_height = 1.75 # múltiplo de cell_height: outro valor é arredondado, com aviso
	nav.agent_max_climb = 0.25
	nav.agent_max_slope = 45.0
	nav.cell_size = 0.25
	nav.cell_height = 0.25
	var geo := NavigationMeshSourceGeometryData3D.new()
	var chao := BoxMesh.new()
	chao.size = Vector3(20, 0.2, 20)
	geo.add_faces(chao.get_faces(), Transform3D(Basis(), Vector3(0, -0.1, 0)))
	var parede := BoxMesh.new()
	parede.size = Vector3(12, 3, 1)
	geo.add_faces(parede.get_faces(), Transform3D(Basis(), Vector3(0, 1.5, 0)))
	NavigationServer3D.bake_from_source_geometry_data(nav, geo)
	var regiao := NavigationRegion3D.new()
	regiao.navigation_mesh = nav
	root.add_child(regiao)
	var corpo := Node3D.new()
	corpo.position = Vector3(0, 0, -5)
	var agente := NavigationAgent3D.new()
	agente.path_desired_distance = 0.5
	agente.target_desired_distance = 0.6
	corpo.add_child(agente)
	root.add_child(corpo)
	await physics_frame # o mapa só sincroniza no passo de física
	await physics_frame
	agente.target_position = Vector3(0, 0, 5)
	var contornou := 0.0
	for i in 600:
		await physics_frame
		if agente.is_navigation_finished():
			break
		var prox := agente.get_next_path_position()
		corpo.global_position = corpo.global_position.move_toward(prox, 5.0 / 60.0)
		contornou = maxf(contornou, absf(corpo.global_position.x))
	var chegou := corpo.global_position.distance_to(Vector3(0, corpo.global_position.y, 5)) < 1.0
	# A parede vai até x = 6. O caminho passa a 6,5, e path_desired_distance deixa cortar um pouco a quina.
	var ok := nav.get_polygon_count() > 2 and chegou and contornou > 6.1
	print("OK" if ok else "FALHOU: %d polígonos, chegou=%s, desvio=%.2f" % [nav.get_polygon_count(), chegou, contornou])
	quit(0 if ok else 1)
