extends SceneTree
# render: forward_plus, gl_compatibility
# mede: pixels, chamadas
# Desenha 500 cubos vistos de cima e confere, na tela, que cada um está no lugar pedido, que a cor e o giro variam,
# que a semente decide a imagem e que o conjunto custa as mesmas chamadas de desenho que um cubo só.

const Povoar := preload("res://demo/povoar.gd")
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
	conferir(variacao > 0.05, "a cor por instância não aparece")
	conferir(girados > 250 and girados < 480, "cada cópia deveria ter o seu giro")
	conferir(iguais[0] and not iguais[1], "a mesma semente deveria dar a mesma imagem, e outra semente, outra")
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
