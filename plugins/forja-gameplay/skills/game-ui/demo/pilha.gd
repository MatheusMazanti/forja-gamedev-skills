# trecho: pilha
extends CanvasLayer
# Autoload "Telas". Só a tela de cima responde. Pausa, foco, cursor e trava do jogo saem da pilha, e não de cada tela.

signal mudou # abriu, fechou ou trocou a tela de cima
signal aparelho_mudou(qual: StringName) # troque os ícones de botão aqui
signal pediu_pausa(tela: Control) # B, Esc ou Start na tela FIXA. Na mesa de um jogo de cartas, abra a pausa aqui, se a tela for ela: a de fim também é FIXA

enum { SOBRE = 1, FIXA = 2, SEM_PAUSA = 4, SOZINHA = 8 } # janela por cima da outra; tela que não fecha com B; menu de jogo em rede; tela que abre sem a pessoa pedir, como a de fim
const DIRECOES: Array[StringName] = [&"ui_up", &"ui_down", &"ui_left", &"ui_right", &"ui_page_up", &"ui_page_down"]
const ATRASO := 0.4 # s segurando o direcional até começar a repetir
const CADA := 0.1 # s entre repetições
const ESPERA := 700 # ms em que a tela SOZINHA ignora botão, toque e clique: senão o último pulo aperta "De novo"

var aparelho := &"teclado" # "teclado", "controle", "mouse" ou "toque"
var livre := true # o jogo só lê a entrada quando for true. Com SEM_PAUSA, é a única trava
var fecham: Array[StringName] = [&"ui_cancel"] # acrescente a ação de pausa do seu jogo: Start abre e Start fecha
var cancelar := "Cancelar" # o botão seguro das perguntas. Com traduções, a chave do arquivo de textos
var prende_mouse := false # true em jogo de tiro: o cursor volta a ficar preso quando os menus fecham
var _pilha: Array[Dictionary] = []
var _segurando := &""
var _espera := 0.0
var _andou := 0.0
var _abriu_em := -1

func _ready() -> void:
	process_mode = PROCESS_MODE_ALWAYS # os menus funcionam com o jogo pausado
	layer = 50
	for par in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B], ["ui_page_up", JOY_BUTTON_LEFT_SHOULDER], ["ui_page_down", JOY_BUTTON_RIGHT_SHOULDER]]: # de fábrica, só teclado
		var botao := InputEventJoypadButton.new()
		botao.button_index = par[1]
		botao.device = -1
		InputMap.action_add_event(par[0], botao)

# Tela que já está na cena é só escondida ao fechar. Tela criada na hora, ainda sem pai, entra aqui e é apagada ao fechar.
func abrir(tela: Control, modo := 0) -> void:
	_lembrar()
	if _pilha.is_empty():
		for a in fecham + [&"ui_accept"]:
			Input.action_release(a) # o Espaço do pulo, preso desde antes da pausa, é do jogo: sem isto, a volta espera a pessoa soltá-lo
	var criada := tela.get_parent() == null
	if criada:
		add_child(tela)
	tela.move_to_front()
	_abriu_em = Engine.get_process_frames()
	_pilha.append({tela = tela, modo = modo, criada = criada, desde = Time.get_ticks_msec(), onde = null, nao = Callable(), processo = tela.process_mode, z = tela.z_index})
	tela.z_index = 10 * (_pilha.size() - 1) # senão o aviso e o número de dano com z_index, na tela de baixo, aparecem por cima desta
	tela.process_mode = PROCESS_MODE_ALWAYS # tela da cena para junto com o jogo: o foco andaria, e nenhum botão apertaria
	_atualizar()

func voltar() -> void:
	if _pilha.is_empty():
		return
	if _pilha.back().modo & FIXA:
		pediu_pausa.emit(_pilha.back().tela)
		return
	var c: Dictionary = _pilha.pop_back()
	_tirar(c)
	_atualizar()
	if c.nao.is_valid():
		c.nao.call()

