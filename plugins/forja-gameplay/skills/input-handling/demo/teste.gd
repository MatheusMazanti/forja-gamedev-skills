extends SceneTree
# mede: entrada, física, arquivo
# Manda eventos de teclado, controle e toque pela fila de entrada da engine e confere o que o jogo recebe.

const Controles := preload("res://demo/controles.gd")
const BotaoGuardado := preload("res://demo/botao_guardado.gd")
const Toque := preload("res://demo/toque.gd")
const TelaDeControles := preload("res://demo/tela_controles.gd")

## Conta os erros que a engine escreve no console.
class Erros extends Logger:
	var quantos := 0
	func _log_error(_funcao: String, _arquivo: String, _linha: int, _codigo: String, _motivo: String, _editor: bool, _tipo: int, _pilha: Array[ScriptBacktrace]) -> void:
		quantos += 1

var falhas: Array[String] = []
var tela := TelaDeControles.new()

# trecho: andar
var pulo := BotaoGuardado.new()

func mover() -> Vector2:
	return Input.get_vector("esquerda", "direita", "cima", "baixo", 0.2) # zona morta radial e reescala prontas

func pulou(no_chao: bool) -> bool: # chame uma vez por _physics_process, com is_on_floor()
	pulo.passo(Input.is_action_just_pressed("pular"))
	return no_chao and pulo.consumir()
# fim: andar

func _initialize() -> void:
	acoes_do_projeto()
	root.add_child(tela)
	var args := OS.get_cmdline_user_args()
	if args.has("--reaberto"): # segunda abertura do jogo, em outro processo
		Controles.arquivo = args[1]
		conferir(await aciona(tecla(KEY_SPACE), "pular") and not await aciona(tecla(KEY_J), "pular"), "antes de carregar(), deveriam valer as teclas do projeto")
		Controles.carregar()
		await conferir_remapeado("depois de fechar e abrir")
		Controles.remapear(&"cima", tecla(KEY_I))
		Controles.salvar() # a próxima abertura precisa lembrar desta troca e das anteriores
		return encerrar()
	Controles.arquivo = "user://controles_%d.cfg" % OS.get_process_id() # user:// é o mesmo para testes em paralelo
	await zona_morta()
	await memoria_do_botao()
	await toque_curto()
	await toque_na_tela()
	await remapear()
	encerrar()

func zona_morta() -> void:
	await mandar(eixo(JOY_AXIS_LEFT_X, 0.12))
	conferir(mover() == Vector2.ZERO, "a folga do analógico moveu o personagem: %s" % mover())
	await mandar(eixo(JOY_AXIS_LEFT_X, 0.6))
	conferir(absf(mover().x - 0.5) < 0.01, "0,6 deveria virar (0,6 - 0,2) / 0,8 = 0,5, e virou %s" % mover())
	# Radial: dois eixos em 0,16 somam 0,23, que passa do corte. Cortar eixo por eixo daria zero.
	await mandar(eixo(JOY_AXIS_LEFT_X, 0.16))
	await mandar(eixo(JOY_AXIS_LEFT_Y, 0.16))
	conferir(mover().length() > 0.02, "a zona morta cortou por eixo, e não pelo tamanho do vetor: %s" % mover())
	await mandar(eixo(JOY_AXIS_LEFT_X, 1.0))
	await mandar(eixo(JOY_AXIS_LEFT_Y, 1.0))
	conferir(mover().length() < 1.001, "a diagonal ficou mais rápida: %.2f" % mover().length())
	await mandar(eixo(JOY_AXIS_LEFT_X, 0.0))
	await mandar(eixo(JOY_AXIS_LEFT_Y, 0.0))

func memoria_do_botao() -> void:
	conferir(await contar_pulos(6, 12) == 1, "apertar 6 passos antes de pousar deveria dar um pulo só")
	conferir(await contar_pulos(0, 12) == 1, "um aperto no chão deveria dar um pulo só")
	conferir(await contar_pulos(7, 12) == 0, "o aperto de 7 passos antes não pode valer")

## Aperta pulo, fica passos_no_ar sem chão, pousa, e conta os pulos dos passos seguintes.
func contar_pulos(passos_no_ar: int, passos_no_chao: int) -> int:
	var n := 0
	Input.parse_input_event(tecla(KEY_SPACE))
	for i in passos_no_ar + passos_no_chao:
		await physics_frame
		n += int(pulou(i >= passos_no_ar))
	await mandar(tecla(KEY_SPACE, false))
	return n

