extends SceneTree
# Joga sozinho: mede altura e tempo do pulo em três taxas de física, arrancada e virada, e confere tolerância de borda, memória do botão e pulo curto.
const Controle := preload("res://demo/jogador.gd") # class_name só vale depois de importar o projeto
var j: Controle
var falhas: Array[String] = []

func _initialize() -> void:
	var chao := StaticBody2D.new()
	var f := CollisionShape2D.new()
	f.shape = RectangleShape2D.new()
	f.shape.size = Vector2(400, 20)
	chao.add_child(f)
	chao.position = Vector2(0, 10)
	root.add_child(chao)
	j = Controle.new()
	var c := CollisionShape2D.new()
	c.shape = RectangleShape2D.new()
	c.shape.size = Vector2(16, 24)
	j.add_child(c)
	root.add_child(j)
	# Os mesmos números de design a 30, 60 e 240 Hz: 72 px em 0,36 s, queda em 0,28 s e toque curto de 22 px.
	for hz in [30, 60, 240]:
		Engine.physics_ticks_per_second = hz
		await recomecar(0)
		j.apertar_pulo()
		var pulo := await medir_pulo()
		conferir(absf(pulo.x - 72.0) < 1.44, "a altura do pulo muda com a taxa de física: %.1f px a %d Hz, esperado 72" % [pulo.x, hz])
		conferir(absf(pulo.y - 0.36) < 1.0 / hz and absf(pulo.z - 0.28) < 1.5 / hz, "subida de %.3f s e queda de %.3f s a %d Hz, esperado 0,36 e 0,28" % [pulo.y, pulo.z, hz])
		await recomecar(0)
		j.apertar_pulo()
		j.soltar_pulo()
		var toque := (await medir_pulo()).x
		conferir(absf(toque - 22.0) < 1.0, "toque curto subiu %.1f px a %d Hz, esperado 22" % [toque, hz])
	# A 240 Hz, porque a 60 Hz um passo é 20% de 0,08 s.
	await recomecar(0)
	var arrancada := await tempo_ate(1.0, 220.0)
	var virada := await tempo_ate(-1.0, -220.0)
	var parada := await tempo_ate(0.0, 0.0)
	conferir(virada < arrancada, "virar demora mais do que arrancar: %.3f s contra %.3f s" % [virada, arrancada])
	conferir(absf(arrancada - 0.10) < 0.006 and absf(virada - 0.08) < 0.006 and absf(parada - 0.08) < 0.006, "arrancada %.3f s, virada %.3f s e parada %.3f s, esperado 0,10, 0,08 e 0,08" % [arrancada, virada, parada])
	Engine.physics_ticks_per_second = 60
	await recomecar(0)
	j.apertar_pulo()
	await passos(3)
	j.soltar_pulo()
	var baixo := (await medir_pulo()).x
	conferir(baixo < 45.0 and baixo > 15.0, "pulo curto subiu %.1f px" % baixo)
	await recomecar(196) # beira da plataforma: anda para fora e pula 4 quadros depois
	j.direcao = 1.0
	while j.is_on_floor():
		await physics_frame
	await passos(4)
	j.apertar_pulo()
	await passos(2)
	conferir(j.velocity.y < 0.0, "não pulou dentro da tolerância de borda")
	await recomecar(196)
	j.direcao = 1.0
	while j.is_on_floor():
		await physics_frame
	await passos(12)
	j.apertar_pulo()
	await passos(2)
	conferir(j.velocity.y > 0.0, "pulou no ar depois da tolerância")
	await recomecar(0)
	j.position.y = -60
	await passos(2)
	while j.position.y < -26: # aperta um pouco antes de tocar o chão
		await physics_frame
	j.apertar_pulo()
	var pulou := false
	for i in 12:
		await physics_frame
		pulou = pulou or j.velocity.y < 0.0
	conferir(pulou, "esqueceu o botão apertado antes do pouso")
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)

func conferir(ok: bool, msg: String) -> void:
	if not ok:
		falhas.append(msg)

func passos(n: int) -> void:
	for i in n:
		await physics_frame

func recomecar(x: float) -> void:
	j.soltar_pulo()
	j.direcao = 0.0
	j.velocity = Vector2.ZERO
	j._botao = 0.0
	j.position = Vector2(x, -12.5)
	await passos(10)

## Altura (px), tempo até o topo (s) e tempo de queda (s) do pulo que está começando.
func medir_pulo() -> Vector3:
	var base := j.position.y
	var menor := base
	var topo := 0
	var n := 0
	while n < 2 * Engine.physics_ticks_per_second:
		await physics_frame
		n += 1
		if j.position.y < menor:
			menor = j.position.y
			topo = n
		elif n > topo + 1 and j.is_on_floor():
			break
	return Vector3(base - menor, float(topo) / Engine.physics_ticks_per_second, float(n - topo) / Engine.physics_ticks_per_second)

## Segundos até chegar à velocidade pedida, andando na direção dada.
func tempo_ate(direcao: float, alvo: float) -> float:
	j.direcao = direcao
	var n := 0
	while absf(j.velocity.x - alvo) > 0.1 and n < 2 * Engine.physics_ticks_per_second:
		await physics_frame
		n += 1
	return float(n) / Engine.physics_ticks_per_second
