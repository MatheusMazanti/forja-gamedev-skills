class_name Carta
extends BaseButton
## Um folheto de cordel: serve na mão, no prêmio e na lista do baralho. O retângulo do botão fica parado; quem sobe e cresce é a folha.
## Mouse e controle: marcar mostra, apertar canta. Toque: o primeiro toque mostra, o segundo canta, e arrastar para cima também.

signal cantada

const TAMANHO := Vector2(156, 216)

var nome := ""
var lido := {} # de Peleja.ler(): {"rimou", "n"}. Vazio, valem os números dos dados
var paga := true # o fôlego dá?
var alvo := Vector2.INF # na mão, onde ela quer estar. INF: quem manda é o contêiner
var _folha := Control.new()
var _raios := Control.new()
var _nova := false # acabou de ser marcada: no toque, este aperto só mostra
var _peguei := Vector2.INF

func _init(qual: String, escala := 1.0) -> void:
	nome = qual
	custom_minimum_size = TAMANHO * escala
	size = custom_minimum_size
	focus_mode = FOCUS_ALL
	mouse_filter = MOUSE_FILTER_PASS
	for no: Control in [_raios, _folha]:
		no.mouse_filter = MOUSE_FILTER_IGNORE
		no.size = TAMANHO
		no.pivot_offset = Vector2(TAMANHO.x / 2, TAMANHO.y)
		no.scale = Vector2.ONE * escala
		no.position = Vector2(TAMANHO.x * (escala - 1) / 2, TAMANHO.y * (escala - 1))
	add_child(_folha)
	_folha.add_child(_raios)
	_raios.show_behind_parent = true
	_raios.draw.connect(_desenhar_raios)
	_raios.scale = Vector2.ONE
	_raios.position = Vector2.ZERO
	_raios.pivot_offset = TAMANHO / 2
	_folha.draw.connect(_desenhar)
	focus_entered.connect(func(): _nova = true)
	pressed.connect(func():
		if Telas.aparelho != &"toque" or not _nova:
			cantada.emit())

func mostrar(numeros: Dictionary, da_para_pagar: bool) -> void:
	lido = numeros
	paga = da_para_pagar
	_raios.visible = paga and lido.get("rimou", false)
	_folha.queue_redraw()

func _gui_input(evento: InputEvent) -> void:
	if evento is InputEventMouseButton and evento.button_index == MOUSE_BUTTON_LEFT:
		if evento.pressed:
			_peguei = evento.position
		else:
			if _peguei != Vector2.INF and _peguei.y - evento.position.y > 70 * scale.y:
				cantada.emit()
			_peguei = Vector2.INF
			set_deferred("_nova", false) # depois do sinal pressed deste mesmo aperto

func _process(dt: float) -> void:
	var perto := 1.0 - exp(-14.0 * dt) # a mesma curva a 30 ou a 144 quadros
	if alvo != Vector2.INF:
		position = position.lerp(alvo, perto)
	var escala := custom_minimum_size.y / TAMANHO.y
	var marcada := has_focus()
	var sobe := 0.0
	if marcada:
		sobe = 26.0 * escala
		if _peguei != Vector2.INF:
			sobe = maxf(sobe, _peguei.y - get_local_mouse_position().y)
	z_index = 1 if marcada else 0
	var grande := maxf(escala * 1.08, 1.0) if marcada else escala # no celular, a carta marcada cresce até dar para ler
	_folha.scale = _folha.scale.lerp(Vector2.ONE * grande, perto)
	_folha.position.y = lerpf(_folha.position.y, TAMANHO.y * (escala - 1) - sobe, perto)
	_folha.rotation = lerpf(_folha.rotation, 0.0 if marcada else sin(Time.get_ticks_msec() * 0.0012 + position.x) * 0.012, perto)
	_raios.scale = Vector2.ONE * (1.0 + 0.03 * sin(Time.get_ticks_msec() * 0.006))

func _desenhar_raios() -> void:
	for k in 30:
		var v := Vector2.from_angle(TAU * k / 30)
		var borda := TAMANHO / 2 + v * minf(TAMANHO.x / 2 / maxf(absf(v.x), 0.01), TAMANHO.y / 2 / maxf(absf(v.y), 0.01))
		Gravura.talho(_raios, borda - v * 6, borda + v * (26 if k % 2 else 16), 8, Color("fff6df"))

