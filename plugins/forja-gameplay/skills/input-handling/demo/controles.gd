class_name Controles
extends RefCounted
## Remapeamento de botões: troca só o aparelho que o jogador mexeu, recusa conflito, grava e reaplica ao abrir o jogo.

static var arquivo := "user://controles.cfg"
## Só o que o jogador trocou, por aparelho e ação. Gravar o mapa inteiro estragaria o que ele não tocou: Ctrl+S voltaria como S.
static var trocas := ConfigFile.new()

## Devolve false quando a entrada não serve ou já é de outra ação.
static func remapear(acao: StringName, evento: InputEvent) -> bool:
	var novo := _evento(acao, _em_texto(evento))
	if novo == null or conflito(acao, evento) != &"":
		return false
	_trocar(acao, novo)
	trocas.set_value(_aparelho(novo), acao, _em_texto(novo))
	return true

## Nome da ação do jogo que já usa esta entrada, ou vazio. As ações ui_ são dos menus e podem repetir tecla do jogo.
static func conflito(acao: StringName, evento: InputEvent) -> StringName:
	var novo := _evento(acao, _em_texto(evento))
	for outra: StringName in InputMap.get_actions():
		if novo != null and outra != acao and not outra.begins_with("ui_") and InputMap.action_get_events(outra).any(_colide.bind(novo)):
			return outra
	return &""

static func salvar() -> Error:
	return trocas.save(arquivo)

## O InputMap volta ao padrão do projeto toda vez que o jogo abre. Chame isto no _ready() do primeiro autoload.
static func carregar() -> void:
	trocas.clear()
	trocas.load(arquivo) # sem arquivo, ninguém remapeou: valem as teclas do projeto
	for aparelho in trocas.get_sections():
		for acao in trocas.get_section_keys(aparelho):
			if not InputMap.has_action(acao):
				continue # ação que saiu do jogo em uma atualização
			var novo := _evento(acao, str(trocas.get_value(aparelho, acao)))
			if novo != null: # um arquivo de outra versão pode trazer entrada que não se lê
				_trocar(acao, novo)

## Botão "restaurar padrão" da tela de controles.
static func restaurar() -> Error:
	trocas.clear()
	InputMap.load_from_project_settings()
	return salvar()

static func _trocar(acao: StringName, novo: InputEvent) -> void:
	for velho in InputMap.action_get_events(acao):
		if _aparelho(velho) == _aparelho(novo): # apagar tudo deixaria sem pulo quem usa o controle
			InputMap.action_erase_event(acao, velho)
	InputMap.action_add_event(acao, novo)

static func _aparelho(e: InputEvent) -> String:
	return "controle" if e is InputEventJoypadButton or e is InputEventJoypadMotion else "teclado"

static func _colide(a: InputEvent, b: InputEvent) -> bool:
	if a is InputEventWithModifiers and b is InputEventWithModifiers and a.get_modifiers_mask() != b.get_modifiers_mask():
		return false # Ctrl+S em um atalho não ocupa o S
	var mesmo_controle: bool = a.device == b.device or a.device == -1 or b.device == -1
	return _em_texto(a) == _em_texto(b) and (_aparelho(a) == "teclado" or mesmo_controle)

## Texto curto, e não o objeto: o evento cru traz a letra e o Shift do momento, e a ação passaria a depender deles.
static func _em_texto(e: InputEvent) -> String:
	if e is InputEventKey: return "tecla:%d" % (e.physical_keycode if e.physical_keycode else e.keycode)
	if e is InputEventMouseButton: return "mouse:%d" % e.button_index
	if e is InputEventJoypadButton: return "botao:%d" % e.button_index
	if e is InputEventJoypadMotion: return "eixo:%d:%d" % [e.axis, signf(e.axis_value)]
	return ""

## O evento que a ação vai ganhar, ou null se a entrada não serve.
static func _evento(acao: StringName, texto: String) -> InputEvent:
	var p := texto.split(":")
	var e: InputEvent = null
	match p[0]:
		"tecla":
			e = InputEventKey.new()
			e.physical_keycode = int(p[1])
		"mouse":
			e = InputEventMouseButton.new()
			e.button_index = int(p[1])
		"botao":
			e = InputEventJoypadButton.new()
			e.button_index = int(p[1])
		"eixo":
			e = InputEventJoypadMotion.new()
			e.axis = int(p[1])
			e.axis_value = float(p[2])
	if e != null and _aparelho(e) == "controle":
		e.device = -1 # qualquer controle; o padrão de um evento novo é só o primeiro ligado
		for velho in InputMap.action_get_events(acao):
			if _aparelho(velho) == "controle":
				e.device = velho.device # com dois jogadores, cada ação segue no controle do seu dono
	return e
