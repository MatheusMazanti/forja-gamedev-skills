extends SceneTree
# mede: tempo
## Qualidade automática: as mesmas decisões do script em JavaScript, e o tempo de quadro medido de verdade.
const Automatica := preload("res://demo/qualidade_automatica.gd")
var falhas: Array[String] = []

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

## Um aparelho de mentira com VSync a 60 Hz: o quadro sai no múltiplo de 16,7 ms em que cabe o trabalho daquele nível.
func aparelho(trabalho: Array, comeco := 1, segundos := 600.0, compila := 0.0, atrasados := 0, em_cada := 10) -> Dictionary:
	var a := Automatica.new()
	var conta := {trocas = 0, desde = 0, ultima = 0.0, t = 0.0}
	a.nivel = comeco
	a.maximo = trabalho.size() - 1
	a.mudou.connect(func(_n: int) -> void: conta.trocas += 1; conta.desde = 0; conta.ultima = conta.t / 1000.0)
	var i := 0
	while conta.t < segundos * 1000.0:
		var vezes := ceili(trabalho[a.nivel] * 0.06 - 1e-6) + (1 if i % em_cada < atrasados and a.nivel > 0 else 0)
		var ms := vezes / 0.06 + (compila if conta.desde < 3 else 0.0)
		conta.desde += 1
		conta.t += ms
		i += 1
		a.quadro(ms)
	conta.nivel = a.nivel
	a.free()
	return conta

func _initialize() -> void:
	var r := aparelho([5, 8, 12])
	exigir(r.nivel == 2 and r.trocas == 1 and r.ultima > 4.0 and r.ultima < 6.0, "aparelho forte sobe uma vez, depois de três medidas boas: %s" % r)
	r = aparelho([8, 14, 20])
	exigir(r.nivel == 1 and r.trocas == 2, "aparelho do meio tenta subir uma vez, volta e fica, em 10 minutos: %s" % r)
	r = aparelho([14, 30, 45], 2)
	exigir(r.nivel == 0 and r.trocas == 2 and r.ultima < 4.0, "aparelho fraco vai do nível 2 ao 0 em menos de 4 s: %s" % r)
	r = aparelho([8, 12, 14], 1, 60.0, 0.0, 3)
	exigir(r.nivel == 0, "com 3 quadros atrasados em cada 10, desce: %s" % r)
	r = aparelho([5, 8, 12], 1, 60.0, 0.0, 3, 20)
	exigir(r.nivel == 1 and r.trocas == 0, "com 3 quadros atrasados em cada 20, nem sobe nem desce: %s" % r)
	r = aparelho([14, 16, 30], 2, 600.0, 600.0)
	exigir(r.nivel == 1, "o engasgo de compilar shader depois da troca não derruba mais um nível: %s" % r)

	# Agora com o relógio: no nível 1, cada quadro do jogo ocupa 60 ms; no 0, quase nada. E a pausa não conta.
	var no := Automatica.new()
	no.alvo = 40.0
	root.add_child(no)
	paused = true
	for i in 40:
		OS.delay_msec(60)
		await process_frame
	exigir(no.nivel == 1, "com o jogo pausado, mede e desce")
	paused = false
	var comeco := Time.get_ticks_msec()
	while no.nivel == 1 and Time.get_ticks_msec() - comeco < 6000:
		OS.delay_msec(60)
		await process_frame
	var levou := Time.get_ticks_msec() - comeco
	exigir(no.nivel == 0 and levou > 1400 and levou < 4000, "jogo pesado de verdade desce em 1,5 s e pouco (nível %d em %d ms)" % [no.nivel, levou])

	# Pausa logo depois de uma medida: o tempo parado e um quadro que engasga na volta não podem virar um quarto de oito quadros.
	no.nivel = 1
	no.maximo = 2
	no.limpar()
	for i in 9:
		await process_frame
	paused = true
	OS.delay_msec(1600)
	await process_frame
	paused = false
	await process_frame
	OS.delay_msec(60)
	for i in 12:
		await process_frame
	exigir(no.nivel == 1, "o engasgo da volta da pausa derrubou a imagem para o nível %d" % no.nivel)
	no.queue_free()

	# delta não serve para medir: em um quadro de 400 ms, o Godot entrega menos.
	var espiao := Espiao.new()
	root.add_child(espiao)
	OS.delay_msec(400)
	await process_frame
	OS.delay_msec(400)
	await process_frame
	await process_frame
	exigir(espiao.maior < 200.0, "o delta de um quadro de 400 ms veio inteiro, %d ms: o motivo de usar o relógio mudou" % espiao.maior)

	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	print("desceu em %d ms; delta de um quadro de 400 ms: %d ms" % [levou, espiao.maior])
	quit(0 if falhas.is_empty() else 1)

class Espiao extends Node:
	var maior := 0.0
	func _process(delta: float) -> void:
		maior = maxf(maior, delta * 1000.0)
