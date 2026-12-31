# render: forward_plus, mobile, gl_compatibility
extends SceneTree
# mede: pixels
# Um muro e um caixote no chão, com e sem o SSAO da skill, nos três renderizadores. Compara o canto do muro com o chão aberto,
# primeiro só com luz ambiente e depois só com luz direta.

const CANTO := Vector3(1.5, 0.03, -1.87)
const ABERTO := Vector3(1.8, 0.0, 1.5)

var cam := Camera3D.new()
var falhas: Array[String] = []

func ligar_ssao(env: Environment) -> void:
	# trecho: ssao
	env.ssao_enabled = true
	env.ssao_radius = 0.8     # em metros
	env.ssao_intensity = 2.0
	# fim: ssao

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func caixa(tamanho: Vector3, posicao: Vector3) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.position = posicao
	root.add_child(m)
	return m

func fotografar() -> Image:
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

## Brilho médio, na imagem, em volta do pixel onde o ponto do mundo aparece.
func brilho(foto: Image, ponto: Vector3) -> float:
	var c := Vector2i(cam.unproject_position(ponto))
	var soma := 0.0
	for y in range(-2, 3):
		for x in range(-2, 3):
			soma += foto.get_pixelv(c + Vector2i(x, y)).get_luminance()
	return soma / 25.0

## Quanto o ponto escureceu entre as duas fotos, em %.
func queda(sem: Image, com: Image, ponto: Vector3) -> float:
	return (1.0 - brilho(com, ponto) / brilho(sem, ponto)) * 100.0

func cinza(tom: float) -> ImageTexture:
	var img := Image.create(4, 4, false, Image.FORMAT_RGB8)
	img.fill(Color(tom, tom, tom))
	return ImageTexture.create_from_image(img)

func _initialize() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.8, 0.85, 0.9)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.6
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	var piso := StandardMaterial3D.new()
	piso.ao_enabled = true
	piso.ao_texture = cinza(1.0) # sem oclusão assada, por enquanto
	caixa(Vector3(20, 0.2, 20), Vector3(0, -0.1, 0)).material_override = piso
	caixa(Vector3(20, 4, 0.2), Vector3(0, 2, -2))
	caixa(Vector3.ONE, Vector3(0, 0.5, 0))
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees.x = -60
	root.add_child(sol)
	root.add_child(cam)
	cam.look_at_from_position(Vector3(0, 2.5, 5), Vector3(0, 0.5, 0)) # o canto fica a 7 m
	var metodo := RenderingServer.get_current_rendering_method()

	# Só luz ambiente: é onde a oclusão tem de agir.
	sol.hide()
	var sem := await fotografar()
	piso.ao_texture = cinza(0.9)
	var assado := queda(sem, await fotografar(), CANTO)
	piso.ao_texture = cinza(1.0)
	ligar_ssao(env)
	var com := await fotografar()
	var canto := queda(sem, com, CANTO)
	var aberto := queda(sem, com, ABERTO)
	var dentro := queda(sem, com, Vector3(1.5, 0.0, -1.6)) # a 30 cm do muro
	var fora := queda(sem, com, Vector3(1.5, 0.0, -0.7))   # a 1,2 m: além do raio
	piso.ao_texture = cinza(0.9)
	var com_assado := queda(sem, await fotografar(), CANTO)
	piso.ao_texture = cinza(1.0)
	print("%s, só ambiente: canto %.1f%% mais escuro, chão a 30 cm do muro %.1f%%, a 1,2 m %.1f%%, aberto %.1f%%" % [metodo, canto, dentro, fora, aberto])
	print("%s, com AO assado de 0,9 no piso: canto %.1f%% sem SSAO e %.1f%% com" % [metodo, assado, com_assado])

	# Só luz direta: o código da skill não pode mexer nela.
	sol.show()
	env.ambient_light_energy = 0.0
	com = await fotografar()
	var direta := [com]
	for ajuste in [[1.0, 0.0], [1.0, 1.0]]:
		env.ssao_light_affect = ajuste[0]
		env.ssao_ao_channel_affect = ajuste[1]
		direta.append(await fotografar())
	env.ssao_enabled = false
	sem = await fotografar()
	var na_direta := direta.map(func(f): return queda(sem, f, CANTO))
	print("%s, só luz direta: canto %.1f%% com o código da skill, %.1f%% com ssao_light_affect em 1, %.1f%% com ssao_ao_channel_affect também em 1" % ([metodo] + na_direta))

	# De perto, com a câmera a 1,7 m do canto.
	sol.hide()
	env.ambient_light_energy = 0.6
	cam.look_at_from_position(Vector3(1.5, 0.8, -0.4), CANTO)
	sem = await fotografar()
	env.ssao_light_affect = 0.0
	env.ssao_ao_channel_affect = 0.0
	env.ssao_enabled = true
	com = await fotografar()
	var de_perto := queda(sem, com, CANTO)
	print("%s, a 1,7 m: canto %.1f%%" % [metodo, de_perto])

	match metodo:
		"forward_plus":
			exigir(canto > 5.0, "o canto do muro escurece com o SSAO")
			exigir(dentro > 5.0 and fora < 1.0, "o escurecimento acaba perto do raio pedido")
			exigir(absf(na_direta[0]) < 1.0, "o SSAO não mexe na luz direta")
			exigir(absf(na_direta[1]) < 1.0 and na_direta[2] > 5.0, "só com os dois ajustes o SSAO escurece a luz direta")
			exigir(assado > 1.0 and absf(com_assado - canto) < 1.0, "com AO assado, vale o mais escuro dos dois")
		"gl_compatibility":
			exigir(canto > 0.2 and canto < 2.0 and de_perto > 4.0 * canto, "no Compatibility o efeito some com a distância")
			exigir(na_direta.min() > 0.2 and na_direta.max() < 2.0, "no Compatibility o SSAO escurece também a luz direta")
		"mobile":
			exigir(absf(canto) < 0.1 and absf(de_perto) < 0.1, "o Mobile não tem SSAO")
	exigir(absf(aberto) < 1.0, "o chão aberto não muda com o SSAO")
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
