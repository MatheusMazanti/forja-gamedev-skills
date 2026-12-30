# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Um chão branco e uma bola de metal, sem céu e com o céu da skill. Mede quanta luz o céu manda para a cena
# e aponta a câmera para onde a luz vem, para achar o sol desenhado no céu.
# O céu entra em um Environment recém-criado, só com o código da skill, e depois em outro que tinha luz ambiente fixa.

const CHAO := Vector3(-1.2, 0, -4)
const METAL := Vector3(0.8, 0.5, -4)

var cam := Camera3D.new()
var sol := DirectionalLight3D.new()
var falhas: Array[String] = []

func por_ceu(env: Environment) -> void:
	# trecho: ceu
	var ceu := Sky.new()
	ceu.sky_material = PhysicalSkyMaterial.new() # o sol do céu segue a DirectionalLight3D sozinho
	env.background_mode = Environment.BG_SKY     # o fundo e o reflexo passam a vir do céu
	env.sky = ceu
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY # se havia uma cor fixa, sem isto ela continua e o céu não ilumina
	sol.rotation_degrees = Vector3(-9, 40, 0)    # 9° acima do horizonte
	sol.light_angular_distance = 0.5             # com 0, o padrão, o céu só clareia em volta: o disco do sol não é desenhado
	# fim: ceu

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func por(malha: PrimitiveMesh, posicao: Vector3, metalico: float) -> void:
	var m := MeshInstance3D.new()
	m.mesh = malha
	m.position = posicao
	m.material_override = StandardMaterial3D.new()
	m.material_override.metallic = metalico
	m.material_override.metallic_specular = 0.0 # o chão só espalha luz, sem brilho
	m.material_override.roughness = 1.0 - 0.8 * metalico
	root.add_child(m)

func fotografar(quadros := 12) -> Image: # o céu refaz a luz ambiente aos poucos, em vários quadros
	for i in quadros:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

## Luz linear média em volta do pixel onde o ponto do mundo aparece.
func luz(foto: Image, ponto: Vector3) -> float:
	var c := Vector2i(cam.unproject_position(ponto))
	var soma := 0.0
	for y in range(-3, 4):
		for x in range(-3, 4):
			soma += foto.get_pixelv(c + Vector2i(x, y)).srgb_to_linear().get_luminance()
	return soma / 49.0

func olhar_a_cena() -> void:
	cam.fov = 50
	cam.look_at_from_position(Vector3(0, 1.5, 0), Vector3(0, 0, -4))

## Aponta a câmera para onde a luz vem. Devolve a quantos graus dali está o ponto mais claro do céu (x)
## e quantas vezes ele é mais claro que o céu a 1,5° dali (y).
func sol_no_ceu() -> Vector2:
	cam.fov = 10
	cam.look_at_from_position(Vector3(0, 1.5, 0), Vector3(0, 1.5, 0) + sol.basis.z)
	var foto := await fotografar(3)
	var cinza := foto.duplicate() as Image
	cinza.convert(Image.FORMAT_L8)
	var px := cinza.get_data()
	var maior := 0
	for v in px:
		maior = maxi(maior, v)
	var soma := Vector2.ZERO
	var n := 0
	for i in px.size():
		if px[i] >= maior * 0.97:
			soma += Vector2(i % 640 + 0.5, i / 640 + 0.5)
			n += 1
	var desvio := rad_to_deg(cam.project_ray_normal(soma / n).angle_to(sol.basis.z))
	var ao_lado := luz(foto, cam.position + sol.basis.z.rotated(sol.basis.y, deg_to_rad(1.5)))
	var no_sol := luz(foto, cam.position + sol.basis.z)
	olhar_a_cena()
	return Vector2(desvio, no_sol / maxf(ao_lado, 0.00001))

func _initialize() -> void:
	var metodo := RenderingServer.get_current_rendering_method()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	root.add_child(sol)
	root.add_child(cam)
	olhar_a_cena()
	var piso := PlaneMesh.new()
	piso.size = Vector2(50, 50)
	por(piso, Vector3.ZERO, 0.0)
	por(SphereMesh.new(), METAL, 1.0)

	# A luz direcional só desenha o sol no céu, sem bater na cena: o que sobra é o que o céu manda.
	sol.sky_mode = DirectionalLight3D.SKY_MODE_SKY_ONLY
	var sem := await fotografar()
	env = Environment.new()
	por_ceu(env)
	mundo.environment = env
	var com := await fotografar()
	env = Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.6
	mundo.environment = env
	var fixa := await fotografar(3)
	por_ceu(env)
	env.sky.radiance_size = Sky.RADIANCE_SIZE_64 # daqui em diante, um mapa de luz menor que o padrão: o teste roda sem placa de vídeo
	var trocada := await fotografar()
	sol.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_AND_SKY
	var ao_sol := await fotografar()
	sol.hide()
	var escondido := await fotografar()
	sol.show()
	env.sky.sky_material = ProceduralSkyMaterial.new()
	sol.sky_mode = DirectionalLight3D.SKY_MODE_SKY_ONLY
	var outro := await fotografar()
	sol.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_AND_SKY
	var procedural := await sol_no_ceu()
	por_ceu(env)
	env.sky.radiance_size = Sky.RADIANCE_SIZE_64
	print("%s, chão na sombra: %.3f sem céu, %.3f com; bola de metal: %.3f sem céu, %.3f com; chão ao sol: %.3f; com a luz escondida: %.3f; na sombra, com ProceduralSkyMaterial: %.3f" % [metodo, luz(sem, CHAO), luz(com, CHAO), luz(sem, METAL), luz(com, METAL), luz(ao_sol, CHAO), luz(escondido, CHAO), luz(outro, CHAO)])
	print("%s, chão com luz ambiente fixa: %.3f; depois do céu: %.3f" % [metodo, luz(fixa, CHAO), luz(trocada, CHAO)])
	var baixo := await sol_no_ceu()
	sol.rotation_degrees = Vector3(-35, -110, 0)
	var alto := await sol_no_ceu()
	sol.light_angular_distance = 0.0
	var sem_disco := await sol_no_ceu()
	print("%s, sol do céu a %.2f° da luz com 9° de altura e %.2f° com 35°; é %.2f e %.2f vezes mais claro que o céu ao lado (%.2f sem o disco); no ProceduralSkyMaterial, a %.2f°" % [metodo, baixo.x, alto.x, baixo.y, alto.y, sem_disco.y, procedural.x])
	if metodo == "gl_compatibility":
		exigir(luz(com, CHAO) < 0.002, "no Compatibility o céu físico com sol baixo quase não ilumina")
	else:
		exigir(luz(com, CHAO) > 0.01 and luz(com, METAL) > 0.01 and luz(sem, CHAO) + luz(sem, METAL) < 0.001, "o céu ilumina o chão e o metal")
	exigir(luz(fixa, CHAO) > 0.5 and absf(luz(trocada, CHAO) - luz(com, CHAO)) < 0.002, "o céu substitui a luz ambiente fixa")
	exigir(baixo.x < 0.5 and alto.x < 0.5 and procedural.x < 0.5, "o sol do céu fica onde a luz aponta")
	exigir(baixo.y > 1.1 and alto.y > 1.5 and sem_disco.y < 1.05, "o disco do sol aparece no céu")
	exigir(luz(escondido, CHAO) < 0.002, "esconder a luz apaga o céu físico")
	exigir(luz(outro, CHAO) > 0.1, "o ProceduralSkyMaterial ilumina a cena")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
