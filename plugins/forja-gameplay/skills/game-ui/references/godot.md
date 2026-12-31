# Game UI no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd` (menus percorridos por eventos de controle, mouse e toque, cinco tamanhos de tela com a opção de interface em 100% e 150%, lista de mil itens, mochila em grade, opções gravadas e lidas de volta) e em `demo/teste_render.gd` (pixels do anel de foco sobre quatro fundos).

Copie os arquivos que for usar. Cada um funciona sozinho.

| Arquivo | O que é | Onde pôr |
|---|---|---|
| [demo/pilha.gd](../demo/pilha.gd) | pilha de telas, foco, pausa, aparelho, repetição e pergunta | autoload `Telas` |
| [demo/tela.gd](../demo/tela.gd) | corpo de toda tela de menu, com `botao()`, `chave()`, `barra()` e `encher()` | `class_name TelaMenu` |
| [demo/tema.gd](../demo/tema.gd) | cores, letra, anel e som | `class_name TemaJogo` |
| [demo/escala.gd](../demo/escala.gd) | pixels por unidade | `class_name Escala` |
| [demo/lista.gd](../demo/lista.gd) | mil itens com 9 linhas em uma janela de 420 de altura, em lista ou em grade | `class_name ListaLonga` |
| [demo/opcoes.gd](../demo/opcoes.gd) | opções que valem na hora e salvam | `class_name Opcoes` |
| [demo/mao.gd](../demo/mao.gd) | mão de cartas e casa de tabuleiro: em [mao-godot.md](mao-godot.md) | `class_name Mao` |

Precisa do Godot 4.6 ou mais novo (`grab_focus(true)`, que foca sem desenhar o anel). Os sons no tema são do 4.8: em versão anterior, tire as duas linhas de `sons`.

## Ligar no projeto

A cola entre os arquivos, em um autoload que vem depois de `Telas`. Rodou à mão em um projeto do Godot 4.8 (30/12/2026); os testes automáticos não a cobrem, então conte como não executado aqui:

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
		pausa.botao("Opções", abrir_opcoes)
		pausa.botao("Apagar save", func(): Telas.perguntar("Apagar o save? Não dá para desfazer.", "Apagar", apagar_save))
		Telas.abrir(pausa)

func acabou() -> void: # a partida terminou
	var fim := TelaMenu.new()
	fim.botao("De novo", func():
		Telas.fechar_tudo()
		get_tree().reload_current_scene())
	Telas.abrir(fim, Telas.FIXA | Telas.SOZINHA) # abriu sem a pessoa pedir: ignora botão por 0,7 s, ou o último pulo aperta "De novo"

func abrir_opcoes() -> void:
	var t := TelaMenu.new()
	t.barra("Volume", [0, 100, 5], Opcoes.valores.volume, func(v): Opcoes.mudar(&"volume", v))
	t.barra("Tamanho da interface", [80, 150, 10], Opcoes.valores.interface, func(v): Opcoes.mudar(&"interface", v))
	t.chave("Tela cheia", Opcoes.valores.tela_cheia, func(v): Opcoes.mudar(&"tela_cheia", v))
	t.botao("Voltar", Telas.voltar)
	t.tree_exiting.connect(Opcoes.salvar) # por B, por Start ou pelo botão
	Telas.abrir(t)

var itens := ["Espada", "Poção", "Mapa"]
var na_mao := -1

func abrir_mochila() -> void:
	var t := TelaMenu.new()
	var grade := ListaLonga.new()
	grade.colunas = 5 # 1, o valor de fábrica, para loja e lista de saves
	t.encher(grade) # e não t.coluna.add_child(): a lista precisa de altura
	t.botao("Voltar", Telas.voltar)
	Telas.abrir(t)
	na_mao = -1
	var desenhar := func(): grade.montar(itens.size(), func(): return Button.new(), func(casa: Button, i: int, marcada: bool):
		casa.text = itens[i]
		casa.modulate = Color.ORANGE if i == na_mao else Color.WHITE if marcada else Color.DARK_GRAY)
	grade.escolhido.connect(func(i: int): # A pega, o direcional leva, A solta: serve a controle, dedo e mouse
		if na_mao < 0:
			na_mao = i
		else:
			var fica = itens[i]
			itens[i] = itens[na_mao]
			itens[na_mao] = fica
			na_mao = -1
		desenhar.call())
	desenhar.call()

