# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Pinta um chão visto de cima e mede, nos pixels, se o desenho se repete e se as três escalas aparecem.

var camera := Camera3D.new()
var chao := MeshInstance3D.new()

func _material_da_skill() -> Material:
	var material := ShaderMaterial.new()
	material.shader = load("res://demo/chao.gdshader")
	return material

# Uma textura só, projetada em metros de mundo: serve de controle, porque se repete a cada 1 / uv1_scale metros.
func _material_que_repete() -> Material:
	var n := FastNoiseLite.new()
	n.seed = 7
	n.domain_warp_enabled = true
	var t := NoiseTexture2D.new()
	t.seamless = true
	t.noise = n
	await t.changed
	var material := StandardMaterial3D.new()
	material.albedo_texture = t
	material.uv1_triplanar = true
	material.uv1_world_triplanar = true
	material.uv1_scale = Vector3.ONE * 0.2
	return material

# Fotografa o chão de cima. Devolve o brilho linear de cada pixel, dividido pela média.
func _foto(altura_em_metros: float) -> PackedFloat32Array:
	camera.size = altura_em_metros
	for i in 3:
		await RenderingServer.frame_post_draw
	var img := root.get_texture().get_image()
	img.convert(Image.FORMAT_RGBF)
	var v := img.get_data().to_float32_array()
	var saida := PackedFloat32Array()
	var soma := 0.0
	for i in range(0, v.size(), 3):
		var l := pow(v[i + 1], 2.2)
		saida.append(l)
		soma += l
	for i in saida.size():
		saida[i] /= soma / saida.size()
	return saida

# Correlação da foto com ela mesma deslocada dx ou dy pixels: 1 é repetição perfeita, 0 é nenhuma relação.
func _autocorrelacao(v: PackedFloat32Array, dx: int, dy := 0) -> float:
	var ab := 0.0
	var aa := 0.0
	var bb := 0.0
	for y in range(0, 360 - dy, 3):
		for x in range(0, 640 - dx, 2):
			var a := v[y * 640 + x] - 1.0
			var b := v[(y + dy) * 640 + x + dx] - 1.0
			ab += a * b
			aa += a * a
			bb += b * b
	return ab / sqrt(aa * bb)

# Quanto o brilho varia entre blocos vizinhos de lado px: mede a força da escala desse tamanho.
func _variacao(v: PackedFloat32Array, lado: int) -> float:
	var medias: Array[float] = []
	for by in 360 / lado:
		for bx in 640 / lado:
			var s := 0.0
			for y in lado:
				for x in lado:
					s += v[(by * lado + y) * 640 + bx * lado + x]
			medias.append(s / (lado * lado))
	var soma := 0.0
	var n := 0
	for i in medias.size() - 1:
		if (i + 1) % (640 / lado) != 0:
			soma += absf(medias[i + 1] - medias[i])
			n += 1
	return soma / n

# Diferença média entre duas fotos, em fração do brilho médio.
func _diferenca(a: PackedFloat32Array, b: PackedFloat32Array) -> float:
	var s := 0.0
	for i in a.size():
		s += absf(a[i] - b[i])
	return s / a.size()

func _initialize() -> void:
	var ambiente := WorldEnvironment.new()
	ambiente.environment = Environment.new()
	ambiente.environment.background_mode = Environment.BG_COLOR
	ambiente.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	ambiente.environment.ambient_light_color = Color.WHITE
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.position = Vector3(3.0, 10.0, 2.0)
	camera.rotation.x = -PI / 2.0
	chao.mesh = PlaneMesh.new()
	(chao.mesh as PlaneMesh).size = Vector2(100, 100)
	root.add_child(ambiente)
	root.add_child(camera)
	root.add_child(chao)
	var falhas: Array[String] = []

	chao.material_override = await _material_que_repete()
	var controle := _autocorrelacao(await _foto(36.0), 50)
	if controle < 0.9:
		falhas.append("a medida não enxerga a repetição do controle (%.2f)" % controle)

	chao.material_override = _material_da_skill()
	var longe := await _foto(36.0) # 10 cm por pixel, 64 m de largura
	var pior := {"x": -1.0, "z": -1.0}
	for eixo in pior:
		var onde := 0
		for passo in range(40, 330 if eixo == "x" else 185, 5): # de 4 m a 33 m; em z a foto só tem 36 m, então até 18 m
			var c := _autocorrelacao(longe, passo) if eixo == "x" else _autocorrelacao(longe, 0, passo)
			if c > pior[eixo] + 0.01: # no empate, fica o período menor
				pior[eixo] = c
				onde = passo
		if pior[eixo] > 0.5:
			falhas.append("o chão se repete a cada %.1f m em %s (autocorrelação %.2f)" % [onde * 0.1, eixo, pior[eixo]])
	camera.position.x += 0.05 # meio pixel para o lado
	var tremor := _diferenca(longe, await _foto(36.0))
	camera.position.x -= 0.05
	if tremor > 0.025:
		falhas.append("o grão menor que um pixel cintila quando a câmera anda (%.3f)" % tremor)
	var perto := await _foto(0.36) # 1 mm por pixel
	(chao.mesh as PlaneMesh).size = Vector2(25, 25)
	chao.scale = Vector3.ONE * 4.0
	chao.position = Vector3(1.0, 0.0, 1.0)
	var outra_peca := _diferenca(perto, await _foto(0.36))
	if outra_peca > 0.01:
		falhas.append("o desenho muda com o tamanho e o lugar da peça (%.3f)" % outra_peca)
	# 0,04 fica acima do que os detalhes de uma escala vazam para a outra: sem o remendo, a mancha ainda varia 0,027 no tamanho dele.
	var escalas := {"falta a escala: mancha": [_variacao(longe, 40), 0.04], "falta a escala: remendo": [_variacao(longe, 5), 0.04], "falta a escala: grão": [_variacao(perto, 15), 0.02]}
	for caso in escalas:
		if escalas[caso][0] < escalas[caso][1]:
			falhas.append("%s (varia %.3f)" % [caso, escalas[caso][0]])
	var ordenado := longe.duplicate()
	ordenado.sort()
	var escuro := ordenado[ordenado.size() / 100]
	var claro := ordenado[ordenado.size() * 99 / 100]
	if escuro < 0.6 or escuro > 0.8 or claro < 1.2 or claro > 1.4:
		falhas.append("o brilho não fica perto de ±35%% (vai de %.2f a %.2f)" % [escuro, claro])
	print("autocorrelação a 5 m: controle %.2f, skill %.2f; pior: %.2f em x, %.2f em z" % [controle, _autocorrelacao(longe, 50), pior.x, pior.z])
	print("variação: mancha %.3f, remendo %.3f, grão %.3f; brilho de %.2f a %.2f" % (escalas.values().map(func(e): return e[0]) + [escuro, claro]))
	print("câmera meio pixel para o lado muda %.3f; outra peça no mesmo lugar muda %.3f" % [tremor, outra_peca])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
