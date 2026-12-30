# trecho: lista
class_name ListaLonga
extends ScrollContainer
# Mil itens com uma dúzia de nós: só existe linha para o que está na tela, e a linha que sai por cima volta por baixo.
# O foco é da lista, e não da linha. "indice" é o item marcado: rolar ou reciclar linhas nunca troca a escolha da pessoa.

signal escolhido(i: int)

var altura := 56.0 # de cada linha. Fixa: é ela que permite saber onde está o item 900 sem criar os 899 de cima
var colunas := 1 # 5, por exemplo, faz a grade da mochila. Escolha antes de montar()
var total := 0
var indice := 0
var _linhas: Array[Control] = []
var _criar: Callable
var _preencher: Callable
var _miolo := Control.new()
var _apertado := -1

func _init() -> void:
	horizontal_scroll_mode = SCROLL_MODE_DISABLED
	scroll_deadzone = 12 # o dedo treme: sem folga, 1 pixel vira rolagem e cancela a escolha
	_miolo.focus_mode = FOCUS_ALL
	_miolo.mouse_filter = MOUSE_FILTER_PASS # senão o dedo não rola a lista
	_miolo.size_flags_horizontal = SIZE_EXPAND_FILL
	add_child(_miolo)
	_miolo.gui_input.connect(_ao_apertar)
	_miolo.focus_entered.connect(func(): if _miolo.has_focus(true): marcar(indice)) # só com controle e teclado: o mouse que volta à lista não pode levá-la ao topo
	get_v_scroll_bar().changed.connect(func(): marcar(indice)) # a barra só sabe o tamanho depois do layout: sem isto, marcar(900) ao abrir a tela não rola
	get_v_scroll_bar().value_changed.connect(func(_v): _arrumar())
	resized.connect(_arrumar)
	_miolo.resized.connect(_arrumar) # a largura das linhas só chega depois da altura da lista

func _notification(o_que: int) -> void:
	if o_que == NOTIFICATION_SCROLL_BEGIN:
		_apertado = -1 # o dedo rolou: não é escolha

# criar() devolve uma linha vazia; preencher(linha, i, marcada) escreve o item i nela. Chame de novo quando os dados mudarem.
func montar(quantos: int, criar: Callable, preencher: Callable) -> void:
	total = quantos
	indice = clampi(indice, 0, maxi(total - 1, 0))
	_criar = criar
	_preencher = preencher
	_miolo.custom_minimum_size.y = ceili(float(total) / colunas) * altura # a barra de rolagem sabe o tamanho inteiro
	_arrumar()

func marcar(i: int) -> void:
	indice = clampi(i, 0, maxi(total - 1, 0))
	scroll_vertical = clampi(scroll_vertical, ceili((_fileira(indice) + 1) * altura - size.y), floori(_fileira(indice) * altura))
	_arrumar()

func _fileira(i: int) -> int:
	return floori(float(i) / colunas)

func _lado(coluna: int) -> int: # em árabe, a primeira casa da fileira é a da direita
	return colunas - 1 - coluna if is_layout_rtl() else coluna

func _arrumar() -> void:
	while _linhas.size() < mini(total, (ceili(size.y / altura) + 1) * colunas): # a janela cresceu: faltam linhas
		var linha: Control = _criar.call()
		linha.mouse_filter = MOUSE_FILTER_IGNORE # quem recebe o clique é a lista
		_linhas.append(linha)
		_miolo.add_child(linha)
	var primeira := floori(scroll_vertical / altura) * colunas
	var largura := _miolo.size.x / colunas
	for n in _linhas.size():
		var i := primeira + posmod(n - primeira, _linhas.size()) # o item i mora sempre na linha i % linhas: ninguém troca de lugar ao rolar
		_linhas[n].visible = i < total
		if i < total:
			_linhas[n].position = Vector2(_lado(i % colunas) * largura, _fileira(i) * altura)
			_linhas[n].size = Vector2(largura, altura)
			_preencher.call(_linhas[n], i, i == indice)

func _ao_apertar(e: InputEvent) -> void:
	if total == 0:
		return # inventário vazio: o direcional segue para o próximo botão, e A não escolhe o item 0
	var pagina := maxi(floori(size.y / altura) - 1, 1) * colunas
	var direita := -1 if is_layout_rtl() else 1
	for par in [[&"ui_down", colunas], [&"ui_up", -colunas], [&"ui_right", direita], [&"ui_left", -direita], [&"ui_page_down", pagina], [&"ui_page_up", -pagina], [&"ui_end", total], [&"ui_home", -total]]:
		if e.is_action_pressed(par[0], true) and (not e is InputEventJoypadMotion or Input.is_action_just_pressed_by_event(par[0], e)): # um empurrão do analógico chega em uns dez eventos
			var alvo := clampi(indice + par[1], 0, total - 1)
			var mesma := _fileira(alvo) == _fileira(indice)
			if alvo == indice or (mesma and par[0] in [&"ui_down", &"ui_up"]) or (not mesma and par[0] in [&"ui_right", &"ui_left"]):
				return # na ponta, solta o evento: o foco segue para o botão vizinho da lista
			marcar(alvo)
			accept_event()
			return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		var i := floori(e.position.y / altura) * colunas + _lado(clampi(floori(e.position.x / _miolo.size.x * colunas), 0, colunas - 1))
		if e.pressed:
			_apertado = i
		elif i == _apertado and i < total: # escolhe ao soltar, como todo botão: o dedo que encosta para rolar não compra nada
			marcar(i)
			escolhido.emit(i)
	elif e.is_action_pressed(&"ui_accept"):
		accept_event()
		escolhido.emit(indice)
# fim: lista
