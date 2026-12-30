# render: forward_plus, mobile, gl_compatibility
# Liga o spray em um fundo escuro e conta os pixels que as partículas pintam.
extends SceneTree

const Spray := preload("res://demo/spray.gd")
var ok := true

func _initialize() -> void:
	testar()

func conferir(nome: String, passou: bool) -> void:
	if not passou:
		ok = false
		print("FALHOU: ", nome)

func foto() -> Image:
	for i in 3:
		await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func testar() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.1, 0.12, 0.16)
	var mundo := WorldEnvironment.new()
	mundo.environment = env
	root.add_child(mundo)
	var cam := Camera3D.new()
	root.add_child(cam)
	cam.look_at_from_position(Vector3(0, 1.5, 6), Vector3(0, 0.5, 0))
	var vazio := await foto()
	var chamadas := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)

	var p := Spray.criar(1.0)
	p.use_fixed_seed = true
	p.preprocess = 0.9    # começa com o sistema já cheio
	p.speed_scale = 0.0   # e congelado, para a contagem não depender do relógio
	root.add_child(p)
	var cheio := await foto()
	chamadas = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME) - chamadas
	p.queue_free()
	var parado := Spray.criar(0.0)
	parado.preprocess = 0.9
	root.add_child(parado)
	var nenhum := await foto()

	var pintados := 0
	var macios := 0
	var sobrando := 0
	var claro := vazio.get_pixel(5, 5).get_luminance()
	for y in cheio.get_height():
		for x in cheio.get_width():
			var d := cheio.get_pixel(x, y).get_luminance() - claro
			if d > 0.02:
				pintados += 1
				if d < 0.5:
					macios += 1
			if absf(nenhum.get_pixel(x, y).get_luminance() - claro) > 0.02:
				sobrando += 1
	print("%s: %d pixels pintados, %.0f%% macios, %d chamadas a mais, %d pixels com emissão zero" % [RenderingServer.get_current_rendering_method(), pintados, 100.0 * macios / maxi(pintados, 1), chamadas, sobrando])
	conferir("as partículas aparecem na tela", pintados > 5000)
	conferir("as partículas têm borda macia e somem no fim", macios > 0.8 * pintados)
	conferir("todas as partículas saem em uma chamada de desenho", chamadas == 1)
	conferir("sem derrapagem, nada é emitido", sobrando == 0)
	if ok:
		print("OK")
	quit(0 if ok else 1)
