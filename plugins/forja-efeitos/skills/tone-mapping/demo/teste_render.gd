extends SceneTree
# mede: pixels
# render: forward_plus, mobile, gl_compatibility
# Céu em degradê de 1,25 a 20, cartão cinza de 18% ao sol, duas cores fortes e uma interface cinza. Compara o corte em 1,0 com a curva, na mesma exposição.

const CEU := """shader_type sky;
void sky() { COLOR = vec3(20.0 * pow(1.25 / 20.0, clamp(EYEDIR.y / 0.4, 0.0, 1.0))); }"""
var falhas: Array[String] = []
var env := Environment.new()
var sol := DirectionalLight3D.new()

func aplicar_curva() -> void:
	# trecho: curva
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_exposure = 1.0 / sol.light_energy # um cartão cinza de 18% virado para o sol sai com 46% na tela
	# fim: curva

func ligar_hdr_2d(viewport: Viewport) -> void:
	# trecho: mobile
	viewport.use_hdr_2d = true # em um nó, viewport é get_viewport(); vale o mesmo que o ajuste de projeto rendering/viewport/hdr_2d
	# fim: mobile

func peca(luz: Color, x: float, ao_sol: bool) -> void: # um quadrado virado para a câmera e para o sol
	var material := StandardMaterial3D.new()
	material.albedo_color = luz.linear_to_srgb()
	material.roughness = 1.0
	material.metallic_specular = 0.0
	material.shading_mode = BaseMaterial3D.SHADING_MODE_PER_PIXEL if ao_sol else BaseMaterial3D.SHADING_MODE_UNSHADED
	var quadrado := MeshInstance3D.new()
	quadrado.mesh = QuadMesh.new()
	quadrado.material_override = material
	quadrado.position = Vector3(x, -1, -4)
	root.add_child(quadrado)

func fotografar() -> Image:
	for i in 3:
		await RenderingServer.frame_post_draw
	var foto := root.get_texture().get_image()
	if foto.get_format() in [Image.FORMAT_RGBH, Image.FORMAT_RGBAH]: # com HDR 2D, a imagem lida vem em escala linear
		foto.linear_to_srgb()
	return foto

func chapado(foto: Image) -> float: # parte do céu presa no valor mais claro, sem detalhe
	var maior := 0
	for y in 170:
		maior = maxi(maior, foto.get_pixel(320, y).g8)
	var presos := 0
	for y in 170:
		if foto.get_pixel(320, y).g8 >= maior - 1:
			presos += 1
	return presos / 170.0

func cor(foto: Image, x: float) -> Color: # a cor da peça que está em x
	var p := root.get_camera_3d().unproject_position(Vector3(x, -1, -4))
	return foto.get_pixel(int(p.x), int(p.y))

func amarelo(c: Color) -> float: # 0 é vermelho, 0,5 é laranja, 1 é amarelo
	return (c.g - c.b) / (c.r - c.b)

