extends SceneTree
# mede: entrada
# HUD em três telas, com letra e texto 40% maiores, e menu percorrido só com botões de controle.

const Hud := preload("res://demo/hud.gd")
const Telas := preload("res://demo/telas.gd")
const OBJETIVO := "Colete a bateria e volte ao carro antes da tempestade"
var falhas: Array[String] = []

func confere(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, detalhe])

func _initialize() -> void:
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	root.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	root.content_scale_size = Vector2i(1280, 720)
	await process_frame # a janela sem tela só aceita o tamanho depois do primeiro quadro
	root.size = Vector2i(1280, 720) # o HUD nasce com a janela já no tamanho, como no jogo
	await process_frame
	await testar_hud()
	await testar_clique()
	await testar_faixas()
	await testar_telas()
	for f in falhas:
		print("FALHOU: ", f)
	print("OK" if falhas.is_empty() else "%d falha(s)" % falhas.size())
	quit(0 if falhas.is_empty() else 1)

func testar_hud() -> void:
	var camada := CanvasLayer.new()
	root.add_child(camada)
	var hud := Hud.new()
	camada.add_child(hud)
	var vida: Label = hud.texto(Control.SIZE_SHRINK_BEGIN, Control.SIZE_SHRINK_BEGIN)
	var municao: Label = hud.texto(Control.SIZE_SHRINK_END, Control.SIZE_SHRINK_END)
	var objetivo: Label = hud.texto(Control.SIZE_SHRINK_BEGIN, Control.SIZE_SHRINK_END, 360.0)
	vida.text = "Vida 100"
	municao.text = "12 / 90"
	for janela: Vector2i in [Vector2i(1280, 720), Vector2i(3440, 1440), Vector2i(844, 390)]:
		root.size = janela
		var letra := {}
		for fator: float in [1.0, 1.4]:
			hud.aumentar_letra(fator)
			objetivo.text = OBJETIVO + (" e chame a equipe pelo rádio" if fator > 1.0 else "") # +50%: outro idioma
			await process_frame
			await process_frame
			letra[fator] = vida.size.y
			var tela := root.get_visible_rect()
			var segura := tela.grow_individual(-tela.size.x * 0.05 + 1, -tela.size.y * 0.05 + 1, -tela.size.x * 0.05 + 1, -tela.size.y * 0.05 + 1)
			var onde := "%s, letra x%.1f" % [janela, fator]
			for l: Label in [vida, municao, objetivo]:
				confere(segura.encloses(l.get_global_rect()), "texto do HUD fora da área segura", "%s: %s em %s" % [onde, l.text.left(12), l.get_global_rect()])
				confere(l.get_visible_line_count() == l.get_line_count(), "texto cortado", "%s: %s" % [onde, l.text.left(12)])
			confere(absf(municao.get_global_rect().end.x - segura.end.x) < 3.0, "munição longe do canto da tela", "%s: %s" % [onde, municao.get_global_rect()])
			confere(not objetivo.get_global_rect().intersects(municao.get_global_rect()), "dois textos do HUD um por cima do outro", onde)
		confere(letra[1.4] > letra[1.0] * 1.35, "a opção de letra maior não aumentou a letra", "%s: linha de %.0f para %.0f" % [janela, letra[1.0], letra[1.4]])
	# Celular em pé, com recorte de 59 pixels em cima, e deitado, com 59 de um lado e 60 embaixo: maiores que os 5% da tela.
	for par: Array in [[Vector2i(390, 844), Rect2(0, 59, 390, 751)], [Vector2i(844, 390), Rect2(59, 0, 785, 330)], [Vector2i(844, 390), Rect2(0, 0, 785, 330)]]:
		var segura: Rect2 = par[1]
		root.size = par[0]
		await process_frame
		hud.afastar_das_bordas(Rect2(Vector2.ZERO, par[0]), segura)
		await process_frame
		var escala: float = par[0].x / root.get_visible_rect().size.x # volta para pixels do aparelho
		for l: Label in [vida, municao, objetivo]:
			var px := Rect2(l.get_global_rect().position * escala, l.get_global_rect().size * escala)
			confere(segura.grow(0.5).encloses(px), "HUD embaixo do recorte do celular", "%s em %s, área livre %s" % [l.text.left(12), px, segura])
	# Computador com dois monitores: no Wayland, a janela se diz em (0, 0) e a área informada é a do primeiro monitor, longe dela, em cima de um pedaço ou menor.
	for par: Array in [[Vector2(1280, 720), Rect2(1920, 0, 1920, 1080)], [Vector2(1920, 1080), Rect2(1280, 0, 1280, 800)], [Vector2(2560, 1440), Rect2(0, 0, 1920, 1080)]]:
		hud.afastar_das_bordas(Rect2(Vector2.ZERO, par[0]), par[1])
		await process_frame
		var tela := root.get_visible_rect().size
		var cantos := Rect2(vida.get_global_rect().position, Vector2.ZERO).expand(municao.get_global_rect().end)
		confere(cantos.position.distance_to(tela * 0.05) < 2.0 and cantos.end.distance_to(tela * 0.95) < 2.0, "a área segura de outro monitor desmontou o HUD", "janela de %s, área %s: textos entre %s e %s em uma tela de %s" % [par[0], par[1], cantos.position, cantos.end, tela])
	camada.free()
	var solto := Control.new()
	root.add_child(solto)
	solto.set_anchors_preset(Control.PRESET_FULL_RECT)
	confere(solto.size == Vector2.ZERO, "set_anchors_preset passou a mudar o tamanho: atualize a armadilha do SKILL.md", str(solto.size))
	solto.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	confere(solto.size == root.get_visible_rect().size, "set_anchors_and_offsets_preset não encheu a tela", str(solto.size))
	solto.free()