func apagar_save() -> void:
	pass
```

Tela montada no editor também serve: qualquer `Control` com botões, escondido na cena, passado para `Telas.abrir(no)`. A pilha faz a tela funcionar com o jogo pausado, e só apaga ao fechar a que chegou sem pai, como a de cima.

## Pilha de telas (testado em `demo/teste.gd`)

```gdscript demo/pilha.gd#pilha
extends CanvasLayer
# Autoload "Telas". Só a tela de cima responde. Pausa, foco, cursor e trava do jogo saem da pilha, e não de cada tela.

signal mudou # abriu, fechou ou trocou a tela de cima
signal aparelho_mudou(qual: StringName) # troque os ícones de botão aqui
signal pediu_pausa(tela: Control) # B, Esc ou Start na tela FIXA. Na mesa de um jogo de cartas, abra a pausa aqui, se a tela for ela: a de fim também é FIXA

enum { SOBRE = 1, FIXA = 2, SEM_PAUSA = 4, SOZINHA = 8 } # janela por cima da outra; tela que não fecha com B; menu de jogo em rede; tela que abre sem a pessoa pedir, como a de fim
const DIRECOES: Array[StringName] = [&"ui_up", &"ui_down", &"ui_left", &"ui_right", &"ui_page_up", &"ui_page_down"]
const ATRASO := 0.4 # s segurando o direcional até começar a repetir
const CADA := 0.1 # s entre repetições
const ESPERA := 700 # ms em que a tela SOZINHA ignora botão, toque e clique: senão o último pulo aperta "De novo"

var aparelho := &"teclado" # "teclado", "controle", "mouse" ou "toque"
var livre := true # o jogo só lê a entrada quando for true. Com SEM_PAUSA, é a única trava
var fecham: Array[StringName] = [&"ui_cancel"] # acrescente a ação de pausa do seu jogo: Start abre e Start fecha
var cancelar := "Cancelar" # o botão seguro das perguntas. Com traduções, a chave do arquivo de textos
var prende_mouse := false # true em jogo de tiro: o cursor volta a ficar preso quando os menus fecham
var _pilha: Array[Dictionary] = []
var _segurando := &""
var _espera := 0.0
var _andou := 0.0
var _abriu_em := -1

func _ready() -> void:
	process_mode = PROCESS_MODE_ALWAYS # os menus funcionam com o jogo pausado
	layer = 50
	for par in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B], ["ui_page_up", JOY_BUTTON_LEFT_SHOULDER], ["ui_page_down", JOY_BUTTON_RIGHT_SHOULDER]]: # de fábrica, só teclado
		var botao := InputEventJoypadButton.new()
		botao.button_index = par[1]
		botao.device = -1
		InputMap.action_add_event(par[0], botao)

# Tela que já está na cena é só escondida ao fechar. Tela criada na hora, ainda sem pai, entra aqui e é apagada ao fechar.
func abrir(tela: Control, modo := 0) -> void:
	_lembrar()
	if _pilha.is_empty():
		for a in fecham + [&"ui_accept"]:
			Input.action_release(a) # o Espaço do pulo, preso desde antes da pausa, é do jogo: sem isto, a volta espera a pessoa soltá-lo
	var criada := tela.get_parent() == null
	if criada:
		add_child(tela)
	tela.move_to_front()
	_abriu_em = Engine.get_process_frames()
	_pilha.append({tela = tela, modo = modo, criada = criada, desde = Time.get_ticks_msec(), onde = null, nao = Callable(), processo = tela.process_mode, z = tela.z_index})
	tela.z_index = 10 * (_pilha.size() - 1) # senão o aviso e o número de dano com z_index, na tela de baixo, aparecem por cima desta
	tela.process_mode = PROCESS_MODE_ALWAYS # tela da cena para junto com o jogo: o foco andaria, e nenhum botão apertaria
	_atualizar()

