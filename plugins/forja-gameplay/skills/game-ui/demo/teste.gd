extends SceneTree
# mede: entrada, arquivo
# Percorre menus só com botões de controle, mede o que cabe em cinco telas, rola mil itens e fecha e abre as opções.

const Pilha := preload("res://demo/pilha.gd")
const Tela := preload("res://demo/tela.gd")
const Tema := preload("res://demo/tema.gd")
const Escala := preload("res://demo/escala.gd")
const Lista := preload("res://demo/lista.gd")
const Opcoes := preload("res://demo/opcoes.gd")
const Mao := preload("res://demo/mao.gd")
var falhas: Array[String] = []
var telas: CanvasLayer

func confere(ok: bool, caso: String, detalhe := "") -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, detalhe])

func _initialize() -> void:
	await process_frame
	root.size = Vector2i(1280, 720)
	telas = Pilha.new()
	root.add_child(telas)
	telas.set_process(false) # o teste chama _process com o tempo que quer
	await testar_tema()
	await testar_pilha()
	await testar_por_cima()
	await testar_vazamento()
	await testar_no_ar()
	await testar_sozinha()
	await testar_perguntar()
	await testar_foco()
	await testar_aparelho()
	await testar_repetir()
	await testar_tamanhos()
	await testar_lista()
	await testar_grade()
	await testar_dedo()
	testar_leque()
	await testar_mao()
	testar_opcoes()
	for f in falhas:
		print("FALHOU: ", f)
	print("OK" if falhas.is_empty() else "%d falha(s)" % falhas.size())
	quit(0 if falhas.is_empty() else 1)

func mandar(e: InputEvent) -> void:
	Input.parse_input_event(e)
	Input.flush_buffered_events()