## Aperta e solta em um quadro, com a tela oito vezes mais rápida que a física. Quantos toques cabem entre dois passos depende da máquina: é medida para o texto, e a prova é o toque do fim.
func toque_curto() -> void:
	Engine.physics_ticks_per_second = 30
	Engine.max_fps = 240
	var visto := [0, 0]
	var olhar := func() -> void:
		visto[0] += int(Input.is_action_just_pressed("pular"))
		visto[1] += int(Input.is_action_pressed("pular"))
	physics_frame.connect(olhar)
	for i in 20:
		await mandar(tecla(KEY_SPACE))
		await mandar(tecla(KEY_SPACE, false))
		for j in 12: await process_frame
	print("física 30, tela 240, 20 toques de um quadro: is_action_just_pressed viu %d, is_action_pressed viu %d" % visto)
	conferir(visto[0] == 20, "no passo fixo, is_action_just_pressed deveria ver os 20 toques curtos, e viu %d" % visto[0])
	visto.fill(0)
	for apertou: bool in [true, false]: # no mesmo quadro: nenhum passo cai no meio, nem em máquina lenta
		Input.parse_input_event(tecla(KEY_SPACE, apertou))
		Input.flush_buffered_events()
	await physics_frame
	await physics_frame
	physics_frame.disconnect(olhar)
	Engine.physics_ticks_per_second = 60
	Engine.max_fps = 0
	conferir(visto == [1, 0], "do toque que cabe entre dois passos, is_action_just_pressed deveria ver 1 e is_action_pressed, 0: viram %d e %d" % visto)

func toque_na_tela() -> void:
	root.size = Vector2i(1280, 720)
	var na_tela := Toque.new()
	root.add_child(na_tela)
	await process_frame
	await mandar(dedo(0, Vector2(300, 400)))
	conferir(mover() == Vector2.ZERO, "o analógico deveria nascer embaixo do dedo, parado: %s" % mover())
	conferir(not Input.is_action_pressed("atacar"), "encostar no analógico disparou o ataque do mouse")
	var arrasto := InputEventScreenDrag.new()
	for lado: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
		arrasto.position = Vector2(300, 400) + lado * 0.6 * 108 # 60% do raio
		await mandar(arrasto)
		conferir(mover().distance_to(lado * 0.5) < 0.01, "arrastar o dedo não moveu o personagem para o lado certo: dedo em %s, personagem em %s" % [lado, mover()])
	await mandar(dedo(1, Vector2(1280 - 144, 576)))
	conferir(Input.is_action_pressed("pular"), "o segundo dedo não acionou o pulo")
	await mandar(dedo(1, Vector2(1280 - 144, 576), false))
	conferir(not Input.is_action_pressed("pular") and mover().x > 0.4, "soltar o pulo soltou o analógico, ou o pulo ficou preso")
	await mandar(dedo(1, Vector2(1280 - 144 - 60, 576)))
	conferir(Input.is_action_pressed("pular"), "tocar a 60 px do centro do botão não acionou o pulo")
	await mandar(dedo(1, Vector2(1280 - 144 - 60, 576), false))
	await mandar(dedo(0, arrasto.position, false))
	conferir(mover() == Vector2.ZERO, "o personagem continuou andando sem dedo na tela")
	# O dedo encosta no vazio e escorrega até o botão, e depois para fora dele.
	await mandar(dedo(1, Vector2(900, 200)))
	var solto := Input.is_action_pressed("pular")
	await mandar(arrasta(1, Vector2(1280 - 144, 576)))
	conferir(not solto and Input.is_action_pressed("pular"), "o dedo que escorregou até o botão não pulou")
	await mandar(arrasta(1, Vector2(900, 200)))
	conferir(not Input.is_action_pressed("pular"), "o dedo que escorregou para fora do botão continuou pulando")
	await mandar(dedo(1, Vector2(900, 200), false))
	# A pausa, com o outro polegar no analógico: Button também ouve o segundo dedo, embora só o primeiro vire mouse. No navegador, o segundo não vira clique.
	var pausas := []
	var comum := Button.new()
	comum.position = Vector2(1000, 20)
	comum.size = Vector2(60, 60)
	comum.pressed.connect(func(): pausas.append("comum"))
	var de_toque := TouchScreenButton.new()
	de_toque.position = Vector2(1200, 50)
	de_toque.shape = RectangleShape2D.new()
	de_toque.shape.size = Vector2(60, 60)
	de_toque.texture_normal = PlaceholderTexture2D.new()
	de_toque.pressed.connect(func(): pausas.append("de toque"))
	root.add_child(comum)
	root.add_child(de_toque)
	await process_frame
	for no_analogico: bool in [false, true]:
		await mandar(dedo(0, Vector2(300, 400), no_analogico))
		for onde: Vector2 in [Vector2(1030, 50), Vector2(1200, 50)]:
			for encostou: bool in [true, false]:
				await mandar(dedo(1, onde, encostou))
	await mandar(dedo(0, Vector2(300, 400), false))
	conferir(pausas == ["comum", "de toque", "comum", "de toque"], "com um dedo no analógico, o botão de pausa não ouviu o segundo: corrija o texto (%s)" % [pausas])
	comum.free()
	de_toque.free()
	# O celular gira com o jogo aberto.
	root.size = Vector2i(720, 1280)
	await process_frame
	await process_frame
	await mandar(dedo(1, Vector2(720 - 144, 1280 - 144)))
	conferir(Input.is_action_pressed("pular"), "com a tela girada, o botão de pulo ficou no lugar antigo")
	await mandar(dedo(1, Vector2(720 - 144, 1280 - 144), false))
	await mandar(dedo(0, Vector2(200, 1100)))
	await mandar(arrasta(0, Vector2(200 + 0.6 * 108, 1100)))
	conferir(mover().distance_to(Vector2(0.5, 0)) < 0.01, "com a tela girada, o analógico não nasceu embaixo do dedo: %s" % mover())
	await mandar(dedo(0, Vector2(200, 1100), false))
	root.size = Vector2i(1280, 720)
	na_tela.free()

