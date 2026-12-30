# trecho: tela
class_name TelaMenu
extends MarginContainer
# Corpo de toda tela de menu: coluna no meio, larga no máximo 560, que rola quando não cabe. O texto manda na altura do botão.

const LARGURA := 560.0
var coluna := VBoxContainer.new()
var _rolagem := ScrollContainer.new()

func _init() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	for lado in ["left", "top", "right", "bottom"]:
		add_theme_constant_override("margin_" + lado, 24) # em celular com recorte, use a área segura
	_rolagem.follow_focus = true # sem isto, o direcional leva o foco para fora da imagem
	_rolagem.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(_rolagem)
	var meio := CenterContainer.new() # no ultrawide, a coluna fica no centro em vez de esticar 3440 pixels
	meio.size_flags_horizontal = SIZE_EXPAND_FILL
	meio.size_flags_vertical = SIZE_EXPAND_FILL
	_rolagem.add_child(meio)
	meio.add_child(coluna)
	resized.connect(_ajustar)

func _ajustar() -> void:
	coluna.custom_minimum_size.x = minf(LARGURA, size.x - 48.0 - 12.0) # 12 da barra de rolagem

func botao(texto: String, ao_apertar: Callable) -> Button:
	var b := Button.new()
	b.text = texto
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART # outro idioma, ou letra maior: quebra a linha em vez de cortar
	b.custom_minimum_size.y = 48.0
	b.pressed.connect(ao_apertar)
	coluna.add_child(b)
	return b

# Volume, brilho, sensibilidade. faixa: [mínimo, máximo, passo].
func barra(texto: String, faixa: Array, valor: float, ao_mudar: Callable) -> HSlider:
	var nome := Label.new()
	nome.text = texto
	var b := HSlider.new()
	b.min_value = faixa[0]
	b.max_value = faixa[1]
	b.step = faixa[2]
	b.value = valor
	b.custom_minimum_size.y = 48.0
	b.scrollable = false # a roda do mouse rola a tela, e não o volume que estiver embaixo dela
	b.value_changed.connect(ao_mudar)
	b.draw.connect(func(): # o HSlider não tem "focus" no tema: o anel é desenhado aqui
		if b.has_focus(true):
			b.draw_style_box(b.get_theme_stylebox("focus", "Button"), Rect2(Vector2.ZERO, b.size)))
	coluna.add_child(nome)
	coluna.add_child(b)
	return b
# fim: tela
