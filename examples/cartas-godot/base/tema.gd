class_name Tema
extends RefCounted
## Cores, letras e botões do jogo inteiro. Nenhuma tela escreve cor de botão.

const RIMAS := {"a": Color("e2683f"), "b": Color("6db1d8"), "c": Color("f0c44f"), "": Color("b9a88c")} # o papel de cada rima. A cor ajuda, mas quem informa é a terminação escrita
const PAPEIS: Array[Color] = [Color("a9cfb9"), Color("efb3a2"), Color("c3c8e6"), Color("f0b45e"), Color("a83226")] # um papel por luta, como nos folhetos
const SANGUE := Color("b3261e")

static var letra := _variar(0.35, 0)
static var cartaz := _variar(1.1, 1)

static func mede(fonte: Font, texto: String, tamanho: int) -> float:
	return fonte.get_string_size(texto, HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho).x

static func _variar(negrito: float, espaco: int) -> FontVariation:
	var f := FontVariation.new()
	f.base_font = ThemeDB.fallback_font
	f.variation_embolden = negrito
	f.spacing_glyph = espaco
	return f

## Mexe no tema de fábrica porque o tema posto em root não atravessa um CanvasLayer.
static func usar() -> void:
	var t := Theme.new()
	t.default_font = letra
	t.default_font_size = 20
	for tipo: StringName in [&"Button", &"CheckButton"]:
		t.set_stylebox("normal", tipo, _caixa(Gravura.PAPEL, 3))
		t.set_stylebox("hover", tipo, _caixa(Color("fff6df"), 3))
		t.set_stylebox("pressed", tipo, _caixa(RIMAS.c, 0))
		t.set_stylebox("hover_pressed", tipo, _caixa(RIMAS.c, 0))
		t.set_stylebox("disabled", tipo, _caixa(RIMAS[""], 0))
		t.set_stylebox("focus", tipo, _anel())
		for estado in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color", "font_focus_color", "font_disabled_color"]:
			t.set_color(estado, tipo, Gravura.TINTA)
	for par in [["slider", RIMAS[""]], ["grabber_area", RIMAS.c], ["grabber_area_highlight", RIMAS.c]]:
		var trilho := _caixa(par[1], 0)
		trilho.set_content_margin_all(7)
		t.set_stylebox(par[0], "HSlider", trilho)
	t.set_color("font_color", "Label", Gravura.PAPEL)
	t.set_constant("separation", "VBoxContainer", 12)
	ThemeDB.get_default_theme().merge_with(t)

static func _caixa(cor: Color, sombra: int) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = cor
	s.border_color = Gravura.TINTA
	s.set_border_width_all(3)
	s.set_content_margin_all(10)
	s.shadow_color = Gravura.TINTA
	s.shadow_offset = Vector2(sombra, sombra)
	s.shadow_size = 1 if sombra else 0
	return s

static func _anel() -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.draw_center = false
	s.border_color = Color("fff2c9")
	s.set_border_width_all(3)
	s.set_expand_margin_all(5)
	s.shadow_color = Gravura.TINTA # borda escura em volta da clara: uma das duas aparece em qualquer fundo
	s.shadow_size = 2
	return s