func clicar(onde: Vector2) -> void:
	for apertado in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = apertado
		e.position = onde
		Input.parse_input_event(e)
		await process_frame

# Um botão da tela de baixo, coberto pelo HUD: o clique precisa chegar nele.
func testar_clique() -> void:
	root.size = Vector2i(1280, 720)
	var botao := Button.new()
	botao.position = Vector2(600, 330)
	botao.size = Vector2(80, 60)
	root.add_child(botao)
	var cliques := {}
	for tipo: String in ["sem HUD", "hud.gd", "Control de fábrica"]:
		var camada := CanvasLayer.new()
		root.add_child(camada)
		var conta := [0]
		var contar := func(): conta[0] += 1
		botao.pressed.connect(contar)
		if tipo != "sem HUD":
			camada.add_child(Hud.new() if tipo == "hud.gd" else Control.new())
			camada.get_child(0).set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		await process_frame
		await clicar(Vector2(640, 360))
		botao.pressed.disconnect(contar)
		camada.free()
		cliques[tipo] = conta[0]
	print("cliques que chegaram ao botão de baixo: ", cliques)
	confere(cliques["sem HUD"] == 1, "o clique de teste não aperta nem o botão descoberto")
	confere(cliques["hud.gd"] == 1, "o HUD engoliu o clique do botão que está embaixo")
	confere(cliques["Control de fábrica"] == 0, "um Control de tela cheia deixou de engolir o clique: atualize a armadilha")
	botao.free()

# Tela larga de 3440x1440 com base de 1280x720: quanto sobra de cada lado?
func testar_faixas() -> void:
	root.size = Vector2i(3440, 1440)
	var faixa := {}
	for aspecto: int in [Window.CONTENT_SCALE_ASPECT_KEEP, Window.CONTENT_SCALE_ASPECT_EXPAND]:
		root.content_scale_aspect = aspecto
		await process_frame
		faixa[aspecto] = root.get_screen_transform().origin.x
	print("faixa preta de cada lado em 3440x1440: %d px com keep, %d com expand" % faixa.values())
	confere(faixa.values() == [440.0, 0.0], "as faixas pretas da tela larga mudaram: atualize o texto", str(faixa))

