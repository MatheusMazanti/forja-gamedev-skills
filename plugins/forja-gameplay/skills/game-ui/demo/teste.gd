extends SceneTree
# mede: entrada, arquivo
# Percorre menus só com botões de controle, mede o que cabe em cinco telas, rola mil itens e fecha e abre as opções.

const Pilha := preload("res://demo/pilha.gd")
const Tela := preload("res://demo/tela.gd")
const Tema := preload("res://demo/tema.gd")
const Escala := preload("res://demo/escala.gd")
const Lista := preload("res://demo/lista.gd")
const Opcoes := preload("res://demo/opcoes.gd")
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
	await testar_vazamento()
	await testar_perguntar()
	await testar_foco()
	await testar_aparelho()
	await testar_repetir()
	await testar_tamanhos()
	await testar_lista()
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

func rato(onde: Vector2, quanto: Vector2, aparelho := InputEvent.DEVICE_ID_MOUSE) -> void:
	var e := InputEventMouseMotion.new()
	e.position = onde
	e.relative = quanto
	e.device = aparelho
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
	var fixa_na_cena := menu(["Loja"])
	fixa_na_cena.hide()
	root.add_child(fixa_na_cena)
	telas.abrir(fixa_na_cena)
	telas.voltar()
	await process_frame
	confere(is_instance_valid(fixa_na_cena) and not fixa_na_cena.visible, "a pilha apagou uma tela que é da cena")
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
	await physics_frame
	botao(JOY_BUTTON_B, true) # fecha o menu e continua apertado por alguns quadros, como um dedo de verdade
	for i in 6:
		await physics_frame
	confere(paused and not telas.livre, "o jogo voltou com o botão ainda apertado")
	botao(JOY_BUTTON_B, false)
	for i in 4:
		await physics_frame
	confere(not paused and telas.livre, "o jogo não voltou depois de soltar o botão")
	confere(jogador.rolou == 1, "o botão que fechou o menu também mexeu no jogo", "rolou %d vezes" % jogador.rolou)
	jogador.ao_pausar = func(): telas.abrir(menu(["Continuar"]))
	await toque(JOY_BUTTON_B)
	confere(telas._pilha.size() == 1, "o botão que abriu a pausa fechou a pausa no mesmo quadro")
	telas.set_process(false)
	jogador.free()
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
	confere(volume.value == 55.0, "a pilha repetiu por cima da barra, que já repete sozinha, e o volume anda rápido demais", str(volume.value))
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

func testar_opcoes() -> void:
	var ouvido := []
	Opcoes.aplicar[&"volume"] = func(v): ouvido.append(v)
	Opcoes.carregar()
	confere(ouvido == [80], "a primeira abertura não usou o padrão", str(ouvido))
	Opcoes.mudar(&"volume", 35.0) # HSlider entrega float
	confere(ouvido[-1] == 35 and not FileAccess.file_exists(Opcoes.arquivo), "mudar não valeu na hora, ou já gravou no disco", str(ouvido))
	Opcoes.mudar(&"tela_cheia", false)
	Opcoes.salvar()
	Opcoes.valores = {}
	Opcoes.carregar() # como quem fecha e abre
	confere(Opcoes.valores.volume == 35 and Opcoes.valores.tela_cheia == false, "a opção não sobreviveu ao fechar", str(Opcoes.valores))
	var f := FileAccess.open(Opcoes.arquivo, FileAccess.WRITE)
	f.store_string("[opcoes]\nvolume=900\ntela_cheia=\"sim\"\ninterface=80\n")
	f.close()
	Opcoes.carregar()
	confere(Opcoes.valores.volume == 100 and Opcoes.valores.tela_cheia == true and Opcoes.valores.interface == 80 and Opcoes.valores.tremor == 100, "arquivo editado à mão ou de outra versão quebrou as opções", str(Opcoes.valores))
	DirAccess.remove_absolute(Opcoes.arquivo)
