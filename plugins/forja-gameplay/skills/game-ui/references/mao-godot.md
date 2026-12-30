# Mão de cartas e tabuleiro no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: uma mão jogada com eventos de dedo, mouse e controle, deitada em 844×390 e em pé em 390×844.

Use com a pilha de [godot.md](godot.md): a mesa é a tela de baixo, `FIXA | SEM_PAUSA`, e foco, setas, repetição e aparelho vêm de lá. Copie [demo/mao.gd](../demo/mao.gd).

| Aparelho | Ver a carta | Usar | Desistir |
|---|---|---|---|
| mouse | passar por cima | clique, ou arrastar para fora da mão | soltar em cima da mão |
| dedo | um toque, ou escorregar de lado | outro toque, ou arrastar para fora da mão | soltar em cima da mão |
| controle e teclado | direcional ou setas | A, Enter ou Espaço | – |

## Ligar na mesa

`estado`, `abrir_pausa` e `CENA_DA_CARTA` são do seu jogo. Rodou à mão em um projeto do Godot 4.8 (30/12/2026); os testes automáticos não cobrem esta cola, então conte como não executado aqui:

```gdscript
extends Control # a mesa: $Mao no rodapé, $Passar, $Previa em cima e $Lobo, o alvo

func _ready() -> void:
	$Mao.vazia = $Passar
	$Mao.mostrou.connect(func(folha): $Previa.text = estado.o_que_faz(folha.id)) # sem isto, no toque ninguém sabe o que a carta faz antes de usar
	$Mao.usou.connect(_usou)
	Telas.pediu_pausa.connect(func(tela): if tela == self: abrir_pausa()) # B, Esc e Start. A tela de fim também é FIXA e pede a pausa
	Telas.abrir.call_deferred(self, Telas.FIXA | Telas.SEM_PAUSA) # no _ready(), o pai ainda está ocupado, e abrir() daria erro

func comprar(id: String) -> void:
	var folha := CENA_DA_CARTA.instantiate() # desenhada em 156 x 216
	folha.id = id
	$Mao.por(folha)

func _usou(folha: Control, onde: Vector2) -> void: # onde é Vector2.INF quando ninguém arrastou
	var alvo := "lobo" if $Lobo.get_global_rect().has_point(onde) else ""
	if not estado.jogar(folha.id, alvo): # sem energia, alvo errado: ela volta sozinha para a mão
		return
	$Mao.tirar(folha) # a folha fica na mesa, no mesmo lugar, só como desenho
	var voa := create_tween()
	voa.tween_property(folha, "global_position", $Lobo.global_position, 0.2)
	voa.tween_callback(folha.queue_free)
```

- `$Mao` ancorado embaixo (*Bottom Wide*), com *Grow Vertical* para cima: a altura sai de `custom_minimum_size`, que a mão ajusta quando a tela muda.
- Todo `Control` dentro da folha com *Mouse Filter* em *Ignore*: um `Label` em *Stop* engole o toque.
- A prévia fica em cima da tela: embaixo, o dedo e a carta marcada a cobrem.
- `$Mao` antes dos outros botões na árvore, e as primeiras cartas compradas no `_ready()`: o foco nasce no primeiro, e o controle já começa na carta.

## A mão (testado em `demo/teste.gd`)

