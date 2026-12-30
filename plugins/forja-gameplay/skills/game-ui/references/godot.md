# Game UI no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd` (menus percorridos por eventos de controle, mouse e toque, cinco tamanhos de tela com a opção de interface em 100% e 150%, lista de mil itens, opções gravadas e lidas de volta) e em `demo/teste_render.gd` (pixels do anel de foco sobre quatro fundos).

Copie os arquivos que for usar. Cada um funciona sozinho.

| Arquivo | O que é | Onde pôr |
|---|---|---|
| [demo/pilha.gd](../demo/pilha.gd) | pilha de telas, foco, pausa, aparelho, repetição e pergunta | autoload `Telas` |
| [demo/tela.gd](../demo/tela.gd) | corpo de toda tela de menu | `class_name TelaMenu` |
| [demo/tema.gd](../demo/tema.gd) | cores, letra, anel e som | `class_name TemaJogo` |
| [demo/escala.gd](../demo/escala.gd) | pixels por unidade | `class_name Escala` |
| [demo/lista.gd](../demo/lista.gd) | mil itens com 9 linhas em uma janela de 420 de altura | `class_name ListaLonga` |
| [demo/opcoes.gd](../demo/opcoes.gd) | opções que valem na hora e salvam | `class_name Opcoes` |

Precisa do Godot 4.6 ou mais novo (`grab_focus(true)`, que foca sem desenhar o anel). Os sons no tema são do 4.8: em versão anterior, tire as duas linhas de `sons`.

## Ligar no projeto

A cola entre os arquivos, em um autoload que vem depois de `Telas`. Rodou uma vez, à mão, em um projeto do Godot 4.8 (30/12/2026); os testes automáticos não a cobrem, então conte como não executado aqui:

```gdscript
extends Node

func _ready() -> void:
	TemaJogo.usar()
	Opcoes.aplicar = {
		&"volume": func(v): AudioServer.set_bus_volume_linear(0, v / 100.0),
		&"interface": func(v): Escala.aplicar(get_tree().root, v / 100.0),
		&"tela_cheia": func(v): get_window().mode = Window.MODE_FULLSCREEN if v else Window.MODE_WINDOWED,
	}
	Opcoes.carregar() # antes da primeira tela
	get_tree().root.size_changed.connect(func(): Escala.aplicar(get_tree().root, Opcoes.valores.interface / 100.0))
	Telas.fecham.append(&"pausar") # Start abre e Start fecha

func _process(_dt: float) -> void: # o jogo, em qualquer nó dele
	if Telas.livre and Input.is_action_just_pressed("pausar"):
		var pausa := TelaMenu.new()
		pausa.botao("Continuar", Telas.fechar_tudo)
		pausa.botao("Apagar save", func(): Telas.perguntar("Apagar o save? Não dá para desfazer.", "Apagar", apagar_save))
		Telas.abrir(pausa)

func apagar_save() -> void:
	pass
```

Tela montada no editor também serve: qualquer `Control` com botões, escondido na cena, passado para `Telas.abrir(no)`. A pilha apaga ao fechar só a tela que chegou sem pai, como a de cima.

## Pilha de telas (testado em `demo/teste.gd`)

