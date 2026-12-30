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
	env.fog_sky_affect = 0.0                     # com 1, o padrão, o céu inteiro vira a cor da névoa
	env.fog_sun_scatter = 0.1                    # puxa a névoa para a cor do sol, do lado dele
	# fim: simples

func por_nevoa_por_altura(env: Environment) -> FogVolume:
	# trecho: altura
	var ar := FogMaterial.new()
	ar.density = 0.0102                 # por metro, na altura do nó. Acima dele, diminui
	ar.height_falloff = 0.12            # cai pela metade a cada 1 / 0,12 = 8 m
	ar.edge_fade = 0.0                  # com 0,1, o padrão, chega só 65% da densidade pedida
	var baixa := FogVolume.new()
	baixa.shape = RenderingServer.FOG_VOLUME_SHAPE_WORLD # a cena inteira. Para um vale só, use a caixa e o size
	baixa.material = ar
	root.add_child(baixa)               # deixe o nó na altura do chão
	env.volumetric_fog_enabled = true   # só existe no Forward+
	env.volumetric_fog_density = 0.0018 # a parte que não diminui, por metro
	env.volumetric_fog_length = 200.0   # até onde a névoa existe, em metros
	# fim: altura
	return baixa

# trecho: facho-barato
## Cone aditivo na frente de um farol ou poste. Funciona nos três renderizadores e não faz sombra.
func por_facho(farol: SpotLight3D, comprimento := 14.0, boca := 0.1) -> MeshInstance3D:
	var abre := tan(deg_to_rad(farol.spot_angle))
	var cone := CylinderMesh.new()
	cone.height = comprimento
	cone.top_radius = boca
	cone.bottom_radius = boca + abre * comprimento
	cone.cap_top = false
	cone.cap_bottom = false
	var facho := MeshInstance3D.new()
	facho.mesh = cone
	var material := ShaderMaterial.new()
	material.shader = load("res://demo/facho.gdshader") # o caminho no seu projeto
	material.set_shader_parameter("comprimento", comprimento)
	material.set_shader_parameter("abre", abre)
	material.set_shader_parameter("cor", farol.light_color)
	facho.material_override = material
	facho.rotation_degrees.x = 90            # o cone nasce em pé; o SpotLight3D aponta para -Z
	facho.position.z = -comprimento / 2.0
	farol.add_child(facho)
	return facho
# fim: facho-barato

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

## Duas placas brancas a 60 m, no pé e no topo de um morro: quanto de cada uma atravessa a névoa, contra a conta passo a passo.
func medir_altura(env: Environment) -> void:
	var baixa := por_nevoa_por_altura(env)
	var pontos: Array[Vector3] = [Vector3(595, 1, -60), Vector3(605, 25, -60)]
	var olho := Vector3(600, 2, 0)
	var placas := pontos.map(func(p): return placa(p, Vector3(5, 5, 0.1), Color.WHITE))
	await olhar(olho, Vector3(600, 12, -60))
	var medido := pontos.map(func(p): return cor(p).g)
	var certo := pontos.map(func(p):
		var ar := 0.0
		for i in 1000:
			ar += (0.0018 + 0.0102 * pow(2.0, -0.12 * lerpf(olho.y, p.y, i / 1000.0))) * olho.distance_to(p) / 1000.0
		return exp(-ar))
	for p in placas:
		p.free()
	baixa.free()
	env.volumetric_fog_enabled = false
	print("forward_plus, névoa por altura: a 60 m, passa %.2f no pé do morro e %.2f no topo; pela conta, %.2f e %.2f" % [medido[0], medido[1], certo[0], certo[1]])
	exigir(absf(medido[0] - certo[0]) < 0.05 and absf(medido[1] - certo[1]) < 0.05, "a névoa por altura segue a conta no pé e no topo do morro")

