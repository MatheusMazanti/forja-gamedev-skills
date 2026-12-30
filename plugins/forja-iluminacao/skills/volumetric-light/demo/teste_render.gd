# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Um farol de 12° no escuro, visto de lado, de frente e de costas, com e sem uma parede no caminho. Longe dele, placas
# brancas a várias distâncias mostram quanto a névoa apaga. Tudo em luz linear.

const FACHO := Vector3(0, 1, -8) # ponto do ar no meio do facho, 4 m atrás da parede
const PLACAS := [10.0, 40.0, 100.0]

var cam := Camera3D.new()
var foto: Image
var falhas: Array[String] = []

func ligar_facho(env: Environment, farol: SpotLight3D) -> void:
	# trecho: facho
	farol.shadow_enabled = true                # sem sombra, o facho atravessa paredes. Ligue antes da névoa ou junto com ela
	farol.light_volumetric_fog_energy = 4.0    # quanto este farol aparece no ar
	env.volumetric_fog_enabled = true          # só existe no Forward+
	env.volumetric_fog_density = 0.028         # por metro
	env.volumetric_fog_albedo = Color(0.7, 0.78, 0.92)
	env.volumetric_fog_anisotropy = 0.6        # facho forte contra a luz, fraco de costas para ela
	# fim: facho

func ligar_nevoa_simples(env: Environment) -> void:
	# trecho: simples
	env.fog_enabled = true
	env.fog_light_color = Color(0.5, 0.58, 0.72) # a cor do céu no horizonte
	env.fog_density = 0.028                      # por metro de distância
	env.fog_height = 1.5                         # topo da névoa baixa. Com 0, o padrão, nada acima de y = 0 muda
	env.fog_height_density = 0.2                 # por metro abaixo do topo, a qualquer distância da câmera
	# fim: simples

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func placa(posicao: Vector3, tamanho: Vector3, cor: Color) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.position = posicao
	m.material_override = StandardMaterial3D.new()
	m.material_override.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.material_override.albedo_color = cor
	root.add_child(m)
	return m

func olhar(de: Vector3, para: Vector3) -> void:
	cam.look_at_from_position(de, para)
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	foto = root.get_texture().get_image()

## Cor média de 7 x 7 pixels em volta de um ponto do mundo.
func cor(p: Vector3) -> Color:
	var q := Vector2i(cam.unproject_position(p))
	var soma := Color(0, 0, 0)
	for y in range(-3, 4):
		for x in range(-3, 4):
			soma += foto.get_pixel(q.x + x, q.y + y).srgb_to_linear() / 49.0
	return soma

func facho_de_lado() -> Color:
	await olhar(Vector3(7, 3, -8), FACHO)
	return cor(FACHO)

func lugar(distancia: float) -> Vector3:
	return Vector3(100 + distancia * [-0.4, 0.0, 0.4][PLACAS.find(distancia)], 1, -distancia)

## Quanto de cada placa branca atravessa a névoa, de 0 a 1. O fundo preto dá a cor da névoa.
func passa() -> Array:
	await olhar(Vector3(100, 1, 0), Vector3(100, 1, -10))
	var nevoa := cor(Vector3(100, 5, -10)).g
	return PLACAS.map(func(d): return (cor(lugar(d)).g - nevoa) / (1.0 - nevoa))

