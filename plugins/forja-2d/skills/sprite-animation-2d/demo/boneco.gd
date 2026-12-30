# trecho: boneco
## Personagem de peças recortadas, desenhado por código. A origem deste nó é o pé. Virar e achatar: scale = Vector2(lado * x, y).
extends Node2D

class Peca:
	var forma: PackedVector2Array
	var borda: PackedVector2Array ## vazia nas peças internas, como o rosto dentro do capuz
	var cor: Color
	var lugar: Vector2
	var giro := 0.0

const COXA := 9.0 ## px do quadril ao tornozelo
const BOTA := 4.5 ## px da bota
const QUADRIL := COXA + BOTA ## px do quadril ao chão
const ABRE := 0.8 ## radianos: quanto a perna abre
const PASSADA := PI / (2.0 * COXA * sin(ABRE)) ## quanto a fase anda por pixel de chão. Com outro número, o pé patina
const LINHA := 1.3 ## px de contorno

@export var contorno := Color("3d2430")
var ritmo := 0.0 ## 0 parado, 1 correndo
var fase := 0.0 ## some dx * lado * PASSADA a cada passo
var no_ar := false
var vy := 0.0 ## de -1, subindo, a 1, caindo
var t := 0.0

var _p := {}

## Começo, e depois pares de controle e fim: cada par é uma curva. Vira polígono uma vez, no _ready.
func _curva(v: Array) -> PackedVector2Array:
	var saida := PackedVector2Array()
	for i in range(0, v.size() - 1, 2):
		for k in 8:
			saida.append(v[i].lerp(v[i + 1], k / 8.0).lerp(v[i + 1].lerp(v[(i + 2) % v.size()], k / 8.0), k / 8.0))
	return saida

## Um traço de pontas redondas, como a perna e o braço.
func _tubo(pontos: PackedVector2Array, largura: float) -> PackedVector2Array:
	return Geometry2D.offset_polyline(pontos, largura / 2.0, Geometry2D.JOIN_ROUND, Geometry2D.END_ROUND)[0]

func _peca(nome: StringName, forma: PackedVector2Array, cor: String, x := 0.0, interna := false) -> void:
	var q := Peca.new()
	q.forma = forma
	q.cor = Color(cor)
	q.lugar.x = x
	if not interna:
		q.borda = Geometry2D.offset_polygon(forma, LINHA, Geometry2D.JOIN_ROUND)[0]
	_p[nome] = q

func _ready() -> void: # de trás para a frente. y para cima é negativo, e o eixo de cada peça é o (0, 0) dela
	var braco := PackedVector2Array([Vector2.ZERO, Vector2(0, 8)])
	var perna := PackedVector2Array([Vector2.ZERO, Vector2(0, COXA)])
	var calcado := PackedVector2Array([Vector2(-3.2, -1.5), Vector2(2, -1.5), Vector2(3.4, 0.6), Vector2(6.5, 1.4), Vector2(7, 3), Vector2(6.2, BOTA), Vector2(-3.2, BOTA)])
	_peca(&"ponta", PackedVector2Array([Vector2(2, -3), Vector2(-9, -4.6), Vector2(-19, -2), Vector2(-15, 2), Vector2(-18, 6), Vector2(-8, 4.4), Vector2(2, 3)]), "ffcf4d", -4.0)
	_peca(&"braco_tras", _tubo(braco, 5.0), "b32f3b", 3.0)
	_peca(&"perna_tras", _tubo(perna, 5.0), "37446f", 2.4)
	_peca(&"bota_tras", calcado, "5b3527")
	_peca(&"perna", _tubo(perna, 5.4), "4d61a0", -2.4)
	_peca(&"bota", calcado, "7f4e36")
	_peca(&"corpo", _curva([Vector2(-6, -14), Vector2(-10, -1), Vector2(-9, 1), Vector2(0, 4), Vector2(9, 1), Vector2(9, -4), Vector2(6, -14), Vector2(0, -14)]), "e8484f")
	_peca(&"cinto", _tubo(PackedVector2Array([Vector2(-8.4, -3), Vector2(0, -1.4), Vector2(8.2, -3)]), 2.4), "8f2536", 0.0, true)
	_peca(&"braco", _tubo(braco, 5.4), "ff6f6b", -2.0)
	_peca(&"mao", _tubo(PackedVector2Array([Vector2(0, 8), Vector2(0, 9.4)]), 5.0), "ffd9b3", -2.0)
	_peca(&"capuz", _curva([Vector2(-13, -3), Vector2(-20, -13), Vector2(-17, -19), Vector2(-9, -16), Vector2(-3, -13.5), Vector2(12, -15), Vector2(12.5, -1), Vector2(12, 11), Vector2(0, 11), Vector2(-12, 11)]), "e8484f")
	_peca(&"rosto", _curva([Vector2(-3, 0), Vector2(-3, -8), Vector2(5, -8.4), Vector2(11, -7), Vector2(11, 0), Vector2(10, 8), Vector2(4, 8), Vector2(-3, 7)]), "ffd9b3", 0.0, true)
	_peca(&"olho", _tubo(PackedVector2Array([Vector2(7.4, -2), Vector2(7.4, 1)]), 3.2), "2b1a24", 0.0, true)
	_peca(&"brilho", _tubo(PackedVector2Array([Vector2(8, -2.2), Vector2(8, -2.1)]), 1.4), "ffffff", 0.0, true)
	_peca(&"gola", _tubo(PackedVector2Array([Vector2(-6, 0), Vector2(1, 1.7), Vector2(8, 0)]), 4.4), "ffcf4d")

