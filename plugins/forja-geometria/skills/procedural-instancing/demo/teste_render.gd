extends SceneTree
# render: forward_plus, gl_compatibility
# mede: pixels, chamadas
# Desenha 500 cubos vistos de cima e confere, na tela, que cada um está no lugar pedido, que a cor e o giro variam,
# que a semente decide a imagem e que o conjunto custa as mesmas chamadas de desenho que um cubo só.

const Povoar := preload("res://demo/povoar.gd")
const Vegetacao := preload("res://demo/vegetacao.gd")
var falhas: Array[String] = []

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 22.0
	root.add_child(camera)
	camera.look_at_from_position(Vector3(0, 20, 0), Vector3.ZERO, Vector3.FORWARD)
	var ambiente := WorldEnvironment.new()
	ambiente.environment = Environment.new()
	ambiente.environment.background_mode = Environment.BG_COLOR
	ambiente.environment.background_color = Color.BLACK
	ambiente.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.environment.ambient_light_color = Color.WHITE
	root.add_child(ambiente)
	var malha := BoxMesh.new()
	malha.size = Vector3.ONE * 0.6
	var posicoes := PackedVector3Array()
	for i in 500:
		posicoes.append(Vector3(i % 25 - 12.0, 0, i / 25 - 9.5))
	var um := MeshInstance3D.new() # controle: a mesma malha, uma vez só
	um.mesh = malha
	root.add_child(um)
	var chamadas_de_um := await chamadas()
	um.free()
	var no: MultiMeshInstance3D = Povoar.povoar(malha, posicoes, 21)
	root.add_child(no)
	var chamadas_de_todos := await chamadas()
	var imagem := root.get_texture().get_image()
	no.free()
	var iguais: Array[bool] = []
	for semente: int in [21, 22]:
		no = Povoar.povoar(malha, posicoes, semente)
		root.add_child(no)
		await chamadas()
		iguais.append(root.get_texture().get_image().get_data() == imagem.get_data())
		no.free()
	var no_lugar := 0
	var girados := 0
	var claros: Array[float] = []
	for p in posicoes:
		var luz := imagem.get_pixelv(Vector2i(camera.unproject_position(p))).get_luminance()
		var vao := imagem.get_pixelv(Vector2i(camera.unproject_position(p + Vector3(0.5, 0, 0.5)))).get_luminance()
		no_lugar += int(luz > 0.2 and vao < 0.05) # cubo no ponto pedido e fundo entre um cubo e outro
		girados += int(imagem.get_pixelv(Vector2i(camera.unproject_position(p + Vector3(0.26, 0, 0.26)))).get_luminance() < 0.05) # a quina do cubo reto cobre este ponto; a do girado, não
		claros.append(luz)
	var variacao: float = claros.max() - claros.min()
	print("%d de 500 no lugar, %d chamadas (um cubo só: %d), luz varia %.2f, %d com a quina fora do lugar, imagem igual com a mesma semente e com outra: %s" % [no_lugar, chamadas_de_todos, chamadas_de_um, variacao, girados, iguais])
	conferir(no_lugar == 500, "as instâncias não estão nos lugares pedidos")
	conferir(chamadas_de_todos == chamadas_de_um, "500 cópias gastam mais chamadas do que uma")
	conferir(variacao > 0.15, "a cor por instância não aparece")
	conferir(girados > 250 and girados < 480, "cada cópia deveria ter o seu giro")
	conferir(iguais[0] and not iguais[1], "a mesma semente deveria dar a mesma imagem, e outra semente, outra")
	for n in root.get_children():
		n.free()
	await vegetacao()
	print("OK" if falhas.is_empty() else "FALHOU")
	quit(0 if falhas.is_empty() else 1)

func chamadas() -> int:
	for i in 3:
		await RenderingServer.frame_post_draw
	return RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)

func conferir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)
		print("FALHOU: ", caso)

