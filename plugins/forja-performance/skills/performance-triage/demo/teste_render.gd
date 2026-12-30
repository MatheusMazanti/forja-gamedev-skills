extends SceneTree
# mede: chamadas, pixels
# render: forward_plus, mobile, gl_compatibility
## Os níveis de qualidade mudam a imagem de verdade: memória de vídeo, borda serrilhada e brilho. E trocar várias vezes não deixa sobra.
const Automatica := preload("res://demo/qualidade_automatica.gd")
var falhas: Array[String] = []

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func _initialize() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.glow_hdr_threshold = 0.5
	env.glow_intensity = 2.0
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.position.z = 3.0
	var sol := DirectionalLight3D.new()
	sol.shadow_enabled = true
	root.add_child(sol)
	var barra := MeshInstance3D.new()           # uma barra branca inclinada: a borda dela mostra a resolução e o MSAA
	barra.mesh = BoxMesh.new()
	barra.mesh.size = Vector3(0.5, 2.0, 0.1)
	barra.rotation.z = 0.3
	var branco := StandardMaterial3D.new()
	branco.emission_enabled = true
	branco.emission_energy_multiplier = 6.0
	branco.emission = Color.WHITE
	barra.material_override = branco
	root.add_child(barra)

	var memoria := {}
	var foto := {}
	for volta in 3:
		for nivel in [2, 0, 1]:
			Automatica.aplicar(nivel, root, env)
			for i in 6:
				await process_frame
			await RenderingServer.frame_post_draw
			var m := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / 1048576.0
			if volta == 0:
				memoria[nivel] = m
				foto[nivel] = root.get_texture().get_image()
			else:
				exigir(absf(m - memoria[nivel]) < 0.5, "trocar de nível %d vezes deixa sobra na placa: nível %d foi de %.1f para %.1f MB" % [volta * 3, nivel, memoria[nivel], m])
	branco.emission_energy_multiplier = 0.8     # sem brilho por cima, a borda da barra mostra a resolução e o MSAA
	var bordas := []
	for nivel in [0, 2]:
		Automatica.aplicar(nivel, root, env)
		env.glow_enabled = false
		for i in 4:
			await process_frame
		await RenderingServer.frame_post_draw
		bordas.append(cinzas(root.get_texture().get_image()))
	exigir(bordas[0] > bordas[1] * 1.5, "no nível leve, a resolução menor aparece na borda (%d e %d pixels de meio-tom)" % bordas)
	exigir(bordas[1] > 100, "no nível alto, o MSAA alisa a borda (%d pixels de meio-tom)" % bordas[1])
	print("pixels de meio-tom na borda: %d no nível 0, %d no nível 2" % bordas)
	print("memória de vídeo por nível: 0 com %.1f MB, 1 com %.1f MB, 2 com %.1f MB" % [memoria[0], memoria[1], memoria[2]])
	exigir(memoria[0] < memoria[1] and memoria[1] < memoria[2], "cada nível abaixo usa menos memória de vídeo (%.1f, %.1f e %.1f MB)" % [memoria[0], memoria[1], memoria[2]])
	exigir(brilho(foto[1]) > brilho(foto[0]) + 0.01, "o brilho em volta da luz some só no nível leve (%.3f e %.3f)" % [brilho(foto[0]), brilho(foto[1])])

	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)

## Luz média em uma faixa encostada na borda da barra, onde só o glow chega.
func brilho(img: Image) -> float:
	var soma := 0.0
	for x in range(350, 362):
		for y in range(170, 190):
			soma += img.get_pixel(x, y).get_luminance()
	return soma / (12 * 20)

func cinzas(img: Image) -> int:
	var n := 0
	for x in range(260, 380):
		for y in range(90, 270):
			var l := img.get_pixel(x, y).get_luminance()
			n += int(l > 0.05 and l < 0.95)
	return n
