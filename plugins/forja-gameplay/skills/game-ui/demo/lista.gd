# trecho: lista
class_name ListaLonga
extends ScrollContainer
# Mil itens com uma dúzia de nós: só existe linha para o que está na tela, e a linha que sai por cima volta por baixo.
# O foco é da lista, e não da linha. "indice" é o item marcado: rolar ou reciclar linhas nunca troca a escolha da pessoa.

signal escolhido(i: int)

var altura := 56.0 # de cada linha. Fixa: é ela que permite saber onde está o item 900 sem criar os 899 de cima
var total := 0
var indice := 0
var _linhas: Array[Control] = []
var _criar: Callable
var _preencher: Callable
var _miolo := Control.new()

func _init() -> void:
	horizontal_scroll_mode = SCROLL_MODE_DISABLED
	_miolo.focus_mode = FOCUS_ALL
	_miolo.size_flags_horizontal = SIZE_EXPAND_FILL
	add_child(_miolo)
	_miolo.gui_input.connect(_ao_apertar)
	_miolo.focus_entered.connect(func(): if _miolo.has_focus(true): marcar(indice)) # só com controle e teclado: o mouse que volta à lista não pode levá-la ao topo
	get_v_scroll_bar().changed.connect(func(): marcar(indice)) # a barra só sabe o tamanho depois do layout: sem isto, marcar(900) ao abrir a tela não rola
	get_v_scroll_bar().value_changed.connect(func(_v): _arrumar())
	resized.connect(_arrumar)

# criar() devolve uma linha vazia; preencher(linha, i, marcada) escreve o item i nela. Chame de novo quando os dados mudarem.
func montar(quantos: int, criar: Callable, preencher: Callable) -> void:
	total = quantos
	indice = clampi(indice, 0, maxi(total - 1, 0))
	_criar = criar
	_preencher = preencher
	_miolo.custom_minimum_size.y = total * altura # a barra de rolagem sabe o tamanho inteiro
	_arrumar()

func marcar(i: int) -> void:
	indice = clampi(i, 0, maxi(total - 1, 0))
	scroll_vertical = clampi(scroll_vertical, ceili((indice + 1) * altura - size.y), floori(indice * altura))
	_arrumar()

func _arrumar() -> void:
	while _linhas.size() < mini(total, ceili(size.y / altura) + 1): # a janela cresceu: faltam linhas
		var linha: Control = _criar.call()
		linha.mouse_filter = MOUSE_FILTER_IGNORE # quem recebe o clique é a lista
		_linhas.append(linha)
		_miolo.add_child(linha)
	var primeira := floori(scroll_vertical / altura)
	for n in _linhas.size():
		var i := primeira + posmod(n - primeira, _linhas.size()) # o item i mora sempre na linha i % linhas: ninguém troca de lugar ao rolar
		_linhas[n].visible = i < total
		if i < total:
			_linhas[n].position = Vector2(0.0, i * altura)
			_linhas[n].size = Vector2(_miolo.size.x, altura)
			_preencher.call(_linhas[n], i, i == indice)

func _ao_apertar(e: InputEvent) -> void:
	if total == 0:
		return # inventário vazio: o direcional segue para o próximo botão, e A não escolhe o item 0
	var por_tela := maxi(floori(size.y / altura) - 1, 1)
	for par in [[&"ui_down", 1], [&"ui_up", -1], [&"ui_page_down", por_tela], [&"ui_page_up", -por_tela], [&"ui_end", total], [&"ui_home", -total]]:
		if e.is_action_pressed(par[0], true):
			if clampi(indice + par[1], 0, total - 1) == indice:
				return # na ponta, solta o evento: o foco segue para o botão de baixo ou de cima da lista
			marcar(indice + par[1])
			accept_event()
			return
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		marcar(floori(e.position.y / altura))
		escolhido.emit(indice)
	elif e.is_action_pressed(&"ui_accept"):
		accept_event()
		escolhido.emit(indice)
# fim: lista
