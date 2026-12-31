# trecho: continuo
extends Node
## O que soa sem parar em um carro: motor, pneu, vento e água. Cada um é um laço calculado no _ready(), e o jogo só muda a altura e o volume.

const Sintese := preload("sintese.gd")
const Cambio := preload("cambio.gd")
const GIRO_DO_LACO := 3000.0 # o laço do motor é gravado neste giro, e pitch_scale leva aos outros

@export var cilindros := 4
@export var volume := 0.5
@export var bus := &"Efeitos"

static var lacos: Dictionary[int, Array] = {} # calculados uma vez por número de cilindros: os rivais usam os mesmos

var cambio := Cambio.new()
var solto: AudioStreamPlayer # motor sem gás, abafado
var cheio: AudioStreamPlayer # motor com gás, aberto
var pneu: AudioStreamPlayer
var vento: AudioStreamPlayer
var agua: AudioStreamPlayer

func _ready() -> void:
	if cilindros not in lacos:
		lacos[cilindros] = [laco_de_motor(500.0, cilindros), laco_de_motor(2500.0, cilindros), laco_de_chiado(1100.0, 6.0), laco_de_chiado(500.0, 0.6), laco_de_chiado(2600.0, 1.0, true)]
	var prontos := lacos[cilindros].map(_tocar)
	solto = prontos[0]
	cheio = prontos[1]
	pneu = prontos[2]
	vento = prontos[3]
	agua = prontos[4]

## Chame a cada quadro, com ligado = false no menu. gas, derrapa e molhado vão de 0 a 1; v, em m/s, negativa de ré.
func quadro(delta: float, v: float, gas: float, derrapa := 0.0, molhado := 0.0, ligado := true) -> void:
	v = absf(v) # de ré, ou rodando de costas em uma derrapada: volume negativo vira NaN, e o pneu emudece
	cambio.quadro(v, gas, delta)
	var geral := volume if ligado else 0.0
	var forca := geral * (0.3 if cambio.falta > 0.0 else 0.45 + 0.55 * gas) # na troca, a embreagem corta a força
	var altura := cambio.giro / GIRO_DO_LACO
	_levar(solto, forca * (1.0 - gas), altura, delta)
	_levar(cheio, forca * gas, altura, delta)
	_levar(pneu, geral * 0.7 * derrapa * minf(1.0, v / 10.0), (850.0 + 10.0 * v + 250.0 * derrapa) / 1100.0, delta)
	_levar(vento, geral * 0.6 * minf(1.0, pow(v / 60.0, 2.0)), (300.0 + 9.0 * v) / 500.0, delta)
	_levar(agua, geral * 0.5 * molhado * minf(1.0, v / 25.0), 1.0, delta)

func _levar(t: AudioStreamPlayer, alvo: float, altura: float, delta: float) -> void: # chega em uns 0,1 s, em qualquer taxa de quadros
	var k := 1.0 - exp(-delta / 0.04)
	t.volume_linear = lerpf(t.volume_linear, alvo, k)
	t.pitch_scale = lerpf(t.pitch_scale, altura, k)

func _tocar(laco: AudioStreamWAV) -> AudioStreamPlayer:
	var t := AudioStreamPlayer.new()
	t.stream = laco
	t.volume_linear = 0.0
	t.bus = bus
	add_child(t)
	t.play()
	return t

## A altura do motor é o número de explosões por segundo. No de 4 tempos, cada cilindro explode uma vez a cada duas voltas.
static func hz_do_motor(giro: float, quantos: int) -> float:
	return giro / 60.0 * quantos / 2.0

## Dois segundos de motor: explosões, a diferença entre os cilindros (metade da altura) e um ronco que bate com elas. corte: onde o agudo começa a sumir.
static func laco_de_motor(corte: float, quantos: int) -> AudioStreamWAV:
	var hz := hz_do_motor(GIRO_DO_LACO, quantos)
	var k := 1.0 - exp(-TAU * corte / Sintese.TAXA)
	var s := PackedFloat32Array()
	s.resize(Sintese.TAXA * 2) # em 2 s, hz, hz / 2 e hz * 1,52 dão voltas inteiras: é o que fecha o laço sem estalo
	var a := 0.0
	var b := 0.0
	for i in range(-2000, s.size()): # antes do zero, só para o filtro chegar ao regime
		var f := hz * i / Sintese.TAXA
		var x := tanh(2.5 * (fposmod(f, 1.0) - 0.5 + 0.5 * fposmod(f * 0.5, 1.0) - 0.25 + 0.2 * fposmod(f * 1.52, 1.0) - 0.1))
		a += k * (x - a)
		b += k * (a - b)
		if i >= 0:
			s[i] = b
	return Sintese.onda(s, true)

## Dois segundos de chiado em volta de hz, ou só acima dele. O filtro entra em regime no fim do mesmo ruído: é o que fecha o laço.
static func laco_de_chiado(hz: float, q: float, so_agudo := false) -> AudioStreamWAV:
	var acaso := RandomNumberGenerator.new()
	acaso.seed = int(hz) # cada chiado com o seu sorteio
	var cru := PackedFloat32Array()
	cru.resize(Sintese.TAXA * 2)
	for i in cru.size():
		cru[i] = acaso.randf_range(-1.0, 1.0)
	var n := cru.size()
	var s := PackedFloat32Array()
	s.resize(n)
	var f := 2.0 * sin(PI * hz / Sintese.TAXA)
	var grave := 0.0
	var meio := 0.0
	for i in range(-4000, n):
		grave += f * meio
		var agudo := cru[(i + n) % n] - grave - meio / q
		meio += f * agudo
		if i >= 0:
			s[i] = agudo if so_agudo else meio
	return Sintese.onda(s, true)
# fim: continuo