## O facho de malha, no mesmo farol, sem névoa nenhuma: aparece, não tem linha no contorno e não pula quando a câmera o atravessa.
func medir_facho_barato(metodo: String, farol: SpotLight3D) -> void:
	var facho := por_facho(farol)
	var luz := facho.material_override as ShaderMaterial
	luz.set_shader_parameter("chao", -50.0)
	await olhar(Vector3(8, 1, -6), Vector3(0, 1, -6))
	var coluna: Array = range(360).map(func(y): return foto.get_pixel(320, y).srgb_to_linear().r)
	var meio: float = coluna.max()
	var degrau := 0.0
	for y in range(1, 360):
		degrau = maxf(degrau, absf(coluna[y] - coluna[y - 1]) / maxf(meio, 0.0001))
	var fora := cor(Vector3(0, 4, -6)).r
	# A parede do cone passa por x = 1,59 a 7 m do farol. A câmera olha para +X, de 10 cm antes dela para 20 cm depois.
	var pulos: Array[float] = []
	for perto: float in [4.0, 0.001]:
		luz.set_shader_parameter("perto", perto)
		await olhar(Vector3(1.4, 1, -7), Vector3(9, 1, -7))
		var antes := cor(Vector3(9, 1, -7)).r
		await olhar(Vector3(1.8, 1, -7), Vector3(9, 1, -7))
		pulos.append(absf(cor(Vector3(9, 1, -7)).r - antes) / maxf(meio, 0.0001))
	luz.set_shader_parameter("perto", 4.0)
	var parede := placa(Vector3(0, -1, -8), Vector3(12, 2, 24), Color.BLACK) # piso com o topo em y = 0
	var riscos: Array[float] = []
	for chao: float in [0.0, -50.0]:
		luz.set_shader_parameter("chao", chao)
		await olhar(Vector3(8, 3, -10), Vector3(0, 0, -10))
		var linha: Array = range(360).map(func(y): return foto.get_pixel(320, y).srgb_to_linear().r)
		var maior := 0.0
		for y in range(1, 360):
			maior = maxf(maior, absf(linha[y] - linha[y - 1]))
		riscos.append(maior / maxf(linha.max(), 0.0001))
	parede.free()
	facho.free()
	print("%s, facho de malha: %.3f no meio, %.4f fora; maior degrau no contorno %.0f%%; ao atravessar, pula %.0f%% (%.0f%% sem o desvanecer); risco no piso %.0f%% (%.0f%% sem)" % [metodo, meio, fora, degrau * 100, pulos[0] * 100, pulos[1] * 100, riscos[0] * 100, riscos[1] * 100])
	exigir(absf(meio - 0.187) < 0.03 and fora < 0.001, "o facho de malha tem a mesma luz nos três renderizadores")
	exigir(degrau < 0.12, "o facho de malha não tem linha no contorno")
	exigir(pulos[0] < 0.1 and pulos[1] > 0.3, "o facho de malha some perto da câmera")
	exigir(riscos[0] < 0.2 and riscos[1] > 0.5, "o facho de malha não risca o piso")

## A névoa simples sob um céu de verdade: o céu não pode mudar de cor, e a névoa fica mais clara para o lado do sol.
func medir_ceu(metodo: String, env: Environment) -> void:
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.radiance_size = Sky.RADIANCE_SIZE_64
	env.sky.sky_material = ProceduralSkyMaterial.new()
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees.x = -9 # o sol fica para +Z
	sol.light_color = Color(1.0, 0.6, 0.3)
	root.add_child(sol)
	var alto := Vector3(500, 60, -60)
	var ceu: Array[Color] = []
	var ligada := env.fog_enabled # o que o código ensinado deixou: volta no fim, para o resto do teste depender dele
	var ensinado := env.fog_sky_affect
	var funda := env.fog_height_density
	for caso: Array in [[false, ensinado], [ligada, ensinado], [ligada, 1.0]]:
		env.fog_enabled = caso[0]
		env.fog_sky_affect = caso[1]
		await olhar(Vector3(500, 1, 0), alto)
		ceu.append(cor(alto))
	env.fog_sky_affect = ensinado
	var lados: Array[float] = []
	for z: float in [400.0, -400.0]: # duas placas pretas tão longe que só sobra a cor da névoa
		var longe := placa(Vector3(500, 1, z), Vector3(80, 80, 1), Color.BLACK)
		await olhar(Vector3(500, 1, 0), Vector3(500, 1, z))
		lados.append(cor(Vector3(500, 1, z)).r)
		longe.free()
	env.fog_height_density = 0.0
	var pontos: Array[Vector3] = [Vector3(490, 1, -60), Vector3(510, 25, -60)] # a mesma distância, no pé e no topo de um morro
	var morro: Array[MeshInstance3D] = []
	for ponto in pontos:
		morro.append(placa(ponto, Vector3(6, 6, 1), Color.BLACK))
	await olhar(Vector3(500, 1, 0), Vector3(500, 10, -60))
	var pe_e_topo: Array = pontos.map(func(q): return cor(q).b)
	for m in morro:
		m.free()
	env.fog_height_density = funda
	sol.free()
	env.background_mode = Environment.BG_COLOR
	env.sky = null
	var muda := func(c: Color) -> float: return maxf(absf(c.r - ceu[0].r), absf(c.b - ceu[0].b))
	print("%s, céu com a névoa simples: muda %.3f; com fog_sky_affect em 1, %.3f. Vermelho da névoa: %.3f para o lado do sol, %.3f do outro. Azul da névoa a 60 m: %.3f no pé do morro, %.3f no topo" % [metodo, muda.call(ceu[1]), muda.call(ceu[2]), lados[0], lados[1], pe_e_topo[0], pe_e_topo[1]])
	exigir(muda.call(ceu[1]) < 0.01 and muda.call(ceu[2]) > 0.05, "a névoa simples não apaga o céu")
	exigir(lados[0] > lados[1] + 0.05, "a névoa simples puxa para a cor do sol")
	exigir(pe_e_topo[0] > 0.1 and absf(pe_e_topo[0] - pe_e_topo[1]) < 0.02, "a fog_density não afina com a altura")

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
	if metodo == "forward_plus":
		await medir_altura(env)
	await medir_facho_barato(metodo, farol)
	ligar_nevoa_simples(env)
	await medir_ceu(metodo, env)
	env.fog_sky_affect = 1.0 # daqui em diante, o fundo mostra a cor da névoa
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