func _process(delta: float) -> void:
	t += delta
	_posar()
	queue_redraw() # sem isto, o _draw roda uma vez só e o boneco fica parado

func _posar() -> void:
	var giro := 0.6 if no_ar else -ABRE * ritmo * sin(fase)
	var respira := 0.0 if no_ar else sin(t * 3.0) * 0.5 * (1.0 - ritmo)
	var desce := 0.0 if no_ar else COXA * (1.0 - cos(giro)) # perna aberta é mais baixa: sem descer o corpo, o pé flutua
	for i in 2:
		var perna: Peca = _p[[&"perna", &"perna_tras"][i]]
		var bota: Peca = _p[[&"bota", &"bota_tras"][i]]
		var ergue := 4.0 - i * 2.0 if no_ar else maxf(0.0, cos(fase + i * PI)) * 5.0 * ritmo # o pé que vai para a frente sai do chão
		perna.giro = -giro if i else giro
		perna.lugar.y = desce - QUADRIL - ergue
		bota.lugar = perna.lugar + Vector2(0, COXA).rotated(perna.giro)
		bota.giro = 0.3 if no_ar else ergue * 0.08 # a sola fica paralela ao chão
	_p.braco.giro = 1.9 if no_ar else 0.1 - giro # braço ao contrário da perna
	_p.mao.giro = _p.braco.giro
	_p.braco_tras.giro = -2.2 if no_ar else giro - 0.1
	_p.ponta.giro = sin(t * 12.0) * 0.12 * maxf(ritmo, float(no_ar)) + (vy * 0.7 if no_ar else ritmo - 1.1) # parado, o cachecol cai; correndo, voa para trás
	var tronco := desce - QUADRIL # tudo daqui para cima conta do quadril
	for nome in [&"corpo", &"cinto"]:
		_p[nome].lugar.y = tronco + 0.5
	for nome in [&"gola", &"ponta"]:
		_p[nome].lugar.y = tronco - 11.5 + respira
	for nome in [&"braco", &"mao", &"braco_tras"]:
		_p[nome].lugar.y = tronco - 8.5 + respira
	for nome in [&"capuz", &"rosto", &"olho", &"brilho"]:
		_p[nome].lugar.y = tronco + desce * 0.4 - 21.5 + respira # a cabeça mexe um pouco mais que o corpo

func _draw() -> void: # primeiro o contorno de TODAS as peças, depois as cores: as emendas somem
	for q: Peca in _p.values():
		if q.borda:
			_chapa(q, q.borda, contorno)
	var piscou := fmod(t, 3.4) < 0.12
	for nome in _p:
		if not (piscou and nome in [&"olho", &"brilho"]):
			_chapa(_p[nome], _p[nome].forma, _p[nome].cor)

func _chapa(q: Peca, pontos: PackedVector2Array, cor: Color) -> void:
	draw_set_transform(q.lugar, q.giro)
	draw_colored_polygon(pontos, cor)
	draw_polyline(pontos + PackedVector2Array([pontos[0]]), cor, 0.5, true) # polígono não tem borda suave, e o MSAA 2D não existe no Compatibility
# fim: boneco
