class_name AjusteDeCarro
extends Resource
## O mesmo modelo de scripts/carro.mjs, com os mesmos números: dois eixos, pneu com um limite só e as ajudas de arcade. Metros, segundos, newtons e radianos.
## É um Resource: cada carro do jogo é um .tres, e um piso é uma cópia com outra aderência.

@export var massa := 1200.0
@export var potencia := 260000.0
@export var tracao_max := 13000.0
@export var tracao_tras := 0.6      ## parte da força nas rodas de trás
@export var arrasto := 0.9
@export var rolamento := 180.0
@export var freio := 16000.0
@export var freio_frente := 0.6
@export var freio_mao := 0.15       ## aderência lateral que sobra na traseira com ele puxado
@export var entre_eixos := 2.6
@export var centro_frente := 1.25   ## do centro de massa ao eixo da frente
@export var inercia := 1700.0
@export var aderencia := 1.15       ## asfalto 1,15; chuva 0,8; neve 0,5
@export var sobra := 0.35
@export var firmeza_frente := 0.85
@export var rigidez := 13.0
@export var rigidez_tras := 17.0
@export var esterco_max := 0.6
@export var esterco_rapido := 0.1
@export var v_ref := 55.0
@export var ajuda := 0.7
@export var alinha := 0.25
@export var arco := 2.0             ## quanto a derrapagem fecha a curva, em vezes a aderência
@export var re := 12.0              ## m/s, a máxima de ré
@export var corte := 0.6            ## parte do gás que sai com o volante no fundo, fora da derrapagem

class Estado:
	var frente := 0.0  ## velocidade para a frente do carro
	var lado := 0.0    ## e para a direita dele
	var giro := 0.0    ## positivo vira para a direita
	var esterco := 0.0
	var marcha := 1

## Ângulo entre a frente do carro e o movimento do eixo de trás, em graus: é o que o jogador chama de derrapagem.
func deriva(c: Estado) -> float:
	if Vector2(c.frente, c.lado).length() < 1.0:
		return 0.0
	return rad_to_deg(atan2(c.lado - (entre_eixos - centro_frente) * c.giro, absf(c.frente)))

## Quanto a roda vira com o volante no fundo: menos em alta velocidade.
func esterco_em(v: float) -> float:
	return lerpf(esterco_max, esterco_rapido, minf(1.0, v / v_ref))

# trecho: comandar
## Do que a pessoa aperta para o que passo() recebe: devolve [gás, freio]. O freio vira ré, e o gás total não solta a traseira sem querer.
func comandar(c: Estado, gas: float, pedal: float, direcao: float, mao: bool) -> Array[float]:
	if gas > 0.0 or c.frente > 1.0:
		c.marcha = 1
	elif pedal > 0.0 and Vector2(c.frente, c.lado).length() < 1.0:
		c.marcha = -1 # só engata parado: rodando de costas, o freio ainda freia
	if c.marcha < 0:
		gas = -pedal
		pedal = 0.0
	if not mao and absf(deriva(c)) < 12.0: # já derrapando, o gás volta inteiro
		gas *= 1.0 - corte * absf(direcao) * minf(1.0, absf(c.frente) / 18.0)
	return [gas, pedal]
# fim: comandar

# trecho: passo
## Fração da força lateral: cresce com o ângulo de escorregamento, chega ao pico e cai pouco.
func _curva_pneu(alfa: float, rig: float) -> float:
	return sin(1.45 * atan(alfa * rig))

## O pneu tem um limite só: o que ele gasta em fx, acelerando ou freando, falta para segurar de lado.
func _lateral(alfa: float, rig: float, fx: float, limite: float) -> float:
	return -_curva_pneu(alfa, rig) * sqrt(limite * limite - fx * fx)

## gas: -1 a 1 (negativo é ré). pedal: 0 a 1. Muda só a velocidade e o giro: a posição é de quem chama.
func passo(c: Estado, gas: float, pedal: float, direcao: float, mao: bool, dt: float) -> void:
	var v := absf(c.frente)
	var sentido := signf(c.frente) if c.frente != 0.0 else (-1.0 if gas < 0.0 else 1.0)
	var a := centro_frente
	var b := entre_eixos - a
	var desvio := deg_to_rad(deriva(c))
	c.esterco = move_toward(c.esterco, direcao * esterco_em(v) + ajuda * desvio, 3.2 * dt) # as rodas já viram para onde a traseira desliza
	var peso := massa * 9.81 / entre_eixos
	var lim_f := aderencia * peso * b
	var lim_t := aderencia * peso * a
	var uso := sqrt(1.0 - sobra * sobra)
	var motor := gas * minf(minf(tracao_max, potencia / maxf(v, 1.0)), minf(uso * lim_t / tracao_tras, uso * lim_f / (1.0 - tracao_tras)))
	if gas < 0.0:
		motor *= clampf(re + c.frente, 0.0, 1.0)
	var xf := clampf(motor * (1.0 - tracao_tras) - sentido * pedal * freio * freio_frente, -uso * lim_f, uso * lim_f)
	var xt := clampf(motor * tracao_tras - sentido * (pedal * freio * (1.0 - freio_frente) + (2500.0 if mao else 0.0)), -uso * lim_t, uso * lim_t)
	# Quanto cada roda anda de lado em relação a ela mesma. No mínimo 4 m/s na divisão: roda parada não empurra, e o carro lento não treme.
	var cosseno := cos(c.esterco)
	var seno := sin(c.esterco)
	var vf := c.lado + a * c.giro
	var af := atan2(vf * cosseno - c.frente * seno, maxf(absf(c.frente * cosseno + vf * seno), 4.0))
	var at := atan2(c.lado - b * c.giro, maxf(v, 4.0))
	var lf := _lateral(af, rigidez, xf, lim_f) * firmeza_frente
	var lt := _lateral(at, rigidez_tras, xt, lim_t) * (freio_mao if mao else 1.0)
	var zf := xf * seno + lf * cosseno
	var ax := (xf * cosseno - lf * seno + xt - sentido * (arrasto * v * v + rolamento)) / massa + c.lado * c.giro
	var az := (zf + lt) / massa - c.frente * c.giro
	var alinhar := alinha * aderencia * massa * 9.81 * (sin(desvio) + 0.6 * az / maxf(v, 5.0)) # leva o bico para onde o carro anda
	if Vector2(c.frente, c.lado).length() + absf(c.giro) < -ax * sentido * dt: # o freio para o carro, não o empurra para trás
		c.frente = 0.0
		c.lado = 0.0
		c.giro = 0.0
		return
	c.frente += ax * dt
	c.lado += az * dt
	c.giro += (a * zf - b * lt + alinhar) / inercia * dt
	if c.frente > 0.0:
		_arquear(c, desvio, dt)

## Derrapar fecha a curva: gira a velocidade para onde o bico aponta, sem tirar rapidez.
func _arquear(c: Estado, desvio: float, dt: float) -> void:
	var anda := Vector2(c.frente, c.lado)
	var g := arco * aderencia * maxf(0.0, absf(sin(desvio)) - 0.1) # o que ele soma ao pneu; abaixo de uns 6°, nada
	anda = Vector2.from_angle(move_toward(anda.angle(), 0.0, g * 9.81 * dt / maxf(anda.length(), 5.0))) * anda.length()
	c.frente = anda.x
	c.lado = anda.y
# fim: passo
