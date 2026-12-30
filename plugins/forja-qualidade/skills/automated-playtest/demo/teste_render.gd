# render: gl_compatibility
extends SceneTree
# mede: pixels, tempo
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

func foto(nome: String) -> String:
	var img := Image.load_from_file(ProjectSettings.globalize_path("res://capturas/" + nome))
	return "%dx%d %s" % [img.get_width(), img.get_height(), img.get_pixel(20, 20).to_html(false)] if img else "sem foto"

func _initialize() -> void:
	await process_frame
	gravar("res://principal.gd", JOGO)
	gravar("res://principal.tscn", "[gd_scene format=3]\n[ext_resource type=\"Script\" path=\"res://principal.gd\" id=\"1\"]\n[node name=\"Jogo\" type=\"ColorRect\"]\nscript = ExtResource(\"1\")\n")
	var exemplo: Node = load("res://demo/exemplo_tela.gd").new()
	root.add_child(exemplo)
	await exemplo.testar()
	exigir(foto("1-titulo.png") == "1280x720 ff0000", "a primeira foto mostra o título", foto("1-titulo.png"))
	exigir(foto("2-pausa-celular.png") == "844x390 0000ff", "a segunda foto mostra o que o clique e o toque mudaram, no tamanho do celular", foto("2-pausa-celular.png"))
	exigir(FileAccess.file_exists("res://capturas/.gdignore"), "a pasta das fotos fica fora do jogo exportado", "capturas/.gdignore")
	exigir(not RenderingServer.render_loop_enabled, "depois da foto, o desenho volta a ficar desligado", str(RenderingServer.render_loop_enabled))

	root.size = Vector2i(1280, 720)
	var aviso := VisibleOnScreenNotifier2D.new()
	aviso.position = Vector2(100, 100)
	root.add_child(aviso)
	var sem := await passar(60)
	var viu_sem := aviso.is_on_screen()
	RenderingServer.render_loop_enabled = true
	var com := await passar(60)
	exigir(com > sem * 5, "esperar com o desenho desligado é bem mais rápido", "60 quadros em %.1f ms sem desenhar e %d ms desenhando" % [sem / 1000.0, com / 1000.0])
	exigir(not viu_sem and aviso.is_on_screen(), "sem desenho, o VisibleOnScreenNotifier não acorda", "%s, e %s com o desenho" % [viu_sem, aviso.is_on_screen()])
	print("OK" if falhas == 0 else "%d falha(s)" % falhas)
	quit(1 if falhas else 0)
