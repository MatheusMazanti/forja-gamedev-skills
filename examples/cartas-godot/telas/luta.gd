class_name Luta
extends Control
## A tela da peleja. Ela não decide nada: manda o comando para Peleja, recebe a lista de fatos pronta e conta um de cada vez.

signal acabou
signal mudou # depois de cada comando: hora de salvar
signal pausa

var peleja: Peleja
var visto: Dictionary # o estado que está na tela. Só anda quando um fato termina
var _fila: Array[Dictionary] = []
var _falta := 0.0
var _mao := {} # número da cópia -> Carta
var _cenario := Cenario.new()
var _palco := Node2D.new() # o que treme
var _zefa := Boneco.new("zefa")
var _bicho: Boneco
var _cordao := Cordao.new()
var _placar := Control.new() # fôlego e pilhas
var _passar := Button.new()
var _parar := Button.new()
var _aviso: Label # a tira de papel no meio da tela, se houver
var _dica := 0.0 # segundos parado no primeiro turno
var _seguidas := 0 # rimas em sequência: a melodia sobe
var _trauma := 0.0
var _k := 1.0 # escala da interface: 1 no monitor, 0,72 no celular deitado
var _mesa := 490.0 # altura em que a mão começa
var _fim := false

func _init(p: Peleja) -> void:
	peleja = p
	visto = p.e.duplicate(true)
	_fila = p.fatos
	p.fatos = []
	_bicho = Boneco.new(Peleja.dados.inimigos[p.e.qual].id)
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	_cenario.luta = p.e.qual
	for no: Node in [_palco, _parar, _cordao, _placar, _passar]:
		add_child(no)
	for no: Node in [_cenario, _zefa, _bicho]:
		_palco.add_child(no)
	_placar.mouse_filter = MOUSE_FILTER_IGNORE
	_placar.draw.connect(_desenhar_placar)
	_passar.text = "PASSAR"
	_passar.pressed.connect(_calar)
	_passar.focus_entered.connect(_prever)
	_parar.text = "II"
	_parar.focus_mode = FOCUS_NONE # no controle, é o Start; no teclado, o Esc
	_parar.pressed.connect(pausa.emit)
	resized.connect(_arrumar) # a primeira vez é ao entrar na árvore

func _ready() -> void:
	if visto.turno == 1:
		var bicho := tr("BICHO_" + _bicho.quem.to_upper())
		dizer(tr("LUTA").format({"n": visto.qual + 1, "total": Peleja.dados.inimigos.size(), "bicho": bicho}), Gravura.TINTA, 1.2)

func pedir_pausa() -> void:
	pausa.emit()

func _arrumar() -> void:
	_k = lerpf(0.72, 1.0, clampf((size.y - 440) / 280, 0, 1))
	_mesa = size.y - 228 * _k
	var chao := _mesa - 102 * _k # a barra de vida, o nome do bicho e os raios da carta marcada cabem entre os dois
	_cenario.chao = chao
	_cenario.size = size
	_cenario.queue_redraw()
	_zefa.por(Vector2(size.x * 0.23, chao), minf(1.12, (chao - 104 * _k) / 282), _k) # os versos passam por cima dela
	_bicho.por(Vector2(size.x * 0.71, chao), minf(1.12, (chao - 40 * _k) / 300), _k) # e a intenção fica ao lado dele
	_cordao.scale = Vector2.ONE * _k
	_cordao.size = Vector2(size.x / _k, 130)
	_placar.size = size
	_passar.size = Vector2(172, 58)
	_passar.scale = Vector2.ONE * lerpf(0.86, 1.0, (_k - 0.72) / 0.28)
	_passar.position = Vector2(size.x - 186 * _passar.scale.x, _mesa + 104 * _k)
	_parar.size = Vector2(52, 44)
	_parar.scale = _passar.scale
	_parar.position = Vector2(size.x - 66 * _parar.scale.x, _mesa + 6 * _k)
	for c: Carta in _mao.values(): # as cartas nascem de novo, na escala da tela nova
		c.queue_free()
	_mao.clear()
	_atualizar()

# ---- comandos ----

func _cantar(n: int) -> void:
	var i: int = peleja.e.mao.find(n)
	if i < 0 or peleja.e.fim != "" or _mal_chegou():
		return
	if _fila: # quem tem pressa não espera a animação: o resultado é o mesmo
		_pular()
	if not peleja.pode(i):
		dizer("SEM_FOLEGO")
		Som.toca("nao")
		return
	peleja.jogar(i)
	_receber()