func conferir(caso: String, ok: bool) -> void:
	if not ok:
		falhas.append(caso)

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.fov = 60
	camera.environment = env
	root.add_child(camera)
	var ceu := ShaderMaterial.new()
	ceu.shader = Shader.new()
	ceu.shader.code = CEU
	env.sky = Sky.new()
	env.sky.radiance_size = Sky.RADIANCE_SIZE_32
	env.sky.sky_material = ceu
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED # só o sol ilumina o cartão
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	sol.light_energy = 2.5
	root.add_child(sol)
	peca(Color(0.18, 0.18, 0.18), 0.0, true)
	peca(Color(0.05, 0.17, 5.0), -1.5, false) # azul forte
	peca(Color(5.0, 1.07, 0.05), 1.5, false) # laranja forte
	peca(Color(0.02, 0.02, 0.02), 3.0, true) # preto de tecido ou de pneu
	var camada := CanvasLayer.new()
	var painel := ColorRect.new()
	painel.color = Color8(200, 200, 200)
	painel.size = Vector2(40, 40)
	painel.position = Vector2(0, 320)
	camada.add_child(painel)
	root.add_child(camada)

	if RenderingServer.get_current_rendering_method() == "mobile":
		aplicar_curva()
		var foto := await fotografar()
		var preso := chapado(foto)
		env.tonemap_agx_white = 4.0
		conferir("no Mobile, tonemap_agx_white é ignorado", foto.compute_image_metrics(await fotografar(), false).max == 0.0)
		env.tonemap_agx_white = 16.29
		var memoria := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED)
		ligar_hdr_2d(root)
		var solto := chapado(await fotografar())
		memoria = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED) - memoria
		print("Mobile, com a curva: %.0f%% do céu sem detalhe; com HDR 2D, %.0f%% e %.0f bytes a mais por pixel" % [100 * preso, 100 * solto, memoria / float(foto.get_width() * foto.get_height())])
		conferir("no Mobile, o céu só ganha detalhe com HDR 2D", preso > 0.5 and solto < 0.1)
		env.tonemap_mode = Environment.TONE_MAPPER_LINEAR

	env.tonemap_exposure = 1.0 / sol.light_energy # a mesma exposição nas duas fotos: só a curva muda
	var corte := await fotografar()
	env.tonemap_exposure = 1.0
	aplicar_curva()
	var agx := await fotografar()
	print("céu sem detalhe: %.0f%% no corte, %.0f%% no AgX" % [100 * chapado(corte), 100 * chapado(agx)])
	conferir("o céu deixa de estourar", chapado(corte) > 0.45 and chapado(agx) < 0.6 * chapado(corte))
	print("cartão de 18%%: %d de 255 no AgX" % cor(agx, 0).g8)
	conferir("o cartão cinza sai com 46%", absi(cor(agx, 0).g8 - 118) <= 4)
	print("interface 200: %d de 255 com o AgX" % agx.get_pixel(20, 340).g8)
	conferir("a interface fica fora da curva", absi(agx.get_pixel(20, 340).g8 - 200) <= 1)

	env.tonemap_agx_contrast = 1.5
	var contraste := await fotografar()
	env.tonemap_agx_contrast = 1.25
	print("tonemap_agx_contrast de 1,25 para 1,5: preto de %d para %d; cartão de %d para %d" % [cor(agx, 3).g8, cor(contraste, 3).g8, cor(agx, 0).g8, cor(contraste, 0).g8])
	conferir("tonemap_agx_contrast escurece o preto e não mexe no cartão", cor(contraste, 3).g8 < cor(agx, 3).g8 - 3 and absi(cor(contraste, 0).g8 - cor(agx, 0).g8) <= 3)

	env.tonemap_agx_white = 4.0
	var baixo := chapado(await fotografar())
	print("tonemap_agx_white em 4: %.0f%% do céu sem detalhe" % (100 * baixo))
	conferir("tonemap_agx_white decide o que vira branco", baixo > chapado(agx) + 0.05)

	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	var aces := await fotografar()
	print("ACES na mesma exposição: cartão %d; azul %s contra %s no AgX; laranja %.2f contra %.2f" % [cor(aces, 0).g8, cor(aces, -1.5), cor(agx, -1.5), amarelo(cor(aces, 1.5)), amarelo(cor(agx, 1.5))])
	conferir("no ACES, azul forte puxa para o roxo e laranja forte para o amarelo", cor(aces, -1.5).r > cor(aces, -1.5).g and cor(agx, -1.5).r < cor(agx, -1.5).g and amarelo(cor(aces, 1.5)) > amarelo(cor(agx, 1.5)) + 0.1)
	env.tonemap_exposure *= 0.68
	var calibrado := cor(await fotografar(), 0).g8
	print("ACES com a exposição vezes 0,68: cartão %d" % calibrado)
	conferir("trocar de curva pede nova exposição", cor(aces, 0).g8 > 140 and absi(calibrado - 118) <= 4)

	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