## MultiMesh de uma planta. O material das cópias fica com quem chama.
func plantar(malha: Mesh, material: Material, lugares: Array[Transform3D]) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = malha
	mm.instance_count = lugares.size()
	for i in lugares.size():
		mm.set_instance_transform(i, lugares[i])
	var no := MultiMeshInstance3D.new()
	no.multimesh = mm
	no.material_override = material
	root.add_child(no)
	return no

func fotografar() -> Image:
	await chamadas()
	return root.get_texture().get_image()

func brilho(foto: Image, x: int, y: int) -> float:
	var c := foto.get_pixel(x, y)
	return maxf(c.r, maxf(c.g, c.b))

func escuro(foto: Image) -> float: # % da tela quase preta
	var n := 0
	for y in range(0, foto.get_height(), 2):
		for x in range(0, foto.get_width(), 2):
			n += int(brilho(foto, x, y) < 0.2)
	return 400.0 * n / (foto.get_width() * foto.get_height())

func apagado(certa: Image, virada: Image) -> float: # % da tela que perde mais de um terço do brilho
	var n := 0
	for y in range(0, certa.get_height(), 2):
		for x in range(0, certa.get_width(), 2):
			n += int(brilho(virada, x, y) < 0.66 * brilho(certa, x, y))
	return 400.0 * n / (certa.get_width() * certa.get_height())