func _desenhar() -> void:
	var def: Dictionary = Peleja.dados.cartas[nome]
	var papel: Color = Tema.RIMAS[def.rima]
	if not paga:
		papel = papel.lerp(Color("77695a"), 0.62)
	if has_focus(true): # anel de quem joga sem mouse
		_folha.draw_rect(Rect2(Vector2.ZERO, TAMANHO).grow(6), Color("fff2c9"))
	Gravura.folheto(_folha, Rect2(Vector2.ZERO, TAMANHO), papel)
	_folha.draw_rect(Rect2(10, 42, 136, 98), papel.lightened(0.5))
	_folha.draw_rect(Rect2(10, 42, 136, 98), Gravura.TINTA, false, 2.0)
	_folha.draw_set_transform(Vector2(78, 91))
	Gravura.desenhar(_folha, Icones.CARTAS[nome], [papel])
	_folha.draw_set_transform(Vector2.ZERO)
	titulo(_folha, nome, Rect2(34, 10, 116, 26), 19)
	_folha.draw_circle(Vector2(15, 17), 19, Gravura.PAPEL, true, -1.0, true)
	_folha.draw_circle(Vector2(15, 17), 16.5, Gravura.TINTA if paga else Tema.SANGUE, true, -1.0, true)
	_folha.draw_string(Tema.cartaz, Vector2(-1, 25), str(def.custo), HORIZONTAL_ALIGNMENT_CENTER, 32, 22, Gravura.PAPEL)
	_linhas(def)

## O nome, com a terminação que rima marcada em tinta. É ela que ensina o jogo.
static func titulo(c: CanvasItem, carta: String, r: Rect2, tamanho: int) -> void:
	var texto := c.tr("CARTA_" + carta.to_upper()).to_upper()
	var som: String = Peleja.dados.cartas[carta].rima
	var fim := c.tr("RIMA_" + som.to_upper()).to_upper() if som else ""
	var comeco := texto.trim_suffix(fim)
	while Tema.cartaz.get_string_size(texto, 0, -1, tamanho).x > r.size.x - 6:
		tamanho -= 1
	var largo := Tema.cartaz.get_string_size(comeco, 0, -1, tamanho).x
	var resto := Tema.cartaz.get_string_size(fim, 0, -1, tamanho).x
	var p := Vector2(r.position.x + (r.size.x - largo - resto - 4) / 2, r.get_center().y + tamanho * 0.36)
	c.draw_string(Tema.cartaz, p, comeco, HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho, Gravura.TINTA)
	if fim:
		c.draw_rect(Rect2(p.x + largo, r.position.y + 1, resto + 6, r.size.y - 2), Gravura.TINTA)
		c.draw_string(Tema.cartaz, p + Vector2(largo + 3, 0), fim, HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho, Tema.RIMAS[som].lightened(0.25))

func _linhas(def: Dictionary) -> void:
	var linhas := [] # [texto, número ou null]
	for k: int in def.faz.size():
		var x: Dictionary = def.faz[k]
		linhas.append([tr("EF_" + x.tipo.to_upper()), lido.n[k] if lido else x.n])
		if x.has("golpes"):
			linhas.append([tr("VEZES").format({"n": x.golpes}), null])
		if x.has("por_verso"):
			linhas.append([tr("POR_VERSO").format({"n": x.n}), null])
	if def.rima == "":
		linhas.append([tr("NAO_RIMA"), null])
	if def.has("some"):
		linhas.append([tr("UMA_VEZ"), null])
	var alturas := linhas.map(func(l): return 18.0 if l[1] == null else 32.0 if linhas.size() == 1 else 27.0)
	var y: float = 176 - alturas.reduce(func(a, b): return a + b) / 2
	for k in linhas.size():
		frase(_folha, linhas[k][0], linhas[k][1], Vector2(TAMANHO.x / 2, y + alturas[k] * 0.76), 14, 28 if linhas.size() == 1 else 22, Gravura.TINTA, lido.get("rimou", false), TAMANHO.x - 14)
		y += alturas[k]

## "{n} de dano" com o número grande. Quem decide onde o número cai na frase é a tradução. dobrou: número em negativo.
static func frase(c: CanvasItem, texto: String, n: Variant, centro: Vector2, tamanho: int, grande: int, cor: Color, dobrou: bool, largura: float) -> void:
	var partes := texto.split("{n}") if n != null else PackedStringArray([texto])
	var numero := str(n) if n != null else ""
	var ln := Tema.cartaz.get_string_size(numero, 0, -1, grande).x if n != null else 0.0
	var mede := func(t: int) -> Array: return Array(partes).map(func(s): return Tema.letra.get_string_size(s, 0, -1, t).x)
	while mede.call(tamanho).reduce(func(a, b): return a + b) + ln > largura and tamanho > 8:
		tamanho -= 1
	var ls: Array = mede.call(tamanho)
	var x: float = centro.x - (ls.reduce(func(a, b): return a + b) + ln) / 2
	for k in partes.size():
		c.draw_string(Tema.letra, Vector2(x, centro.y), partes[k], HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho, cor)
		x += ls[k]
		if k == 0 and n != null:
			if dobrou:
				c.draw_rect(Rect2(x - 5, centro.y - grande * 0.86, ln + 9, grande * 1.06), cor)
			c.draw_string(Tema.cartaz, Vector2(x, centro.y), numero, HORIZONTAL_ALIGNMENT_LEFT, -1, grande, Gravura.PAPEL if dobrou else cor)
			x += ln
