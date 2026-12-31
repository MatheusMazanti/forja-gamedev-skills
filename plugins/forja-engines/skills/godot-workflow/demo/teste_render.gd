# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Prova a tabela "O que cada renderizador não faz": liga um recurso por vez e conta os pixels que mudaram.

const MOBILE := ["forward_plus", "mobile"]
const SO_FORWARD := ["forward_plus"]
var ambiente := Environment.new()
var falhas: Array[String] = []

func _initialize() -> void:
	await process_frame
	root.size = Vector2i(192, 108) # pequeno: aqui a GPU é simulada pelo processador
	montar()
	await foto(3)
	var base := await foto(1)
	var foco: CameraAttributesPractical = root.get_node("Camera").attributes
	var pele: StandardMaterial3D = root.get_node("Bola").material_override
	for t: Array in [
		# recurso, onde funciona, como ligar, quadros até aparecer
		["SSR", SO_FORWARD, func(v): ambiente.ssr_enabled = v, 3],
		["SSIL", SO_FORWARD, func(v): ambiente.ssil_enabled = v, 3],
		["SDFGI", SO_FORWARD, func(v): ambiente.sdfgi_enabled = v, 6],
		["névoa volumétrica", SO_FORWARD, func(v): ambiente.volumetric_fog_enabled = v, 3],
		["subsurface", SO_FORWARD, func(v): pele.subsurf_scatter_enabled = v, 3],
		["TAA", SO_FORWARD, func(v): root.use_taa = v, 6],
		["VoxelGI", SO_FORWARD, func(v): root.get_node("Luz").visible = v, 4],
		["SSAO", ["forward_plus", "gl_compatibility"], func(v): ambiente.ssao_enabled = v, 3],
		["FXAA", MOBILE, func(v): root.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if v else Viewport.SCREEN_SPACE_AA_DISABLED, 2],
		["SMAA", MOBILE, func(v): root.screen_space_aa = Viewport.SCREEN_SPACE_AA_SMAA if v else Viewport.SCREEN_SPACE_AA_DISABLED, 2],
		["desfoque de campo", MOBILE, func(v): foco.dof_blur_far_enabled = v, 2],
		["subemissor", MOBILE, func(v): root.get_node("Mae").emitting = v, 20],
	]:
		t[2].call(true)
		var pixels := mudou(base, await foto(t[3]))
		t[2].call(false)
		await foto(1)
		confere(t[0], t[1], pixels > 10, "%d pixels" % pixels)
	# A trilha só existe onde a partícula passou: parada, some. Sem suporte, a malha aparece inteira nos dois casos.
	var trilha: GPUParticles3D = root.get_node("Trilha")
	trilha.show()
	var andando := 0
	for i in 40:
		andando = amarelo(await foto(1)).size.x
		if andando > 5:
			break
	trilha.process_material.initial_velocity_min = 0.0
	trilha.process_material.initial_velocity_max = 0.0
	trilha.restart()
	var parada := amarelo(await foto(6)).size.y
	confere("trilha de partícula", MOBILE, andando > 5 and parada < 4, "%d pixels andando, %d parada" % [andando, parada])
	for f in falhas: # no fim: o Godot escreve muito aviso entre um recurso e outro
		print("FALHOU: ", f)
	print("OK" if falhas.is_empty() else "%d falha(s)" % falhas.size())
	quit(0 if falhas.is_empty() else 1)

func confere(recurso: String, onde: Array, funcionou: bool, medida: String) -> void:
	var metodo := RenderingServer.get_current_rendering_method()
	print("%-20s %s" % [recurso, medida])
	if funcionou != (metodo in onde):
		falhas.append("a tabela de renderizadores erra em %s no %s: %s" % [recurso, metodo, medida])

func foto(quadros: int) -> Image:
	for i in quadros:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func mudou(a: Image, b: Image) -> int:
	var n := 0
	for y in a.get_height():
		for x in a.get_width():
			var c := a.get_pixel(x, y) - b.get_pixel(x, y)
			n += int(absf(c.r) + absf(c.g) + absf(c.b) > 0.012)
	return n

func amarelo(img: Image) -> Rect2i:
	var r := Rect2i()
	for y in img.get_height():
		for x in img.get_width():
			var c := img.get_pixel(x, y)
			if c.r > 0.9 and c.g > 0.9 and c.b < 0.3:
				r = r.expand(Vector2i(x, y)).expand(Vector2i(x + 1, y + 1)) if r.has_area() else Rect2i(x, y, 1, 1)
	return r