func _calar() -> void:
	if _mal_chegou():
		return
	var na_vez_dele := _fila.any(func(f): return f.tipo == "turno")
	_pular()
	if na_vez_dele: # o segundo clique apressa o bicho. Passar de novo custaria um turno inteiro
		_falta = 0.3
	elif peleja.e.fim == "":
		peleja.passar()
		_receber()

## A mão nova acabou de aparecer: este aperto ainda era para o bicho.
func _mal_chegou() -> bool:
	return not _fila and _falta > 0.0 and visto.versos.size() == 1

func _receber() -> void:
	_fila.append_array(peleja.fatos)
	peleja.fatos = []
	_dica = -99.0
	mudou.emit()

func _pular() -> void:
	if not _fila and _falta <= 0.0: # nada para apressar. Zerar a espera daqui adiaria o fim da luta a cada clique
		return
	while _fila:
		_contar(_fila.pop_front(), true)
	_falta = 0.0
	_atualizar()

# ---- os fatos ----

func _process(dt: float) -> void:
	if Telas.topo() != self and not _fim: # com a pausa aberta, o que está acontecendo espera
		return
	_falta -= dt
	while _falta <= 0.0 and _fila:
		_falta = maxf(0.0, _falta) + _contar(_fila.pop_front(), false)
	if not _fila and _falta <= -0.6 and visto.fim != "" and not _fim: # um respiro: vê-se quem caiu, e o aperto apressado não escolhe o prêmio
		_fim = true
		acabou.emit()
	if visto.turno == 1 and visto.qual == 0:
		_dica += dt
		if _dica > 5.0 and _dica - dt <= 5.0:
			dizer("DICA_RIMA", Gravura.TINTA, 4.0)
	_trauma = maxf(0.0, _trauma - 1.6 * dt)
	var t := Time.get_ticks_msec() * 0.001
	var forca := _trauma * _trauma * (0.0 if Opcoes.valores.calma else 26.0)
	_palco.position = Vector2(sin(t * 37) + sin(t * 61 + 1), sin(t * 48) + sin(t * 80 + 1.3)) * forca * 0.5 # atribui, nunca soma

## Mostra um fato e devolve quantos segundos ele dura.
func _contar(f: Dictionary, calado: bool) -> float:
	visto = f.e
	var dura := 0.0
	if not calado:
		match f.tipo:
			"verso": dura = _contar_verso(f)
			"dano": dura = _contar_dano(f)
			"turno":
				Som.toca("vira")
				dura = 0.25
			"largou": dura = 0.18
			"comprar": Som.toca("papel")
			_:
				var b := _zefa if f.quem == "zefa" else _bicho
				b.pular()
				Som.toca(f.tipo)
				_numero(b, ("−%d" if f.tipo == "medo" else "+%d") % f.n, Tema.RIMAS.b if f.tipo == "defesa" else Gravura.PAPEL)
				dura = 0.24
	_atualizar()
	if f.tipo == "turno" and Telas.aparelho in [&"teclado", &"controle"]:
		_marcar()
	return dura

func _contar_verso(f: Dictionary) -> float:
	if f.quem == "bicho":
		_bicho.avancar()
		Som.toca("ronco")
		dizer("FALA_%s_%s" % [_bicho.quem.to_upper(), String(visto.versos[-1].rima).to_upper()], Tema.SANGUE if f.rimou else Gravura.TINTA, 1.5)
		return 0.85
	_zefa.avancar()
	_seguidas = _seguidas + 1 if f.rimou else 0
	Som.viola(_seguidas)
	if _mao.has(f.n): # a carta voa da mão para o cordão
		var c: Carta = _mao[f.n]
		_mao.erase(f.n)
		c.mouse_filter = MOUSE_FILTER_IGNORE
		c.focus_mode = FOCUS_NONE
		c.alvo = Vector2.INF
		c.z_index = 5
		var vai := create_tween().set_parallel()
		vai.tween_property(c, "position", _cordao.lugar(visto.versos.size() - 1) * _k - Vector2(44, 30) * _k, 0.2).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
		vai.tween_property(c, "scale", Vector2.ONE * 0.4, 0.2)
		vai.chain().tween_callback(c.queue_free)
	if f.rimou and visto.qual == 0: # na primeira luta, com todas as letras; depois, o selo do cordão basta
		dizer("RIMOU", Tema.SANGUE, 0.9)
	elif f.rimou:
		_numero(_zefa, "×2", Tema.RIMAS[visto.versos[-1].rima].lightened(0.2), 34)
	elif visto.versos[-1].rima and visto.versos[-1].carta == visto.versos[-2].carta: # facão com facão: a terminação é igual e não dobrou
		dizer("MESMA_PALAVRA", Gravura.TINTA, 1.6)
	return 0.24

