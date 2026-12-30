# render: forward_plus, mobile, gl_compatibility
# Uma parede branca de frente para um sol forte, ao lado de um letreiro. O glow pega o letreiro e deixa a parede em paz.
extends SceneTree

var ok := true

func _initialize() -> void:
	testar()

func conferir(nome: String, passou: bool) -> void:
	if not passou:
		ok = false
		print("FALHOU: ", nome)

func caixa(tamanho: Vector3, posicao: Vector3) -> StandardMaterial3D:
	var m := MeshInstance3D.new()
	m.mesh = BoxMesh.new()
	m.mesh.size = tamanho
	m.mesh.material = StandardMaterial3D.new()
	m.position = posicao
	root.add_child(m)
	return m.mesh.material

func foto() -> Image:
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

## Maior aumento de brilho entre duas fotos, de 0 a 1.
func aumento(antes: Image, depois: Image) -> float:
	var maior := 0.0
	for y in range(0, antes.get_height(), 2):
		for x in range(0, antes.get_width(), 2):
			maior = maxf(maior, depois.get_pixel(x, y).get_luminance() - antes.get_pixel(x, y).get_luminance())
	return maior

func testar() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.02, 0.02, 0.04)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.2
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	var sol := DirectionalLight3D.new()
	# O Mobile corta o brilho em 2.0: com sol mais forte, parede e letreiro saturam iguais e nenhum limite separa os dois.
	sol.light_energy = 1.0 if RenderingServer.get_current_rendering_method() == "mobile" else 2.0
	root.add_child(sol)
	caixa(Vector3(2, 2, 0.2), Vector3(-1.4, 0, 0)).albedo_color = Color.WHITE
	var material := caixa(Vector3(0.4, 1.6, 0.2), Vector3(1.4, 0, 0))
	material.albedo_color = Color.BLACK
	var cam := Camera3D.new()
	cam.position = Vector3(0, 0, 5)
	root.add_child(cam)

	# O branco de frente para o sol brilha tanto quanto a energia dele, mais o ambiente. O limite fica 20% acima disso.
	var limite := 1.2 * (sol.light_energy + env.ambient_light_energy)
	material.emission_enabled = true
	material.emission = Color(0.1, 0.88, 1.0)
	material.emission_energy_multiplier = 2.5 * limite
	env.glow_enabled = true
	env.glow_hdr_threshold = limite
	env.glow_intensity = 0.4
	env.glow_bloom = 0.0   # acima de 0, a tela inteira brilha, não só o que passou do limite

	var com := await foto()
	env.glow_enabled = false
	var sem := await foto()
	material.emission_enabled = false
	var apagado := await foto()
	env.glow_enabled = true
	var parede := aumento(apagado, await foto())
	var letreiro := aumento(sem, com)
	print("%s: limite %.2f, o glow soma %.3f com o letreiro aceso e %.3f só com a parede" % [RenderingServer.get_current_rendering_method(), limite, letreiro, parede])
	conferir("o letreiro ganha halo", letreiro > 0.1)
	conferir("a parede branca ao sol não ganha halo", parede < 0.01)
	conferir("o ajuste HDR 2D existe", ProjectSettings.has_setting("rendering/viewport/hdr_2d"))
	if ok:
		print("OK")
	quit(0 if ok else 1)
