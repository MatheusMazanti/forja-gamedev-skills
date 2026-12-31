extends SceneTree
# mede: pixels, chamadas, física
# render: forward_plus, mobile, gl_compatibility
# Liga o spray em um fundo escuro e mede o que ele acende, parado no tempo. Depois desliga uma peça por vez e compara.

const Spray := preload("res://demo/spray.gd")
const Efeitos2D := preload("res://demo/efeitos_2d.gd")
var falhas: Array[String] = []
var camera := Camera3D.new()

func conferir(caso: String, ok: bool) -> void:
	if not ok:
		falhas.append(caso)

func fotografar() -> Image:
	for i in 3:
		await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func congelado(derrapagem: float) -> GPUParticles3D: # já cheio e parado no tempo, para a conta não depender do relógio
	var p := Spray.criar(derrapagem)
	p.use_fixed_seed = true
	p.seed = 7
	p.preprocess = 0.9
	p.speed_scale = 0.0
	root.add_child(p)
	return p

func contar(foto: Image, vazio: Image) -> Dictionary: # pixels acesos, quantos deles de leve, e a soma da luz
	var n := {acesos = 0, macios = 0, luz = 0.0}
	for y in range(0, foto.get_height(), 2):
		for x in range(0, foto.get_width(), 2):
			var d := foto.get_pixel(x, y).get_luminance() - vazio.get_pixel(x, y).get_luminance()
			if absf(d) > 0.02:
				n.acesos += 4
				n.luz += 4.0 * d
				if d < 0.5:
					n.macios += 4
	return n

func cortes(foto: Image) -> int: # pixels claros logo acima de um pixel escuro: a partícula fatiada pelo chão
	var n := 0
	for y in range(foto.get_height() * 5 / 8, foto.get_height() - 1):
		for x in foto.get_width():
			if foto.get_pixel(x, y).get_luminance() - foto.get_pixel(x, y + 1).get_luminance() > 0.12:
				n += 1
	return n

func olhar(de: Vector3, para: Vector3) -> void:
	camera.look_at_from_position(de, para)

