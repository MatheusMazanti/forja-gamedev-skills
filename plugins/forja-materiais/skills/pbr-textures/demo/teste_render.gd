# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Fotografa um plano com cada pacote ORM e confere se a oclusão, a roughness, o metal, a cor e a normal chegam aos pixels.

var chao := MeshInstance3D.new()
var sol := DirectionalLight3D.new()
var falhas: Array[String] = []

func _tex(c: Color) -> ImageTexture:
	var img := Image.create(4, 4, false, Image.FORMAT_RGB8)
	img.fill(c)
	return ImageTexture.create_from_image(img)

func _material(cor: Texture2D, normal: Texture2D, orm: Texture2D) -> Material:
	# trecho: orm
	var m := ORMMaterial3D.new()   # lê R=oclusão, G=roughness, B=metal da mesma textura
	m.albedo_texture = cor
	m.orm_texture = orm
	m.ao_enabled = true            # vem desligado: sem esta linha a oclusão é ignorada
	m.normal_enabled = true        # também vem desligado
	m.normal_texture = normal
	# fim: orm
	return m

func _fotografar(material: Material) -> float: # luz linear no centro da tela
	chao.material_override = material
	for i in 3:
		await RenderingServer.frame_post_draw
	return root.get_texture().get_image().get_pixel(320, 180).srgb_to_linear().g

func _luz(orm: Color, normal := Color(0.5, 0.5, 1.0)) -> float:
	return await _fotografar(_material(_tex(Color(0.6, 0.6, 0.6)), _tex(normal), _tex(orm)))

func _initialize() -> void:
	var ambiente := WorldEnvironment.new()
	ambiente.environment = Environment.new()
	ambiente.environment.background_mode = Environment.BG_COLOR # fundo preto: metal liso não tem o que refletir
	ambiente.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.environment.ambient_light_color = Color.WHITE
	var camera := Camera3D.new()
	camera.position.y = 2.0
	camera.rotation.x = -PI / 2.0
	chao.mesh = PlaneMesh.new()
	(chao.mesh as PlaneMesh).size = Vector2(10, 10)
	root.add_child(ambiente)
	root.add_child(camera)
	root.add_child(chao)
	sol.visible = false
	root.add_child(sol)

	# Só luz ambiente: oclusão, metal e cor.
	var aberto := await _luz(Color(1.0, 0.9, 0.0))
	var ocluido := await _luz(Color(0.3, 0.9, 0.0))
	var metal := await _luz(Color(1.0, 0.9, 1.0))
	print("luz ambiente: aberto %.3f, oclusão 0,3 %.3f, metal %.3f" % [aberto, ocluido, metal])
	if absf(ocluido / aberto - 0.3) > 0.05:
		falhas.append("a oclusão do ORM não escurece no Godot (%.2f da luz, esperado 0,30)" % (ocluido / aberto))
	if metal > 0.2 * aberto:
		falhas.append("o canal de metal não muda nada")
	if absf(aberto - Color(0.6, 0.6, 0.6).srgb_to_linear().g) > 0.03:
		falhas.append("a cor da textura não chega ao pixel (%.3f)" % aberto)

	# Só sol, a pino: o centro da tela está no meio do brilho, que depende da roughness.
	ambiente.environment.ambient_light_color = Color.BLACK
	sol.visible = true
	sol.rotation_degrees.x = -90.0
	var reto := await _luz(Color(1.0, 0.5, 0.0))
	var reto_ocluido := await _luz(Color(0.3, 0.5, 0.0))
	var fixo := StandardMaterial3D.new()
	fixo.albedo_color = Color(0.6, 0.6, 0.6)
	fixo.roughness = 0.5
	var referencia := await _fotografar(fixo)
	print("sol a pino, roughness 0,5: ORM %.3f, material fixo %.3f, ORM com oclusão %.3f" % [reto, referencia, reto_ocluido])
	if absf(reto / referencia - 1.0) > 0.03:
		falhas.append("o verde do ORM não vira roughness")
	if absf(reto_ocluido / reto - 1.0) > 0.01:
		falhas.append("a oclusão escurece a luz do sol")

	# Só sol, inclinado: a normal que vira para ele recebe mais luz.
	sol.rotation_degrees = Vector3(-45, 90, 0) # vem do lado +X
	var plana := await _luz(Color(1.0, 1.0, 0.0))
	var virada := await _luz(Color(1.0, 1.0, 0.0), Color(0.75, 0.5, 0.933))
	print("sol a 45 graus: normal plana %.3f, virada para ele %.3f" % [plana, virada])
	if virada < 1.15 * plana:
		falhas.append("o normal map não muda a luz")
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
