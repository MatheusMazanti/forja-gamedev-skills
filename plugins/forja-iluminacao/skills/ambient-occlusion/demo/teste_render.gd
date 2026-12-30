# Só luz ambiente, um muro e um caixote no chão. Compara os pixels com o SSAO ligado e desligado.
extends SceneTree

func _initialize() -> void:
	testar()

func caixa(tamanho: Vector3, posicao: Vector3) -> void:
	var m := MeshInstance3D.new()
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.position = posicao
	root.add_child(m)

func foto() -> Image:
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

## Média de brilho em volta do pixel onde o ponto do mundo aparece.
func brilho(img: Image, cam: Camera3D, ponto: Vector3) -> float:
	var c := Vector2i(cam.unproject_position(ponto))
	var soma := 0.0
	for y in range(-2, 3):
		for x in range(-2, 3):
			soma += img.get_pixelv(c + Vector2i(x, y)).get_luminance()
	return soma / 25.0

func testar() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.8, 0.85, 0.9)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.6
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	caixa(Vector3(20, 0.2, 20), Vector3(0, -0.1, 0))
	caixa(Vector3(20, 4, 0.2), Vector3(0, 2, -2))
	caixa(Vector3.ONE, Vector3(0, 0.5, 0))
	var cam := Camera3D.new()
	root.add_child(cam)
	cam.look_at_from_position(Vector3(0, 2.5, 5), Vector3(0, 0.5, 0))
	var sem := await foto()

	env.ssao_enabled = true
	env.ssao_radius = 0.8
	env.ssao_intensity = 2.0
	env.ssao_light_affect = 0.0       # 0 = não escurece a luz direta
	env.ssao_ao_channel_affect = 0.5  # combina com o AO assado do material
	var com := await foto()

	var canto := 1.0 - brilho(com, cam, Vector3(1.5, 0.03, -1.87)) / brilho(sem, cam, Vector3(1.5, 0.03, -1.87))
	var aberto := absf(1.0 - brilho(com, cam, Vector3(1.8, 0, 1.5)) / brilho(sem, cam, Vector3(1.8, 0, 1.5)))
	print("%s: canto %.1f%% mais escuro, chão aberto %.1f%%" % [RenderingServer.get_current_rendering_method(), canto * 100, aberto * 100])
	var ok := true
	if canto < 0.05:
		print("FALHOU: o canto do muro escurece com o SSAO")
		ok = false
	if aberto > 0.03:
		print("FALHOU: o chão aberto não muda com o SSAO")
		ok = false
	if ok:
		print("OK")
	quit(0 if ok else 1)