func remapear() -> void:
	tela.esperando = &"pular"
	await mandar(tecla(KEY_D))
	conferir(tela.aviso == "Já usado em: direita" and tela.esperando == &"pular", "aceitou uma tecla que já é de outra ação")
	await mandar(tecla(KEY_D, false))
	var j := tecla(KEY_J)
	j.keycode = KEY_K # outro teclado: a posição do J tem outra letra
	j.shift_pressed = true
	await mandar(j)
	conferir(tela.esperando == &"", "não aceitou uma tecla livre")
	conferir(tela.aviso == "", "o aviso de recusa continuou depois da tecla aceita")
	await mandar(tecla(KEY_J, false))
	for tecla_de_baixo: Key in [KEY_X, KEY_S]: # troca e volta atrás: salvar_rapido também usa o S, mas com Ctrl
		tela.esperando = &"baixo"
		await mandar(tecla(tecla_de_baixo))
		await mandar(tecla(tecla_de_baixo, false))
	conferir(tela.esperando == &"" and await aciona(tecla(KEY_S), "baixo"), "quem trocou a tecla de baixo não conseguiu voltar para S. Aviso: %s" % tela.aviso)
	tela.esperando = &"atacar"
	await mandar(botao(JOY_BUTTON_A))
	conferir(tela.aviso == "Já usado em: pular" and tela.esperando == &"atacar", "aceitou um botão do controle que já é de outra ação")
	await mandar(botao(JOY_BUTTON_A, false))
	await mandar(botao(JOY_BUTTON_X))
	await mandar(botao(JOY_BUTTON_X, false))
	for jogador in 2: # os dois escolhem o mesmo botão, cada um no seu controle
		tela.esperando = ["p1_item", "p2_item"][jogador]
		await mandar(botao(JOY_BUTTON_LEFT_SHOULDER, true, jogador))
		await mandar(botao(JOY_BUTTON_LEFT_SHOULDER, false, jogador))
		conferir(tela.esperando == &"", "o botão de um jogador impediu o outro de usar o mesmo")
	tela.esperando = &"mapa" # só tinha tecla: o botão novo não herda o controle de ninguém
	await mandar(botao(JOY_BUTTON_BACK, true, 1))
	await mandar(botao(JOY_BUTTON_BACK, false, 1))
	for jogador in 2:
		conferir(await aciona(botao(JOY_BUTTON_BACK, true, jogador), "mapa"), "a ação que não tinha botão só vale em um dos controles")
	tela.esperando = &"mapa" # o mouse conta como o mesmo aparelho do teclado: o M deixa de valer
	await mandar(clique(MOUSE_BUTTON_LEFT))
	conferir(tela.aviso == "Já usado em: atacar", "aceitou um botão do mouse que já é de outra ação")
	await mandar(clique(MOUSE_BUTTON_LEFT, false))
	await mandar(clique(MOUSE_BUTTON_RIGHT))
	await mandar(clique(MOUSE_BUTTON_RIGHT, false))
	tela.esperando = &"correr"
	await mandar(eixo(JOY_AXIS_TRIGGER_RIGHT, 1.0))
	await mandar(eixo(JOY_AXIS_TRIGGER_RIGHT, 0.0))
	await conferir_remapeado("logo depois de remapear")
	for vez in 2:
		var saida := []
		var codigo := OS.execute(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"), "--script", "res://demo/teste.gd", "--", "--reaberto", Controles.arquivo], saida, true)
		conferir(codigo == 0, "o remapeamento se perdeu ao reabrir o jogo (abertura %d): %s" % [vez + 2, saida[0].get_slice("FALHOU: ", 1).strip_edges()])
	Controles.restaurar()
	Controles.carregar()
	conferir(await aciona(tecla(KEY_SPACE), "pular") and not await aciona(tecla(KEY_J), "pular"), "restaurar não voltou às teclas do projeto")
	# Como em um arquivo de outra versão do jogo: ação que não existe mais e entrada em outro formato.
	Controles.trocas.set_value("teclado", "acao_que_saiu", "tecla:74")
	Controles.trocas.set_value("teclado", "pular", [tecla(KEY_J)])
	Controles.salvar()
	var erros := Erros.new()
	OS.add_logger(erros)
	Controles.carregar()
	OS.remove_logger(erros)
	conferir(erros.quantos == 0, "a ação que saiu do jogo encheu o console de erros")
	conferir(await aciona(tecla(KEY_SPACE), "pular"), "um arquivo de outra versão do jogo tirou o pulo do teclado")
	Controles.restaurar()
	await detalhes()
	DirAccess.remove_absolute(Controles.arquivo)

## O que o texto afirma sobre a engine e sobre a tela de controles.
func detalhes() -> void:
	var clicou := [0]
	var com_foco := Button.new()
	com_foco.pressed.connect(func() -> void: clicou[0] += 1)
	root.add_child(com_foco)
	com_foco.grab_focus()
	var espaco := tecla(KEY_SPACE)
	espaco.keycode = KEY_SPACE # os menus olham a letra, e não a posição
	var solto: InputEventKey = espaco.duplicate()
	solto.pressed = false
	tela.esperando = &"pular"
	await mandar(espaco)
	await mandar(solto)
	conferir(tela.esperando == &"" and clicou[0] == 0, "escolher Espaço também apertou o botão que estava com o foco")
	await mandar(espaco)
	await mandar(solto)
	conferir(clicou[0] == 1, "fora da troca, Espaço deveria apertar o botão com foco: %d" % clicou[0])
	com_foco.free()
	conferir(await aciona(tecla(KEY_S, true, true), "baixo"), "o Ctrl+S deveria acionar também a ação do S, como o texto diz")
	tela.esperando = &"atacar"
	await mandar(tecla(KEY_ESCAPE))
	conferir(tela.esperando == &"" and await aciona(tecla(KEY_F), "atacar"), "Esc não desistiu da troca")
	tela.esperando = &"atacar"
	await mandar(tecla(KEY_CTRL))
	conferir(tela.esperando == &"" and await aciona(tecla(KEY_CTRL), "atacar"), "quem tenta Ctrl+K deveria gravar o Ctrl, que chega primeiro")
	Controles.restaurar()
	for dispositivo in [0, -1]: # evento criado em código nasce no controle 0
		InputMap.add_action("so_teste")
		var evento := InputEventJoypadButton.new()
		evento.button_index = JOY_BUTTON_BACK
		if dispositivo == -1: evento.device = -1
		InputMap.action_add_event("so_teste", evento)
		conferir(await aciona(botao(JOY_BUTTON_BACK, true, 1), "so_teste") == (dispositivo == -1), "o segundo controle, com o evento no device %d, fez o contrário do que o texto diz" % dispositivo)
		InputMap.erase_action("so_teste")

func conferir_remapeado(quando: String) -> void:
	conferir(await aciona(tecla(KEY_J), "pular"), "a tecla nova não pula, %s" % quando)
	conferir(not await aciona(tecla(KEY_SPACE), "pular"), "a tecla antiga ainda pula, %s" % quando)
	conferir(await aciona(botao(JOY_BUTTON_A), "pular"), "remapear o teclado apagou o botão do controle, %s" % quando)
	conferir(await aciona(botao(JOY_BUTTON_A, true, 1), "pular"), "o segundo controle não pula, %s" % quando)
	conferir(await aciona(botao(JOY_BUTTON_X), "atacar") and not await aciona(botao(JOY_BUTTON_B), "atacar"), "o botão novo do ataque não vale, %s" % quando)
	conferir(await aciona(tecla(KEY_F), "atacar"), "remapear o controle mexeu no teclado, %s" % quando)
	conferir(await aciona(clique(MOUSE_BUTTON_RIGHT), "mapa") and not await aciona(tecla(KEY_M), "mapa"), "trocar a tecla por um botão do mouse não valeu, %s" % quando)
	conferir(await aciona(eixo(JOY_AXIS_TRIGGER_RIGHT, 1.0), "correr") and not await aciona(botao(JOY_BUTTON_LEFT_STICK), "correr"), "trocar o botão do controle por um gatilho não valeu, %s" % quando)
	for jogador in 2:
		var item := botao(JOY_BUTTON_LEFT_SHOULDER, true, jogador)
		conferir(await aciona(item, "p1_item") == (jogador == 0) and await aciona(item, "p2_item") == (jogador == 1), "o controle de um jogador agiu pelo outro, %s" % quando)
	conferir(await aciona(tecla(KEY_S, true, true), "salvar_rapido") and not await aciona(tecla(KEY_S), "salvar_rapido"), "uma ação que ninguém remapeou mudou, %s" % quando)

func aciona(evento: InputEvent, acao: StringName) -> bool:
	await mandar(evento)
	var sim := Input.is_action_pressed(acao)
	var solto := evento.duplicate()
	if solto is InputEventJoypadMotion: solto.axis_value = 0.0
	else: solto.pressed = false
	await mandar(solto)
	return sim

func mandar(evento: InputEvent) -> void:
	Input.parse_input_event(evento)
	await process_frame

func tecla(qual: Key, apertou := true, com_ctrl := false) -> InputEventKey:
	var e := InputEventKey.new()
	e.physical_keycode = qual
	e.ctrl_pressed = com_ctrl
	e.pressed = apertou
	return e

func botao(qual: JoyButton, apertou := true, controle := 0) -> InputEventJoypadButton:
	var e := InputEventJoypadButton.new()
	e.button_index = qual
	e.pressed = apertou
	e.device = controle
	return e

func clique(qual: MouseButton, apertou := true) -> InputEventMouseButton:
	var e := InputEventMouseButton.new()
	e.button_index = qual
	e.pressed = apertou
	return e

func eixo(qual: JoyAxis, valor: float, controle := 0) -> InputEventJoypadMotion:
	var e := InputEventJoypadMotion.new()
	e.axis = qual
	e.axis_value = valor
	e.device = controle
	return e

func dedo(qual: int, onde: Vector2, encostou := true) -> InputEventScreenTouch:
	var e := InputEventScreenTouch.new()
	e.index = qual
	e.position = onde
	e.pressed = encostou
	return e

func arrasta(qual: int, onde: Vector2) -> InputEventScreenDrag:
	var e := InputEventScreenDrag.new()
	e.index = qual
	e.position = onde
	return e

## O que em um jogo fica em Projeto > Mapa de Entrada.
func acoes_do_projeto() -> void:
	const TODOS := -1 # "Todos os dispositivos", como o editor grava
	var ataque := clique(MOUSE_BUTTON_LEFT)
	ataque.device = InputEvent.DEVICE_ID_MOUSE # "Todos os dispositivos" aceitaria também o clique que o Godot emula a partir do toque
	var padrao := {
		"esquerda": [tecla(KEY_A), eixo(JOY_AXIS_LEFT_X, -1, TODOS)], "direita": [tecla(KEY_D), eixo(JOY_AXIS_LEFT_X, 1, TODOS)],
		"cima": [tecla(KEY_W), eixo(JOY_AXIS_LEFT_Y, -1, TODOS)], "baixo": [tecla(KEY_S), eixo(JOY_AXIS_LEFT_Y, 1, TODOS)],
		"pular": [tecla(KEY_SPACE), botao(JOY_BUTTON_A, true, TODOS)], "atacar": [tecla(KEY_F), botao(JOY_BUTTON_B, true, TODOS), ataque],
		"mapa": [tecla(KEY_M)], "correr": [tecla(KEY_SHIFT), botao(JOY_BUTTON_LEFT_STICK, true, TODOS)], "salvar_rapido": [tecla(KEY_S, true, true)], "p1_item": [botao(JOY_BUTTON_Y, true, 0)], "p2_item": [botao(JOY_BUTTON_Y, true, 1)]}
	for acao in padrao:
		ProjectSettings.set_setting("input/" + acao, {"deadzone": 0.2, "events": padrao[acao]})
	InputMap.load_from_project_settings()

func conferir(ok: bool, falha: String) -> void:
	if not ok: falhas.append(falha)

func encerrar() -> void:
	print("OK" if falhas.is_empty() else "FALHOU: %s" % "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