func _initialize() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.1, 0.12, 0.16)
	camera.environment = env
	root.add_child(camera)
	olhar(Vector3(0, 1.5, 6), Vector3(0, 0.5, 0))
	var vazio := await fotografar()
	var antes := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
	var p := congelado(1.0)
	var spray := contar(await fotografar(), vazio)
	var chamadas := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME) - antes
	print("%d pixels acesos, %.0f%% de leve, %d chamada a mais" % [spray.acesos, 100.0 * spray.macios / maxi(spray.acesos, 1), chamadas])
	conferir("as partículas aparecem na tela", spray.acesos > 5000)
	conferir("as partículas têm borda macia e somem no fim", spray.macios > 0.8 * spray.acesos)
	conferir("todas as partículas saem em uma chamada de desenho", chamadas == 1)
	if spray.acesos == 0: # sem nada na tela, não há o que comparar daqui em diante
		return encerrar()

	var material: StandardMaterial3D = p.draw_pass_1.material
	material.billboard_keep_scale = not material.billboard_keep_scale
	var sem_escala := contar(await fotografar(), vazio)
	material.billboard_keep_scale = not material.billboard_keep_scale
	print("sem billboard_keep_scale: %d pixels" % sem_escala.acesos)
	conferir("billboard_keep_scale faz valer os tamanhos", sem_escala.acesos > 1.3 * spray.acesos)

	# De cima, vendo só o fim do jato, a mais de 4 m do emissor.
	olhar(Vector3(0, 3, 4.1), Vector3(0, 1.27, 5.1))
	camera.fov = 58
	p.visible = false
	var vazio_longe := await fotografar()
	p.visible = true
	var longe := contar(await fotografar(), vazio_longe)
	var caixa := p.visibility_aabb
	p.visibility_aabb = AABB(Vector3(-4, -4, -4), Vector3(8, 8, 8))
	var padrao := contar(await fotografar(), vazio_longe)
	p.visibility_aabb = caixa
	print("fim do jato: %d pixels com a caixa certa, %d com a caixa padrão" % [longe.acesos, padrao.acesos])
	conferir("a caixa de visibilidade cobre o jato inteiro", longe.acesos > 500 and padrao.acesos == 0)

	camera.fov = 75
	olhar(Vector3(0, 1.5, 6), Vector3(0, 0.5, 0))
	var chao := MeshInstance3D.new()
	chao.mesh = PlaneMesh.new()
	chao.mesh.size = Vector2(30, 30)
	chao.mesh.material = StandardMaterial3D.new()
	chao.mesh.material.albedo_color = Color(0.1, 0.12, 0.16)
	chao.mesh.material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	root.add_child(chao)
	var macio := await fotografar()
	material.proximity_fade_enabled = not material.proximity_fade_enabled
	var duro := await fotografar()
	print("cortes secos contra o chão: %d com proximity_fade, %d sem" % [cortes(macio), cortes(duro)])
	conferir("a borda é macia contra o chão", cortes(macio) < 0.4 * cortes(duro))
	material.proximity_fade_enabled = not material.proximity_fade_enabled
	chao.queue_free()

	# Com o tempo correndo: mexer em amount_ratio mantém o jato, mexer em amount recomeça do zero.
	p.speed_scale = 1.0
	p.preprocess = 0.0
	p.amount_ratio = 0.9
	var ratio := contar(await fotografar(), vazio)
	p.amount = 1500
	var amount := contar(await fotografar(), vazio)
	print("logo depois da troca: %d pixels com amount_ratio, %d com amount" % [ratio.acesos, amount.acesos])
	conferir("trocar amount recomeça o jato", amount.acesos < 0.5 * ratio.acesos)
	p.queue_free()

	var metade := congelado(0.5)
	var fraco := contar(await fotografar(), vazio)
	metade.queue_free()
	print("com metade da derrapagem: %d pixels, contra %d" % [fraco.acesos, spray.acesos])
	conferir("a emissão acompanha a derrapagem", fraco.acesos > 0.4 * spray.acesos and fraco.acesos < 0.85 * spray.acesos)

	congelado(0.0)
	var parado := contar(await fotografar(), vazio)
	print("sem derrapagem: %d pixels" % parado.acesos)
	conferir("sem derrapagem, nada é emitido", parado.acesos == 0)

	await andando()
	await em_2d()
	encerrar()

## O jato a 100 km/h, visto de cima. Devolve onde o rastro começa e acaba, em metros a partir do ponto em que parou de soltar, e a parte dele sem partícula nenhuma.
func correr(acompanha: bool, so_o_fim := false) -> Dictionary:
	const V := 100.0 / 3.6
	var p := Spray.criar(1.0)
	p.process_material.gravity = Vector3.ZERO # parada no ar: o que se vê é onde cada uma nasceu
	p.process_material.initial_velocity_min = 0.0
	p.process_material.initial_velocity_max = 0.0
	p.draw_pass_1.size = Vector2(0.25, 0.25)
	if not acompanha and not so_o_fim:
		p.visibility_aabb = AABB(Vector3.ONE * -60, Vector3.ONE * 120) # para comparar só os tufos
	root.add_child(p)
	var t := 0.0
	while t < 1.4:
		await process_frame
		var dt := p.get_process_delta_time()
		p.position.z -= V * dt
		t += dt
		if acompanha:
			Spray.acompanhar(p, 1.0 if t < 1.1 else 0.0, Vector3(0, 0, -V))
		elif t >= 1.1:
			p.amount_ratio = 0.0
		if t < 1.1:
			camera.position.z = p.position.z + 8.0
	p.speed_scale = 0.0
	if so_o_fim: # só o fim do rastro, com o carro longe da tela
		camera.position.z = p.position.z + 21.0
	var foto := await fotografar()
	p.queue_free()
	var com: Array[int] = []
	for x in foto.get_width(): # o rastro corre na horizontal da foto
		for y in range(170, 190):
			if foto.get_pixel(x, y).get_luminance() > 0.03:
				com.append(x)
				break
	if com.is_empty():
		return {comeca = INF, buracos = 1.0}
	return {comeca = (com[0] - 320) * camera.size / 360.0 + 8.0, buracos = 1.0 - com.size() / float(com[-1] - com[0] + 1)}

