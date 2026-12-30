class_name TelaMenu
extends MarginContainer
## Corpo das telas de menu, da skill game-ui: coluna no meio, até 460 de largura, que rola quando não cabe.

const LARGURA := 460.0
var coluna := VBoxContainer.new()
var _rolagem := ScrollContainer.new()

func _init(titulo := "", veu := 0.72) -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	for lado in ["left", "top", "right", "bottom"]:
		add_theme_constant_override("margin_" + lado, 20)
	_rolagem.follow_focus = true # sem isto, o direcional leva o foco para fora da imagem
	_rolagem.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_rolagem.scroll_deadzone = 12
	add_child(_rolagem)
	coluna.size_flags_horizontal = SIZE_EXPAND | SIZE_SHRINK_CENTER
	coluna.size_flags_vertical = SIZE_EXPAND | SIZE_SHRINK_CENTER
	coluna.custom_minimum_size.x = LARGURA
	_rolagem.add_child(coluna)
	draw.connect(func(): draw_rect(Rect2(Vector2.ZERO, size), Color(Gravura.TINTA, veu)))
	if titulo:
		texto(titulo, 34)

func texto(chave: String, tamanho := 20) -> Label:
	var l := Label.new()
	l.text = chave
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", tamanho)
	coluna.add_child(l)
	return l

func botao(chave: String, ao_apertar: Callable) -> Button:
	var b := Button.new()
	b.pressed.connect(ao_apertar)
	return _por(b, chave)

func chave(nome: String, ligada: bool, ao_mudar: Callable) -> CheckButton:
	var b := CheckButton.new()
	b.button_pressed = ligada
	b.toggled.connect(ao_mudar)
	return _por(b, nome)

func _por(b: Button, chave_do_texto: String) -> Button:
	b.text = chave_do_texto
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART # outro idioma: quebra a linha em vez de cortar
	b.custom_minimum_size.y = 48.0
	b.mouse_filter = MOUSE_FILTER_PASS # senão o dedo que começa em cima de um botão não rola a tela
	coluna.add_child(b)
	return b

func barra(nome: String, valor: float, ao_mudar: Callable) -> void:
	texto(nome)
	var b := HSlider.new()
	b.step = 5
	b.value = valor
	b.custom_minimum_size.y = 40.0
	b.mouse_filter = MOUSE_FILTER_PASS
	b.scrollable = false # a roda do mouse rola a tela, e não o volume
	b.value_changed.connect(ao_mudar)
	b.draw.connect(func(): # o HSlider não tem "focus" no tema: o anel é desenhado aqui
		if b.has_focus(true):
			b.draw_style_box(b.get_theme_stylebox("focus", "Button"), Rect2(Vector2.ZERO, b.size)))
	coluna.add_child(b)
