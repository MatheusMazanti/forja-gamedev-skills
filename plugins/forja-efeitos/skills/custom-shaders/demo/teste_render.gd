extends SceneTree
# mede: pixels
# render: forward_plus, mobile, gl_compatibility
# À esquerda, um quadrado roxo que se dissolve diante de uma parede verde; à direita, a sombra dele. Embaixo, água sobre três fundos de distância conhecida.
# No alto, quadrados de material comum com a cor que a água deveria ter.

const FUNDOS: Array[float] = [0.1, 1.0, 3.0] # metros entre a água e o que está atrás
var falhas: Array[String] = []
var sol := DirectionalLight3D.new()

func quadrado(material: Material, onde: Vector3, lado := 1.0) -> void:
	var malha := MeshInstance3D.new()
	malha.mesh = QuadMesh.new()
	malha.mesh.size = Vector2(lado, lado)
	malha.position = onde
	malha.material_override = material
	root.add_child(malha)

func liso(cor: Color) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = cor
	return material

func criar_dissolver(ruido: Texture2D) -> ShaderMaterial:
	# trecho: uso
	var material := ShaderMaterial.new()
	material.shader = load("res://demo/dissolver.gdshader")
	material.set_shader_parameter("ruido", ruido)
	material.set_shader_parameter("quanto", 0.4)
	# fim: uso
	return material

func fotografar() -> Image:
	for i in 3:
		await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func medir(material: ShaderMaterial, quanto: float) -> Dictionary: # partes do quadrado, de 0 a 1
	material.set_shader_parameter("quanto", quanto)
	var foto := await fotografar()
	var n := {furos = 0.0, sombra = 0.0}
	for y in range(120, 240, 2):
		for x in range(120, 240, 2):
			var c := foto.get_pixel(x, y)
			if c.g > c.r + 0.2:
				n.furos += 1.0 / 3600.0 # a parede verde aparece
			if foto.get_pixel(x + 240, y).g < 0.4:
				n.sombra += 1.0 / 3600.0
	print("quanto %.1f: furos em %.0f%%, sombra em %.0f%%" % [quanto, 100 * n.furos, 100 * n.sombra])
	return n

func medir_brasa(material: ShaderMaterial, quanto: float) -> Array: # com o sol apagado: quantos pixels acesos e a cor do mais claro
	material.set_shader_parameter("quanto", quanto)
	sol.visible = false
	var foto := await fotografar()
	sol.visible = true
	var n := 0
	var pico := Color.BLACK
	for y in range(120, 240):
		for x in range(120, 240):
			var c := foto.get_pixel(x, y)
			if c.r > 0.3:
				n += 1
			if c.r + c.g + c.b > pico.r + pico.g + pico.b:
				pico = c
	return [n, pico]

func diferenca(a: Color, b: Color) -> float:
	return 255.0 * maxf(absf(a.r - b.r), maxf(absf(a.g - b.g), absf(a.b - b.b)))

func conferir(caso: String, ok: bool) -> void:
	if not ok:
		falhas.append(caso)

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 6.0 # 60 pixels por metro
	camera.position.z = 5.0
	camera.far = 12.0
	camera.environment = Environment.new()
	camera.environment.background_mode = Environment.BG_COLOR # sem luz ambiente
	root.add_child(camera)
	sol.rotation_degrees.y = -45 # a sombra na parede, 4 m atrás, cai 4 m para a direita
	sol.shadow_enabled = true
	sol.shadow_blur = 0.0
	sol.light_specular = 0.0
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	root.add_child(sol)
	quadrado(liso(Color(0.1, 0.8, 0.2)), Vector3(0, 0, -4), 12)
	var gerador := FastNoiseLite.new()
	gerador.frequency = 0.008
	var ruido := NoiseTexture2D.new()
	ruido.width = 256
	ruido.height = 256
	ruido.seamless = true
	ruido.noise = gerador
	await ruido.changed
	var material := criar_dissolver(ruido)
	quadrado(material, Vector3(-7.0 / 3.0, 0, 0), 2)

	var agua := ShaderMaterial.new()
	agua.shader = load("res://demo/agua.gdshader")
	var rasa := Color(0.36, 0.78, 0.76)
	var funda := Color(0.03, 0.22, 0.38)
	var em_srgb := RenderingServer.get_current_rendering_method() == "gl_compatibility"
	for i in FUNDOS.size():
		quadrado(agua, Vector3(i * 1.5 - 4.0, -2.3, 0))
		quadrado(liso(Color.BLACK), Vector3(i * 1.5 - 4.0, -2.3, -FUNDOS[i]))
		var k := 1.0 - exp(-FUNDOS[i] * 1.1)
		var cor := rasa.lerp(funda, k) if em_srgb else rasa.srgb_to_linear().lerp(funda.srgb_to_linear(), k).linear_to_srgb()
		quadrado(liso(cor if FUNDOS[i] > 0.25 else Color.WHITE), Vector3(i * 1.5 - 4.0, 2.3, 0))

	var inteiro := await medir(material, 0.0)
	var metade := await medir(material, 0.4)
	var sumiu := await medir(material, 1.0)
	conferir("o dissolver fura o objeto", inteiro.furos == 0.0 and metade.furos > 0.2 and metade.furos < 0.6 and sumiu.furos > 0.99)
	conferir("a sombra acompanha o corte", inteiro.sombra > 0.95 and absf(metade.sombra + metade.furos - 1.0) < 0.06 and sumiu.sombra == 0.0)
	var frio := await medir_brasa(material, 0.0)
	var quente := await medir_brasa(material, 0.4)
	print("brasa: %d pixels com o objeto inteiro, %d com 0,4; cor mais clara %s" % [frio[0], quente[0], quente[1]])
	conferir("a brasa só acende na borda do corte", frio[0] == 0 and quente[0] > 200)
	conferir("a brasa tem a mesma cor em todo renderizador", diferenca(quente[1], Color(1.0, 0.9, 0.24)) < 20)

	var foto := await fotografar()
	for i in FUNDOS.size():
		var x := 320 + int(60 * (i * 1.5 - 4.0))
		var d := diferenca(foto.get_pixel(x, 180 + 138), foto.get_pixel(x, 180 - 138))
		print("água com fundo a %.1f m: a %.0f de 255 da cor calculada" % [FUNDOS[i], d])
		conferir("a cor da água segue a profundidade", d < 6)
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