```gdscript demo/mao.gd#mao
class_name Mao
extends Control
# Mão de cartas, jogada com mouse, dedo, controle e teclado. Fica no rodapé da tela, com a largura que ela pode usar: a altura sai daqui.
# Cada carta é uma casa, que fica parada e recebe o foco, com a folha dentro, que é o seu desenho. Só a folha sobe e cresce:
# se a casa subisse junto, o mouse ficaria embaixo dela, a carta desceria, e a tela piscaria.

signal mostrou(folha: Control) # a marcada mudou: escreva o que ela vai fazer
signal usou(folha: Control, onde: Vector2) # confirmou. onde: o ponto em que a soltaram, ou Vector2.INF com clique, segundo toque, A e Enter

const CARTA := Vector2(156, 216) # o tamanho em que a folha foi desenhada, que é o da marcada
const TREME := 12.0 # o dedo treme: menos que isto não é arrastar
var vazia: Control # quem fica com o foco quando a mão acaba: o botão de passar a vez
var _k := 1.0
var _vista: Control # a casa que o primeiro toque mostrou
var _pega: Control
var _de := Vector2.ZERO # onde o dedo encostou
var _andou := Vector2.ZERO
var _levando := false
var _passou := false
var _anel := Panel.new()

func _ready() -> void:
	_anel.mouse_filter = MOUSE_FILTER_IGNORE
	_anel.size = CARTA
	_anel.pivot_offset = Vector2(CARTA.x / 2, CARTA.y)
	_anel.z_index = 2
	add_child(_anel, false, INTERNAL_MODE_FRONT) # fora da conta de get_children()
	resized.connect(_arrumar)
	get_viewport().size_changed.connect(_arrumar)

# Onde fica cada carta. A mão toma no máximo 40% da altura da tela, e as cartas se cobrem quando não cabem na largura.
static func leque(quantas: int, largura: float, tela: float) -> Dictionary:
	var k := minf(1.0, tela * 0.4 / CARTA.y)
	var passo := minf(CARTA.x * k * 1.05, (largura - CARTA.x * k) / maxi(1, quantas - 1))
	return {k = k, passo = passo, de = (largura - CARTA.x * k - passo * (quantas - 1)) / 2.0}

# Casa de tabuleiro, inimigo, item de loja: a mesma regra em um botão comum. No dedo, o primeiro toque mostra, e o segundo usa.
static func em_dois(botao: BaseButton, mostrar: Callable, usar: Callable) -> void:
	var toque := {dedo = false, vista = false}
	botao.focus_entered.connect(mostrar)
	botao.focus_exited.connect(func(): toque.vista = false)
	botao.gui_input.connect(func(e: InputEvent): # o dedo chega como toque e, se for o primeiro, também disfarçado de mouse
		toque.dedo = e is InputEventScreenTouch or e is InputEventScreenDrag or (e is InputEventMouse and e.device == InputEvent.DEVICE_ID_EMULATION))
	botao.pressed.connect(func():
		if toque.dedo and not toque.vista:
			toque.vista = true
		else:
			usar.call())

func por(folha: Control) -> void:
	var casa := Control.new()
	casa.focus_mode = FOCUS_ALL
	casa.gui_input.connect(_ao_mexer.bind(casa))
	casa.focus_entered.connect(func(): mostrou.emit(folha))
	casa.focus_exited.connect(func(): _vista = null)
	folha.mouse_filter = MOUSE_FILTER_IGNORE # os filhos dela também: quem ouve é a casa
	folha.size = CARTA
	folha.pivot_offset = Vector2(CARTA.x / 2, CARTA.y)
	casa.add_child(folha)
	add_child(casa)
	_arrumar()
	if get_child_count() == 1 and vazia != null and vazia.has_focus(): # a mão nova: quem passou a vez está no botão, e o segundo A passaria de novo
		casa.grab_focus(not vazia.has_focus(true))

# A jogada valeu: tire a carta na hora, e a vizinha fica com o foco. A folha volta para a tela, no mesmo lugar, só como desenho: anime e apague.
# Botão que ainda anima aceita o segundo toque, e a carta é usada duas vezes.
func tirar(folha: Control) -> void:
	var casa: Control = folha.get_parent()
	var lugar := casa.get_index()
	var tinha := casa.has_focus()
	var com_anel := casa.has_focus(true)
	folha.reparent(get_parent())
	remove_child(casa)
	casa.queue_free()
	_arrumar()
	var proximo: Control = get_child(mini(lugar, get_child_count() - 1)) if get_child_count() > 0 else vazia
	if tinha:
		proximo.grab_focus(not com_anel)

func _arrumar() -> void:
	var l := leque(get_child_count(), size.x, get_viewport_rect().size.y)
	_k = l.k
	custom_minimum_size.y = CARTA.y * _k
	for casa: Control in get_children():
		casa.size = CARTA * _k
		casa.position = Vector2(l.de + l.passo * casa.get_index(), size.y - casa.size.y)

func _ao_mexer(e: InputEvent, casa: Control) -> void:
	if e.is_action_pressed(&"ui_accept"):
		accept_event()
		usou.emit(casa.get_child(0), Vector2.INF)
	elif e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			_pega = casa
			_de = casa.global_position + e.position
			casa.grab_focus(true)
		else:
			_soltar(casa.global_position + e.position, e.device == InputEvent.DEVICE_ID_EMULATION, e.canceled)
	elif e is InputEventMouseMotion and _pega != null:
		_mover(casa.global_position + e.position)

func _mover(onde: Vector2) -> void:
	_andou = onde - _de
	_levando = _levando or (_andou.y < -TREME and -_andou.y > absf(_andou.x))
	if _levando:
		return
	var outra := _pega # escorregar de lado passa de carta em carta: a faixa à vista pode ser mais fina que o dedo
	for casa: Control in get_children():
		if casa.global_position.x <= onde.x:
			outra = casa
	if outra != _pega:
		_pega = outra
		_de.x = onde.x
		_passou = true
		outra.grab_focus(true)

func _soltar(onde: Vector2, foi_dedo: bool, tomado: bool) -> void:
	var casa := _pega
	var levou := _levando
	var passou := _passou
	_pega = null
	_levando = false
	_passou = false
	if casa == null or tomado or (levou and onde.y >= global_position.y): # o sistema tomou o dedo, ou a pessoa desistiu e soltou em cima da mão
		return
	if levou:
		usou.emit(casa.get_child(0), onde)
	elif foi_dedo and (passou or _vista != casa):
		_vista = casa # o dedo não passa por cima: o primeiro toque mostra, e o segundo confirma
	elif not passou:
		usou.emit(casa.get_child(0), Vector2.INF)

func _process(dt: float) -> void:
	var perto := 1.0 - exp(-20.0 * dt) # a mesma curva a 30 ou a 144 quadros
	_anel.hide()
	for casa: Control in get_children():
		var folha: Control = casa.get_child(0)
		var marcada := casa == _pega or (_pega == null and casa.has_focus())
		var lugar := Vector2((casa.size.x - CARTA.x) / 2, casa.size.y - CARTA.y)
		folha.z_index = int(marcada)
		folha.scale = folha.scale.lerp(Vector2.ONE * (1.05 if marcada else _k), perto)
		folha.position = lugar + _andou if _levando and marcada else folha.position.lerp(lugar, perto)
		if casa.has_focus(true): # só com controle e teclado
			_anel.show()
			_anel.add_theme_stylebox_override("panel", get_theme_stylebox("focus", "Button"))
			_anel.scale = folha.scale
			_anel.global_position = folha.global_position
```

**Tabuleiro, inimigo, item de loja:** `Mao.em_dois($Casa, mostrar, usar)` dá a mesma regra a qualquer botão: no dedo, o primeiro toque mostra, e o segundo usa; com mouse e controle, marcar mostra e um aperto usa.

## Só no Godot

- **O dedo chega duas vezes ao mesmo `Control`:** como `InputEventScreenTouch` e disfarçado de mouse, com `device` igual a `InputEvent.DEVICE_ID_EMULATION`. `mao.gd` escuta o segundo, e é pelo `device` que sabe que foi dedo.
- **`z_index` muda o desenho, e não quem recebe o toque.** A marcada aparece por cima, e a faixa da vizinha continua respondendo.
- **Só o primeiro dedo vira mouse.** Com um na carta, o segundo não pega outra.
- **`Control.scale` dentro de um `Container`** volta a 1 a cada arrumação. Por isso `Mao` é um `Control` que arruma as casas por conta própria.