func caixa(nome: String, tamanho: Vector3, posicao: Vector3, cor: Color) -> StandardMaterial3D:
	var m := MeshInstance3D.new()
	m.name = nome
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.material_override = StandardMaterial3D.new()
	m.material_override.albedo_color = cor
	m.position = posicao
	root.add_child(m)
	return m.material_override

func particulas(nome: String, quantas: int, cor: Color, malha: PrimitiveMesh) -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.name = nome
	p.amount = quantas
	p.position = Vector3(0, 1.8, 1)
	p.process_material = ParticleProcessMaterial.new()
	p.process_material.gravity = Vector3.ZERO
	malha.material = StandardMaterial3D.new()
	malha.material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	malha.material.cull_mode = BaseMaterial3D.CULL_DISABLED
	malha.material.albedo_color = cor
	p.draw_pass_1 = malha
	return p # quem chama completa e só então põe na cena

func montar() -> void:
	var camera := Camera3D.new()
	camera.name = "Camera"
	camera.attributes = CameraAttributesPractical.new()
	camera.attributes.dof_blur_far_distance = 3.0
	root.add_child(camera)
	camera.look_at_from_position(Vector3(0, 2.2, 5), Vector3(0, 0.6, 0))
	ambiente.background_mode = Environment.BG_COLOR
	ambiente.background_color = Color(0.5, 0.6, 0.8)
	ambiente.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.ambient_light_color = Color.WHITE
	ambiente.ambient_light_energy = 0.6
	ambiente.volumetric_fog_density = 0.1
	ambiente.ssao_intensity = 6.0
	var mundo := WorldEnvironment.new()
	mundo.environment = ambiente
	root.add_child(mundo)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-50, 30, 0)
	sol.shadow_enabled = true
	root.add_child(sol)
	var chao := caixa("Chao", Vector3(10, 0.2, 10), Vector3(0, -0.1, 0), Color(0.6, 0.6, 0.6))
	chao.metallic = 0.8 # espelho gasto: SSR e VoxelGI aparecem nele
	chao.roughness = 0.1
	caixa("Vermelha", Vector3(0.3, 2, 4), Vector3(-1.5, 1, 0), Color(1, 0.1, 0.1))
	caixa("Verde", Vector3(0.3, 2, 4), Vector3(1.5, 1, 0), Color(0.1, 1, 0.1))
	caixa("Bola", Vector3(0.8, 0.8, 0.8), Vector3(0, 0.4, 0), Color(0.9, 0.8, 0.7)).subsurf_scatter_strength = 1.0
	var luz := VoxelGI.new()
	luz.name = "Luz"
	luz.size = Vector3(10, 4, 10)
	luz.position.y = 1.8
	luz.subdiv = VoxelGI.SUBDIV_64
	root.add_child(luz)
	luz.bake()
	luz.hide()
	var fita := RibbonTrailMesh.new()
	fita.size = 0.15
	var trilha := particulas("Trilha", 1, Color.YELLOW, fita)
	fita.material.use_particle_trails = true
	trilha.trail_enabled = true
	trilha.position.x = -1.3
	trilha.preprocess = 0.4
	trilha.process_material.direction = Vector3.RIGHT
	trilha.process_material.spread = 0.0
	trilha.process_material.particle_flag_align_y = true # a fita segue o eixo Y da partícula
	trilha.process_material.initial_velocity_min = 3.0
	trilha.process_material.initial_velocity_max = 3.0
	trilha.hide()
	root.add_child(trilha)
	var cubo := BoxMesh.new()
	cubo.size = Vector3.ONE * 0.4
	var filha := particulas("Filha", 64, Color.MAGENTA, cubo)
	filha.emitting = false
	filha.process_material.initial_velocity_max = 0.5
	root.add_child(filha)
	var mae := particulas("Mae", 1, Color.WHITE, SphereMesh.new())
	mae.draw_pass_1 = null # só a filha desenha: se algo aparecer, o subemissor funcionou
	mae.emitting = false
	mae.process_material.sub_emitter_mode = ParticleProcessMaterial.SUB_EMITTER_CONSTANT
	mae.process_material.sub_emitter_frequency = 30.0
	root.add_child(mae)
	mae.sub_emitter = mae.get_path_to(filha)
