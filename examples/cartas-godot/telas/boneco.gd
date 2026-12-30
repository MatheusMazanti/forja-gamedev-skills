class_name Boneco
extends Node2D
## Zefa ou o bicho, com a barra de vida no chão. Reage ao golpe com mola e clarão, nas contas da skill game-feel.

const LARGO := 210.0

var quem: String
var corpo: Dictionary: # o estado que a tela mostra
	set(v):
		corpo = v
		_barra.queue_redraw()
var vai_perder := 0: # vida que some se nada mudar: a parte listrada da barra
	set(v):
		if v != vai_perder:
			vai_perder = v
			_barra.queue_redraw()
var altura := 1.0 # escala do desenho, que muda com a tela
var _figura := Node2D.new()
var _barra := Node2D.new()
var _mola := 1.0
var _vel := 0.0
var _avanco := 0.0

func _init(nome: String) -> void:
	quem = nome
	add_child(_figura)
	add_child(_barra)
	_figura.draw.connect(func(): Gravura.figura(_figura, quem))
	_barra.draw.connect(_desenhar_barra)

func por(onde: Vector2, escala: float, da_barra := 1.0) -> void:
	position = onde
	altura = escala
	_barra.scale = Vector2.ONE * da_barra

## nivel: 0 leve, 1 médio, 2 forte.
func apanhar(nivel: int) -> void:
	_vel -= [2.0, 5.0, 9.0][nivel]
	if not Opcoes.valores.calma:
		_figura.modulate = Color(3, 3, 3)
	var lascas := CPUParticles2D.new() # lascas de madeira: a tábua sendo talhada
	lascas.position = Vector2(0, -120 * altura)
	lascas.one_shot = true
	lascas.explosiveness = 1.0
	lascas.amount = [4, 10, 26][nivel]
	lascas.lifetime = 0.7
	lascas.direction = Vector2(1 if quem != "zefa" else -1, -0.7)
	lascas.spread = 55
	lascas.initial_velocity_min = 140
	lascas.initial_velocity_max = 420
	lascas.gravity = Vector2(0, 900)
	lascas.angle_max = 360
	lascas.angular_velocity_max = 500
	lascas.scale_amount_min = 4
	lascas.scale_amount_max = 11
	lascas.color = Gravura.TINTA
	lascas.emitting = true
	lascas.finished.connect(lascas.queue_free)
	add_child(lascas)

func avancar() -> void:
	_avanco = 1.0

func pular() -> void:
	_vel += 3.0

func _process(dt: float) -> void:
	var passos := maxi(1, ceili(dt * 240)) # passo fixo: a mola não muda com os quadros por segundo
	for k in passos:
		_vel += (-320.0 * (_mola - 1.0) - 16.0 * _vel) * dt / passos
		_mola += _vel * dt / passos
	var y := clampf(_mola, 0.5, 1.6)
	var respira := 1.0 + 0.012 * sin(Time.get_ticks_msec() * 0.0024 + (0.0 if quem == "zefa" else 2.0))
	_figura.scale = Vector2(1.0 / sqrt(y), y * respira) * altura
	_avanco = maxf(0.0, _avanco - dt * 2.6)
	_figura.position.x = sin(_avanco * PI) * (90 if quem == "zefa" else -90)
	_figura.modulate = _figura.modulate.lerp(Color(0.45, 0.42, 0.4, 0.0) if corpo and corpo.vida == 0 else Color.WHITE, 1.0 - exp(-(4.0 if corpo and corpo.vida == 0 else 16.0) * dt))

func _desenhar_barra() -> void:
	if not corpo:
		return
	var papel := Gravura.PAPEL
	var r := Rect2(-LARGO / 2, 12, LARGO, 22)
	_barra.draw_rect(r.grow(3), papel)
	_barra.draw_rect(r, Color("3a2a22"))
	var tem: float = r.size.x * corpo.vida / corpo.max
	_barra.draw_rect(Rect2(r.position, Vector2(tem, r.size.y)), Color("cf3f2c"))
	var perde: float = r.size.x * mini(vai_perder, corpo.vida) / corpo.max
	if perde > 0: # listrado, para não depender da cor
		var de := r.position.x + tem - perde
		_barra.draw_rect(Rect2(de, r.position.y, perde, r.size.y), Color("f6d98f"))
		for x in range(int(de), int(de + perde), 7):
			_barra.draw_rect(Rect2(x, r.position.y, 3, r.size.y), Tema.SANGUE)
	var texto := "%d" % corpo.vida if vai_perder <= 0 else "%d → %d" % [corpo.vida, maxi(0, corpo.vida - vai_perder)]
	_barra.draw_string_outline(Tema.cartaz, Vector2(r.position.x, r.position.y + 18), texto, HORIZONTAL_ALIGNMENT_CENTER, LARGO, 19, 7, Gravura.TINTA)
	_barra.draw_string(Tema.cartaz, Vector2(r.position.x, r.position.y + 18), texto, HORIZONTAL_ALIGNMENT_CENTER, LARGO, 19, papel)
	if quem != "zefa":
		var manha := "MANHA_" + quem.to_upper()
		var nome := tr("BICHO_" + quem.to_upper())
		_barra.draw_string(Tema.cartaz, Vector2(-220, 52), nome if tr(manha) == manha else "%s: %s" % [nome, tr(manha)], HORIZONTAL_ALIGNMENT_CENTER, 440, 15, papel)
	var x := r.position.x - 26
	if corpo.defesa > 0:
		_sinal("defesa", corpo.defesa, Vector2(x, 23), Color("6db1d8"))
	x = r.end.x + 22
	for tipo: String in ["forca", "medo", "marca"]:
		if corpo[tipo] > 0:
			_sinal(tipo, corpo[tipo], Vector2(x, 23), {"forca": Color("e2683f"), "medo": Color("c3c8e6"), "marca": Color("f0c44f")}[tipo])
			x += 40

func _sinal(tipo: String, n: int, p: Vector2, cor: Color) -> void:
	_barra.draw_circle(p, 20, Gravura.TINTA, true, -1.0, true)
	_barra.draw_set_transform(p, 0, Vector2.ONE * 1.35)
	Gravura.desenhar(_barra, Gravura.dados.sinais[tipo], [cor])
	_barra.draw_set_transform(Vector2.ZERO)
	_barra.draw_string_outline(Tema.cartaz, p + Vector2(-20, 8), str(n), HORIZONTAL_ALIGNMENT_CENTER, 40, 18, 6, Gravura.TINTA)
	_barra.draw_string(Tema.cartaz, p + Vector2(-20, 8), str(n), HORIZONTAL_ALIGNMENT_CENTER, 40, 18, Gravura.PAPEL)