func voltar() -> void:
	if _pilha.is_empty():
		return
	if _pilha.back().modo & FIXA:
		pediu_pausa.emit(_pilha.back().tela)
		return
	var c: Dictionary = _pilha.pop_back()
	_tirar(c)
	_atualizar()
	if c.nao.is_valid():
		c.nao.call()

func fechar_tudo() -> void: # "Continuar" na pausa, "Jogar" no título (fecha até a tela FIXA) e antes de trocar de cena
	var fechadas := _pilha.duplicate()
	_pilha.clear()
	fechadas.map(_tirar)
	_atualizar()
	for c in fechadas:
		if c.nao.is_valid():
			c.nao.call() # pergunta aberta conta como cancelada

func _tirar(c: Dictionary) -> void:
	c.tela.hide()
	c.tela.process_mode = c.processo
	c.tela.z_index = c.z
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
	if _pilha.back().modo & SOZINHA and Time.get_ticks_msec() - _pilha.back().desde < ESPERA:
		get_viewport().set_input_as_handled()
		return
	var dono := _lembrar()
	if dono == null and (evento.is_action_pressed(&"ui_accept") or DIRECOES.any(func(a): return evento.is_action_pressed(a))):
		_focar(_pilha.back()) # o botão com foco sumiu, ou a pessoa clicou no vazio: sem isto o controle fica sem saída
		get_viewport().set_input_as_handled()
	if evento is InputEventMouseMotion and evento.button_mask == 0 and not (dono is LineEdit or dono is TextEdit): # um destaque só: o foco acompanha o mouse, menos no meio de um arrasto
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
	var dono := get_viewport().gui_get_focus_owner()
	if (dono is HSlider or dono is TabBar) and direcao in [&"ui_left", &"ui_right"]:
		direcao = &"" # estes dois já repetem de lado por conta própria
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

- `Telas.abrir(titulo, Telas.FIXA | Telas.SEM_PAUSA)`: tela de título, que B não fecha. O botão "Jogar" chama `Telas.fechar_tudo`.
- `Telas.abrir(menu, Telas.SEM_PAUSA)`: jogo em rede, que não para. O personagem então lê `if not Telas.livre: return` antes de qualquer entrada.
- `Telas.abrir(fim, Telas.FIXA | Telas.SOZINHA)`: tela que abre sem a pessoa pedir. Sem `SOZINHA`, medido: um A e um clique a mais recomeçaram a partida duas vezes.
- `Telas.pediu_pausa` avisa B, Esc ou Start em tela `FIXA`: na mesa de um jogo de cartas, abra a pausa ali. Olhe qual tela veio no sinal: sem isso, medido, o B na tela de fim abriu a pausa por cima dela.
- `Telas.aparelho_mudou` troca os ícones de botão. Teclado e mouse são o mesmo conjunto de ícones.
- `Telas.cancelar` é o texto do botão seguro: com traduções, ponha a chave (`localization`).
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
	var seguro := Button.new()
	seguro.text = cancelar
	seguro.pressed.connect(voltar)
	var fazer := Button.new()
	fazer.text = verbo
	fazer.theme_type_variation = &"BotaoPerigo"
	veu.add_child(meio)
	meio.add_child(painel)
	painel.add_child(coluna)
	for no: Control in [texto, seguro, fazer]:
		coluna.add_child(no)
	abrir(veu, SOBRE)
	_pilha.back().nao = nao
	fazer.pressed.connect(func():
		_pilha.back().nao = Callable()
		voltar()
		sim.call())
	for resta in range(prazo, 0, -1):
		seguro.text = "%s (%d)" % [tr(cancelar), resta]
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
	_rolagem.scroll_deadzone = 12 # o dedo treme: sem folga, 1 pixel vira rolagem e cancela o aperto do botão
	add_child(_rolagem)
	coluna.size_flags_horizontal = SIZE_EXPAND | SIZE_SHRINK_CENTER # no ultrawide, fica no centro em vez de esticar 3440 pixels
	coluna.size_flags_vertical = SIZE_EXPAND | SIZE_SHRINK_CENTER
	_rolagem.add_child(coluna)
	resized.connect(_ajustar)