```gdscript demo/pilha.gd#pilha
extends CanvasLayer
# Autoload "Telas". Só a tela de cima responde. Pausa, foco, cursor e trava do jogo saem da pilha, e não de cada tela.

signal mudou # abriu, fechou ou trocou a tela de cima
signal aparelho_mudou(qual: StringName) # troque os ícones de botão aqui

enum { SOBRE = 1, FIXA = 2, SEM_PAUSA = 4 } # janela por cima da outra; tela que não fecha com B; menu de jogo em rede
const DIRECOES: Array[StringName] = [&"ui_up", &"ui_down", &"ui_left", &"ui_right"]
const ATRASO := 0.4 # s segurando o direcional até começar a repetir
const CADA := 0.1 # s entre repetições

var aparelho := &"teclado" # "teclado", "controle", "mouse" ou "toque"
var livre := true # o jogo só lê a entrada quando for true. Com SEM_PAUSA, é a única trava
var fecham: Array[StringName] = [&"ui_cancel"] # acrescente a ação de pausa do seu jogo: Start abre e Start fecha
var prende_mouse := false # true em jogo de tiro: o cursor volta a ficar preso quando os menus fecham
var _pilha: Array[Dictionary] = []
var _segurando := &""
var _espera := 0.0
var _andou := 0.0
var _abriu_em := -1

func _ready() -> void:
	process_mode = PROCESS_MODE_ALWAYS # os menus funcionam com o jogo pausado
	layer = 50
	for par in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B]]: # de fábrica, só teclado (veja hud-ux)
		var botao := InputEventJoypadButton.new()
		botao.button_index = par[1]
		botao.device = -1
		InputMap.action_add_event(par[0], botao)

# Tela que já está na cena é só escondida ao fechar. Tela criada na hora, ainda sem pai, entra aqui e é apagada ao fechar.
func abrir(tela: Control, modo := 0) -> void:
	_lembrar()
	var criada := tela.get_parent() == null
	if criada:
		add_child(tela)
	tela.move_to_front()
	_abriu_em = Engine.get_process_frames()
	_pilha.append({tela = tela, modo = modo, criada = criada, onde = null, nao = Callable()})
	_atualizar()

func voltar() -> void:
	if _pilha.is_empty() or _pilha.back().modo & FIXA:
		return
	var c: Dictionary = _pilha.pop_back()
	_tirar(c)
	_atualizar()
	if c.nao.is_valid():
		c.nao.call()

func fechar_tudo() -> void: # "Continuar" dentro do menu de pausa, ou o jogo começando
	while not _pilha.is_empty():
		_tirar(_pilha.pop_back())
	_atualizar()

func _tirar(c: Dictionary) -> void:
	c.tela.hide()
	if c.criada:
		c.tela.queue_free()

func _atualizar() -> void:
	var a_vista := true
	for i in range(_pilha.size() - 1, -1, -1): # de cima para baixo
		var c := _pilha[i]
		var topo := i == _pilha.size() - 1
		c.tela.visible = a_vista
		# A tela de baixo continua na imagem, mas nem o direcional nem o mouse chegam a ela.
		c.tela.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED if topo else Control.FOCUS_BEHAVIOR_DISABLED
		c.tela.mouse_behavior_recursive = Control.MOUSE_BEHAVIOR_INHERITED if topo else Control.MOUSE_BEHAVIOR_DISABLED
		a_vista = a_vista and bool(c.modo & SOBRE)
	if not _pilha.is_empty():
		livre = false
		get_tree().paused = _pilha.any(func(c): return not c.modo & SEM_PAUSA)
		_focar(_pilha.back())
	_cursor()
	mudou.emit()

func _process(dt: float) -> void:
	# O jogo só volta quando o botão que fechou o menu for solto. Senão, o mesmo aperto de B também faz o personagem rolar.
	if not livre and _pilha.is_empty() and not (fecham + [&"ui_accept"]).any(func(a): return Input.is_action_pressed(a)):
		livre = true
		get_tree().paused = false
	_repetir(dt)

func _input(evento: InputEvent) -> void:
	_notar_aparelho(evento)
	if _pilha.is_empty():
		return
	var dono := _lembrar()
	if dono == null and (evento.is_action_pressed(&"ui_accept") or DIRECOES.any(func(a): return evento.is_action_pressed(a))):
		_focar(_pilha.back()) # o botão com foco sumiu, ou a pessoa clicou no vazio: sem isto o controle fica sem saída
		get_viewport().set_input_as_handled()
	if evento is InputEventMouseMotion and not (dono is LineEdit or dono is TextEdit): # um destaque só: o foco acompanha o mouse
		var embaixo := get_viewport().gui_get_hovered_control()
		if embaixo != dono and _serve(embaixo):
			embaixo.grab_focus(true)

func _unhandled_input(evento: InputEvent) -> void:
	# O mesmo Esc que abriu a pausa, no _unhandled_input do jogo, chega aqui em seguida: sem olhar o quadro, ele a fecha.
	if not _pilha.is_empty() and _abriu_em != Engine.get_process_frames() and fecham.any(func(a): return evento.is_action_pressed(a)):
		get_viewport().set_input_as_handled()
		voltar()

# Guarda o lugar do foco, e não o botão: se ele sumir, o mais perto assume.
func _lembrar() -> Control:
	var dono := get_viewport().gui_get_focus_owner()
	if dono and not _pilha.is_empty():
		_pilha.back().onde = dono.get_global_rect().get_center()
	return dono

# Volta ao botão que está onde o foco ficou. Tela nova começa no primeiro.
func _focar(c: Dictionary) -> void:
	var alvo: Control = null
	for no: Control in [c.tela] + c.tela.find_children("*", "Control", true, false):
		if _serve(no) and (alvo == null or (c.onde != null and _longe(no, c.onde) < _longe(alvo, c.onde))):
			alvo = no
	if alvo != null:
		alvo.grab_focus(aparelho == &"mouse" or aparelho == &"toque") # com mouse, o foco existe mas o anel não aparece

func _longe(no: Control, ponto: Vector2) -> float:
	return no.get_global_rect().get_center().distance_squared_to(ponto)

func _serve(no) -> bool:
	if not is_instance_valid(no) or not no.is_visible_in_tree() or no.get_focus_mode_with_override() != Control.FOCUS_ALL:
		return false
	while no != null and not no.is_queued_for_deletion(): # queue_free() em uma linha da loja só marca a linha, e não o botão dela
		no = no.get_parent()
	return no == null

# O teclado repete sozinho; o direcional do controle, não. Sem isto, andar 30 itens pede 30 toques.
func _repetir(dt: float) -> void:
	var direcao := &""
	if aparelho == &"controle" and not _pilha.is_empty():
		for d in DIRECOES:
			direcao = d if Input.is_action_pressed(d) else direcao
	if direcao != _segurando:
		_segurando = direcao
		_espera = ATRASO
	elif direcao != &"":
		_espera -= dt
		if _espera <= 0.0:
			_espera += CADA
			var toque := InputEventAction.new()
			toque.action = direcao
			toque.pressed = true
			get_viewport().push_input(toque) # vai só para a interface, sem mexer no estado do Input

func _notar_aparelho(e: InputEvent) -> void:
	var qual := aparelho
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		qual = &"toque"
	elif e is InputEventMouse and e.device != InputEvent.DEVICE_ID_EMULATION: # o toque também chega disfarçado de mouse
		_andou += e.relative.length() if e is InputEventMouseMotion else 8.0
		qual = &"mouse" if _andou >= 8.0 else aparelho # a mesa treme e o mouse anda 1 pixel: não é troca de aparelho
	elif e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf(e.axis_value) > 0.5):
		qual = &"controle"
	elif e is InputEventKey:
		qual = &"teclado"
	if qual != &"mouse" and not e is InputEventMouse:
		_andou = 0.0
	if qual != aparelho:
		aparelho = qual
		_cursor()
		aparelho_mudou.emit(qual)

func _cursor() -> void:
	if _pilha.is_empty():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if prende_mouse else Input.MOUSE_MODE_VISIBLE
	else:
		Input.mouse_mode = Input.MOUSE_MODE_HIDDEN if aparelho == &"controle" else Input.MOUSE_MODE_VISIBLE
```

