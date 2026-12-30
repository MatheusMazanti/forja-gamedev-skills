# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Pista com uma faixa de água à esquerda e asfalto à direita, sob sol e céu, com a câmera parada contra a luz.
# Compara a imagem antes e depois do mapa, e o mapa com dois materiais de roughness fixa, 0,06 e 0,85.

var camera := Camera3D.new()
var pista := MeshInstance3D.new()

# trecho: roughness
# mapa: textura com a roughness no canal verde, de 0 (espelho) a 1 (fosco)
func aplicar_roughness(material: StandardMaterial3D, mapa: Texture2D) -> void:
	material.roughness = 1.0 # multiplica a textura; deixar em 0,5 corta tudo pela metade
	material.roughness_texture = mapa
	material.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN # o padrão é o vermelho, que no ORM guarda a oclusão
# fim: roughness

func asfalto(roughness: float) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(0.3, 0.3, 0.3)
	material.roughness = roughness
	return material

# Luz linear média da faixa de água (x) e do asfalto (y).
func fotografar(material: Material) -> Vector2:
	pista.material_override = material
	for i in 4:
		await RenderingServer.frame_post_draw
	var foto := root.get_texture().get_image()
	var soma := Vector2.ZERO
	for y in range(135, 165, 3):
		for x in range(100, 220, 4):
			soma += Vector2(foto.get_pixel(x, y).srgb_to_linear().g, foto.get_pixel(640 - x, y).srgb_to_linear().g)
	return soma / 300.0

func _initialize() -> void:
	var mundo := WorldEnvironment.new()
	mundo.environment = Environment.new()
	mundo.environment.background_mode = Environment.BG_SKY
	mundo.environment.sky = Sky.new()
	mundo.environment.sky.sky_material = ProceduralSkyMaterial.new()
	root.add_child(mundo)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-15, 180, 0) # à frente da câmera, a 15 graus do horizonte
	root.add_child(sol)
	camera.position = Vector3(0, 1.5, 4)
	camera.rotation_degrees.x = -14
	root.add_child(camera)
	pista.mesh = PlaneMesh.new()
	(pista.mesh as PlaneMesh).size = Vector2(20, 20)
	root.add_child(pista)
	var imagem := Image.create(64, 4, false, Image.FORMAT_RGB8)
	imagem.fill(Color(1.0, 0.85, 0.0)) # como em um ORM: sem oclusão no vermelho, sem metal no azul
	imagem.fill_rect(Rect2i(0, 0, 32, 4), Color(1.0, 0.06, 0.0))
	var mapa := ImageTexture.create_from_image(imagem)

	var material := asfalto(0.5)
	var antes := await fotografar(material)
	aplicar_roughness(material, mapa)
	var depois := await fotografar(material)
	var agua := (await fotografar(asfalto(0.06))).x
	var seco := (await fotografar(asfalto(0.85))).y
	camera.position = Vector3(0, 8, 0) # de cima, o reflexo quase some
	camera.rotation_degrees.x = -90
	var de_cima := await fotografar(material)
	print("água ÷ asfalto: %.2f antes, %.2f depois, %.2f visto de cima" % [antes.x / antes.y, depois.x / depois.y, de_cima.x / de_cima.y])
	print("mapa ÷ material de roughness fixa: água %.3f, asfalto %.3f" % [depois.x / agua, depois.y / seco])
	var falhas: Array[String] = []
	if absf(antes.x / antes.y - 1.0) > 0.03 or depois.x / depois.y < 1.3:
		falhas.append("contra a luz, a água fica mais clara que o asfalto")
	if absf(depois.x / agua - 1.0) > 0.03 or absf(depois.y / seco - 1.0) > 0.03:
		falhas.append("cada parte fica com a roughness gravada no verde")
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
