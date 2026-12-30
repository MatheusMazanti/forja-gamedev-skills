# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Três placas de neve, de 2, 10 e 40 cm, com o sol atrás: a luz que atravessa tem de cair com a espessura.
# Depois, uma bola de 1 m com o sol de lado (quanta luz passa da linha da sombra) e uma folha contra o sol.

var camera := Camera3D.new()
var luz := DirectionalLight3D.new()
var ambiente := Environment.new()
var falhas: Array[String] = []

# trecho: transmissao
# material: neve, cera ou pele. sol: a luz que fica atrás da peça.
func acender_na_contraluz(material: StandardMaterial3D, sol: DirectionalLight3D) -> void:
	if RenderingServer.get_current_rendering_method() != "forward_plus":
		return # só existe no Forward+; no Mobile da 4.8 o shader não compila e a peça perde a cor
	material.subsurf_scatter_enabled = true
	material.subsurf_scatter_strength = 1.0 # também multiplica a transmissão
	material.subsurf_scatter_transmittance_enabled = true
	material.subsurf_scatter_transmittance_color = Color(0.32, 0.62, 1.0)
	material.subsurf_scatter_transmittance_depth = 1.0 # a luz cai à metade a um décimo disso: 10 cm
	sol.shadow_enabled = true # a espessura sai do mapa de sombra: sem ele, nada atravessa
	sol.shadow_transmittance_bias = 0.0 # o padrão, 0,05, estraga a conta da espessura no sol
# fim: transmissao

func espalhar_mais() -> void:
	# trecho: escala
	# O padrão, 0,05, espalha a luz por milímetros e não aparece em um objeto de 1 m.
	RenderingServer.sub_surface_scattering_set_scale(0.5, 0.01)
	# fim: escala

func iluminar_folha(material: StandardMaterial3D) -> void:
	# trecho: folha
	material.cull_mode = BaseMaterial3D.CULL_DISABLED # a folha é um plano: precisa dos dois lados
	material.backlight_enabled = true
	material.backlight = Color(0.35, 0.5, 0.1)
	if RenderingServer.get_current_rendering_method() == "gl_compatibility":
		material.backlight = material.backlight.srgb_to_linear() # ele não converte esta cor, e a folha estoura
	# fim: folha

func fotografar() -> Image:
	for i in 4:
		await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func neve() -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color8(223, 230, 240)
	material.roughness = 0.85
	return material

func peca(malha: Mesh, material: Material, onde := Vector3.ZERO) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = malha
	m.material_override = material
	m.position = onde
	root.add_child(m)
	return m

func na_contraluz() -> void:
	var material := neve()
	var placas: Array[MeshInstance3D] = []
	for i in 3:
		var bloco := BoxMesh.new()
		bloco.size = Vector3(2.4, 0.36, [0.02, 0.1, 0.4][i])
		placas.append(peca(bloco, material, Vector3(0, 0.4 - 0.4 * i, -bloco.size.z / 2.0)))
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 1.2
	luz.rotation_degrees = Vector3(0, 180, 0) # atrás das placas, na direção da câmera
	var cores: Array[Color] = []
	for depois in [false, true]:
		if depois:
			acender_na_contraluz(material, luz)
		var foto := await fotografar()
		for y: int in [60, 180, 300]:
			cores.append(foto.get_pixel(320, y).srgb_to_linear())
	var ganho: Array[float] = []
	for i in 3:
		ganho.append(cores[i + 3].b - cores[i].b)
	print("ganho de luz azul na contraluz: %.2f com 2 cm, %.2f com 10 cm, %.2f com 40 cm; cor da fina %s" % (ganho + [cores[3]]))
	if RenderingServer.get_current_rendering_method() != "forward_plus":
		if cores[3] != cores[0] or cores[5] != cores[2]:
			falhas.append("fora do Forward+ a neve continua com a cor dela")
	elif ganho[0] < 0.5 or ganho[2] > 0.03 or cores[3].b < 3.0 * cores[3].r:
		falhas.append("a placa fina acende azulada na contraluz e a grossa não")
	elif absf(ganho[1] / ganho[0] - 0.5) > 0.15:
		falhas.append("a luz cai à metade a um décimo da profundidade")
	for p in placas:
		p.free()
	ambiente.ambient_light_color = Color.BLACK

func de_lado() -> void: # luz logo depois da linha da sombra em uma bola de 1 m
	var material := neve()
	material.subsurf_scatter_enabled = true
	material.subsurf_scatter_strength = 1.0
	var bola := peca(SphereMesh.new(), material)
	camera.size = 1.2
	luz.rotation_degrees = Vector3(0, -90, 0)
	luz.shadow_enabled = false
	var padrao := (await fotografar()).get_pixel(326, 180).srgb_to_linear().g
	espalhar_mais()
	var maior := (await fotografar()).get_pixel(326, 180).srgb_to_linear().g
	print("luz do outro lado da linha da sombra: %.4f com a escala padrão, %.4f com 0,5" % [padrao, maior])
	if maior < 0.02 or padrao > maior / 3.0:
		falhas.append("com a escala maior a luz passa da linha da sombra")
	bola.free()

func folha_contra_o_sol() -> void:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color8(90, 130, 50)
	var folha := peca(QuadMesh.new(), material)
	luz.rotation_degrees = Vector3(-20, 180, 0)
	luz.shadow_enabled = true
	var antes := (await fotografar()).get_pixel(320, 180).srgb_to_linear()
	iluminar_folha(material)
	var depois := (await fotografar()).get_pixel(320, 180).srgb_to_linear()
	folha.rotation.y = PI
	var verso := (await fotografar()).get_pixel(320, 180).srgb_to_linear()
	print("folha contra o sol: %.3f sem, %.3f com backlight, %.3f vista pelo verso" % [antes.g, depois.g, verso.g])
	if antes.g > 0.005 or depois.g < 0.03 or absf(verso.g - depois.g) > 0.005:
		falhas.append("a folha deixa de ser preta contra o sol, dos dois lados")
	if depois.g > 0.07:
		falhas.append("a folha tem o mesmo brilho em todo renderizador")

func _initialize() -> void:
	var mundo := WorldEnvironment.new()
	mundo.environment = ambiente
	root.add_child(mundo)
	ambiente.background_mode = Environment.BG_COLOR # fundo preto
	ambiente.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.ambient_light_color = Color(0.3, 0.3, 0.3)
	root.add_child(luz)
	camera.position.z = 3.0
	root.add_child(camera)
	await na_contraluz()
	if RenderingServer.get_current_rendering_method() == "forward_plus":
		await de_lado()
	await folha_contra_o_sol()
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
