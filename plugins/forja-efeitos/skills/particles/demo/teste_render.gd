extends SceneTree
# mede: pixels, chamadas
# render: forward_plus, mobile, gl_compatibility
# Liga o spray em um fundo escuro e mede o que ele acende, parado no tempo. Depois desliga uma peça por vez e compara.

const Spray := preload("res://demo/spray.gd")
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

	encerrar()

func encerrar() -> void:
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