func botao(qual: JoyButton, apertado: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = qual
	e.pressed = apertado
	mandar(e)

func toque(qual: JoyButton) -> void:
	botao(qual, true)
	await process_frame
	botao(qual, false)
	await process_frame

## Passos do jogo, cada um com um quadro e pelo menos um passo da física, nesta ordem. Contar só a física não serve: em máquina lenta cabem oito passos em um quadro, e a pilha, que anda no quadro, não viu nenhum.
func passos(quantos: int) -> void:
	for i in quantos:
		await process_frame
		await physics_frame

func rato(onde: Vector2, quanto: Vector2, aparelho := InputEvent.DEVICE_ID_MOUSE) -> void:
	var e := InputEventMouseMotion.new()
	e.position = onde
	e.relative = quanto
	e.device = aparelho
	mandar(e)
	await process_frame

func clique(onde: Vector2) -> void:
	for apertado in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = apertado
		e.position = onde
		e.global_position = onde
		mandar(e)
		await process_frame

# Um dedo de verdade: encosta, anda em passos e solta.
func dedo(de: Vector2, passos: int, passo: Vector2) -> void:
	for i in passos + 2:
		var e: InputEvent = InputEventScreenDrag.new() if i in range(1, passos + 1) else InputEventScreenTouch.new()
		if e is InputEventScreenDrag:
			de += passo
			e.relative = passo
		else:
			e.pressed = i == 0
		e.position = de
		mandar(e)
		await process_frame

# Um empurrão do analógico: o valor sobe e desce em vários eventos, em quadros diferentes.
func empurrao(eixo: JoyAxis) -> void:
	for v: float in [0.3, 0.55, 0.62, 0.7, 0.8, 0.9, 1.0, 0.98, 1.0, 0.7, 0.52, 0.2, 0.0]:
		var e := InputEventJoypadMotion.new()
		e.axis = eixo
		e.axis_value = v
		mandar(e)
		await process_frame

func focado() -> String:
	var no := root.gui_get_focus_owner()
	return no.text if no is Button else "nada" if no == null else no.get_class()

func menu(textos: Array) -> Control:
	var t := Tela.new()
	for x: String in textos:
		t.botao(x, func(): pass)
	return t

func limpar() -> void:
	for c in telas._pilha:
		c.modo = 0
	telas.fechar_tudo()
	telas._process(0.0)
	await process_frame
	await process_frame
	var sobrou := telas.get_children().filter(func(no): return no is Tela)
	confere(sobrou.is_empty(), "tela criada na hora ficou na memória depois de fechar", str(sobrou.size()))

func testar_tema() -> void:
	var t := menu(["Jogar"])
	telas.abrir(t)
	var b: Button = t.coluna.get_child(0)
	root.theme = Tema.criar()
	await process_frame
	confere(b.get_theme_font_size("font_size") == 16, "o tema de root passou a atravessar o CanvasLayer: simplifique usar()", str(b.get_theme_font_size("font_size")))
	root.theme = null
	Tema.usar()
	await process_frame
	confere(b.get_theme_font_size("font_size") == Tema.LETRA and b.get_theme_stylebox("normal").bg_color == Tema.CORES.botao, "o menu ficou com a cara do Godot", str(b.get_theme_font_size("font_size")))
	await limpar()

func testar_pilha() -> void:
	var pausa := menu(["Continuar", "Opções", "Sair"])
	var opcoes := menu(["Som", "Vídeo"])
	telas.abrir(pausa)
	await process_frame
	confere(paused and not telas.livre and focado() == "Continuar", "abrir não pausou, não travou o jogo ou ficou sem foco", focado())
	await toque(JOY_BUTTON_DPAD_DOWN)
	telas.abrir(opcoes)
	await process_frame
	confere(not pausa.visible and focado() == "Som", "a tela nova não cobriu a de baixo", focado())
	await toque(JOY_BUTTON_B)
	telas._process(0.0)
	confere(paused, "fechar as opções despausou o jogo com o menu de pausa ainda aberto")
	confere(pausa.visible and focado() == "Opções", "voltar não devolveu o foco ao botão de origem", focado())
	var fixa_na_cena := VBoxContainer.new() # montada no editor: filha da cena, que para com a pausa
	var compras := [0]
	var comprar := Button.new()
	comprar.text = "Comprar"
	comprar.pressed.connect(func(): compras[0] += 1)
	fixa_na_cena.add_child(comprar)
	fixa_na_cena.hide()
	root.add_child(fixa_na_cena)
	telas.abrir(fixa_na_cena)
	await process_frame
	await toque(JOY_BUTTON_A)
	await clique(comprar.get_global_rect().get_center())
	confere(paused and compras[0] == 2, "com o jogo pausado, a tela da cena não ouve o A nem o mouse", str(compras[0]))
	telas.voltar()
	await process_frame
	confere(is_instance_valid(fixa_na_cena) and not fixa_na_cena.visible, "a pilha apagou uma tela que é da cena")
	confere(fixa_na_cena.process_mode == Node.PROCESS_MODE_INHERIT, "a tela da cena saiu da pilha sem parar com a pausa")
	fixa_na_cena.free()
	var aviso := Button.new() # menor que a tela de baixo: sobra botão para o direcional achar
	aviso.text = "Entendi"
	aviso.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	var comum := Control.new() # as duas telas debaixo do mesmo Control, como em uma cena feita no editor
	comum.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	telas.add_child(comum)
	pausa.reparent(comum)
	comum.add_child(aviso)
	telas.abrir(aviso, Pilha.SOBRE)
	await process_frame
	for direcao in [JOY_BUTTON_DPAD_DOWN, JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_UP]:
		await toque(direcao)
		confere(pausa.visible and focado() == "Entendi", "o direcional escapou da janela para a tela de baixo", focado())
	var clicou := [0]
	var de_baixo: Button = pausa.coluna.get_child(0)
	de_baixo.pressed.connect(func(): clicou[0] += 1)
	await clique(de_baixo.get_global_rect().position + Vector2(8, 8))
	confere(clicou[0] == 0, "o mouse apertou um botão da tela de baixo")
	await limpar()
	comum.free()
	var titulo := menu(["Jogar"])
	telas.abrir(titulo, Pilha.FIXA | Pilha.SEM_PAUSA)
	await toque(JOY_BUTTON_B)
	confere(titulo.visible and not paused, "B fechou a tela de título, ou o menu de jogo em rede pausou a árvore", str(paused))
	telas.fechar_tudo() # o botão "Jogar"
	confere(telas._pilha.is_empty(), "a tela de título não fecha nem com fechar_tudo()")
	await limpar()

# O mesmo botão B fecha o menu e faz o personagem rolar.
class Jogador extends Node:
	var rolou := 0
	var ao_pausar := Callable()
	func _unhandled_input(e: InputEvent) -> void:
		if e.is_action_pressed("ui_cancel") and ao_pausar.is_valid():
			ao_pausar.call()
	func _physics_process(_dt: float) -> void:
		if Input.is_action_just_pressed("rolar"):
			rolou += 1

func testar_por_cima() -> void:
	var mesa := menu(["Passar a vez"])
	var dano := Label.new()
	dano.z_index = 8
	mesa.add_child(dano)
	telas.abrir(mesa, Pilha.FIXA | Pilha.SEM_PAUSA)
	var pausa := menu(["Continuar"])
	pausa.z_index = 3
	telas.add_child(pausa) # tela da cena: ao fechar, volta a ser o que era
	telas.abrir(pausa, Pilha.SOBRE)
	confere(pausa.z_index > mesa.z_index + dano.z_index, "o número de dano da tela de baixo apareceu por cima da pausa", "%d e %d" % [pausa.z_index, mesa.z_index + dano.z_index])
	telas.voltar()
	confere(pausa.z_index == 3, "a tela da cena não voltou à camada dela", str(pausa.z_index))
	pausa.queue_free()
	await limpar()

func testar_vazamento() -> void:
	InputMap.add_action("rolar")
	var b := InputEventJoypadButton.new()
	b.button_index = JOY_BUTTON_B
	InputMap.action_add_event("rolar", b)
	var jogador := Jogador.new()
	root.add_child(jogador)
	await physics_frame
	await toque(JOY_BUTTON_B)
	await physics_frame
	await physics_frame
	confere(jogador.rolou == 1, "o personagem de teste nem reage ao botão", str(jogador.rolou))
	telas.set_process(true)
	telas.abrir(menu(["Continuar"]))
	await passos(1)
	botao(JOY_BUTTON_B, true) # fecha o menu e continua apertado por alguns quadros, como um dedo de verdade
	await passos(6)
	confere(paused and not telas.livre, "o jogo voltou com o botão ainda apertado")
	botao(JOY_BUTTON_B, false)
	await passos(4)
	confere(not paused and telas.livre, "o jogo não voltou depois de soltar o botão")
	confere(jogador.rolou == 1, "o botão que fechou o menu também mexeu no jogo", "rolou %d vezes" % jogador.rolou)
	jogador.ao_pausar = func(): telas.abrir(menu(["Continuar"]))
	await toque(JOY_BUTTON_B)
	confere(telas._pilha.size() == 1, "o botão que abriu a pausa fechou a pausa no mesmo quadro")
	telas.set_process(false)
	jogador.free()
	await limpar()

func tecla(qual: Key, apertada: bool) -> void:
	var e := InputEventKey.new()
	e.physical_keycode = qual
	e.keycode = qual
	e.pressed = apertada
	mandar(e)

# Pausar no meio do pulo e voltar, com o Espaço preso o tempo todo: o Espaço também é "ui_accept".
class NoAr extends Node:
	var passos := 0
	var soltos := 0
	func _physics_process(_dt: float) -> void:
		passos += 1
		soltos += int(not Input.is_action_pressed("segurar_pulo"))

func testar_no_ar() -> void:
	InputMap.add_action("segurar_pulo")
	for e: InputEvent in [InputEventKey.new(), InputEventJoypadButton.new()]:
		if e is InputEventKey:
			e.physical_keycode = KEY_SPACE
		InputMap.action_add_event("segurar_pulo", e) # o botão 0 do controle é o A
	var jogador := NoAr.new()
	root.add_child(jogador)
	telas.set_process(true)
	for preso: Callable in [func(sim): tecla(KEY_SPACE, sim), func(sim): botao(JOY_BUTTON_A, sim)]:
		preso.call(true)
		await physics_frame
		await physics_frame
		jogador.soltos = 0
		telas.abrir(menu(["Continuar"]))
		await passos(1)
		await process_frame
		tecla(KEY_ESCAPE, true) # fecha, e o dedo demora 6 quadros para sair
		await passos(6)
		confere(paused and telas._pilha.is_empty(), "o jogo voltou com o botão ainda apertado")
		tecla(KEY_ESCAPE, false)
		var antes := jogador.passos
		await passos(4)
		confere(telas.livre and jogador.passos > antes and jogador.soltos == 0, "quem pausou no meio do pulo ficou sem o jogo até soltar o botão, ou voltou com o pulo solto", "livre %s, %d passos, %d soltos" % [telas.livre, jogador.passos - antes, jogador.soltos])
		preso.call(false)
		await physics_frame
	telas.set_process(false)
	jogador.free()
	await limpar()

# A partida acaba com a pessoa ainda martelando o pulo, que é o mesmo botão que aperta "De novo".
func testar_sozinha() -> void:
	var recomecou := [0]
	var fim := Tela.new()
	fim.botao("De novo", func(): recomecou[0] += 1)
	telas.abrir(fim, Pilha.FIXA | Pilha.SOZINHA)
	await process_frame
	await process_frame
	var onde: Vector2 = fim.coluna.get_child(0).get_global_rect().get_center()
	await toque(JOY_BUTTON_A)
	await clique(onde)
	confere(recomecou[0] == 0, "a tela de fim aceitou o último pulo e recomeçou sem mostrar o resultado", str(recomecou[0]))
	await create_timer(0.75, true, false, true).timeout
	confere(focado() == "De novo", "a tela de fim ficou sem foco depois da espera", focado())
	await clique(Vector2(5, 5)) # o fundo da tela
	confere(focado() == "De novo", "o Godot passou a tirar o foco no clique do fundo: confira o texto", focado())
	await toque(JOY_BUTTON_A)
	await clique(onde)
	confere(recomecou[0] == 2, "depois da espera, a tela de fim não aceita botão", str(recomecou[0]))
	await limpar()

func testar_perguntar() -> void:
	var conta := {sim = 0, nao = 0}
	telas.abrir(menu(["Apagar save"]))
	var abrir := func(prazo := 0): telas.perguntar("Apagar o save 2? Não dá para desfazer.", "Apagar", func(): conta.sim += 1, func(): conta.nao += 1, prazo)
	abrir.call()
	await process_frame
	confere(focado() == "Cancelar", "a pergunta perigosa abriu com o foco no botão que destrói", focado())
	await toque(JOY_BUTTON_A)
	await process_frame
	confere(conta == {sim = 0, nao = 1} and focado() == "Apagar save", "apertar A duas vezes seguidas apagou o save", str(conta))
	abrir.call()
	await process_frame
	await toque(JOY_BUTTON_DPAD_DOWN)
	confere(focado() == "Apagar", "o verbo não está ao alcance do direcional", focado())
	await toque(JOY_BUTTON_A)
	confere(conta == {sim = 1, nao = 1} and telas._pilha.size() == 1, "confirmar não chamou só a ação", str(conta))
	Engine.time_scale = 10.0
	abrir.call(2)
	await create_timer(1.5).timeout
	confere(telas._pilha.size() == 2, "a pergunta com prazo fechou antes da hora", str(conta))
	await create_timer(3.0).timeout
	confere(conta == {sim = 1, nao = 2} and telas._pilha.size() == 1, "a pergunta com prazo não voltou atrás sozinha", str(conta))
	Engine.time_scale = 1.0
	abrir.call()
	telas.fechar_tudo()
	confere(conta == {sim = 1, nao = 3}, "fechar tudo com uma pergunta aberta deixou a resposta no ar", str(conta))
	await limpar()

func testar_foco() -> void:
	var loja := menu(["Espada", "Escudo", "Poção", "Mapa"])
	telas.abrir(loja)
	await process_frame
	await toque(JOY_BUTTON_DPAD_DOWN)
	await toque(JOY_BUTTON_DPAD_DOWN)
	loja.coluna.get_child(2).queue_free() # comprou a última poção: o botão com foco some
	await process_frame
	await process_frame
	confere(focado() == "nada", "o Godot passou a cuidar do foco perdido: simplifique o código", focado())
	await toque(JOY_BUTTON_DPAD_DOWN)
	confere(focado() in ["Escudo", "Mapa"], "com o botão apagado, o controle ficou sem saída", focado())
	var outro: Button = loja.coluna.get_child(2 if focado() == "Escudo" else 1)
	await rato(outro.get_global_rect().get_center(), Vector2(20, 0))
	await rato(outro.get_global_rect().get_center(), Vector2(1, 0))
	confere(root.gui_get_focus_owner() == outro and not outro.has_focus(true), "o mouse e o controle destacam botões diferentes", focado())
	await toque(JOY_BUTTON_DPAD_UP)
	confere(focado() != outro.text and root.gui_get_focus_owner().has_focus(true), "o anel de foco não voltou com o controle", focado())
	await limpar()

func testar_aparelho() -> void:
	var trocas := []
	telas.aparelho_mudou.connect(func(q): trocas.append(q))
	await toque(JOY_BUTTON_DPAD_UP)
	trocas.clear()
	for i in 5:
		await rato(Vector2(10, 10), Vector2(1, 0))
	await rato(Vector2(10, 10), Vector2(30, 0), InputEvent.DEVICE_ID_EMULATION)
	confere(trocas.is_empty(), "a mesa tremeu, ou o dedo tocou a tela, e o jogo mostrou ícones de mouse", str(trocas))
	for i in 4:
		await rato(Vector2(10, 10), Vector2(1, 0))
	var eixo := InputEventJoypadMotion.new()
	eixo.axis = JOY_AXIS_LEFT_X
	eixo.axis_value = 0.1 # analógico gasto, parado
	mandar(eixo)
	var dedo := InputEventScreenTouch.new()
	dedo.pressed = true
	mandar(dedo)
	confere(trocas == [&"mouse", &"toque"], "a troca de aparelho errou a ordem", str(trocas))
	var solto := InputEventScreenTouch.new()
	mandar(solto)
	await toque(JOY_BUTTON_DPAD_UP)

func testar_repetir() -> void:
	var textos := []
	for i in 30:
		textos.append("Item %d" % i)
	telas.abrir(menu(textos))
	await process_frame
	botao(JOY_BUTTON_DPAD_DOWN, true)
	var sozinho := focado()
	for i in 60:
		await process_frame
	confere(sozinho == "Item 1" and focado() == "Item 1", "o Godot passou a repetir o direcional: tire _repetir()", focado())
	for i in 65: # pouco mais de 1 s a 60 quadros por segundo, com o botão apertado
		telas._process(1.0 / 60.0)
	confere(focado() == "Item 8", "segurar o direcional por 1 s não andou 7 itens a mais", focado())
	botao(JOY_BUTTON_DPAD_DOWN, false)
	for i in 60:
		telas._process(1.0 / 60.0)
	confere(focado() == "Item 8", "soltou o direcional e o foco continuou andando", focado())
	await limpar()
	var som := Tela.new()
	var volume: HSlider = som.barra("Volume", [0, 100, 5], 50.0, func(_v): pass)
	telas.abrir(som)
	await process_frame
	botao(JOY_BUTTON_DPAD_RIGHT, true)
	for i in 65:
		telas._process(1.0 / 60.0)
	confere(volume.value == 55.0 and volume.size.y >= 48.0, "a pilha repetiu por cima da barra, que já repete sozinha, e o volume anda rápido demais", str(volume.value))
	botao(JOY_BUTTON_DPAD_RIGHT, false)
	await limpar()

# Cinco telas: 16:9, ultrawide, celular em pé e deitado (3 pixels por ponto) e portátil. O texto cresce 40%.
func testar_tamanhos() -> void:
	for caso: Array in [[Vector2i(1280, 720), 1.0], [Vector2i(3440, 1440), 1.0], [Vector2i(1170, 2532), 3.0], [Vector2i(2532, 1170), 3.0], [Vector2i(1280, 800), 1.0]]:
		for opcao: float in [1.0, 1.5]:
			root.size = caso[0]
			root.content_scale_factor = Escala.unidade(Vector2(caso[0]), caso[1], opcao)
			var u: float = root.content_scale_factor
			var t := menu(["Continuar partida", "Configurações de acessibilidade", "Voltar ao menu principal e perder o que não foi salvo desde o último ponto", "Controles", "Créditos", "Idioma", "Sair"])
			telas.abrir(t)
			await process_frame
			await process_frame
			var onde := "%s, x%.1f, unidade %.2f" % [caso[0], opcao, u]
			var tela := root.get_visible_rect()
			for i in 7:
				var b: Button = root.gui_get_focus_owner()
				var px := Rect2(b.get_global_rect().position * u, b.get_global_rect().size * u)
				confere(Rect2(Vector2.ZERO, caso[0]).grow(0.5).encloses(px), "o botão com foco está fora da imagem", "%s: %s em %s" % [onde, b.text.left(12), px])
				confere(px.size.y / caso[1] >= 47.5, "botão pequeno demais para o dedo", "%s: %.0f pontos" % [onde, px.size.y / caso[1]])
				confere(b.size.y + 0.5 >= b.get_minimum_size().y and b.size.x <= Tela.LARGURA + 0.5, "texto cortado ou coluna esticada", "%s: %s" % [onde, b.size])
				confere(absf(b.get_global_rect().get_center().x - tela.get_center().x) < 12.0, "a coluna saiu do centro", "%s: %s" % [onde, b.get_global_rect()])
				await toque(JOY_BUTTON_DPAD_DOWN)
				await process_frame
			await limpar()
	# O ajuste mais comum, canvas_items com expand e base de 1280x720, no celular em pé.
	root.size = Vector2i(1170, 2532)
	root.content_scale_factor = 1.0
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	root.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	root.content_scale_size = Vector2i(1280, 720)
	await process_frame
	var miuda := 22 * root.get_screen_transform().get_scale().x / 3.0
	print("letra de 22 em celular de 1170x2532: %.1f pontos com base fixa, %.1f com Escala" % [miuda, 22 * Escala.unidade(Vector2(1170, 2532), 3.0) / 3.0])
	confere(absf(miuda - 6.7) < 0.1, "a letra com base fixa mudou de tamanho: atualize o texto", str(miuda))
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	root.content_scale_size = Vector2i.ZERO
	root.size = Vector2i(1280, 720)

func testar_lista() -> void:
	var nomes := []
	for i in 1000:
		nomes.append("Item %d" % i)
	var caixa := Control.new()
	caixa.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var lista := Lista.new()
	lista.size = Vector2(400, 420)
	caixa.add_child(lista)
	telas.abrir(caixa)
	var antes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	var marcada := {}
	lista.montar(1000, func(): return Label.new(), func(linha: Label, i: int, sim: bool):
		linha.text = nomes[i]
		if sim: marcada.linha = linha)
	lista.marcar(900) # o item em que a pessoa estava, na mesma linha em que a tela abre
	await process_frame
	await process_frame
	confere(lista.scroll_vertical >= 901 * lista.altura - lista.size.y, "a lista abriu no topo, e não no item marcado", str(lista.scroll_vertical))
	var nos := Performance.get_monitor(Performance.OBJECT_NODE_COUNT) - antes
	print("mil itens: %d nós" % nos)
	confere(nos <= 20, "a lista criou nó demais", "%d nós para 1000 itens" % nos)
	lista.marcar(0)
	lista._miolo.grab_focus()
	var escolhas := []
	lista.escolhido.connect(func(i): escolhas.append(i))
	for i in 600:
		botao(JOY_BUTTON_DPAD_DOWN, true)
		botao(JOY_BUTTON_DPAD_DOWN, false)
	await toque(JOY_BUTTON_A)
	confere(escolhas == [600] and marcada.linha.text == "Item 600", "a linha marcada mostra um item e entrega outro", "%s, %s" % [escolhas, marcada.linha.text])
	await empurrao(JOY_AXIS_LEFT_Y)
	confere(lista.indice == 601, "um empurrão do analógico andou mais de um item", str(lista.indice))
	await toque(JOY_BUTTON_RIGHT_SHOULDER)
	await toque(JOY_BUTTON_RIGHT_SHOULDER)
	await toque(JOY_BUTTON_LEFT_SHOULDER)
	confere(lista.indice == 607, "R1 e L1 não andam por página", str(lista.indice))
	lista.marcar(600)
	await process_frame
	escolhas.clear()
	await clique(lista.global_position + Vector2(100, 602 * lista.altura - lista.scroll_vertical + 20))
	confere(escolhas == [602] and lista.indice == 602, "o clique não escolheu o item que está embaixo do mouse", "%s, marcado %d" % [escolhas, lista.indice])
	lista.marcar(600)
	confere(lista.get_global_rect().grow(0.5).encloses(marcada.linha.get_global_rect()), "o item marcado está fora da janela da lista", str(marcada.linha.get_global_rect()))
	lista.scroll_vertical = 0
	await process_frame
	confere(lista.indice == 600, "rolar com o mouse trocou o item marcado", str(lista.indice))
	lista._miolo.release_focus()
	lista.scroll_vertical = 5000
	await rato(Vector2(200, 200), Vector2(20, 0))
	confere(root.gui_get_focus_owner() == lista._miolo and lista.scroll_vertical == 5000, "o mouse voltou à lista e ela pulou de lugar", str(lista.scroll_vertical))
	await toque(JOY_BUTTON_DPAD_DOWN)
	confere(lista.indice == 601 and lista.get_global_rect().grow(0.5).encloses(marcada.linha.get_global_rect()), "o direcional não voltou ao item marcado depois da rolagem", str(lista.indice))
	var a_vista := lista._linhas.filter(func(l): return l.visible and lista.get_global_rect().intersects(l.get_global_rect()))
	confere(a_vista.size() >= 7, "sobrou buraco na lista", "%d linhas à vista" % a_vista.size())
	lista.size.y = 700.0 # a janela do jogo cresceu
	await process_frame
	a_vista = lista._linhas.filter(func(l): return l.visible and lista.get_global_rect().intersects(l.get_global_rect()))
	confere(a_vista.size() >= 12, "a janela cresceu e a lista ficou com um buraco embaixo", "%d linhas à vista" % a_vista.size())
	lista.montar(3, Callable(), lista._preencher)
	confere(lista.indice == 2, "a lista encolheu e o item marcado não existe mais", str(lista.indice))
	lista.montar(0, Callable(), lista._preencher) # vendeu tudo
	var sair := Button.new()
	sair.text = "Sair da loja"
	sair.position.y = 710.0
	caixa.add_child(sair)
	lista._miolo.grab_focus()
	escolhas.clear()
	await toque(JOY_BUTTON_A)
	await toque(JOY_BUTTON_DPAD_DOWN)
	confere(escolhas.is_empty() and focado() == "Sair da loja", "a lista vazia escolheu um item que não existe, ou prendeu o foco", "%s, %s" % [escolhas, focado()])
	await limpar()

# A loja inteira, com a lista dentro da tela de menu, e a mochila em grade: 23 itens em 5 colunas.
func testar_grade() -> void:
	root.size = Vector2i(844, 390) # celular deitado
	var loja := Tela.new()
	var grade := Lista.new()
	grade.colunas = 5
	loja.encher(grade)
	loja.botao("Voltar", telas.voltar)
	telas.abrir(loja)
	grade.montar(23, func(): return Label.new(), func(l: Label, i: int, _sim: bool): l.text = str(i))
	await process_frame
	await process_frame
	var voltar: Button = loja.coluna.get_child(1)
	confere(grade.size.y >= 230.0 and root.get_visible_rect().encloses(voltar.get_global_rect()), "a lista na tela de menu ficou sem altura, ou empurrou o botão para fora", "%s, %s" % [grade.size, voltar.get_global_rect()])
	confere(root.gui_get_focus_owner() == grade._miolo, "a loja não abriu com o foco na lista", focado())
	confere(absf(grade._linhas[4].get_global_rect().end.x - grade._miolo.get_global_rect().end.x) < 1.0, "a lista abriu com as casas amontoadas, porque a largura chega depois", str(grade._linhas[4].get_global_rect()))
	var caminho := []
	for b in [JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_DPAD_RIGHT, JOY_BUTTON_DPAD_DOWN, JOY_BUTTON_DPAD_LEFT, JOY_BUTTON_DPAD_UP]:
		await toque(b)
		caminho.append(grade.indice)
	confere(caminho == [1, 2, 7, 6, 1], "a grade não anda para os quatro lados", str(caminho))
	var cel: Control = grade._linhas[7]
	var pegou := []
	grade.escolhido.connect(func(i): pegou.append(i))
	await clique(cel.get_global_rect().get_center())
	confere(pegou == [7] and absf(cel.size.x * 5 - grade._miolo.size.x) < 1.0, "o clique na grade pegou outra casa", "%s, %s" % [pegou, cel.size])
	grade.marcar(4)
	await toque(JOY_BUTTON_DPAD_RIGHT)
	confere(grade.indice == 4, "o direcional pulou da ponta de uma fileira para a outra", str(grade.indice))
	grade.marcar(19)
	await toque(JOY_BUTTON_DPAD_DOWN) # embaixo não há nada: a última fileira só tem 3
	var ultimo := grade.indice
	grade.marcar(20)
	await toque(JOY_BUTTON_DPAD_DOWN)
	confere(ultimo == 22 and focado() == "Voltar", "a última fileira, que é curta, prendeu o foco", "%d, %s" % [ultimo, focado()])
	grade._miolo.grab_focus()
	grade.marcar(1)
	loja.layout_direction = Control.LAYOUT_DIRECTION_RTL # em árabe, a primeira casa é a da direita
	await process_frame
	await process_frame
	pegou.clear()
	await toque(JOY_BUTTON_DPAD_LEFT)
	await clique(grade._linhas[3].get_global_rect().get_center())
	confere(grade._linhas[1].global_position.x > grade._linhas[2].global_position.x and pegou == [3], "em árabe, o clique na grade pegou a casa espelhada", str(pegou))
	grade.marcar(2)
	await toque(JOY_BUTTON_DPAD_LEFT)
	confere(grade.indice == 3, "em árabe, o direcional anda ao contrário na grade", str(grade.indice))
	root.size = Vector2i(1280, 720)
	await limpar()

# No celular: arrastar rola sem apertar nada, e tocar aperta mesmo com o dedo tremendo.
func testar_dedo() -> void:
	root.size = Vector2i(390, 844)
	var apertou := []
	var t := Tela.new()
	for i in 25:
		t.botao("Botão %d" % i, func(): apertou.append(i))
	telas.abrir(t)
	await process_frame
	await process_frame
	var onde: Vector2 = t.coluna.get_child(8).get_global_rect().get_center()
	await dedo(onde, 20, Vector2(0, -15))
	confere(t._rolagem.scroll_vertical > 200 and apertou.is_empty(), "o dedo em cima de um botão não rolou a tela, ou apertou o botão", "rolou %d, apertou %s" % [t._rolagem.scroll_vertical, apertou])
	t._rolagem.scroll_vertical = 0
	for i in 60: # a rolagem para sozinha
		await process_frame
	t._rolagem.scroll_vertical = 0
	await process_frame
	await dedo(onde, 3, Vector2(1, 2))
	confere(apertou == [8], "o dedo tremeu 6 pixels e o botão não apertou", str(apertou))
	await limpar()
	var som := Tela.new()
	for i in 12:
		som.barra("Barra %d" % i, [0, 100, 5], 50.0, func(_v): pass)
	telas.abrir(som)
	await process_frame
	await process_frame
	await dedo(som.coluna.get_child(9).get_global_rect().get_center(), 20, Vector2(0, -15))
	confere(som._rolagem.scroll_vertical > 200, "o dedo em cima de uma barra não rolou a tela", str(som._rolagem.scroll_vertical))
	await limpar()
	var loja := Tela.new()
	var lista := Lista.new()
	loja.encher(lista)
	loja.botao("Voltar", telas.voltar)
	telas.abrir(loja)
	lista.montar(800, func(): return Label.new(), func(l: Label, i: int, _sim: bool): l.text = str(i))
	var escolhas := []
	lista.escolhido.connect(func(i): escolhas.append(i))
	await process_frame
	await process_frame
	await dedo(lista.get_global_rect().get_center(), 20, Vector2(0, -15))
	confere(lista.scroll_vertical > 200 and escolhas.is_empty() and lista.indice == 0, "encostar o dedo para rolar a lista já escolheu um item, ou ela não rolou", "rolou %d, escolheu %s" % [lista.scroll_vertical, escolhas])
	for i in 60:
		await process_frame
	lista.scroll_vertical = 0
	await process_frame
	await dedo(lista.global_position + Vector2(100, 2 * lista.altura + 20), 3, Vector2(1, 2))
	confere(escolhas == [2], "o toque não escolheu o item que está embaixo do dedo", str(escolhas))
	root.size = Vector2i(1280, 720)
	await limpar()

func testar_leque() -> void:
	for tela: Vector2 in [Vector2(844, 390), Vector2(390, 844), Vector2(1280, 720)]:
		for quantas in range(1, 11):
			var l := Mao.leque(quantas, tela.x - 48.0, tela.y)
			var fim: float = l.de + l.passo * (quantas - 1) + Mao.CARTA.x * l.k
			confere(Mao.CARTA.y * l.k <= tela.y * 0.4 + 0.01 and l.de >= -0.01 and fim <= tela.x - 47.9, "a mão saiu da tela, ou tomou mais de 40% da altura", "%d cartas em %s: %s" % [quantas, tela, l])
	confere(Mao.leque(5, 1232.0, 720.0).k == 1.0, "no monitor, a carta encolheu sem precisar")
	confere(is_equal_approx(Mao.leque(5, 1232.0, 720.0).passo, 156 * 1.05) and is_equal_approx(Mao.leque(7, 342.0, 844.0).passo, 31.0), "as cartas que cabem deveriam ficar lado a lado, e as que não cabem, usar a largura toda")

# Uma mesa de cartas em um celular deitado: dedo, mouse e controle.
func testar_mao() -> void:
	root.size = Vector2i(844, 390)
	var mesa := Control.new()
	mesa.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var passar := Button.new()
	passar.text = "Passar a vez"
	passar.position = Vector2(640, 20)
	var lobo := Button.new()
	lobo.text = "Lobo"
	lobo.position = Vector2(380, 20)
	var mao := Mao.new()
	mao.vazia = passar
	mao.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	mao.offset_left = 24.0
	mao.offset_right = -24.0
	mao.grow_vertical = Control.GROW_DIRECTION_BEGIN
	for no: Control in [mao, passar, lobo]:
		mesa.add_child(no)
	telas.abrir(mesa, Pilha.FIXA | Pilha.SEM_PAUSA)
	var usadas := []
	var vistas := []
	var recusa := [""]
	var saltos := []
	mao.mostrou.connect(func(f: Label): vistas.append(f.text))
	mao.usou.connect(func(f: Label, onde: Vector2):
		if f.text != recusa[0]:
			usadas.append(f.text + ("" if onde == Vector2.INF else ">lobo" if lobo.get_global_rect().has_point(onde) else ">chao"))
			var estava := f.global_position
			mao.tirar(f)
			if f.get_parent() != mesa or f.global_position.distance_to(estava) > 1.0:
				saltos.append(f.text)
			f.queue_free())
	for i in 9:
		var folha := Label.new()
		folha.text = str(i)
		mao.por(folha)
	var casa := func(i: int) -> Control: return mao.get_children().filter(func(c): return c.get_child(0).text == str(i))[0]
	var meio := func(i: int) -> Vector2: return casa.call(i).get_global_rect().get_center()
	var marcada := func() -> String:
		var no := root.gui_get_focus_owner()
		return no.text if no is Button else no.get_child(0).text if no != null and no.get_child_count() > 0 else "nada"
	await process_frame
	await process_frame
	confere(mao.size.y <= 157.0 and root.get_visible_rect().grow(0.5).encloses(mao.get_global_rect()), "a mão saiu da tela, ou tomou mais de 40% da altura", str(mao.get_global_rect()))
	telas.aparelho = &"toque"
	casa.call(0).grab_focus(true)
	await dedo(meio.call(0), 0, Vector2.ZERO)
	confere(usadas.is_empty() and marcada.call() == "0", "a carta que já nasceu com foco foi usada no primeiro toque", str(usadas))
	await dedo(meio.call(1), 0, Vector2.ZERO)
	confere(usadas.is_empty() and vistas[-1] == "1", "o primeiro toque deveria só mostrar a carta", "%s %s" % [usadas, vistas])
	await dedo(meio.call(1), 1, Vector2(2, -6)) # o segundo, com o dedo tremendo
	confere(usadas == ["1"], "o segundo toque não usou a carta", str(usadas))
	confere(marcada.call() == "2", "a carta usada levou o foco com ela: ele deveria passar para a vizinha", marcada.call())
	confere(not root.gui_get_focus_owner().has_focus(true), "a carta saiu com o dedo, e o anel do controle apareceu na vizinha")
	await dedo(meio.call(2), 0, Vector2.ZERO)
	confere(usadas == ["1"], "a vizinha recebeu o foco sozinha, e um toque só já a usou", str(usadas))
	await dedo(lobo.get_global_rect().get_center(), 0, Vector2.ZERO)
	await dedo(meio.call(2), 0, Vector2.ZERO)
	confere(usadas == ["1"], "tocar em outra coisa e voltar à carta deveria mostrar de novo", str(usadas))
	var ate: Vector2 = (lobo.get_global_rect().get_center() - meio.call(2)) / 10.0
	await dedo(meio.call(2), 10, ate)
	confere(usadas == ["1", "2>lobo"] and marcada.call() == "3", "arrastar até o alvo não usou a carta nele, ou o foco ficou para trás", "%s, %s" % [usadas, marcada.call()])
	var folha3: Control = casa.call(3).get_child(0)
	var pe: float = casa.call(3).get_global_rect().end.y
	for de_novo in 2: # sobe 60 e desce 40: soltar em cima da mão é desistir
		await dedo(meio.call(3), 6, Vector2(0, -10) if de_novo else Vector2(0, -8))
	confere(usadas.size() == 2, "soltar em cima da mão deveria desistir", str(usadas))
	recusa[0] = "3"
	await dedo(meio.call(3), 6, Vector2(0, -30))
	for i in 90:
		await process_frame
	confere(usadas.size() == 2 and absf(folha3.get_global_rect().end.y - pe) < 1.0, "a carta recusada pelo jogo não voltou para a mão", "%s, %.0f" % [usadas, folha3.get_global_rect().end.y - pe])
	recusa[0] = ""
	await dedo(meio.call(4), 10, (meio.call(6) - meio.call(4)) / 10.0)
	confere(usadas.size() == 2 and marcada.call() == "6", "escorregar de lado deveria passar de carta em carta, sem usar nenhuma", "%s, %s" % [usadas, marcada.call()])
	var encosta := InputEventScreenTouch.new()
	encosta.pressed = true
	encosta.position = meio.call(6)
	mandar(encosta)
	var sobe := InputEventScreenDrag.new()
	sobe.position = encosta.position - Vector2(0, 200)
	sobe.relative = Vector2(0, -200)
	mandar(sobe)
	await process_frame
	await process_frame
	confere(absf(casa.call(6).get_child(0).get_global_rect().end.y - (pe - 200.0)) < 3.0, "a carta não seguiu o dedo", str(casa.call(6).get_child(0).get_global_rect().end.y - pe))
	var tomou := InputEventScreenTouch.new()
	tomou.position = sobe.position
	tomou.canceled = true
	mandar(tomou)
	await process_frame
	confere(usadas.size() == 2, "o sistema tomou o toque, e a carta foi usada", str(usadas))
	root.size = Vector2i(844, 300) # a barra do navegador do celular: só a altura mudou
	await process_frame
	await process_frame
	confere(absf(mao.size.y - 120.0) < 1.0, "só a altura da tela mudou, e a mão não se arrumou de novo", str(mao.size.y))
	# Mouse: passar por cima mostra, um clique usa. Em faixas finas, nenhuma carta pula nem pisca.
	root.size = Vector2i(390, 844)
	await process_frame
	await process_frame
	vistas.clear()
	await rato(Vector2(195, 300), Vector2(20, 0))
	for x in range(26, 366, 4):
		await rato(Vector2(x, meio.call(0).y), Vector2(4, 0))
	confere("".join(vistas) == "0345678", "com o mouse, passar por cima pulou uma carta, ou a marcada piscou", str(vistas))
	await clique(Vector2(360, meio.call(8).y))
	confere(usadas.size() == 3 and usadas[-1] == "8" and marcada.call() == "7", "com o mouse, um clique deveria usar a carta marcada", "%s, %s" % [usadas, marcada.call()])
	# Controle.
	root.size = Vector2i(844, 390)
	await process_frame
	await toque(JOY_BUTTON_DPAD_LEFT)
	await toque(JOY_BUTTON_DPAD_LEFT)
	confere(marcada.call() == "5" and mao._anel.visible, "o direcional não anda de carta em carta, ou o anel sumiu", marcada.call())
	await toque(JOY_BUTTON_A)
	confere(usadas[-1] == "5" and marcada.call() == "6" and root.gui_get_focus_owner().has_focus(true), "o botão A não usou a carta, ou o foco e o anel não passaram para a vizinha", "%s, %s" % [usadas, marcada.call()])
	var casas := []
	Mao.em_dois(lobo, func(): casas.append("mostra"), func(): casas.append("usa"))
	for i in 2:
		await dedo(lobo.get_global_rect().get_center(), 0, Vector2.ZERO)
	await clique(lobo.get_global_rect().get_center())
	await toque(JOY_BUTTON_A)
	confere(casas == ["mostra", "usa", "usa", "usa"], "na casa do tabuleiro, o primeiro toque deveria mostrar; o segundo, o clique e o A, usar", str(casas))
	casas.clear()
	for onde: Control in [mao.get_child(0), lobo, mao.get_child(0), lobo]:
		await dedo(onde.get_global_rect().get_center(), 0, Vector2.ZERO)
	confere(casas == ["mostra", "mostra"], "tocar em outra coisa e voltar à casa deveria mostrar de novo", str(casas))
	mao.get_child(0).grab_focus()
	var pediu := [null]
	telas.pediu_pausa.connect(func(qual): pediu[0] = qual)
	await toque(JOY_BUTTON_B)
	confere(pediu[0] == mesa and mesa.visible, "na mesa, que é FIXA, o B deveria pedir a pausa sem fechar nada")
	while mao.get_child_count() > 0:
		await toque(JOY_BUTTON_A)
	confere(marcada.call() == "Passar a vez", "a mão acabou, e o controle ficou sem foco", marcada.call())
	confere(saltos.is_empty(), "a folha da carta usada deveria ficar na mesa, no mesmo lugar", str(saltos))
	for nome in ["nova", "outra"]:
		var folha := Label.new()
		folha.text = nome
		mao.por(folha)
	confere(marcada.call() == "nova" and root.gui_get_focus_owner().has_focus(true), "veio a mão nova, e o foco ficou em Passar a vez: o segundo A passaria de novo", marcada.call())
	root.size = Vector2i(1280, 720)
	telas.fechar_tudo()
	telas._process(0.0)

func testar_opcoes() -> void:
	var ouvido := []
	Opcoes.aplicar[&"volume"] = func(v): ouvido.append(v)
	Opcoes.carregar()
	confere(ouvido == [80], "a primeira abertura não usou o padrão", str(ouvido))
	Opcoes.mudar(&"volume", 35.0) # HSlider entrega float
	confere(ouvido[-1] == 35 and not FileAccess.file_exists(Opcoes.arquivo), "mudar não valeu na hora, ou já gravou no disco", str(ouvido))
	Opcoes.mudar(&"tela_cheia", false)
	Opcoes.mudar(&"sensibilidade", 0.35)
	Opcoes.salvar()
	Opcoes.valores = {}
	Opcoes.carregar() # como quem fecha e abre
	confere(Opcoes.valores.volume == 35 and Opcoes.valores.tela_cheia == false, "a opção não sobreviveu ao fechar", str(Opcoes.valores))
	confere(is_equal_approx(Opcoes.valores.sensibilidade, 0.35), "a opção perdeu a casa decimal", str(Opcoes.valores.sensibilidade))
	var f := FileAccess.open(Opcoes.arquivo, FileAccess.WRITE)
	f.store_string("[opcoes]\nvolume=900\ntela_cheia=\"sim\"\ninterface=80\nsensibilidade=2\n")
	f.close()
	Opcoes.carregar()
	confere(Opcoes.valores.volume == 100 and Opcoes.valores.tela_cheia == true and Opcoes.valores.interface == 80 and Opcoes.valores.tremor == 100 and Opcoes.valores.sensibilidade == 2.0, "arquivo editado à mão ou de outra versão quebrou as opções", str(Opcoes.valores))
	DirAccess.remove_absolute(Opcoes.arquivo)
