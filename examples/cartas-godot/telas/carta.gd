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
			if alvo != Vector2.INF and _peguei != Vector2.INF and _peguei.y - evento.position.y > 70 * scale.y:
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
		sobe = 12.0 * escala
		if _peguei != Vector2.INF:
			sobe = maxf(sobe, _peguei.y - get_local_mouse_position().y)
	z_index = 1 if marcada else 0
	var grande := escala
	if marcada: # no celular, a carta marcada na mão cresce até dar para ler
		grande = escala * 1.06 if escala > 0.9 else 0.98 if alvo != Vector2.INF else escala * 1.2
	_folha.scale = _folha.scale.lerp(Vector2.ONE * grande, perto)
	_folha.position.y = lerpf(_folha.position.y, TAMANHO.y * (escala - 1) - sobe, perto)
	_folha.rotation = lerpf(_folha.rotation, 0.0 if marcada else sin(Time.get_ticks_msec() * 0.0012 + position.x) * 0.012, perto)
	_raios.scale = Vector2.ONE * (1.0 + 0.03 * sin(Time.get_ticks_msec() * 0.006))

func _desenhar_raios() -> void:
	for k in 30:
		var v := Vector2.from_angle(TAU * k / 30)
		var borda := TAMANHO / 2 + v * minf(TAMANHO.x / 2 / maxf(absf(v.x), 0.01), TAMANHO.y / 2 / maxf(absf(v.y), 0.01))
		Gravura.talho(_raios, borda - v * 6, borda + v * (19 if k % 2 else 12), 8, Color("fff6df"))

func _desenhar() -> void:
	var def: Dictionary = Peleja.dados.cartas[nome]
	var papel: Color = Tema.RIMAS[def.rima]
	if not paga:
		papel = papel.lerp(Color("77695a"), 0.62)
	if has_focus(true): # anel de quem joga sem mouse
		_folha.draw_rect(Rect2(Vector2.ZERO, TAMANHO).grow(6), Color("fff2c9"))
	Gravura.folheto(_folha, Rect2(Vector2.ZERO, TAMANHO), papel)
	_folha.draw_rect(Rect2(10, 42, 136, 98), papel.lightened(0.5))
	Gravura.quadro(_folha, Rect2(10, 42, 136, 98), Gravura.TINTA, 2.0)
	_folha.draw_set_transform(Vector2(78, 91))
	Gravura.desenhar(_folha, Gravura.dados.cartas[nome], [papel])
	_folha.draw_set_transform(Vector2.ZERO)
	_titulo(def.rima)
	_folha.draw_circle(Vector2(15, 17), 19, Gravura.PAPEL, true, -1.0, true)
	_folha.draw_circle(Vector2(15, 17), 16.5, Gravura.TINTA if paga else Tema.SANGUE, true, -1.0, true)
	_folha.draw_string(Tema.cartaz, Vector2(-1, 25), str(def.custo), HORIZONTAL_ALIGNMENT_CENTER, 32, 22, Gravura.PAPEL)
	_linhas(def)

## O nome, com a terminação que rima em negativo. É ela que ensina o jogo.
func _titulo(som: String) -> void:
	var texto := tr("CARTA_" + nome.to_upper()).to_upper()
	var fim := tr("RIMA_" + som.to_upper()).to_upper() if som else ""
	var tamanho := 19
	while Tema.mede(Tema.cartaz, texto, tamanho) > 110:
		tamanho -= 1
	var comeco: float = Tema.mede(Tema.cartaz, texto.trim_suffix(fim), tamanho)
	var resto: float = Tema.mede(Tema.cartaz, fim, tamanho)
	var p := Vector2(90 - (comeco + resto) / 2, 23 + tamanho * 0.36)
	_folha.draw_string(Tema.cartaz, p, texto.trim_suffix(fim), HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho, Gravura.TINTA)
	if fim:
		_folha.draw_rect(Rect2(p.x + comeco, 11, resto + 6, 24), Gravura.TINTA)
		_folha.draw_string(Tema.cartaz, p + Vector2(comeco + 3, 0), fim, HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho, Tema.RIMAS[som].lightened(0.25))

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
		_frase(linhas[k][0], linhas[k][1], Vector2(TAMANHO.x / 2, y + alturas[k] * 0.76), 28 if linhas.size() == 1 else 22)
		y += alturas[k]

## "{n} de dano" com o número grande. Quem decide onde o número cai na frase é a tradução. dobrou: número em negativo.
func _frase(texto: String, n: Variant, centro: Vector2, grande: int) -> void:
	var dobrou: bool = lido.get("rimou", false)
	var tamanho := 14
	var partes := texto.split("{n}") if n != null else PackedStringArray([texto])
	var numero := str(n) if n != null else ""
	var folga := 6.0 if dobrou and n != null else 0.0
	var do_numero := Tema.mede(Tema.cartaz, numero, grande) + folga * 2
	while Tema.mede(Tema.letra, "".join(partes), tamanho) + do_numero > TAMANHO.x - 26 and tamanho > 8:
		tamanho -= 1
	var x := centro.x - (Tema.mede(Tema.letra, "".join(partes), tamanho) + do_numero) / 2
	for k in partes.size():
		_folha.draw_string(Tema.letra, Vector2(x, centro.y), partes[k], HORIZONTAL_ALIGNMENT_LEFT, -1, tamanho, Gravura.TINTA)
		x += Tema.mede(Tema.letra, partes[k], tamanho)
		if k == 0 and n != null:
			if folga:
				_folha.draw_rect(Rect2(x + 1, centro.y - grande * 0.86, do_numero - 2, grande * 1.06), Gravura.TINTA)
			_folha.draw_string(Tema.cartaz, Vector2(x + folga, centro.y), numero, HORIZONTAL_ALIGNMENT_LEFT, -1, grande, Gravura.PAPEL if folga else Gravura.TINTA)
			x += do_numero
