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
	draw.connect(func():
		draw_rect(Rect2(Vector2.ZERO, size), Color(Gravura.TINTA, veu))
		Gravura.quadro(self, Rect2(Vector2.ZERO, size).grow(-10), Color(Gravura.PAPEL, veu), 4)
		Gravura.quadro(self, Rect2(Vector2.ZERO, size).grow(-17), Color(Gravura.PAPEL, veu * 0.6), 1.5))
	if titulo:
		texto(titulo, 30)

func texto(frase: String, tamanho := 20) -> Label:
	var l := Label.new()
	l.text = frase
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", tamanho)
	coluna.add_child(l)
	return l

func botao(frase: String, ao_apertar: Callable) -> Button:
	var b := Button.new()
	b.pressed.connect(ao_apertar)
	return _por(b, frase)

func chave(nome: String, ligada: bool, ao_mudar: Callable) -> CheckButton:
	var b := CheckButton.new()
	b.button_pressed = ligada
	b.toggled.connect(ao_mudar)
	return _por(b, nome)

## Troca as variáveis da frase.
func traduzir(no: Control, v: Dictionary) -> void:
	no.auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED
	no.text = tr(no.text).format(v)

## Cartas em fila, que quebra de linha quando não cabem.
func cartas(nomes: Array, escolher: Callable, escala := 1.0) -> void:
	var fila := HFlowContainer.new()
	fila.alignment = FlowContainer.ALIGNMENT_CENTER
	fila.add_theme_constant_override("h_separation", 22)
	fila.add_theme_constant_override("v_separation", 22)
	for i in nomes.size():
		var c := Carta.new(nomes[i], escala)
		c.mostrar({}, true)
		c.cantada.connect(escolher.bind(i))
		fila.add_child(c)
	for c: Carta in fila.get_children(): # para o lado, a carta do lado, em roda: pela distância, o Godot escolheria o botão de baixo
		var outra := fila.get_child((c.get_index() + 1) % nomes.size())
		c.focus_neighbor_right = c.get_path_to(outra)
		outra.focus_neighbor_left = outra.get_path_to(c)
	fila.custom_minimum_size.x = minf(nomes.size() * (Carta.TAMANHO.x * escala + 22), 820)
	var folga := MarginContainer.new() # a carta marcada sobe: sem folga, a rolagem a corta
	folga.add_theme_constant_override("margin_top", 30)
	folga.add_theme_constant_override("margin_bottom", 8)
	folga.add_child(fila)
	coluna.add_child(folga)

## Quantas cartas de cada rima há no baralho: é o que a pessoa olha para escolher a próxima.
func rimas(baralho: Array) -> void:
	var fila := HBoxContainer.new()
	fila.alignment = BoxContainer.ALIGNMENT_CENTER
	fila.add_theme_constant_override("separation", 14)
	for r in Peleja.RIMAS:
		var l := Label.new()
		var caixa := StyleBoxFlat.new()
		caixa.bg_color = Tema.RIMAS[r]
		caixa.set_content_margin_all(5)
		l.add_theme_stylebox_override("normal", caixa)
		l.add_theme_color_override("font_color", Gravura.TINTA)
		l.text = " -%s  %d " % [tr("RIMA_" + r.to_upper()).to_upper(), baralho.filter(func(c): return Peleja.dados.cartas[c].rima == r).size()]
		fila.add_child(l)
	coluna.add_child(fila)

## Os últimos botões da coluna, um ao lado do outro.
func lado_a_lado(quantos: int) -> void:
	var fila := HBoxContainer.new()
	fila.custom_minimum_size.x = 640
	fila.add_theme_constant_override("separation", 16)
	for b in coluna.get_children().slice(-quantos):
		b.reparent(fila, false)
		b.size_flags_horizontal = SIZE_EXPAND_FILL
	coluna.add_child(fila)

func _por(b: Button, frase: String) -> Button:
	b.text = frase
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