func fechar_tudo() -> void: # "Continuar" na pausa, "Jogar" no título (fecha até a tela FIXA) e antes de trocar de cena
	var fechadas := _pilha.duplicate()
	_pilha.clear()
	fechadas.map(_tirar)
	_atualizar()
	for c in fechadas:
		if c.nao.is_valid():
			c.nao.call() # pergunta aberta conta como cancelada

func _tirar(c: Dictionary) -> void:
	c.tela.hide()
	c.tela.process_mode = c.processo
	c.tela.z_index = c.z
	if c.criada:
		c.tela.queue_free()

func _atualizar() -> void:
	var a_vista := true
	for i in range(_pilha.size() - 1, -1, -1): # de cima para baixo
		var c := _pilha[i]
		var topo := i == _pilha.size() - 1
		c.tela.visible = a_vista
		# A tela de baixo continua na imagem, mas nem o direcional nem o mouse chegam a ela.
		c.tela.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED if topo else Control.FOCUS_BEHAVIOR_DISABLED
		c.tela.mouse_behavior_recursive = Control.MOUSE_BEHAVIOR_INHERITED if topo else Control.MOUSE_BEHAVIOR_DISABLED
		a_vista = a_vista and bool(c.modo & SOBRE)
	if not _pilha.is_empty():
		livre = false
		get_tree().paused = _pilha.any(func(c): return not c.modo & SEM_PAUSA)
		_focar(_pilha.back())
	_cursor()
	mudou.emit()

func _process(dt: float) -> void:
	# O jogo só volta quando o botão que fechou o menu for solto. Senão, o mesmo aperto de B também faz o personagem rolar.
	if not livre and _pilha.is_empty() and not (fecham + [&"ui_accept"]).any(func(a): return Input.is_action_pressed(a)):
		livre = true
		get_tree().paused = false
	_repetir(dt)

func _input(evento: InputEvent) -> void:
	_notar_aparelho(evento)
	if _pilha.is_empty():
		return
	if _pilha.back().modo & SOZINHA and Time.get_ticks_msec() - _pilha.back().desde < ESPERA:
		get_viewport().set_input_as_handled()
		return
	var dono := _lembrar()
	if dono == null and (evento.is_action_pressed(&"ui_accept") or DIRECOES.any(func(a): return evento.is_action_pressed(a))):
		_focar(_pilha.back()) # o botão com foco sumiu, ou a pessoa clicou no vazio: sem isto o controle fica sem saída
		get_viewport().set_input_as_handled()
	if evento is InputEventMouseMotion and evento.button_mask == 0 and not (dono is LineEdit or dono is TextEdit): # um destaque só: o foco acompanha o mouse, menos no meio de um arrasto
		var embaixo := get_viewport().gui_get_hovered_control()
		if embaixo != dono and _serve(embaixo):
			embaixo.grab_focus(true)

func _unhandled_input(evento: InputEvent) -> void:
	# O mesmo Esc que abriu a pausa, no _unhandled_input do jogo, chega aqui em seguida: sem olhar o quadro, ele a fecha.
	if not _pilha.is_empty() and _abriu_em != Engine.get_process_frames() and fecham.any(func(a): return evento.is_action_pressed(a)):
		get_viewport().set_input_as_handled()
		voltar()

# Guarda o lugar do foco, e não o botão: se ele sumir, o mais perto assume.
func _lembrar() -> Control:
	var dono := get_viewport().gui_get_focus_owner()
	if dono and not _pilha.is_empty():
		_pilha.back().onde = dono.get_global_rect().get_center()
	return dono

# Volta ao botão que está onde o foco ficou. Tela nova começa no primeiro.
func _focar(c: Dictionary) -> void:
	var alvo: Control = null
	for no: Control in [c.tela] + c.tela.find_children("*", "Control", true, false):
		if _serve(no) and (alvo == null or (c.onde != null and _longe(no, c.onde) < _longe(alvo, c.onde))):
			alvo = no
	if alvo != null:
		alvo.grab_focus(aparelho == &"mouse" or aparelho == &"toque") # com mouse, o foco existe mas o anel não aparece

func _longe(no: Control, ponto: Vector2) -> float:
	return no.get_global_rect().get_center().distance_squared_to(ponto)

