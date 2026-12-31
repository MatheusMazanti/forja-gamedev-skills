extends SceneTree
# mede: pixels
# Ilumina um chão liso de 2 m com sol a 15 graus, sem e com o normal map da skill, e compara o contraste da imagem.
# Depois lê nos pixels do mapa a inclinação gravada, para saber a profundidade que ele representa.

func aplicar_relevo(material: StandardMaterial3D) -> NoiseTexture2D:
	# trecho: relevo
	var ruido := FastNoiseLite.new()
	ruido.frequency = 0.03
	var profundidade := 0.005      # 5 mm do fundo ao topo
	var metros := 2.0              # tamanho de uma repetição
	var textura := NoiseTexture2D.new()
	textura.width = 512
	textura.height = 512
	textura.noise = ruido
	textura.seamless = true
	textura.as_normal_map = true   # o Godot converte a altura em normal
	textura.bump_strength = profundidade * textura.width / metros
	material.normal_enabled = true # sem esta linha o mapa é ignorado em silêncio
	material.normal_texture = textura
	material.normal_scale = 1.0
	# fim: relevo
	return textura

func contraste() -> float: # desvio da luminância no meio da tela
	for i in 3:
		await RenderingServer.frame_post_draw
	var foto := root.get_texture().get_image()
	var soma := 0.0
	var soma2 := 0.0
	var n := 0
	for y in range(foto.get_height() / 4, foto.get_height() * 3 / 4, 2):
		for x in range(foto.get_width() / 4, foto.get_width() * 3 / 4, 2):
			var l := foto.get_pixel(x, y).get_luminance()
			soma += l
			soma2 += l * l
			n += 1
	return sqrt(maxf(0.0, soma2 / n - pow(soma / n, 2)))

func milimetros(textura: NoiseTexture2D) -> float: # profundidade que o mapa representa em uma repetição de 2 m
	var so_altura := textura.duplicate() as NoiseTexture2D
	so_altura.as_normal_map = false
	await so_altura.changed
	var altura := so_altura.get_image()
	var normal := textura.get_image()
	var soma := 0.0
	var peso := 0.0
	for y in range(0, 512, 4):
		for x in 511:
			var sobe := (altura.get_pixel(x + 1, y).r - altura.get_pixel(x, y).r) / (2.0 / 512.0)
			var c := normal.get_pixel(x, y)
			var inclinacao := -(c.r * 255.0 - 127.0) / (c.b * 255.0 - 127.0)
			soma += inclinacao * sobe
			peso += sobe * sobe
	return 1000.0 * soma / peso

## Diferença entre a última e a primeira coluna e linha do mapa, dividida pela diferença entre vizinhos do meio: 1 é sem emenda.
func emenda(textura: NoiseTexture2D) -> float:
	var mapa := textura.get_image()
	var na_borda := 0.0
	var no_meio := 0.0
	for i in 512:
		for par in [[Vector2i(511, i), Vector2i(0, i), Vector2i(255, i), Vector2i(256, i)], [Vector2i(i, 511), Vector2i(i, 0), Vector2i(i, 255), Vector2i(i, 256)]]:
			var c: Array = par.map(func(p: Vector2i) -> Color: return mapa.get_pixelv(p))
			na_borda += absf(c[0].r - c[1].r) + absf(c[0].g - c[1].g)
			no_meio += absf(c[2].r - c[3].r) + absf(c[2].g - c[3].g)
	return na_borda / no_meio

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 2.0
	camera.position.y = 5.0
	camera.rotation_degrees.x = -90
	root.add_child(camera)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-15, 40, 0)
	root.add_child(sol)
	var chao := MeshInstance3D.new()
	chao.mesh = PlaneMesh.new() # 2 x 2 m: uma repetição
	var material := StandardMaterial3D.new()
	material.roughness = 1.0
	material.metallic_specular = 0.0 # sem brilho, o chão liso fica de uma cor só
	chao.material_override = material
	root.add_child(chao)
	var liso := await contraste()
	var textura := aplicar_relevo(material)
	await textura.changed
	var com_relevo := await contraste()
	var mm := await milimetros(textura)
	var degrau := emenda(textura)
	print("contraste: %.4f liso, %.4f com o mapa; profundidade %.1f mm; na borda, %.1f vez o degrau do meio" % [liso, com_relevo, mm, degrau])
	var falhas: Array[String] = []
	if com_relevo < 4.0 * liso:
		falhas.append("o relevo aparece na luz rasante")
	if absf(mm - 5.0) > 0.5:
		falhas.append("profundidade do relevo no Godot, %.1f mm no lugar de 5" % mm)
	if degrau > 2.0:
		falhas.append("o mapa repete sem emenda")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