func _initialize() -> void:
	var metodo := RenderingServer.get_current_rendering_method()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.volumetric_fog_temporal_reprojection_enabled = false # sem ela, a névoa fica pronta em um quadro
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	root.add_child(cam)
	var farol := SpotLight3D.new()
	farol.position = Vector3(0, 1, 0)
	farol.spot_range = 40
	farol.spot_angle = 12
	farol.light_energy = 15
	root.add_child(farol)
	for d in PLACAS:
		placa(lugar(d), Vector3(d * 0.08, d * 0.08, 0.1), Color.WHITE)
	var parede := placa(Vector3(0, 1, -4), Vector3(3, 3, 0.1), Color.BLACK)
	parede.visible = false
	var baixa := placa(Vector3(200.4, 0.25, -2), Vector3(0.3, 0.3, 0.1), Color.WHITE)
	var alta := placa(Vector3(199.6, 2.0, -2), Vector3(0.3, 0.3, 0.1), Color.WHITE)

	# Primeiro o erro: a névoa já está na tela quando a cena ganha a primeira sombra.
	var sem := (await facho_de_lado()).g
	env.volumetric_fog_enabled = true
	await facho_de_lado()
	farol.shadow_enabled = true
	var tarde := (await facho_de_lado()).g
	parede.visible = true
	tarde = (await facho_de_lado()).g / maxf(tarde, 0.0001)
	parede.visible = false
	farol.shadow_enabled = false
	env.volumetric_fog_enabled = false
	await facho_de_lado()

	ligar_facho(env, farol)
	var facho := await facho_de_lado()
	var ao_lado := cor(Vector3(0, 1, 1)).g
	await olhar(Vector3(0, 3, -13), FACHO)
	var de_frente := cor(FACHO).g
	await olhar(Vector3(0, 3, -3), FACHO)
	var de_costas := cor(FACHO).g
	env.volumetric_fog_anisotropy = 0.2
	var padrao := (await facho_de_lado()).g
	env.volumetric_fog_anisotropy = 0.6
	parede.visible = true
	var cortado := (await facho_de_lado()).g / maxf(facho.g, 0.0001)
	parede.visible = false
	farol.light_volumetric_fog_energy = 1.0
	var fraco := (await facho_de_lado()).g
	var volume := await passa()
	env.volumetric_fog_length = 200.0
	var comprida := await passa()
	print("%s, facho: %.3f no ar (%.3f sem névoa, %.3f fora dele); %.3f com energia 1, %.3f com anisotropia 0,2; azul ÷ vermelho %.2f; de frente %.3f, de costas %.3f" % [metodo, facho.g, sem, ao_lado, fraco, padrao, facho.b / maxf(facho.r, 0.0001), de_frente, de_costas])
	print("%s, 4 m atrás da parede sobra %.0f%% do facho; com a sombra ligada depois da névoa, %.0f%%" % [metodo, cortado * 100, tarde * 100])
	print("%s, placas a 10, 40 e 100 m: passa %.2f, %.2f e %.2f; com volumetric_fog_length em 200, %.2f a 100 m" % [metodo, volume[0], volume[1], volume[2], comprida[2]])

	env.volumetric_fog_enabled = false
	ligar_nevoa_simples(env)
	var simples := await passa()
	var tom := cor(Vector3(100, 5, -10))
	await olhar(Vector3(200, 1, 0), Vector3(200, 1, -2))
	var nevoa := cor(Vector3(200, 1, -2)).g
	var embaixo := (cor(baixa.position).g - nevoa) / (1.0 - nevoa)
	var em_cima := (cor(alta.position).g - nevoa) / (1.0 - nevoa)
	env.fog_height = 0.0
	await olhar(Vector3(200, 1, 0), Vector3(200, 1, -2))
	var topo_zero := (cor(baixa.position).g - nevoa) / (1.0 - nevoa)
	print("%s, névoa simples: passa %.2f a 10 m e %.2f a 40 m; a 2 m da câmera, %.2f junto do piso e %.2f no alto; com fog_height em 0, %.2f junto do piso; azul ÷ vermelho %.2f" % [metodo, simples[0], simples[1], embaixo, em_cima, topo_zero, tom.b / maxf(tom.r, 0.0001)])
	var frente_e_costas := de_frente / maxf(de_costas, 0.0001)
	if metodo == "forward_plus":
		exigir(sem < 0.001 and facho.g > 0.01 and ao_lado < facho.g * 0.05, "o facho do farol aparece no ar")
		exigir(facho.g > fraco * 3.0, "a energia de névoa multiplica o facho")
		exigir(facho.b > facho.r * 1.5, "o facho tem a cor do albedo")
		exigir(frente_e_costas > 8.0, "o facho é forte contra a luz e fraco de costas para ela")
		exigir(cortado < 0.5, "a parede corta o facho")
		exigir(tarde > 0.9, "sombra ligada depois da névoa não corta o facho")
		exigir(absf(volume[0] - exp(-0.28)) < 0.05 and absf(volume[1] - exp(-1.12)) < 0.05, "a névoa apaga o que está longe na medida da densidade")
		exigir(absf(volume[2] - exp(-0.028 * 64)) < 0.03 and comprida[2] < 0.1, "a névoa volumétrica para de crescer em 64 m")
	else:
		exigir(facho.g < 0.001 and volume.min() > 0.98, "fora do Forward+ não há névoa volumétrica")
	exigir(absf(simples[1] - exp(-1.12)) < 0.05 and simples[0] > simples[1] * 2.0, "a névoa simples apaga o que está longe")
	exigir(tom.b > tom.r * 1.8, "a névoa simples tem a cor pedida")
	exigir(embaixo < em_cima - 0.1, "a névoa baixa fica junto do piso")
	exigir(topo_zero > em_cima - 0.03, "com fog_height em 0 não há névoa baixa acima do piso")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
