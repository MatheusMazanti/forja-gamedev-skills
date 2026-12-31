# trecho: tema
class_name TemaJogo
extends RefCounted
# O visual inteiro sai daqui. TemaJogo.usar() no _ready() do primeiro autoload, e nenhuma tela escreve cor, fonte nem som.

const CORES := {
	painel = Color("1b2230"), botao = Color("2a3448"), sobre = Color("35425c"), apertado = Color("141a26"),
	texto = Color("f2f5fa"), apagado = Color("9aa5b8"), foco = Color("ffc53d"), perigo = Color("a8323a"),
}
const LETRA := 22

# Mexe no tema de fábrica porque o tema posto em root não atravessa um CanvasLayer: os menus ficariam com a cara do Godot.
static func usar(c := CORES, sons := {}) -> void:
	ThemeDB.get_default_theme().merge_with(criar(c, sons))

static func criar(c := CORES, sons := {}) -> Theme:
	var t := Theme.new()
	t.default_font_size = LETRA
	for tipo in ThemeDB.get_default_theme().get_stylebox_type_list():
		if ThemeDB.get_default_theme().has_stylebox("focus", tipo): # um anel só no jogo inteiro, por cima dos outros estados
			t.set_stylebox("focus", tipo, _anel(c.foco))
	for tipo: StringName in [&"Button", &"BotaoPerigo", &"OptionButton", &"CheckButton", &"CheckBox"]:
		var base: Color = c.perigo if tipo == &"BotaoPerigo" else c.botao
		var sobre: Color = base.lightened(0.12) if tipo == &"BotaoPerigo" else c.sobre
		var marca := tipo.begins_with("Check") # nestes dois, "pressed" quer dizer ligado, e não apertado
		t.set_stylebox("normal", tipo, _caixa(base))
		t.set_stylebox("hover", tipo, _caixa(sobre))
		t.set_stylebox("pressed", tipo, _caixa(base if marca else c.apertado))
		t.set_stylebox("hover_pressed", tipo, _caixa(sobre if marca else c.apertado))
		t.set_stylebox("disabled", tipo, _caixa(Color(base, 0.4)))
		for estado in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color", "font_focus_color"]:
			t.set_color(estado, tipo, c.texto)
		t.set_color("font_disabled_color", tipo, c.apagado)
	t.set_type_variation(&"BotaoPerigo", &"Button")
	t.set_color("font_color", "Label", c.texto)
	t.set_stylebox("panel", "PanelContainer", _caixa(c.painel, 24.0))
	t.set_constant("separation", "VBoxContainer", 12)
	for nome: String in sons: # {focus_sound = ..., pressed_sound = ...}: novidade do Godot 4.8
		t.set_sound(nome, "Button", sons[nome])
	return t

static func _caixa(cor: Color, margem := 12.0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = cor
	s.set_corner_radius_all(8)
	s.set_content_margin_all(margem)
	return s

static func _anel(cor: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.draw_center = false
	s.border_color = cor
	s.set_border_width_all(3)
	s.set_corner_radius_all(11)
	s.set_expand_margin_all(4.0) # por fora do botão
	s.shadow_color = Color(0, 0, 0, 0.85) # borda escura em volta da clara: uma das duas aparece, seja qual for o fundo
	s.shadow_size = 2
	return s
# fim: tema