func _ajustar() -> void:
	coluna.custom_minimum_size.x = minf(LARGURA, size.x - 48.0 - 12.0) # 12 da barra de rolagem

func botao(texto: String, ao_apertar: Callable) -> Button:
	var b := Button.new()
	b.pressed.connect(ao_apertar)
	return _por(b, texto)

# Liga e desliga: tela cheia, legenda, vibração.
func chave(texto: String, ligada: bool, ao_mudar: Callable) -> CheckButton:
	var b := CheckButton.new()
	b.button_pressed = ligada
	b.toggled.connect(ao_mudar)
	return _por(b, texto)

func _por(b: Button, texto: String) -> Button:
	b.text = texto
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART # outro idioma, ou letra maior: quebra a linha em vez de cortar
	b.custom_minimum_size.y = 48.0
	b.mouse_filter = MOUSE_FILTER_PASS # senão o dedo que começa em cima de um botão não rola a tela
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
	b.mouse_filter = MOUSE_FILTER_PASS
	b.scrollable = false # a roda do mouse rola a tela, e não o volume que estiver embaixo dela
	b.value_changed.connect(ao_mudar)
	b.draw.connect(func(): # o HSlider não tem "focus" no tema: o anel é desenhado aqui
		if b.has_focus(true):
			b.draw_style_box(b.get_theme_stylebox("focus", "Button"), Rect2(Vector2.ZERO, b.size)))
	coluna.add_child(nome)
	coluna.add_child(b)
	return b

# Tela com lista longa: ela ocupa a altura que sobra e rola por dentro, e os botões que vierem depois ficam embaixo, sempre à vista.
func encher(lista: Control) -> void:
	coluna.reparent(self, false) # sai da rolagem: com uma dentro da outra, o dedo mexe nas duas
	_rolagem.hide()
	coluna.size_flags_vertical = SIZE_FILL
	lista.custom_minimum_size.y = 120.0 # uma lista não pede altura: solta na coluna, fica com zero, invisível e com o foco nela
	lista.size_flags_vertical = SIZE_EXPAND_FILL
	coluna.add_child(lista)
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
```

Uso:

- `lista.montar(itens.size(), func(): return LINHA.instantiate(), func(linha, i, marcada): ...)`. A função que preenche roda a cada rolagem: nada de carregar imagem nem ligar sinal ali.
- `linha.modulate`, ou uma variação do tema, mostra a `marcada`.
- `lista.escolhido` avisa o botão A, e o clique ou o toque quando a pessoa solta: arrastar o dedo só rola.
- L1 e R1 andam uma página, porque a pilha os liga a `ui_page_up` e `ui_page_down`. Item por item, 800 itens levam 80 s.
- Fora de `TelaMenu.encher()`, dê altura a ela: `size_flags_vertical = SIZE_EXPAND_FILL` ou `custom_minimum_size.y`.
- `lista.marcar(i)` logo depois de `montar` abre no item em que a pessoa estava. Mudou a quantidade? `montar` de novo, inclusive com zero.

O teste desce 600 itens com o direcional e confere que o texto da linha marcada é o do item entregue, que um empurrão do analógico anda um item só, que rolar com o mouse ou com o dedo não troca a escolha, que o próximo toque no direcional volta para ela e que a lista vazia solta o foco.

## Opções (testado em `demo/teste.gd`)

```gdscript demo/opcoes.gd#opcoes
class_name Opcoes
extends RefCounted
# Opções que valem na hora, sobrevivem ao fechar e aguentam arquivo velho ou editado à mão.

