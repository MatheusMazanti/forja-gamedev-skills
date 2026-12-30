extends SceneTree
# mede: pixels
# render: forward_plus, mobile, gl_compatibility
# Uma parede branca de frente para um sol forte, ao lado de um letreiro. O glow pega o letreiro e deixa a parede em paz. Depois, o mesmo com um letreiro 2D.

var falhas: Array[String] = []
var env := Environment.new()

func aplicar_brilho(sol: DirectionalLight3D, material: StandardMaterial3D) -> void:
	# trecho: brilho
	# O branco de frente para o sol brilha tanto quanto a energia dele, mais o ambiente. O limite fica 20% acima disso.
	var limite := 1.2 * (sol.light_energy + env.ambient_light_energy)
	material.emission_enabled = true
	material.emission = Color(0.1, 0.88, 1.0)
	material.emission_energy_multiplier = 2.5 * limite
	env.glow_enabled = true
	env.glow_hdr_threshold = limite
	env.glow_intensity = 0.4
	# fim: brilho

func aplicar_brilho_2d(viewport: Viewport, letreiro: CanvasItem) -> void:
	# trecho: brilho-2d
	viewport.use_hdr_2d = true                  # em um nó, viewport é get_viewport(); o ajuste de projeto é rendering/viewport/hdr_2d
	env.background_mode = Environment.BG_CANVAS # sem isto, o glow ignora o que é 2D
	env.glow_enabled = true
	letreiro.modulate = Color(4, 4, 4)          # só o que passa de 1 brilha
	# fim: brilho-2d

func conferir(caso: String, ok: bool) -> void:
	if not ok:
		falhas.append(caso)

func caixa(tamanho: Vector3, posicao: Vector3) -> StandardMaterial3D:
	var malha := MeshInstance3D.new()
	malha.mesh = BoxMesh.new()
	malha.mesh.size = tamanho
	malha.mesh.material = StandardMaterial3D.new()
	malha.position = posicao
	root.add_child(malha)
	return malha.mesh.material

func fotografar() -> Image:
	for i in 3:
		await RenderingServer.frame_post_draw
	var foto := root.get_texture().get_image()
	if foto.get_format() in [Image.FORMAT_RGBH, Image.FORMAT_RGBAH]: # com HDR 2D, a imagem lida vem em escala linear
		foto.linear_to_srgb()
	return foto

func halo() -> float: # o quanto o glow soma no canal que mais sobe, de 0 a 1. Não liga o glow: quem liga é o código ensinado
	var ligado := env.glow_enabled
	var com := await fotografar()
	env.glow_enabled = false
	var sem := await fotografar()
	env.glow_enabled = ligado
	var maior := 0.0
	for y in range(0, sem.get_height(), 2):
		for x in range(0, sem.get_width(), 2):
			var a := sem.get_pixel(x, y).clamp()
			var b := com.get_pixel(x, y).clamp()
			maior = maxf(maior, maxf(b.r - a.r, maxf(b.g - a.g, b.b - a.b)))
	return maior

func area_do_halo() -> float: # % da tela que o glow clareia mais de 0,15
	var com := await fotografar()
	env.glow_enabled = false
	var sem := await fotografar()
	env.glow_enabled = true
	var n := 0
	for y in range(0, sem.get_height(), 2):
		for x in range(0, sem.get_width(), 2):
			n += int(com.get_pixel(x, y).get_luminance() - sem.get_pixel(x, y).get_luminance() > 0.15)
	return 400.0 * n / (sem.get_width() * sem.get_height())

