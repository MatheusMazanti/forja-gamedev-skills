extends SceneTree
# mede: física
# Solta corpos sobre a fase montada a partir do texto e vê onde pousam. Depois empurra 24 caixas por um chão de
# 120 blocos, com a colisão da skill, com a do Godot sem ajuste e com um corpo por bloco.

const Fase := preload("fase.gd")

var falhas: Array[String] = []

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func montar(mapa: String, junta := 0) -> TileMapLayer: # junta: troca o physics_quadrant_size da skill
	var img := Image.create(16, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color.WHITE)
	var fase := Fase.new()
	fase.textura = ImageTexture.create_from_image(img)
	if mapa:
		fase.mapa = mapa
	root.add_child(fase)
	if junta:
		fase.physics_quadrant_size = junta
	return fase

func vestir(corpo: PhysicsBody2D, posicao: Vector2) -> void: # caixa de 10 x 10 que só bate no chão
	var forma := CollisionShape2D.new()
	forma.shape = RectangleShape2D.new()
	forma.shape.size = Vector2(10, 10)
	corpo.add_child(forma)
	corpo.position = posicao
	corpo.collision_layer = 2
	root.add_child(corpo)

func pousar(x: float) -> float: # altura em que o corpo para
	var corpo := CharacterBody2D.new()
	vestir(corpo, Vector2(x, 0))
	for i in 90:
		await physics_frame
		corpo.velocity.y += 10
		corpo.move_and_slide()
	return corpo.position.y if corpo.is_on_floor() else INF

func andar() -> int: # quadros em que um CharacterBody2D a 180 px/s perdeu velocidade
	var corpo := CharacterBody2D.new()
	vestir(corpo, Vector2(30, -6))
	var lentos := 0
	for i in 240:
		await physics_frame
		var antes := corpo.position.x
		corpo.velocity = Vector2(180, corpo.velocity.y + 10)
		corpo.move_and_slide()
		lentos += int(corpo.position.x - antes < 2.9)
	return lentos

func empurrar(capsula := false) -> int: # quantas caixas ficaram presas em uma emenda
	var caixas: Array[RigidBody2D] = []
	for i in 24:
		var c := RigidBody2D.new()
		vestir(c, Vector2(24 + i * 1.7, -5.5))
		if capsula:
			c.get_child(0).shape = CapsuleShape2D.new()
			c.get_child(0).shape.radius = 5
			c.get_child(0).shape.height = 10.5
		c.lock_rotation = true
		c.linear_damp_mode = RigidBody2D.DAMP_MODE_REPLACE # sem o freio do ar
		c.physics_material_override = PhysicsMaterial.new()
		c.physics_material_override.friction = 0.0
		caixas.append(c)
	for i in 30:
		await physics_frame
	for i in 24:
		caixas[i].linear_velocity = Vector2(100 + 15 * i, 0) # uma velocidade para cada: engancha mais em umas que em outras
	for i in 180:
		await physics_frame
	var presas := 0
	for c in caixas:
		presas += int(c.linear_velocity.x < 50.0)
		c.free()
	return presas

func corpos(fase: TileMapLayer) -> int: # corpos de física que formam o chão de 120 blocos
	var achados := {}
	for x in 120:
		var q := PhysicsPointQueryParameters2D.new()
		q.position = fase.map_to_local(Vector2i(x, 0))
		for r in root.world_2d.direct_space_state.intersect_point(q):
			achados[r.rid] = true
	return achados.size()