- `Telas.abrir(titulo, Telas.FIXA | Telas.SEM_PAUSA)`: tela de título, que B não fecha.
- `Telas.abrir(menu, Telas.SEM_PAUSA)`: jogo em rede, que não para. O personagem então lê `if not Telas.livre: return` antes de qualquer entrada.
- `Telas.aparelho_mudou` troca os ícones de botão. Teclado e mouse são o mesmo conjunto de ícones.
- `Telas.fechar_tudo()` antes de `change_scene_to_file()`. O autoload sobrevive à troca, e a pausa junto com ele.

## Pergunta antes do que não tem volta (testado em `demo/teste.gd`)

```gdscript demo/pilha.gd#perguntar
# Confirmação do que não tem volta. O foco nasce em "Cancelar", B cancela, e o outro botão diz o verbo ("Apagar"), nunca "Sim".
# Com prazo, cancela sozinha: serve para "Manter esta resolução?", que precisa voltar atrás se a tela ficou preta.
func perguntar(frase: String, verbo: String, sim: Callable, nao := Callable(), prazo := 0) -> void:
	var veu := ColorRect.new()
	veu.color = Color(0, 0, 0, 0.6)
	veu.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var meio := CenterContainer.new()
	meio.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var painel := PanelContainer.new()
	var coluna := VBoxContainer.new()
	var texto := Label.new()
	texto.text = frase
	texto.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	texto.custom_minimum_size.x = 320.0
	var cancelar := Button.new()
	cancelar.text = "Cancelar"
	cancelar.pressed.connect(voltar)
	var fazer := Button.new()
	fazer.text = verbo
	fazer.theme_type_variation = &"BotaoPerigo"
	veu.add_child(meio)
	meio.add_child(painel)
	painel.add_child(coluna)
	for no: Control in [texto, cancelar, fazer]:
		coluna.add_child(no)
	abrir(veu, SOBRE)
	_pilha.back().nao = nao
	fazer.pressed.connect(func():
		_pilha.back().nao = Callable()
		voltar()
		sim.call())
	for resta in range(prazo, 0, -1):
		cancelar.text = "Cancelar (%d)" % resta
		await get_tree().create_timer(1.0).timeout
		if not is_instance_valid(veu) or not veu.visible:
			return
	if prazo > 0 and _pilha.back().tela == veu:
		voltar()
```

