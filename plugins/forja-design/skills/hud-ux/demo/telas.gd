# trecho: telas
extends CanvasLayer
# Pilha de telas: abrir foca o primeiro botão da tela, e voltar devolve o foco ao botão de onde a pessoa saiu.

var _pilha: Array[Control] = []
var _foco := {} # tela -> botão focado quando outra tela a cobriu

func _ready() -> void:
	# De fábrica, ui_accept e ui_cancel só têm teclado: o controle anda pelo menu, mas não confirma nem volta.
	for par in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B]]:
		var botao := InputEventJoypadButton.new()
		botao.button_index = par[1]
		botao.device = -1 # qualquer controle
		InputMap.action_add_event(par[0], botao)

func abrir(tela: Control) -> void:
	if not _pilha.is_empty():
		_foco[_pilha.back()] = get_viewport().gui_get_focus_owner()
		_pilha.back().hide()
	_pilha.append(tela)
	tela.show()
	_focar(tela)

func voltar() -> void:
	if _pilha.size() < 2: # a primeira tela não tem para onde voltar
		return
	_pilha.pop_back().hide()
	_pilha.back().show()
	_focar(_pilha.back(), _foco[_pilha.back()])

# Foca o botão de origem. Se ele sumiu, ou se a pessoa usava o mouse, foca o primeiro da tela. Tela só de texto fica sem foco.
func _focar(tela: Control, origem = null) -> void:
	for no in [origem, tela] + tela.find_children("*", "Control", true, false):
		if _vivo(no) and no.focus_mode == Control.FOCUS_ALL and no.is_visible_in_tree():
			no.grab_focus()
			return

# queue_free() só apaga no fim do quadro e só marca o nó que recebeu a chamada: o botão de uma linha apagada ainda parece vivo.
func _vivo(no) -> bool:
	if not is_instance_valid(no) or no.is_queued_for_deletion():
		return false
	return no.get_parent() == null or _vivo(no.get_parent())

func _unhandled_input(evento: InputEvent) -> void:
	if evento.is_action_pressed("ui_cancel"):
		voltar()
# fim: telas
