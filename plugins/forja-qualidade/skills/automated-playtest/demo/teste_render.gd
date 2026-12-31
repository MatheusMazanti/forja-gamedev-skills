# render: gl_compatibility
extends SceneTree
# mede: arquivo, tempo
# O exemplo abre um jogo mínimo, aperta e fotografa. Confere as fotos pixel a pixel, e quanto custa esperar com o desenho ligado.

const JOGO := """extends ColorRect
var fase := 0
func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	color = Color.RED
	botao("JOGAR", 200, func() -> void:
		fase = 1
		color = Color.GREEN)
	botao("PAUSA", 100, func() -> void: color = Color.BLUE)
func botao(texto: String, y: float, ao_apertar: Callable) -> void:
	var b := Button.new()
	b.text = texto
	b.position = Vector2(300, y)
	b.pressed.connect(ao_apertar)
	add_child(b)
"""
var falhas := 0

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	falhas += int(not ok)

func gravar(arquivo: String, texto: String) -> void:
	var f := FileAccess.open(arquivo, FileAccess.WRITE)
	f.store_string(texto)
	f.close()

func passar(quadros: int) -> int:
	var inicio := Time.get_ticks_usec()
	for i in quadros:
		await process_frame
	return Time.get_ticks_usec() - inicio

func lida(nome: String) -> String:
	var img := Image.load_from_file(ProjectSettings.globalize_path("res://capturas/" + nome))
	return "%dx%d %s" % [img.get_width(), img.get_height(), img.get_pixel(20, 20).to_html(false)] if img else "sem foto"

func brancos(nome: String) -> int: # as fagulhas que já se afastaram de onde nascem
	var img := Image.load_from_file(ProjectSettings.globalize_path("res://capturas/" + nome))
	var n := 0
	for y in range(490, 510):
		for x in range(905, 1280):
			n += int(img.get_pixel(x, y).r > 0.8)
	return n

func _initialize() -> void:
	await process_frame
	var dedos := preload("dedos.gd").new(root)
	gravar("res://principal.gd", JOGO)
	gravar("res://principal.tscn", "[gd_scene format=3]\n[ext_resource type=\"Script\" path=\"res://principal.gd\" id=\"1\"]\n[node name=\"Jogo\" type=\"ColorRect\"]\nscript = ExtResource(\"1\")\n")
	var exemplo: Node = load("res://demo/exemplo_tela.gd").new()
	root.add_child(exemplo)
	await exemplo.testar()
	exigir(lida("1-titulo.png") == "1280x720 ff0000", "a primeira foto mostra o título", lida("1-titulo.png"))
	exigir(lida("2-pausa-celular.png") == "844x390 0000ff", "a segunda foto mostra o que o clique e o toque mudaram, no tamanho do celular", lida("2-pausa-celular.png"))
	exigir(FileAccess.file_exists("res://capturas/.gdignore"), "a pasta das fotos fica fora do jogo exportado", "capturas/.gdignore")
	exigir(not RenderingServer.render_loop_enabled, "depois da foto, o desenho volta a ficar desligado", str(RenderingServer.render_loop_enabled))

	root.size = Vector2i(1280, 720)
	var aviso := VisibleOnScreenNotifier2D.new()
	aviso.position = Vector2(100, 100)
	root.add_child(aviso)
	var fagulhas := GPUParticles2D.new()
	fagulhas.process_material = ParticleProcessMaterial.new()
	fagulhas.process_material.gravity = Vector3(50, 0, 0)
	fagulhas.amount = 60
	fagulhas.lifetime = 2.0
	fagulhas.scale = Vector2(8, 8)
	fagulhas.position = Vector2(900, 500)
	root.add_child(fagulhas)
	var sem := await passar(60)
	await create_timer(1.5).timeout
	var viu_sem := aviso.is_on_screen()
	await dedos.foto("res://capturas/3.png")
	var paradas := brancos("3.png")
	RenderingServer.render_loop_enabled = true
	var com := await passar(60)
	await create_timer(1.5).timeout  # o mesmo tempo que passou sem desenhar: máquina rápida desenha 60 quadros antes de a partícula nascer
	await dedos.foto("res://capturas/4.png")
	exigir(com > sem * 5, "esperar com o desenho desligado é bem mais rápido", "60 quadros em %.1f ms sem desenhar e %d ms desenhando" % [sem / 1000.0, com / 1000.0])
	exigir(not viu_sem and aviso.is_on_screen(), "sem desenho, o VisibleOnScreenNotifier não acorda", "%s, e %s com o desenho" % [viu_sem, aviso.is_on_screen()])
	exigir(paradas == 0 and brancos("4.png") > 5, "sem desenho, a partícula não anda", "%d pixels depois de 1,5 s sem desenhar, %d depois de 1,5 s desenhando" % [paradas, brancos("4.png")])
	print("OK" if falhas == 0 else "%d falha(s)" % falhas)
	quit(1 if falhas else 0)