Resolução nova, com volta automática: guarde a atual, aplique a nova e chame `Telas.perguntar("Manter esta resolução?", "Manter", salvar, voltar_a_anterior, 10)`.

## Corpo da tela, escala e tema (testado em `demo/teste.gd` e `demo/teste_render.gd`)

```gdscript demo/tela.gd#tela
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
```

```gdscript demo/escala.gd#escala
class_name Escala
extends RefCounted
# Quantos pixels vale uma unidade da interface. Com isso, "botão de 48" tem 48 dp no celular e continua proporcional no monitor.

static func unidade(tela: Vector2, densidade := 1.0, opcao := 1.0) -> float:
	var maior := maxf(tela.x, tela.y)
	var menor := minf(tela.x, tela.y)
	var cabe := minf(maior / 1280.0, menor / 720.0) # no monitor, o desenho de 1280x720 cresce até encostar
	return minf(maxf(cabe, densidade) * opcao, menor / 360.0) # nunca menos de 360 unidades no lado curto: a opção "interface grande" não pode expulsar botões

# Chame no _ready() do autoload e a cada get_tree().root.size_changed.
static func aplicar(janela: Window, opcao := 1.0) -> void:
	janela.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	janela.content_scale_factor = unidade(Vector2(janela.size), DisplayServer.screen_get_scale(janela.current_screen), opcao)
```

```gdscript demo/tema.gd#tema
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
	for tipo: StringName in [&"Button", &"BotaoPerigo"]:
		var base: Color = c.botao if tipo == &"Button" else c.perigo
		t.set_stylebox("normal", tipo, _caixa(base))
		t.set_stylebox("hover", tipo, _caixa(c.sobre if tipo == &"Button" else base.lightened(0.12)))
		t.set_stylebox("pressed", tipo, _caixa(c.apertado))
		t.set_stylebox("disabled", tipo, _caixa(Color(base, 0.4)))
		t.set_stylebox("focus", tipo, _anel(c.foco)) # desenhado por cima dos outros estados: mouse e controle podem estar juntos
		for estado in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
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
```

**Área segura do celular:** `TelaMenu` usa 24 de margem. Em aparelho com recorte, copie para ela a função `afastar_das_bordas()` do `hud.gd` de `hud-ux`, que também é um `MarginContainer`, e chame-a em `_ajustar()`.

`TemaJogo.usar(cores, sons)` pode ser chamado de novo com o jogo aberto: é assim que se faz a opção de alto contraste. Os sons entram como `{"focus_sound": preload(...), "pressed_sound": preload(...)}` e tocam em todo botão, sem ligar sinal nenhum.

## Lista longa (testado em `demo/teste.gd`)

```gdscript demo/lista.gd#lista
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
	_miolo.focus_entered.connect(func(): marcar(indice))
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
```

Uso:

- `lista.montar(itens.size(), func(): return LINHA.instantiate(), func(linha, i, marcada): ...)`. A função que preenche roda a cada rolagem: nada de carregar imagem nem ligar sinal ali.
- `linha.modulate`, ou uma variação do tema, mostra a `marcada`.
- `lista.escolhido` avisa o clique e o botão A.

O teste desce 600 itens com o direcional e confere que o texto da linha marcada é o do item entregue, que rolar com o mouse não troca a escolha e que o próximo toque no direcional volta para ela.

