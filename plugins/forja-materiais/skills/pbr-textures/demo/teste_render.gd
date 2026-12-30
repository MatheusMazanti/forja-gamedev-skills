# render: forward_plus, gl_compatibility
extends SceneTree
# Fotografa um plano com cada pacote ORM e confere que a oclusão e o metal chegam aos pixels.

var chao := MeshInstance3D.new()

func _tex(c: Color) -> ImageTexture:
	var img := Image.create(4, 4, false, Image.FORMAT_RGB8)
	img.fill(c)
	return ImageTexture.create_from_image(img)

func _material(orm: Texture2D) -> Material:
	var cor := _tex(Color(0.6, 0.6, 0.6))
	var normal := _tex(Color(0.5, 0.5, 1.0))
	var m := ORMMaterial3D.new()   # lê R=oclusão, G=roughness, B=metal da mesma textura
	m.albedo_texture = cor
	m.orm_texture = orm
	m.ao_enabled = true            # vem desligado: sem esta linha a oclusão é ignorada
	m.normal_enabled = true
	m.normal_texture = normal
	return m

# Luz linear no centro da tela com esse pacote.
func _luz(orm: Color) -> float:
	chao.material_override = _material(_tex(orm))
	for i in 3:
		await RenderingServer.frame_post_draw
	return root.get_texture().get_image().get_pixel(320, 180).srgb_to_linear().g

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
	var aberto := await _luz(Color(1.0, 0.9, 0.0))
	var ocluido := await _luz(Color(0.3, 0.9, 0.0))
	var metal := await _luz(Color(1.0, 0.9, 1.0))
	print("luz: aberto %.3f, oclusão 0,3 %.3f, metal %.3f" % [aberto, ocluido, metal])
	var falhas: Array[String] = []
	if absf(ocluido / aberto - 0.3) > 0.05:
		falhas.append("a oclusão do ORM não escurece no Godot (%.2f da luz, esperado 0,30)" % (ocluido / aberto))
	if absf(metal - aberto) < 0.02:
		falhas.append("o canal de metal não muda nada")
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