func _serve(no) -> bool:
	if not is_instance_valid(no) or not no.is_visible_in_tree() or no.get_focus_mode_with_override() != Control.FOCUS_ALL:
		return false
	while no != null and not no.is_queued_for_deletion(): # queue_free() em uma linha da loja só marca a linha, e não o botão dela
		no = no.get_parent()
	return no == null

# O teclado repete sozinho; o direcional do controle, não. Sem isto, andar 30 itens pede 30 toques.
func _repetir(dt: float) -> void:
	var direcao := &""
	if aparelho == &"controle" and not _pilha.is_empty():
		for d in DIRECOES:
			direcao = d if Input.is_action_pressed(d) else direcao
	var dono := get_viewport().gui_get_focus_owner()
	if (dono is HSlider or dono is TabBar) and direcao in [&"ui_left", &"ui_right"]:
		direcao = &"" # estes dois já repetem de lado por conta própria
	if direcao != _segurando:
		_segurando = direcao
		_espera = ATRASO
	elif direcao != &"":
		_espera -= dt
		if _espera <= 0.0:
			_espera += CADA
			var toque := InputEventAction.new()
			toque.action = direcao
			toque.pressed = true
			get_viewport().push_input(toque) # vai só para a interface, sem mexer no estado do Input

func _notar_aparelho(e: InputEvent) -> void:
	var qual := aparelho
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		qual = &"toque"
	elif e is InputEventMouse and e.device != InputEvent.DEVICE_ID_EMULATION: # o toque também chega disfarçado de mouse
		_andou += e.relative.length() if e is InputEventMouseMotion else 8.0
		qual = &"mouse" if _andou >= 8.0 else aparelho # a mesa treme e o mouse anda 1 pixel: não é troca de aparelho
	elif e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf(e.axis_value) > 0.5):
		qual = &"controle"
	elif e is InputEventKey:
		qual = &"teclado"
	if qual != &"mouse" and not e is InputEventMouse:
		_andou = 0.0
	if qual != aparelho:
		aparelho = qual
		_cursor()
		aparelho_mudou.emit(qual)

func _cursor() -> void:
	if _pilha.is_empty():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if prende_mouse else Input.MOUSE_MODE_VISIBLE
	else:
		Input.mouse_mode = Input.MOUSE_MODE_HIDDEN if aparelho == &"controle" else Input.MOUSE_MODE_VISIBLE
# fim: pilha

# trecho: perguntar
# Confirmação do que não tem volta. O foco nasce em "Cancelar", B cancela, e o outro botão diz o verbo ("Apagar"), nunca "Sim".
# Com prazo, cancela sozinha: serve para "Manter esta resolução?", que precisa voltar atrás se a tela ficou preta.
func perguntar(frase: String, verbo: String, sim: Callable, nao := Callable(), prazo := 0) -> void:
	var veu := ColorRect.new()
	veu.color = Color(0, 0, 0, 0.6)
	veu.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var meio := CenterContainer.new()
	meio.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var painel := PanelContainer.new()
	var coluna := VBoxContainer.new()
	var texto := Label.new()
	texto.text = frase
	texto.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	texto.custom_minimum_size.x = 320.0
	var seguro := Button.new()
	seguro.text = cancelar
	seguro.pressed.connect(voltar)
	var fazer := Button.new()
	fazer.text = verbo
	fazer.theme_type_variation = &"BotaoPerigo"
	veu.add_child(meio)
	meio.add_child(painel)
	painel.add_child(coluna)
	for no: Control in [texto, seguro, fazer]:
		coluna.add_child(no)
	abrir(veu, SOBRE)
	_pilha.back().nao = nao
	fazer.pressed.connect(func():
		_pilha.back().nao = Callable()
		voltar()
		sim.call())
	for resta in range(prazo, 0, -1):
		seguro.text = "%s (%d)" % [tr(cancelar), resta]
		await get_tree().create_timer(1.0).timeout
		if not is_instance_valid(veu) or not veu.visible:
			return
	if prazo > 0 and _pilha.back().tela == veu:
		voltar()
# fim: perguntar