func vegetacao() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("a9c6dd")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("dbe9ff")
	env.ambient_light_energy = 0.45
	var camera := Camera3D.new()
	camera.environment = env
	camera.fov = 50
	root.add_child(camera)
	camera.look_at_from_position(Vector3(0, 1.8, 9), Vector3(0, 2.2, -8))
	var sol := DirectionalLight3D.new()
	sol.light_color = Color("ffe6c0")
	sol.light_energy = 1.3
	root.add_child(sol)
	sol.look_at_from_position(Vector3(9, 12, 10), Vector3.ZERO)
	var chao := MeshInstance3D.new()
	chao.mesh = PlaneMesh.new()
	chao.mesh.size = Vector2(160, 160)
	chao.mesh.material = StandardMaterial3D.new()
	chao.mesh.material.albedo_color = Color("5f7034")
	root.add_child(chao)
	var folhagem: ShaderMaterial = Vegetacao.material(rng)
	var sem_plantas := await chamadas()
	var espalhar := func(n: int, largo: float, fundo: float) -> Array[Transform3D]:
		var l: Array[Transform3D] = []
		for i in n:
			l.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU) * rng.randf_range(0.8, 1.4), Vector3((rng.randf() - 0.5) * largo, 0, 4.0 - rng.randf() * fundo)))
		return l
	var triangulos := {}
	for planta in [["arvore", Vegetacao.arvore(rng), 24, 70.0, 50.0], ["longe", Vegetacao.arvore(rng, true), 40, 90.0, 80.0], ["arbusto", Vegetacao.arbusto(rng), 40, 40.0, 30.0], ["capim", Vegetacao.capim(rng), 2000, 24.0, 24.0]]:
		plantar(planta[1], folhagem, espalhar.call(planta[2], planta[3], planta[4]))
		triangulos[planta[0]] = planta[1].surface_get_array_len(0) / 3
	folhagem.set_shader_parameter(&"sopro", Vector2.ZERO) # sem vento, as duas fotos têm as folhas no mesmo lugar
	var codigo := folhagem.shader.code
	folhagem.shader.code = codigo.replace("if (!FRONT_FACING) { NORMAL = -NORMAL; }", "")
	var virada := await fotografar()
	folhagem.shader.code = codigo
	var certa := await fotografar()
	var custo := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME) - sem_plantas
	print("triângulos: %s; %d chamadas para as 4 plantas; quase preto em %.1f%% da tela, e %.1f%% sem o conserto da normal, que apaga %.1f%% da tela" % [triangulos, custo, escuro(certa), escuro(virada), apagado(certa, virada)])
	conferir(triangulos.arvore <= 210 and triangulos.longe <= 60 and triangulos.arbusto <= 40 and triangulos.capim <= 9 and custo == 4, "as plantas são baratas")
	conferir(apagado(certa, virada) > 5.0 and escuro(certa) < 5.0, "nenhuma folha preta com a normal consertada")
	if OS.has_environment("FORJA_FOTO"):
		certa.save_png(OS.get_environment("FORJA_FOTO") + "_certa.png")
		virada.save_png(OS.get_environment("FORJA_FOTO") + "_virada.png")

	# Duas árvores iguais, uma girada meia volta, com o vento para a direita da tela.
	for n in root.get_children():
		if n is MultiMeshInstance3D or n == chao:
			n.free()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 6.0
	camera.look_at_from_position(Vector3(0, 3, 10), Vector3(0, 3, 0))
	plantar(Vegetacao.arvore(rng), folhagem, [Transform3D(Basis(), Vector3(-2.6, 0, 0)), Transform3D(Basis(Vector3.UP, PI), Vector3(2.6, 0, 0))] as Array[Transform3D])
	var parado := centros(await fotografar())
	folhagem.set_shader_parameter(&"sopro", Vector2(1, 0))
	var andou: Array[Vector4] = []
	for i in 9:
		andou.append(centros(await fotografar()) - parado)
		await create_timer(0.4).timeout
	var copa := andou.map(func(v): return v.x)
	var outra := andou.map(func(v): return v.y)
	var pe := andou.map(func(v): return maxf(absf(v.z), absf(v.w)))
	print("ao vento, a copa anda de %.1f a %.1f cm, a da cópia girada, de %.1f a %.1f, e o pé, até %.1f" % [copa.min(), copa.max(), outra.min(), outra.max(), pe.max()])
	conferir(copa.max() - copa.min() > 4.0 and copa.max() > 5.0 and pe.max() < 1.0, "a copa cede ao vento e o pé fica no lugar")
	conferir(outra.max() > 5.0 and outra.min() > -2.0, "cópia girada cede para o mesmo lado")

	# O tronco ao lado de uma caixa com a mesma cor em um StandardMaterial3D, só com a luz ambiente.
	sol.visible = false
	var caixa := MeshInstance3D.new()
	caixa.mesh = BoxMesh.new()
	caixa.position.y = 1.0
	caixa.mesh.material = StandardMaterial3D.new()
	caixa.mesh.material.albedo_color = Color("4b3a2c")
	caixa.mesh.material.roughness = 0.9
	root.add_child(caixa)
	var foto := await fotografar()
	var tronco := foto.get_pixelv(Vector2i(camera.unproject_position(Vector3(-2.56, 1, 0))))
	var certo := foto.get_pixelv(Vector2i(camera.unproject_position(Vector3(0, 1, 0))))
	print("cor do tronco: %s; da caixa com a mesma cor: %s" % [tronco.to_html(false), certo.to_html(false)])
	conferir(absf(tronco.r - certo.r) + absf(tronco.g - certo.g) + absf(tronco.b - certo.b) < 0.06, "a cor do vértice é a mesma em todo renderizador")

func centros(foto: Image) -> Vector4: # centro em x, em cm, da copa e do pé: copa esquerda, copa direita, pé esquerdo, pé direito
	var r := Vector4()
	for k in 4:
		var soma := 0.0
		var n := 0
		for y in range(60, 190) if k < 2 else range(340, 355):
			for x in range(320 * (k % 2), 320 * (k % 2) + 320):
				var c := foto.get_pixel(x, y)
				if absf(c.r - 0.663) + absf(c.b - 0.867) > 0.08: # não é o fundo
					soma += x
					n += 1
		r[k] = soma / maxi(n, 1) * 600.0 / 360.0
	return r