## Opções (testado em `demo/teste.gd`)

```gdscript demo/opcoes.gd#opcoes
class_name Opcoes
extends RefCounted
# Opções que valem na hora, sobrevivem ao fechar e aguentam arquivo velho ou editado à mão.

const PADRAO := { # chave: [padrão, mínimo, máximo]. Sem mínimo, vale qualquer valor do mesmo tipo
	volume = [80, 0, 100], interface = [100, 80, 150], tremor = [100, 0, 100], tela_cheia = [true], idioma = [""],
}
static var arquivo := "user://opcoes.cfg" # separado do save: apagar o jogo não pode apagar o volume e as teclas
static var valores := {}
static var aplicar := {} # chave: Callable(valor). Ligue antes de carregar()
static var _mudou := false

static func carregar() -> void: # no _ready() do primeiro autoload, antes da primeira tela
	var lido := ConfigFile.new()
	lido.load(arquivo) # sem arquivo, ou estragado: valem os padrões
	for chave: StringName in PADRAO:
		valores[chave] = _aceitar(chave, lido.get_value("opcoes", chave, PADRAO[chave][0]))
		_aplicar(chave)

static func mudar(chave: StringName, valor: Variant) -> void: # a cada passo do controle deslizante: a pessoa ouve e vê na hora
	valores[chave] = _aceitar(chave, valor)
	_mudou = true
	_aplicar(chave)

static func salvar() -> Error: # ao sair da tela de opções, ao fechar o jogo e quando o celular o manda para o fundo
	if not _mudou:
		return OK
	var novo := ConfigFile.new()
	for chave: StringName in valores:
		novo.set_value("opcoes", chave, valores[chave])
	_mudou = false
	return novo.save(arquivo)

static func _aplicar(chave: StringName) -> void:
	if aplicar.has(chave):
		aplicar[chave].call(valores[chave])

static func _aceitar(chave: StringName, valor: Variant) -> Variant:
	var regra: Array = PADRAO[chave]
	if typeof(valor) != typeof(regra[0]) and not (valor is float and regra[0] is int):
		return regra[0]
	return clampi(int(valor), regra[1], regra[2]) if regra.size() == 3 else valor
```

Chame `Opcoes.salvar()` ao sair da tela de opções e em `NOTIFICATION_WM_CLOSE_REQUEST` e `NOTIFICATION_APPLICATION_PAUSED`. Volume em `HSlider` com `step = 5`: com o controle, 1 em 1 leva 100 toques.

## Conferir

- *Depurar → Monitores → Objetos → Nós*, com a lista de mil itens aberta: sobe umas 15 unidades, e não mil.
- Rode com `--resolution 390x844` e depois com `--resolution 1720x720`.
- *Projeto → Configurações → Internacionalização → Pseudolocalização*: textos maiores sem tradução pronta (veja `localization`).

## Só no Godot

- **O tema posto em `root` não chega aos menus** quando eles estão em um `CanvasLayer`: o botão fica com a letra 16 de fábrica, sem erro nenhum. Medido. Use `TemaJogo.usar()`, ou *Projeto → Configurações → GUI → Tema → Personalizado*.
- **Base fixa em celular em pé.** Com `canvas_items`, `expand` e 1280×720, a letra de 22 vira 6,7 pontos em 1170×2532. É o que `Escala` corrige. Em jogo 2D ela também aumenta o mundo: divida `Camera2D.zoom` por `content_scale_factor`.
- **O controle anda no menu e não confirma nem volta,** porque as ações `ui_accept` e `ui_cancel` vêm só com teclado. O `_ready()` da pilha resolve.
- **Segurar o direcional anda um botão só.** O Godot repete tecla, e não botão de controle: em 60 quadros com ele apertado, o foco não saiu do lugar. É o papel de `_repetir()`.
- **O tema de fábrica mostra o foco com um fio fino.** O anel desta skill passou de 3:1 de contraste sobre branco, cinza, preto e a própria cor do anel.
- **Tela montada em `_ready()` abre sem foco** se `grab_focus()` roda antes de o nó entrar na árvore. `Telas.abrir()` põe na árvore primeiro.
- **`Button.disabled` continua recebendo foco,** o que é bom: mostre o motivo em um `Label` quando ele for focado.