func _initialize() -> void:
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.02, 0.02, 0.04)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.2
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	var sol := DirectionalLight3D.new()
	sol.light_energy = 2.0
	root.add_child(sol)
	caixa(Vector3(2, 2, 0.2), Vector3(-1.4, 0, 0)).albedo_color = Color.WHITE
	var material := caixa(Vector3(0.4, 1.6, 0.2), Vector3(1.4, 0, 0))
	material.albedo_color = Color.BLACK
	var camera := Camera3D.new()
	camera.position = Vector3(0, 0, 5)
	root.add_child(camera)

	aplicar_brilho(sol, material)
	if RenderingServer.get_current_rendering_method() == "mobile":
		var cortado := await halo()
		print("Mobile sem HDR 2D, sol de energia 2: o glow soma %.3f" % cortado)
		conferir("no Mobile, sem HDR 2D nada passa do limite", cortado < 0.01)
		root.use_hdr_2d = true
	var letreiro := await halo()
	material.emission = Color(0, 0, 1)
	var azul := await halo()
	material.emission_enabled = false
	var parede := await halo()
	var usado := env.glow_hdr_threshold
	env.glow_hdr_threshold = 1.0
	var parede_baixo := await halo()
	env.glow_hdr_threshold = usado
	env.glow_bloom = 0.2
	var parede_bloom := await halo()
	env.glow_bloom = 0.0
	print("limite %.2f: o glow soma %.3f com o letreiro aceso, %.3f com ele em azul puro e %.3f só com a parede" % [usado, letreiro, azul, parede])
	print("só com a parede: %.3f com o limite em 1,0 e %.3f com glow_bloom em 0,2" % [parede_baixo, parede_bloom])
	conferir("o letreiro ganha halo", letreiro > 0.1)
	conferir("azul puro também ganha halo", azul > 0.1)
	conferir("a parede branca ao sol não ganha halo", parede < 0.003)
	if RenderingServer.get_current_rendering_method() != "gl_compatibility": # nele, a parede já quase não brilhava com o limite em 1,0
		conferir("o limite em 1,0 acenderia a parede", parede_baixo > 0.1)
	conferir("glow_bloom acima de zero acende a parede", parede_bloom > 0.006)

	# O sol baixo refletido em um capô envernizado, com o teto de fábrica do glow e sem teto.
	var capo := MeshInstance3D.new()
	capo.mesh = SphereMesh.new()
	capo.scale = Vector3(3, 1, 4)
	capo.position.y = 50.0 # longe da parede e do letreiro
	var verniz := StandardMaterial3D.new()
	verniz.albedo_color = Color(0.04, 0.25, 0.77)
	verniz.clearcoat_enabled = true
	verniz.clearcoat_roughness = 0.015
	capo.material_override = verniz
	root.add_child(capo)
	camera.look_at_from_position(Vector3(0, 51.2, 5), Vector3(0, 50.2, 0))
	sol.look_at_from_position(Vector3(0, 1.6, -8), Vector3.ZERO)
	sol.light_energy = 10.0
	env.glow_hdr_threshold = 1.2 * (sol.light_energy + env.ambient_light_energy)
	var com_teto := await area_do_halo()
	env.glow_hdr_luminance_cap = 65504.0
	var sem_teto := await area_do_halo()
	env.glow_hdr_luminance_cap = Environment.new().glow_hdr_luminance_cap
	print("sol no verniz: o glow clareia %.1f%% da tela com o teto de fábrica (%.0f) e %.1f%% sem teto" % [com_teto, env.glow_hdr_luminance_cap, sem_teto])
	if RenderingServer.get_current_rendering_method() != "gl_compatibility": # nele, o reflexo já quase não espalha
		conferir("o teto do glow segura o sol no verniz", sem_teto > 1.0 and com_teto < 0.5 * sem_teto)

	for no in root.get_children():
		if no is Node3D:
			no.queue_free()
	root.use_hdr_2d = false
	var placa := ColorRect.new()
	placa.position = Vector2(280, 140)
	placa.size = Vector2(80, 80)
	placa.color = Color(0.1, 0.88, 1.0)
	root.add_child(placa)
	env.glow_hdr_threshold = 1.0
	env.glow_enabled = false # o 2D começa do zero, como em um jogo novo
	aplicar_brilho_2d(root, placa)
	var brilho_2d := await halo()
	placa.modulate = Color.WHITE
	var apagado_2d := await halo()
	print("2D: o glow soma %.3f com modulate em 4 e %.3f em 1" % [brilho_2d, apagado_2d])
	conferir("o letreiro 2D ganha halo", brilho_2d > 0.1 and apagado_2d < 0.01)

	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
