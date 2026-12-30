# render: forward_plus, gl_compatibility
extends SceneTree
# mede: pixels
# Uma esfera pintada sob um sol fixo, sem e com verniz: procura o segundo brilho, estreito e branco, em cima do largo e azul da tinta.
# Depois compara o tamanho do brilho do verniz com o de uma peça preta sem verniz e com a mesma roughness.

var bola := MeshInstance3D.new()

# trecho: verniz
# roughness: na mesma escala da tinta e da tabela, de 0,04 a 0,31
func envernizar(material: StandardMaterial3D, roughness: float) -> void:
	material.clearcoat_enabled = true # a força, clearcoat, já começa em 1.0
	material.clearcoat_roughness = (roughness * roughness - 0.001) / 0.099 # o Godot usa outra escala aqui
# fim: verniz

func fotografar(material: Material) -> PackedColorArray: # luz linear em volta do brilho
	bola.material_override = material
	for i in 3:
		await RenderingServer.frame_post_draw
	var foto := root.get_texture().get_image()
	var pixels := PackedColorArray()
	for y in range(29, 229):
		for x in range(184, 384):
			pixels.append(foto.get_pixel(x, y).srgb_to_linear())
	return pixels

func contar(pixels: PackedColorArray, dentro: Callable) -> int:
	var n := 0
	for c in pixels:
		n += int(dentro.call(c))
	return n

func preto(roughness: float) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color.BLACK
	material.roughness = roughness
	return material

func _initialize() -> void:
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 2.2
	camera.position.z = 5.0
	root.add_child(camera)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-35, -30, 0)
	root.add_child(sol)
	bola.mesh = SphereMesh.new()
	(bola.mesh as SphereMesh).radius = 1.0
	(bola.mesh as SphereMesh).height = 2.0
	root.add_child(bola)
	var falhas: Array[String] = []

	var tinta := StandardMaterial3D.new()
	tinta.albedo_color = Color(0.043, 0.247, 0.769)
	tinta.metallic = 0.55
	tinta.roughness = 0.5
	var branco := func(c: Color) -> bool: return minf(c.r, c.g) > 0.8
	var azul := func(c: Color) -> bool: return c.b > 0.25 and c.b > 2.0 * c.r
	var antes := await fotografar(tinta)
	envernizar(tinta, 0.05)
	var depois := await fotografar(tinta)
	var brancos := [contar(antes, branco), contar(depois, branco)]
	var azuis := [contar(antes, azul), contar(depois, azul)]
	print("pixels de brilho branco: %d sem verniz, %d com verniz; de brilho azul: %d e %d" % (brancos + azuis))
	if brancos[0] > 0 or brancos[1] < 8 or brancos[1] > 60 or azuis[1] < 0.6 * azuis[0]:
		falhas.append("o verniz põe um brilho estreito e branco sobre o largo e azul da tinta")

	# Flocos na normal da tinta: no Godot o verniz não lê o normal map.
	var ruido := FastNoiseLite.new()
	ruido.frequency = 0.2
	var flocos := NoiseTexture2D.new()
	flocos.noise = ruido
	flocos.as_normal_map = true
	await flocos.changed
	tinta.normal_enabled = true
	tinta.normal_texture = flocos
	var no_verniz := contar(await fotografar(tinta), branco)
	tinta.clearcoat_enabled = false
	var com_flocos := await fotografar(tinta)
	var mudou := 0
	for i in antes.size():
		mudou += int(absf(com_flocos[i].b - antes[i].b) > 0.02)
	print("com flocos: brilho branco em %d pixels, tinta mudou em %d" % [no_verniz, mudou])
	if absi(no_verniz - brancos[1]) > 2 or mudou < 10000:
		falhas.append("os flocos mexem na tinta e não no verniz")

	var claro := func(c: Color) -> bool: return c.g > 0.5
	for roughness: float in [0.05, 0.1, 0.2]: # os valores da tabela
		var referencia := contar(await fotografar(preto(roughness)), claro)
		var fosco := preto(1.0)
		fosco.metallic_specular = 0.0 # a base não brilha: tudo o que aparece é do verniz
		envernizar(fosco, roughness)
		var medido := contar(await fotografar(fosco), claro)
		print("roughness %.2f: brilho de %d pixels na base, %d no verniz (clearcoat_roughness %.3f)" % [roughness, referencia, medido, fosco.clearcoat_roughness])
		if absf(float(medido) / referencia - 1.0) > 0.1:
			falhas.append("o verniz com roughness %.2f brilha do mesmo tamanho que uma base com a mesma roughness" % roughness)
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
