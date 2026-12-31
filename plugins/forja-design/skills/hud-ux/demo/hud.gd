# trecho: hud
extends MarginContainer
# HUD por contêiner: cada informação vai para um canto e cresce sem sair da tela. Nenhuma posição fixa.

const LETRA := 24

func _init() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE # sem isto, o HUD cobre os botões que estão embaixo dele
	theme = Theme.new() # um tema só: a opção de tamanho da letra muda tudo de uma vez
	theme.default_font_size = LETRA

func _ready() -> void:
	get_viewport().size_changed.connect(_ajustar)
	_ajustar()

func texto(horizontal: SizeFlags, vertical: SizeFlags, largura := 0.0) -> Label:
	var l := Label.new()
	l.size_flags_horizontal = horizontal
	l.size_flags_vertical = vertical
	if largura > 0.0: # frase longa quebra em linhas; número curto não precisa
		l.custom_minimum_size.x = largura
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(l)
	return l

func aumentar_letra(fator: float) -> void:
	theme.default_font_size = roundi(LETRA * fator)

func _ajustar() -> void:
	afastar_das_bordas(Rect2(DisplayServer.window_get_position(), DisplayServer.window_get_size()), DisplayServer.get_display_safe_area())

# 5% da tela de cada lado, ou o recorte do aparelho quando ele for maior.
func afastar_das_bordas(janela: Rect2, segura: Rect2) -> void:
	var tela := get_viewport_rect().size
	var livre := segura.intersection(janela)
	if livre.get_area() < janela.get_area() * 0.7: # o recorte do celular deixa perto de 80% livres; menos que 70% é a área de outro monitor, ou nenhuma
		livre = janela
	var escala := tela / janela.size # a área segura vem em pixels; a margem, em unidades da interface
	var antes := ((livre.position - janela.position) * escala).max(tela * 0.05)
	var depois := ((janela.end - livre.end) * escala).max(tela * 0.05)
	add_theme_constant_override("margin_left", ceili(antes.x))
	add_theme_constant_override("margin_top", ceili(antes.y))
	add_theme_constant_override("margin_right", ceili(depois.x))
	add_theme_constant_override("margin_bottom", ceili(depois.y))
# fim: hud
