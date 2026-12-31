# trecho: cambio
extends RefCounted
## Câmbio automático: da velocidade, em metros por segundo, ao giro do motor.

## A velocidade em que cada marcha chega ao giro de troca. Barco, avião e carro elétrico têm uma só: [velocidade máxima].
var tetos: Array[float] = [14.0, 25.0, 36.0, 47.0, 58.0]
var lenta := 900.0
var sobe := 6200.0
var desce := 3000.0 # abaixo de sobe * tetos[i] / tetos[i + 1]; acima disso, o carro troca de marcha sem parar
var troca := 0.15 # segundos com a embreagem no fundo

var marcha := 0
var giro := lenta
var falta := 0.0

func quadro(v: float, gas: float, delta: float) -> void:
	falta -= delta
	if falta <= 0.0:
		if _em(v) > sobe and marcha < tetos.size() - 1:
			marcha += 1
			falta = troca
		elif _em(v) < desce and marcha > 0:
			marcha -= 1
			falta = troca
	giro = maxf(lenta + 1500.0 * gas, minf(_em(v), sobe * 1.1)) # parado, o gás já sobe o giro

func _em(v: float) -> float: # dentro da marcha, o giro é proporcional à velocidade
	return sobe * v / tetos[marcha]
# fim: cambio