func conferir_letras() -> void: # letra vira cena no pé do bloco, e mapa com erro não monta nada
	var moeda := Marker2D.new()
	moeda.gizmo_extents = 7 # para reconhecer a cena certa
	var cena := PackedScene.new()
	cena.pack(moeda)
	moeda.free()
	var textura := ImageTexture.create_from_image(Image.create(16, 16, false, Image.FORMAT_RGBA8))
	var fase := Fase.new()
	fase.textura = textura
	fase.cenas = {"o": cena}
	fase.mapa = "\n....\n.o..\n####\n"
	root.add_child(fase)
	var filhos := fase.get_children().map(func(n: Node2D): return n.position)
	exigir(filhos == [Vector2(24, 32)] and fase.get_child(0).gizmo_extents == 7.0, "a letra vira a cena dela, no pé do bloco")
	fase.free()
	exigir(Fase.conferir("....\n...\n####", []) == "linha 2: tem 3 letras, e a primeira tem 4", "a linha torta é dita, com o número dela")
	exigir(Fase.conferir("....\n.ox.\n####", ["o"]) == "linha 2, coluna 3: letra 'x' desconhecida", "a letra desconhecida é dita, com linha e coluna")
	exigir(Fase.conferir("\n....\n####\n", []) == "", "linha vazia no começo e no fim não é erro")
	exigir(Fase.conferir("....\r\n####\r\n", []) == "", "o fim de linha do Windows não é letra desconhecida")
	exigir(Fase.conferir("P.P.\n####", ["P", "F"], "PF") == "a letra 'P' aparece 2 vezes, e precisa ser 1\na letra 'F' aparece 0 vezes, e precisa ser 1", "falta ou sobra do que é único é dita")
	fase = Fase.new()
	fase.textura = textura
	fase.cenas = {"o": cena}
	fase.unicas = "o"
	fase.mapa = "#.#"
	Engine.print_error_messages = false # o push_error que se espera aqui reprovaria o teste
	root.add_child(fase)
	Engine.print_error_messages = true
	exigir(fase.get_used_cells().is_empty(), "o mapa com erro não monta uma fase pela metade")
	fase.free()

func _initialize() -> void:
	Engine.physics_ticks_per_second = 480 # 8 vezes mais rápido, com o mesmo passo de 1/60 s
	Engine.time_scale = 8.0
	Engine.max_physics_steps_per_frame = 64
	var fase := montar("")
	var degrau := await pousar(80)
	var chao := await pousar(150)
	print("no degrau, o corpo para em y = %.2f (certo: 27); no chão, em y = %.2f (certo: 43); %d blocos" % [degrau, chao, fase.get_used_cells().size()])
	exigir(absf(degrau - 27) < 0.5 and absf(chao - 43) < 0.5, "o corpo pousa em cima do bloco")
	var pontos := [Vector2(8, 56), Vector2(80, 40), Vector2(88, 24), Vector2(184, 56)].map(func(p): return fase.get_cell_source_id(fase.local_to_map(p)) >= 0)
	exigir(fase.get_used_cells().size() == 14 and pontos == [true, true, false, true], "cada # do texto vira um bloco no lugar certo")
	fase.free()
	conferir_letras()

	var resumo := {}
	for junta in [0, 16, 1]:
		fase = montar("#".repeat(120), junta)
		await physics_frame
		await physics_frame
		resumo[junta] = { corpos = corpos(fase), lentos = await andar(), presas = await empurrar(), capsulas = await empurrar(true) }
		fase.free()
		await physics_frame
	print("120 blocos e 24 caixas, com a colisão da skill (0), a do Godot sem ajuste (16) e a de um corpo por bloco (1): ", resumo)
	exigir(resumo[0].corpos == 1 and resumo[16].corpos <= 9 and resumo[1].corpos == 120, "os blocos vizinhos viram uma forma só")
	exigir(resumo[0].presas == 0, "a caixa desliza pelo chão sem enganchar")
	exigir(resumo[1].presas >= 12 and resumo[16].presas < resumo[1].presas, "com um corpo por bloco, a caixa engancha nas emendas")
	exigir(resumo[16].presas > 0 and resumo[16].capsulas == 0, "com a colisão do Godot sem ajuste, a cápsula passa onde a caixa engancha")
	exigir(resumo.values().all(func(r): return r.lentos == 0), "CharacterBody2D não engancha")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