func menu(textos: Array) -> VBoxContainer:
	var caixa := VBoxContainer.new()
	for t: String in textos:
		var b := Button.new()
		b.name = t
		b.text = t
		caixa.add_child(b)
	caixa.hide()
	return caixa

func apertar(botao: JoyButton, controle := 0) -> void:
	for apertado in [true, false]:
		var e := InputEventJoypadButton.new()
		e.device = controle
		e.button_index = botao
		e.pressed = apertado
		Input.parse_input_event(e)
		await process_frame

func focado() -> String:
	var no := root.gui_get_focus_owner()
	return String(no.name) if no else "nada"

func testar_telas() -> void:
	var telas := Telas.new()
	root.add_child(telas)
	var titulo := menu(["Jogar", "Ajustes", "Sair"])
	var ajustes := menu(["Som", "Tela"])
	telas.add_child(titulo)
	telas.add_child(ajustes)
	titulo.get_node("Ajustes").pressed.connect(func(): telas.abrir(ajustes))
	telas.abrir(titulo)
	confere(focado() == "Jogar", "a tela abriu sem foco", focado())
	await apertar(JOY_BUTTON_DPAD_DOWN)
	confere(focado() == "Ajustes", "o direcional não anda no menu", focado())
	await apertar(JOY_BUTTON_A)
	confere(ajustes.visible and not titulo.visible and focado() == "Som", "o botão A do controle não confirma", focado())
	await apertar(JOY_BUTTON_DPAD_DOWN)
	await apertar(JOY_BUTTON_B, 1)
	confere(titulo.visible, "o segundo controle não volta", focado())
	confere(titulo.visible and not ajustes.visible and focado() == "Ajustes", "voltar não devolveu o foco ao botão de origem", focado())
	await apertar(JOY_BUTTON_B)
	confere(titulo.visible and focado() == "Ajustes", "voltar na primeira tela fechou o menu", focado())
	root.gui_release_focus() # quem usa o mouse não tem foco para guardar
	telas.abrir(ajustes)
	telas.voltar()
	confere(focado() == "Jogar", "voltar sem foco guardado deixou o controle sem saída", focado())
	# Sem save, o primeiro botão fica escondido: o foco vai para o primeiro que aparece.
	var sem_save := menu(["Continuar", "Novo jogo", "Opções"])
	sem_save.get_node("Continuar").hide()
	telas.add_child(sem_save)
	telas.abrir(sem_save)
	confere(focado() == "Novo jogo", "a tela focou um botão escondido", focado())
	telas.voltar()
	# Créditos: tela sem botão nenhum. B volta.
	var creditos := Label.new()
	creditos.hide()
	telas.add_child(creditos)
	telas.abrir(creditos)
	await apertar(JOY_BUTTON_B)
	confere(titulo.visible and not creditos.visible and focado() == "Jogar", "tela só de texto travou o menu", focado())
	# Loja: a compra apaga a linha do item no mesmo quadro em que a tela fecha.
	var loja := VBoxContainer.new()
	for item in ["Espada", "Escudo"]:
		var linha := menu([item])
		linha.name = "Linha" + item
		linha.show()
		loja.add_child(linha)
	var recibo := menu(["Fechar"])
	telas.add_child(loja)
	telas.add_child(recibo)
	telas.abrir(loja)
	telas.abrir(recibo)
	loja.get_node("LinhaEspada").queue_free()
	telas.voltar()
	await process_frame
	await process_frame
	confere(focado() == "Escudo", "voltar focou um botão que estava sendo apagado", focado())
	# Apagar o botão focado com a tela aberta: o direcional fica sem saída.
	loja.get_node("LinhaEscudo").queue_free()
	var outra := menu(["Poção"])
	outra.show()
	loja.add_child(outra)
	await process_frame
	await process_frame
	await apertar(JOY_BUTTON_DPAD_DOWN)
	confere(focado() == "nada", "o direcional passou a achar foco sozinho: atualize a armadilha", focado())
