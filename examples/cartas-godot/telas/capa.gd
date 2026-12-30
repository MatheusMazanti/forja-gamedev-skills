class_name Capa
extends Control
## A capa do folheto: o nome em letra de cartaz, Zefa de um lado e o Cão do outro.

var coluna := VBoxContainer.new()
var _cenario := Cenario.new()
var _zefa := Boneco.new("zefa")
var _cao := Boneco.new("cao")
var _letreiro := Control.new()

func _init() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_cenario.luta = 3
	for no: Node in [_cenario, _zefa, _cao, _letreiro, coluna]:
		add_child(no)
	_letreiro.mouse_filter = MOUSE_FILTER_IGNORE
	_letreiro.draw.connect(_desenhar)
	resized.connect(_arrumar)

func botao(chave: String, ao_apertar: Callable) -> void:
	var b := Button.new()
	b.text = chave
	b.custom_minimum_size = Vector2(300, 48)
	b.pressed.connect(ao_apertar)
	coluna.add_child(b)
	_arrumar.call_deferred()

func _arrumar() -> void:
	_cenario.chao = size.y * 0.8
	_cenario.size = size
	_cenario.queue_redraw()
	_zefa.por(Vector2(size.x * 0.16, _cenario.chao), size.y / 520)
	_cao.por(Vector2(size.x * 0.84, _cenario.chao), size.y / 520)
	coluna.reset_size()
	coluna.position = Vector2((size.x - coluna.size.x) / 2, size.y - coluna.size.y - size.y * 0.05)
	_letreiro.size = size
	_letreiro.queue_redraw()

func _desenhar() -> void:
	var nome := tr("TITULO").to_upper()
	var alto := size.y * 0.23
	var largo := Tema.mede(Tema.cartaz, nome, int(alto)) + 10 * nome.length()
	var x := (size.x - largo) / 2
	for i in nome.length(): # cada letra é um tipo de madeira: nenhuma sai reta
		var letra := nome[i]
		_letreiro.draw_set_transform(Vector2(x, alto * 1.12 + 5 * sin(i * 2.4)), 0.035 * sin(i * 1.7 + 1))
		_letreiro.draw_string(Tema.cartaz, Vector2(6, 6), letra, HORIZONTAL_ALIGNMENT_LEFT, -1, int(alto), Tema.SANGUE)
		_letreiro.draw_string(Tema.cartaz, Vector2.ZERO, letra, HORIZONTAL_ALIGNMENT_LEFT, -1, int(alto), Gravura.TINTA)
		x += Tema.mede(Tema.cartaz, letra, int(alto)) + 10
	_letreiro.draw_set_transform(Vector2.ZERO)
	var y := alto * 1.12 + size.y * 0.092
	for linha in tr("SUBTITULO").split("\n"):
		_letreiro.draw_string(Tema.cartaz, Vector2(0, y), linha, HORIZONTAL_ALIGNMENT_CENTER, size.x, int(size.y * 0.034), Gravura.TINTA)
		y += size.y * 0.048
	var folha := Rect2(Vector2.ZERO, size)
	_letreiro.draw_rect(folha.grow(-6), Gravura.PAPEL, false, 12)
	_letreiro.draw_rect(folha.grow(-14), Gravura.TINTA, false, 5)
	_letreiro.draw_rect(folha.grow(-21), Color(Gravura.PAPEL, 0.8), false, 2)
