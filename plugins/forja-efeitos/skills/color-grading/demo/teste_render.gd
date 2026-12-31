extends SceneTree
# mede: pixels
# render: forward_plus, mobile, gl_compatibility
# Nove faixas de cor passam pelo tone mapping e depois pela LUT. O esperado de cada faixa sai da conta: LUT aplicada na cor que aparecia sem ela.

const FAIXAS: Array[Color] = [Color(0.05, 0.05, 0.05), Color(0.25, 0.25, 0.25), Color(0.5, 0.5, 0.5), Color(0.75, 0.75, 0.75), Color(0.95, 0.95, 0.95),
	Color(0.7, 0.15, 0.1), Color(0.15, 0.6, 0.2), Color(0.15, 0.25, 0.7), Color(0.8, 0.7, 0.2)]
var falhas: Array[String] = []

# trecho: cube
# Lê o .cube e devolve a textura 3D que o Environment aceita.
func ler_cube(caminho: String) -> ImageTexture3D:
	var n := 0
	var cores: Array[Color] = []
	for linha in FileAccess.get_file_as_string(caminho).split("\n"):
		if linha.begins_with("LUT_3D_SIZE"):
			n = linha.get_slice(" ", 1).to_int()
		elif linha.get_slice(" ", 0).is_valid_float():
			var rgb := linha.split_floats(" ", false)
			cores.append(Color(rgb[0], rgb[1], rgb[2]))
	var fatias: Array[Image] = []
	for b in n: # no .cube o vermelho varia mais rápido, depois o verde, depois o azul
		var fatia := Image.create_empty(n, n, false, Image.FORMAT_RGBAH)
		for g in n:
			for r in n:
				fatia.set_pixel(r, g, cores[(b * n + g) * n + r])
		fatias.append(fatia)
	var lut := ImageTexture3D.new()
	lut.create(Image.FORMAT_RGBAH, n, n, n, false, fatias)
	return lut
# fim: cube

func aplicar_lut(env: Environment, caminho: String) -> void:
	# trecho: uso
	env.adjustment_enabled = true # sem esta linha a LUT é ignorada em silêncio
	env.adjustment_color_correction = ler_cube(caminho)
	# fim: uso

func aplicar_rampa(env: Environment) -> void:
	# trecho: rampa
	var degrade := Gradient.new()
	degrade.set_color(0, Color(0.02, 0.02, 0.05)) # o preto fica azulado
	degrade.set_color(1, Color(1.0, 0.97, 0.9))   # o branco fica quente
	var rampa := GradientTexture1D.new()
	rampa.gradient = degrade
	env.adjustment_enabled = true
	env.adjustment_color_correction = rampa
	# fim: rampa

func identidade(c: Color) -> Color:
	return c

func clima(c: Color) -> Color: # sombra fria e luz quente: o tom depende da luminância, coisa que uma curva por canal não faz
	return (c * Color(0.75, 0.98, 1.25).lerp(Color(1.15, 1.0, 0.75), c.get_luminance())).clamp()