func andando() -> void:
	for n in root.get_children():
		if n != camera:
			n.free()
	camera.environment.background_color = Color.BLACK
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 11.25 # 32 pixels por metro
	camera.basis = Basis(Vector3.BACK, Vector3.RIGHT, Vector3.UP) # de cima, com o +Z do mundo para a direita da foto
	camera.position.y = 20.0
	var certo := await correr(true)
	var sem := await correr(false)
	print("a 100 km/h, o rastro começa a %.1f m de onde parou de soltar e tem %.0f%% de buracos; sem acompanhar(), %.0f%%" % [certo.comeca, 100.0 * certo.buracos, 100.0 * sem.buracos])
	conferir("com o carro andando, a neve fica onde nasceu", absf(certo.comeca) < 3.0)
	conferir("a 100 km/h o rastro não vira tufos", certo.buracos < 0.35 and sem.buracos > 0.5)
	var fim := await correr(true, true)
	var fim_sem := await correr(false, true)
	print("só o fim do rastro na tela: %s com acompanhar(), %s sem" % [fim.comeca < INF, fim_sem.comeca < INF])
	conferir("o fim do rastro aparece com o carro fora da tela", fim.comeca < INF and fim_sem.comeca == INF)

func em_2d() -> void: # as receitas de um jogo 2D, congeladas 0,1 s depois de cada acontecimento
	for n in root.get_children():
		n.free()
	RenderingServer.set_default_clear_color(Color.BLACK)
	var vazio := await fotografar()
	var antes := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
	var e := Efeitos2D.new()
	root.add_child(e)
	var olhar_em := func(lugar: Vector2, raio := 60) -> Dictionary: # o que acendeu em volta do ponto: quantos pixels e o centro deles
		var foto := await fotografar()
		var r := {n = 0, x = 0.0, y = 0.0, esquerda = 0}
		for y in range(maxi(0, int(lugar.y) - raio), mini(360, int(lugar.y) + raio)):
			for x in range(maxi(0, int(lugar.x) - raio), mini(640, int(lugar.x) + raio)):
				if foto.get_pixel(x, y).get_luminance() - vazio.get_pixel(x, y).get_luminance() > 0.3:
					r.n += 1
					r.x += x - lugar.x
					r.y += y - lugar.y
					r.esquerda += int(x < lugar.x)
		r.x /= maxi(r.n, 1)
		r.y /= maxi(r.n, 1)
		return r
	var congelar := func(s: float) -> void:
		for p: CPUParticles2D in e.get_children():
			if p.emitting:
				p.use_fixed_seed = true
				p.seed = 11
				p.restart()
				p.request_particles_process(s)
				p.speed_scale = 0.0
	var soltar := func(nome: StringName, lugar: Vector2, s := 0.1, para := Vector2.ZERO) -> Dictionary:
		for p: CPUParticles2D in e.get_children(): # apaga o que sobrou do caso anterior
			p.speed_scale = 1.0
			p.visible = false
			p.emitting = false
		e.soltar(nome, lugar, para)
		for p: CPUParticles2D in e.get_children():
			p.visible = p.emitting
		congelar.call(s)
		return await olhar_em.call(lugar)
	var meio := Vector2(320, 180)
	var r := {}
	for nome in [&"passo", &"pouso", &"faisca", &"moeda"]:
		r[nome] = await soltar.call(nome, meio)
	print("em 2D, pixels acesos: ", r)
	conferir("em 2D, as quatro receitas aparecem na tela", r.values().all(func(v): return v.n > 60))
	conferir("em 2D, a poeira do passo fica para trás", r.passo.x < -5.0 and r.passo.y < 0.0)
	conferir("em 2D, a poeira do pouso abre para os dois lados", r.pouso.esquerda > 0.25 * r.pouso.n and r.pouso.esquerda < 0.75 * r.pouso.n)
	var golpe: Dictionary = await soltar.call(&"faisca", meio, 0.1, Vector2.LEFT)
	conferir("em 2D, a faísca sai para o lado pedido", r.faisca.x > 5.0 and golpe.x < -5.0)
	var tarde: Dictionary = await soltar.call(&"pouso", meio, 0.25)
	print("a poeira do pouso, 0,25 s depois: %.1f px do chão" % tarde.y)
	conferir("em 2D, a poeira não cai como pedra", tarde.n > 20 and tarde.y < 0.0)
	await soltar.call(&"pouso", meio)
	var chamadas := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME) - antes
	conferir("em 2D, cada emissor sai em uma chamada", chamadas == 2) # o pouso usa dois

	for p: CPUParticles2D in e.get_children():
		p.visible = true
		p.speed_scale = 1.0
		p.emitting = false
	for i in 4:
		e.soltar(&"moeda", Vector2(70 + i * 120, 180))
	congelar.call(0.1)
	await fotografar()
	e.soltar(&"moeda", Vector2(550, 180)) # a quinta usa de novo o primeiro emissor, que ainda está no ar
	for p: CPUParticles2D in e.get_children():
		if p.global_position.x == 550.0:
			p.request_particles_process(0.1)
	var quinta: Dictionary = await olhar_em.call(Vector2(550, 180), 50)
	print("quinta moeda seguida: %d pixels" % quinta.n)
	conferir("em 2D, o efeito novo aparece mesmo com todos os emissores ocupados", quinta.n > 60)

	# Um corpo de verdade: cai, pousa e corre 3 s. O pouso solta uma vez, e o passo, uma vez a cada 26 px.
	var chao := StaticBody2D.new()
	chao.add_child(CollisionShape2D.new())
	chao.get_child(0).shape = WorldBoundaryShape2D.new()
	chao.position.y = 300
	root.add_child(chao)
	var corpo := CharacterBody2D.new()
	corpo.add_child(CollisionShape2D.new())
	corpo.get_child(0).shape = RectangleShape2D.new()
	corpo.position = Vector2(40, 200)
	root.add_child(corpo)
	var conta := {passo = 0, pouso = 0}
	var vagas: Dictionary = e._vez.duplicate()
	var correu := 0.0
	for i in 240:
		await physics_frame
		corpo.velocity.y += 980.0 / 60.0
		corpo.velocity.x = 160.0 if corpo.is_on_floor() and correu < 480.0 else 0.0
		corpo.move_and_slide()
		if corpo.is_on_floor():
			correu += corpo.get_position_delta().x
		e.seguir(corpo, corpo.position + Vector2(0, 10))
		for nome in conta:
			conta[nome] += posmod(e._vez[nome] - vagas[nome], 4)
		vagas = e._vez.duplicate()
	print("queda e %.0f px de corrida: %s" % [correu, conta])
	conferir("em 2D, o corpo solta poeira ao pousar e a cada passada", conta.pouso == 2 and absi(conta.passo - int(correu / 26.0)) <= 1)

	# Parado em cima de uma plataforma que anda 240 px.
	var plataforma := AnimatableBody2D.new()
	plataforma.add_child(CollisionShape2D.new())
	plataforma.get_child(0).shape = RectangleShape2D.new()
	plataforma.get_child(0).shape.size = Vector2(200, 20)
	plataforma.position = Vector2(300, 100)
	root.add_child(plataforma)
	corpo.position = Vector2(300, 75)
	corpo.velocity = Vector2.ZERO
	e.seguir(corpo, corpo.position) # zera a passada e a queda da corrida
	var de := corpo.position.x
	var passos := 0
	for i in 120:
		await physics_frame
		plataforma.position.x += 2.0
		corpo.velocity.y += 980.0 / 60.0
		corpo.move_and_slide()
		var vez: int = e._vez.passo
		e.seguir(corpo, corpo.position + Vector2(0, 10))
		passos += int(e._vez.passo != vez)
	print("de carona por %.0f px: %d passos" % [corpo.position.x - de, passos])
	conferir("em 2D, quem está parado em plataforma que anda não solta poeira", corpo.position.x - de > 200.0 and passos == 0)

func encerrar() -> void:
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