func _contar_dano(f: Dictionary) -> float:
	var b := _zefa if f.quem == "zefa" else _bicho
	var nivel := 2 if f.n >= 16 or visto.fim != "" else 1 if f.n >= 7 else 0
	b.apanhar(nivel)
	_trauma = minf(1.0, _trauma + [0.1, 0.35, 0.7][nivel])
	Som.toca("golpe" if f.n > 0 else "aparou", nivel)
	_numero(b, "−%d" % f.n if f.n > 0 else "0", Color("ff6a4d") if f.n > 0 else Tema.RIMAS.b, 30 + 10 * nivel)
	return 0.26 + 0.08 * nivel

# ---- o que está na tela ----

func _atualizar() -> void:
	_zefa.corpo = visto.zefa
	_bicho.corpo = visto.bicho
	for n: int in _mao.keys():
		if not visto.mao.has(n):
			var sai: Carta = _mao[n]
			_mao.erase(n)
			sai.focus_mode = FOCUS_NONE
			sai.mouse_filter = MOUSE_FILTER_IGNORE
			sai.alvo = Vector2(-220, size.y)
			get_tree().create_timer(0.4).timeout.connect(sai.queue_free)
	for n: int in visto.mao:
		if not _mao.has(n):
			var c := Carta.new(visto.cartas[n], _k)
			c.position = Vector2(-180 * _k, size.y - 120)
			c.cantada.connect(_cantar.bind(n))
			c.focus_entered.connect(_prever)
			add_child(c)
			_mao[n] = c
	_por_a_mao()
	_prever()
	if not get_viewport().gui_get_focus_owner():
		Telas.refocar()

func _por_a_mao() -> void:
	var quantas: int = visto.mao.size()
	var largo := size.x - 150 * _k - 196 * _passar.scale.x # entre o fôlego e o botão de passar
	var passo := minf(166 * _k, (largo - 156 * _k) / maxi(1, quantas - 1))
	for i in quantas:
		var c: Carta = _mao[visto.mao[i]]
		c.alvo = Vector2(150 * _k + (largo - passo * (quantas - 1) - 156 * _k) / 2 + passo * i, _mesa + (10 if i % 2 else 2) * _k)
		move_child(c, -1)
	move_child(_passar, -1) # por último: ao abrir a luta, o foco nasce em uma carta

## Sem mouse, o turno começa na mão, na carta que rima. Se o foco ficasse no botão de passar, um aperto a mais perderia o turno.
func _marcar() -> void:
	var qual: Carta = null
	for n: int in visto.mao:
		if not qual or (_mao[n].lido.rimou and not qual.lido.rimou):
			qual = _mao[n]
	if qual:
		qual.grab_focus()

## Antes de apertar: o que a carta marcada faz, e quanto Zefa leva depois dela. A conta é a da regra, jogada em uma cópia.
func _prever() -> void:
	var p := Peleja.aberta(visto.duplicate(true))
	p.mudo = true
	var assiste: bool = visto.fim != "" or (visto.versos.size() > 1 and visto.versos[-1].carta == "") # enquanto o bicho canta, vale o que já foi anunciado
	var marcada := {}
	for i: int in visto.mao.size():
		var c: Carta = _mao[visto.mao[i]]
		c.mostrar(p.ler(visto.mao[i]), p.pode(i))
	for i: int in visto.mao.size():
		if _mao[visto.mao[i]].has_focus() and p.pode(i):
			marcada = {"nome": visto.cartas[visto.mao[i]], "rimou": p.ler(visto.mao[i]).rimou}
			p.jogar(i)
			break
	_bicho.vai_perder = visto.bicho.vida - p.e.bicho.vida
	_zefa.vai_perder = 0 if p.e.fim or assiste else p.ameaca()
	_cordao.mostrar(visto, _cordao.lido if assiste else p.ler_bicho(), marcada)
	_passar.self_modulate = Color.WHITE if assiste or _mao.values().any(func(c): return c.paga) else Tema.RIMAS.c # sem carta que o fôlego pague, só resta passar
	_placar.set_meta("leva", -1 if assiste else _zefa.vai_perder)
	_placar.queue_redraw()