func gravar_cube(caminho: String, n: int, cor: Callable) -> void: # a mesma ordem de scripts/gerar_lut.py
	var linhas := PackedStringArray(['TITLE "teste"', "LUT_3D_SIZE %d" % n, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"])
	for b in n:
		for g in n:
			for r in n:
				var c: Color = cor.call(Color(r, g, b) / (n - 1.0))
				linhas.append("%.6f %.6f %.6f" % [c.r, c.g, c.b])
	FileAccess.open(caminho, FileAccess.WRITE).store_string("\n".join(linhas) + "\n")

func fotografar() -> Array[Color]:
	for i in 3:
		await RenderingServer.frame_post_draw
	var foto := root.get_texture().get_image()
	var cores: Array[Color] = []
	for i in FAIXAS.size():
		cores.append(foto.get_pixel(int((i + 0.5) * foto.get_width() / FAIXAS.size()), foto.get_height() / 2))
	return cores

func distancia(a: Array[Color], b: Array[Color]) -> float: # maior diferença em um canal, de 0 a 255
	var maior := 0.0
	for i in a.size():
		maior = maxf(maior, 255.0 * maxf(absf(a[i].r - b[i].r), maxf(absf(a[i].g - b[i].g), absf(a[i].b - b[i].b))))
	return maior

func conferir(caso: String, ok: bool) -> void:
	if not ok:
		falhas.append(caso)

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.keep_aspect = Camera3D.KEEP_WIDTH
	camera.size = FAIXAS.size()
	camera.position.z = 5.0
	root.add_child(camera)
	for i in FAIXAS.size():
		var material := StandardMaterial3D.new()
		material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		material.albedo_color = FAIXAS[i]
		var faixa := MeshInstance3D.new()
		faixa.mesh = QuadMesh.new()
		faixa.mesh.size = Vector2(1, 20)
		faixa.material_override = material
		faixa.position.x = i - FAIXAS.size() / 2.0 + 0.5
		root.add_child(faixa)
	var env := Environment.new()
	env.tonemap_mode = Environment.TONE_MAPPER_ACES # muda bastante as cores: a LUT só acerta se vier depois
	camera.environment = env
	env.adjustment_enabled = true # no Compatibility, ligar os ajustes já mexe um pouco nas cores fortes: a foto "sem" passa pelo mesmo caminho
	var sem := await fotografar()
	env.adjustment_enabled = false

	var esperado: Array[Color] = []
	esperado.assign(sem.map(clima))
	gravar_cube("res://clima.cube", 33, clima)
	aplicar_lut(env, "res://clima.cube")
	var com := await fotografar()
	print("distância até a cor pedida: %.0f sem a LUT, %.0f com ela (em 255)" % [distancia(sem, esperado), distancia(com, esperado)])
	conferir("cada cor sai como a LUT manda, depois do tone mapping", distancia(sem, esperado) > 30.0 and distancia(com, esperado) < 9.0)

	var erros: Array[float] = []
	for n: int in [9, 17, 33]: # LUT que não muda nada: o que sobra é o erro de leitura da engine
		gravar_cube("res://neutra.cube", n, identidade)
		aplicar_lut(env, "res://neutra.cube")
		erros.append(distancia(await fotografar(), sem))
	print("erro de uma LUT neutra: %.0f com 9³, %.0f com 17³, %.0f com 33³ (em 255)" % erros)
	conferir("a LUT de 33³ erra menos que a de 9³", erros[0] > 10.0 and erros[2] < 7.0)

	esperado.assign(sem.map(func(c: Color) -> Color: return Color(lerpf(0.02, 1.0, c.r), lerpf(0.02, 0.97, c.g), lerpf(0.05, 0.9, c.b))))
	env.adjustment_enabled = false
	aplicar_rampa(env)
	com = await fotografar()
	print("rampa: %.0f sem ela, %.0f com ela (em 255)" % [distancia(sem, esperado), distancia(com, esperado)])
	conferir("a rampa vira uma curva por canal", distancia(sem, esperado) > 15.0 and distancia(com, esperado) < 6.0)

	env.adjustment_color_correction = null
	env.adjustment_saturation = 1.2
	var vivas := await fotografar()
	var croma := func(cores: Array[Color]) -> float: return 255.0 * (cores[5].r - cores[5].b) # a faixa vermelha
	print("adjustment_saturation em 1,2: vermelho menos azul de %.0f para %.0f; cinza mudou %.0f (em 255)" % [croma.call(sem), croma.call(vivas), 255.0 * absf(vivas[2].r - sem[2].r)])
	conferir("adjustment_saturation muda a saturação e não mexe no cinza", croma.call(vivas) > croma.call(sem) * 1.1 and absf(vivas[2].r - sem[2].r) < 0.01)

	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
