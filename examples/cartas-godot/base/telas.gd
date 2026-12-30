extends CanvasLayer
## Autoload "Telas": a pilha de telas da skill game-ui, só com o que este jogo usa.
## Só a tela de cima responde. Ela sempre abre com foco, e voltar devolve o foco ao lugar de onde a pessoa saiu.

enum { SOBRE = 1, FIXA = 2 } # janela que deixa ver a de baixo; tela que não fecha com B nem Esc
const DIRECOES: Array[StringName] = [&"ui_up", &"ui_down", &"ui_left", &"ui_right"]
const ATRASO := 0.4 # s segurando o direcional até começar a repetir
const CADA := 0.1 # s entre repetições

var aparelho := &"mouse" # "teclado", "controle", "mouse" ou "toque"
var _pilha: Array[Dictionary] = []
var _segurando := &""
var _espera := 0.0
var _andou := 0.0
var _abriu_em := -1

func _ready() -> void:
	layer = 5
	for par in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B]]: # de fábrica, só teclado
		var botao := InputEventJoypadButton.new()
		botao.button_index = par[1]
		botao.device = -1
		InputMap.action_add_event(par[0], botao)

func abrir(tela: Control, modo := 0) -> void:
	_lembrar()
	tela.z_index = 10 * _pilha.size() # senão o que tem z_index na tela de baixo, como um aviso, passa por cima da pausa
	add_child(tela)
	_abriu_em = Engine.get_process_frames()
	_pilha.append({"tela": tela, "modo": modo, "onde": null})
	_atualizar()

func voltar() -> void:
	if _pilha and not _pilha.back().modo & FIXA:
		_pilha.pop_back().tela.queue_free()
		_atualizar()

func limpar() -> void:
	for c in _pilha:
		c.tela.queue_free()
	_pilha.clear()

func topo() -> Control:
	return _pilha.back().tela if _pilha else null

## Depois de criar ou tirar botões da tela de cima.
func refocar() -> void:
	if _pilha:
		_focar(_pilha.back())

func _atualizar() -> void:
	var a_vista := true
	for i in range(_pilha.size() - 1, -1, -1):
		var c := _pilha[i]
		var de_cima := i == _pilha.size() - 1
		c.tela.visible = a_vista
		c.tela.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED if de_cima else Control.FOCUS_BEHAVIOR_DISABLED
		c.tela.mouse_behavior_recursive = Control.MOUSE_BEHAVIOR_INHERITED if de_cima else Control.MOUSE_BEHAVIOR_DISABLED
		a_vista = a_vista and bool(c.modo & SOBRE)
	refocar()

func _process(dt: float) -> void: # o teclado repete sozinho; o direcional do controle, não
	var direcao := &""
	if aparelho == &"controle":
		for d in DIRECOES:
			direcao = d if Input.is_action_pressed(d) else direcao
	if get_viewport().gui_get_focus_owner() is HSlider and direcao in [&"ui_left", &"ui_right"]:
		direcao = &"" # a barra já repete de lado por conta própria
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
			get_viewport().push_input(toque)

func _input(evento: InputEvent) -> void:
	_notar_aparelho(evento)
	var dono := _lembrar()
	if dono == null and (evento.is_action_pressed(&"ui_accept") or DIRECOES.any(func(a): return evento.is_action_pressed(a))):
		refocar() # clicaram no vazio: a primeira seta traz o foco de volta
		get_viewport().set_input_as_handled()
	if evento is InputEventMouseMotion and aparelho == &"mouse": # um destaque só: o foco acompanha o mouse
		var embaixo := get_viewport().gui_get_hovered_control()
		if embaixo != dono and _serve(embaixo):
			embaixo.grab_focus(true)

func _unhandled_input(evento: InputEvent) -> void:
	if _pilha and _abriu_em != Engine.get_process_frames() and (evento.is_action_pressed(&"ui_cancel") or evento.is_action_pressed(&"pausar")):
		if _pilha.back().modo & FIXA and _pilha.back().tela.has_method("pedir_pausa"):
			_pilha.back().tela.pedir_pausa()
		else:
			voltar()
		get_viewport().set_input_as_handled()

func _lembrar() -> Control: # guarda o lugar do foco, e não o botão: se ele sumir, o mais perto assume
	var dono := get_viewport().gui_get_focus_owner()
	if dono and _pilha:
		_pilha.back().onde = dono.get_global_rect().get_center()
	return dono

func _focar(c: Dictionary) -> void:
	var alvo: Control = null
	for no: Control in c.tela.find_children("*", "Control", true, false):
		if _serve(no) and (alvo == null or (c.onde != null and _longe(no, c.onde) < _longe(alvo, c.onde))):
			alvo = no
	if alvo:
		alvo.grab_focus(aparelho in [&"mouse", &"toque"]) # com mouse e dedo o foco existe, mas o anel não aparece

func _longe(no: Control, ponto: Vector2) -> float:
	return no.get_global_rect().get_center().distance_squared_to(ponto)

func _serve(no: Control) -> bool:
	return is_instance_valid(no) and not no.is_queued_for_deletion() and no.is_visible_in_tree() and no.get_focus_mode_with_override() == Control.FOCUS_ALL

func _notar_aparelho(e: InputEvent) -> void:
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		aparelho = &"toque"
	elif e is InputEventMouse and e.device != InputEvent.DEVICE_ID_EMULATION: # o toque também chega disfarçado de mouse
		_andou += e.relative.length() if e is InputEventMouseMotion else 8.0
		aparelho = &"mouse" if _andou >= 8.0 else aparelho # a mesa treme e o mouse anda 1 pixel: não é troca de aparelho
	elif e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf(e.axis_value) > 0.5):
		aparelho = &"controle"
	elif e is InputEventKey:
		aparelho = &"teclado"
	if aparelho != &"mouse" and not e is InputEventMouse:
		_andou = 0.0
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN if aparelho == &"controle" else Input.MOUSE_MODE_VISIBLE