func _desenhar_placar() -> void:
	var c := Vector2(76, 78) * _k + Vector2(0, _mesa)
	var papel := Gravura.PAPEL
	_placar.draw_set_transform(c, 0, Vector2.ONE * _k)
	_placar.draw_circle(Vector2.ZERO, 46, papel, true, -1.0, true)
	_placar.draw_circle(Vector2.ZERO, 41, Tema.RIMAS.c if visto.folego > 0 else Tema.RIMAS[""], true, -1.0, true)
	_placar.draw_circle(Vector2.ZERO, 37, Gravura.TINTA, false, 2.0, true)
	_placar.draw_string(Tema.cartaz, Vector2(-46, 16), str(visto.folego), HORIZONTAL_ALIGNMENT_CENTER, 92, 46, Gravura.TINTA)
	_placar.draw_string(Tema.cartaz, Vector2(-76, 68), tr("FOLEGO"), HORIZONTAL_ALIGNMENT_CENTER, 152, 17, papel)
	_placar.draw_string(Tema.letra, Vector2(-76, 100), tr("BARALHO").format({"n": visto.compra.size()}), HORIZONTAL_ALIGNMENT_CENTER, 152, 15, papel)
	_placar.draw_string(Tema.letra, Vector2(-76, 120), tr("DESCARTE").format({"n": visto.descarte.size()}), HORIZONTAL_ALIGNMENT_CENTER, 152, 15, papel)
	var leva: int = _placar.get_meta("leva", -1)
	if leva < 0:
		return
	var s := _passar.scale.x
	_placar.draw_set_transform(_passar.position + Vector2(86 * s, -14 * s), 0, Vector2.ONE * s)
	_placar.draw_string(Tema.cartaz, Vector2(-93, 0), tr("LEVA" if leva else "LEVA_ZERO").format({"n": leva}), HORIZONTAL_ALIGNMENT_CENTER, 186, 16, Color("ff8a70") if leva else papel)
	_placar.draw_set_transform(Vector2.ZERO)

## Uma tira de papel no meio da tela: rima, fala do bicho, dica.
func dizer(chave: String, cor := Tema.SANGUE, dura := 1.0) -> void:
	var tira := Label.new()
	tira.text = chave
	var caixa := StyleBoxFlat.new()
	caixa.bg_color = Gravura.PAPEL
	caixa.border_color = cor
	caixa.set_border_width_all(4)
	caixa.set_content_margin_all(12)
	tira.add_theme_stylebox_override("normal", caixa)
	tira.add_theme_font_override("font", Tema.cartaz)
	tira.add_theme_font_size_override("font_size", int(24 * _k))
	tira.add_theme_color_override("font_color", cor)
	tira.z_index = 8
	if is_instance_valid(_aviso):
		_aviso.queue_free()
	_aviso = tira
	add_child(tira)
	tira.reset_size()
	tira.position = Vector2((size.x - tira.size.x) / 2, _mesa - 330 * _k)
	tira.pivot_offset = tira.size / 2
	tira.rotation = -0.03
	tira.scale = Vector2.ONE * 0.6
	var t := tira.create_tween()
	t.tween_property(tira, "scale", Vector2.ONE, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	t.tween_interval(dura)
	t.tween_property(tira, "modulate:a", 0.0, 0.15)
	t.tween_callback(tira.queue_free)

func _numero(b: Boneco, texto: String, cor: Color, tamanho := 28) -> void:
	var l := Label.new()
	l.text = texto
	l.auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED
	l.add_theme_font_override("font", Tema.cartaz)
	l.add_theme_font_size_override("font_size", int(tamanho * _k))
	l.add_theme_color_override("font_color", cor)
	l.add_theme_color_override("font_outline_color", Gravura.TINTA)
	l.add_theme_constant_override("outline_size", 12)
	l.position = b.position + Vector2(randf_range(-50, 10), -190 * b.altura)
	l.z_index = 7
	add_child(l)
	var t := l.create_tween()
	t.tween_property(l, "position:y", l.position.y - 46 * _k, 0.6).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	t.parallel().tween_property(l, "modulate:a", 0.0, 0.25).set_delay(0.4)
	t.tween_callback(l.queue_free)