const PADRAO := { # chave: [padrão, mínimo, máximo]. Sem mínimo, vale qualquer valor do mesmo tipo
	volume = [80, 0, 100], interface = [100, 80, 150], sensibilidade = [1.0, 0.1, 3.0], tremor = [100, 0, 100], tela_cheia = [true], idioma = [""],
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
	if typeof(valor) != typeof(regra[0]) and not ((valor is float or valor is int) and (regra[0] is float or regra[0] is int)):
		return regra[0]
	if regra.size() < 3:
		return valor
	@warning_ignore("incompatible_ternary") # float ou int, conforme o padrão
	return clampf(valor, regra[1], regra[2]) if regra[0] is float else clampi(int(valor), regra[1], regra[2]) # padrão com ponto (1.0) guarda a parte quebrada
```

Chame `Opcoes.salvar()` ao sair da tela de opções, como em `abrir_opcoes()`, e em `NOTIFICATION_WM_CLOSE_REQUEST` e `NOTIFICATION_APPLICATION_PAUSED`. O padrão diz o tipo: `80` guarda inteiro, e `1.0` guarda a parte quebrada. Volume de 5 em 5: de 1 em 1, atravessar a barra leva uns 5 s com o direcional apertado.

## Conferir

- *Depurar → Monitores → Objetos → Nós*, com a lista de mil itens aberta: sobe umas 15 unidades, e não mil.
- Rode com `--resolution 390x844` e depois com `--resolution 1720x720`.
- *Projeto → Configurações → Internacionalização → Pseudolocalização*: textos maiores sem tradução pronta (veja `localization`).

## Só no Godot

- **O tema posto em `root` não chega aos menus** quando eles estão em um `CanvasLayer`: o botão fica com a letra 16 de fábrica, sem erro nenhum. Medido. Use `TemaJogo.usar()`, ou *Projeto → Configurações → GUI → Tema → Personalizado*.
- **Base fixa em celular em pé.** Com `canvas_items`, `expand` e 1280×720, a letra de 22 vira 6,7 pontos em 1170×2532. É o que `Escala` corrige. Em jogo 2D ela também aumenta o mundo: divida `Camera2D.zoom` por `content_scale_factor`.
- **O controle anda no menu e não confirma nem volta,** porque as ações `ui_accept` e `ui_cancel` vêm só com teclado. O `_ready()` da pilha resolve.
- **`ui_accept` já vem com o Espaço,** que também é o pulo. Quem pausa no ar, com ele preso, só receberia o jogo de volta ao soltá-lo. `abrir()` chama `Input.action_release()` nas ações do menu: a sua ação de pulo continua presa. Por isso o pulo usa uma ação sua, e nunca `ui_accept`.
- **Clicar no fundo do menu não tira o foco,** ao contrário do navegador (medido no 4.8). O que tira é o botão sumir.
- **`grab_focus()` no movimento do mouse rouba o foco no meio de um arrasto.** Só com `button_mask == 0`.
- **Segurar o direcional anda um botão só.** O Godot repete tecla, e não botão de controle: em 60 quadros com ele apertado, o foco não saiu do lugar. É o papel de `_repetir()`.
- **O tema de fábrica mostra o foco com um fio fino,** e o `HSlider` nem isso tem: ele só clareia. `TelaMenu.barra()` desenha o anel nele. O anel desta skill passou de 3:1 de contraste sobre branco, cinza, preto e a própria cor do anel.
- **Rolagem dentro de rolagem:** o dedo mexe nas duas, e focar a de dentro antes do primeiro layout dá `ERROR: Unable to make the control visible`. `encher()` tira a coluna da rolagem de fora.
- **Botão dentro de `ScrollContainer`** segura o dedo: com o `mouse_filter` de fábrica, arrastar a partir dele não rola. Use *Pass*, e `scroll_deadzone` em 12: com 0, o tremor do dedo cancela o aperto.
- **`is_action_pressed()` no analógico** responde a cada mudança do eixo: um empurrão andava 10 itens da lista. Para eixo, use `Input.is_action_just_pressed_by_event()`.
- **Tela montada em `_ready()` abre sem foco** se `grab_focus()` roda antes de o nó entrar na árvore. `Telas.abrir()` põe na árvore primeiro.
- **`Button.disabled` continua recebendo foco,** o que é bom: mostre o motivo em um `Label` quando ele for focado.
