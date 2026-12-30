extends SceneTree
# mede: física
# Primeiro a conta, sem mundo: os números precisam ser os de scripts/carro.mjs, que estão na tabela do SKILL.md.
# Depois o carro no mundo: raspa em um muro, bate de frente, dá ré, bate em outro carro e é dirigido por ações do Input.
const Ajuste := preload("res://demo/ajuste_de_carro.gd") # class_name só vale depois de importar o projeto
const DT := 1.0 / 60.0
var falhas: Array[String] = []

func _initialize() -> void:
	conferir_conta()
	await conferir_mundo()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)

func conferir(certo: bool, texto: String) -> void:
	if not certo:
		falhas.append(texto)

func novo(frente := 0.0) -> Ajuste.Estado:
	var c := Ajuste.Estado.new()
	c.frente = frente
	return c

func com(mudou := {}) -> Ajuste:
	var p := Ajuste.new()
	for k: String in mudou:
		p.set(k, mudou[k])
	return p

func conferir_conta() -> void:
	for x: Array in [[1.15, 3.4, 35.0, 27.0], [0.5, 8.3, 76.0, 17.0]]:
		var p := com({ "aderencia": x[0] })
		var c := novo()
		var t := 0.0
		while c.frente < 100.0 / 3.6 and t < 30.0:
			p.passo(c, 1.0, 0.0, 0.0, false, DT)
			t += DT
		conferir(absf(t / x[1] - 1.0) < 0.05, "0 a 100 em %.1f s com aderência de %.2f; no carro.mjs, %.1f" % [t, x[0], x[1]])
		c = novo(100.0 / 3.6)
		var andou := 0.0
		while c.frente > 0.1 and andou < 200.0:
			p.passo(c, 0.0, 1.0, 0.0, false, DT)
			andou += c.frente * DT
		conferir(absf(andou / x[2] - 1.0) < 0.05, "de 100 a 0 em %.0f m com aderência de %.2f; no carro.mjs, %.0f" % [andou, x[0], x[2]])
		conferir(absf(pico(p, 25.0, 0.0, 1.0, true, 40) / x[3] - 1.0) < 0.05, "freio de mão a %.0f° com aderência de %.2f; no carro.mjs, %.0f" % [pico(p, 25.0, 0.0, 1.0, true, 40), x[0], x[3]])
	conferir(pico(com(), 22.0, 0.45, 1.0, false, 240) < 8.0, "derrapa sozinho com meio gás")
	# Curva constante: 84% da aderência, com a traseira presa.
	var maior := 0.0
	for d in range(1, 11):
		var c := novo(100.0 / 3.6)
		for i in 480:
			com_velocidade(com({ "arco": 0.0 }), c, 100.0 / 3.6, d / 10.0)
		if absf(com().deriva(c)) < 8.0:
			maior = maxf(maior, Vector2(c.frente, c.lado).length() * c.giro / 9.81)
	conferir(absf(maior - 0.97) < 0.02, "o carro entrega %.2f g na curva; no carro.mjs, 0,97" % maior)
	# Derrapando com o gás no fundo, a 90 km/h: sem o arco vira menos do que aderindo; com ele, vira mais.
	var sem := derrapando(com({ "arco": 0.0 }))
	var inteiro := derrapando(com())
	conferir(absf(sem - 0.74) < 0.03 and absf(inteiro - 1.48) < 0.05, "derrapando, %.2f g de lado sem o arco e %.2f g com ele; no carro.mjs, 0,74 e 1,48" % [sem, inteiro])
	# Tecla é tudo ou nada: a traseira só sai com o freio de mão.
	var p2 := com()
	var solto := pico(p2, 20.0, 1.0, 1.0, false, 60)
	var preso := pico(p2, 20.0, 1.0, 1.0, false, 60, true)
	conferir(solto > 15.0 and preso < 10.0, "gás e volante no fundo: %.0f° direto no modelo e %.0f° por comandar()" % [solto, preso])

func com_velocidade(p: Ajuste, c: Ajuste.Estado, v: float, direcao: float) -> void:
	p.passo(c, clampf(v - Vector2(c.frente, c.lado).length(), 0.0, 1.0), 0.0, direcao, false, DT)

func pico(p: Ajuste, v: float, gas: float, direcao: float, mao: bool, passos: int, pela_tecla := false) -> float:
	var c := novo(v)
	var maior := 0.0
	for i in passos:
		var pedais: Array[float] = [gas, 0.0]
		if pela_tecla:
			pedais = p.comandar(c, gas, 0.0, direcao, mao)
		p.passo(c, pedais[0], pedais[1], direcao, mao, DT)
		maior = maxf(maior, absf(p.deriva(c)))
	return maior

func derrapando(p: Ajuste) -> float:
	var c := novo(25.0)
	var antes := 0.0
	var soma := 0.0
	for i in 60:
		var a := -p.deriva(c)
		var rumo := atan2(c.lado, c.frente)
		p.passo(c, 1.0, 0.0, clampf((35.0 - a) / 20.0 - (a - antes) * 1.2, -1.0, 1.0), a < 10.0, DT)
		antes = a
		var virou := angle_difference(rumo, atan2(c.lado, c.frente)) + c.giro * DT # no mundo: o que o rumo mudou mais o que o bico girou
		var v := Vector2(c.frente, c.lado).normalized() * 25.0 # esteira: segura a velocidade para medir só a curva
		c.frente = v.x
		c.lado = v.y
		if i >= 40:
			soma += 25.0 * virou / DT / 9.81 / 20.0
	return soma

# --- No mundo
const Corpo := preload("res://demo/carro.gd")

func conferir_mundo() -> void:
	Engine.time_scale = 6.0 # seis vezes mais rápido que o relógio, com o mesmo passo de 1/60 s
	Engine.physics_ticks_per_second = 360
	Engine.max_physics_steps_per_frame = 32
	bloco(Vector3(0, -0.5, 0), Vector3(4000, 1, 4000))
	bloco(Vector3(0, 1, 5.5), Vector3(4000, 2, 1)) # muro com a face em z = 5: o carro anda no lado de z menor
	await physics_frame
	# Vira para o lado certo: a frente é -Z, e volante para a direita leva a +X.
	var c := carro(Vector3(0, 1.0, -300), Vector3(0, 0, -20))
	c.direcao = 0.5
	c.gas = 0.4
	await passos(60)
	conferir(c.global_position.x > 1.0 and c.global_position.z < -310.0, "com o volante para a direita, foi parar em %s" % c.global_position)
	c.free()
	# Raspa a 20 e a 45 graus: fica paralelo ao muro sozinho e segue.
	for graus: float in [20.0, 45.0, 55.0]:
		var rumo := Vector3(cos(deg_to_rad(graus)), 0, sin(deg_to_rad(graus)))
		c = carro(Vector3(0, 1.0, 0.0), rumo * 25.0)
		c.gas = 1.0
		var forca := [0.0]
		c.bateu.connect(func(f: float, _onde: Vector3) -> void: forca[0] = forca[0] if forca[0] else f) # a primeira pancada
		await passos(180)
		var torto := rad_to_deg((-c.global_basis.z).angle_to(Vector3.RIGHT))
		conferir(torto < 5.0 and c.velocity.x > 25.0 and c.global_position.z < 4.5, "raspando a %.0f°, terminou a %.0f° do muro e a %.0f m/s, em z %.1f" % [graus, torto, c.velocity.x, c.global_position.z])
		conferir(absf(forca[0] - 25.0 * sin(deg_to_rad(graus))) < 2.5, "a força da batida a %.0f° saiu %.1f m/s" % [graus, forca[0]])
		c.free()
	# De frente: o gás não tira ninguém dali, e a ré tira.
	c = carro(Vector3(0, 1.0, 0.0), Vector3(0, 0, 20))
	c.gas = 1.0
	await passos(150)
	conferir(c.velocity.length() < 0.5, "de frente para o muro, o gás deveria deixar o carro preso: %.1f m/s" % c.velocity.length())
	var antes := c.global_position.z
	c.gas = 0.0
	c.pedal = 1.0
	await passos(90)
	conferir(c.global_position.z < antes - 3.0 and c.estado.marcha == -1, "segurar o freio não deu ré: andou %.1f m" % (antes - c.global_position.z))
	c.free()
	# Carro contra carro: o que um perde o outro ganha.
	var a := carro(Vector3(-20, 1.0, -100), Vector3(25, 0, 0))
	var b := carro(Vector3(-13, 1.0, -100.4), Vector3(15, 0, 0))
	b.ajuste = com({ "massa": 2400.0, "inercia": 3400.0 })
	var bateram := [0]
	a.bateu.connect(func(_f: float, _o: Vector3) -> void: bateram[0] += 1)
	b.bateu.connect(func(_f: float, _o: Vector3) -> void: bateram[0] += 1)
	var va := 0.0
	var vb := 0.0
	for i in 60:
		if bateram[0] == 0:
			va = a.velocity.x
			vb = b.velocity.x
		await physics_frame
		if bateram[0] > 0:
			break
	var perdeu := va - a.velocity.x
	var ganhou := b.velocity.x - vb
	conferir(bateram[0] == 1 and perdeu > 3.0 and absf(perdeu / ganhou - 2.0) < 0.1, "batida na traseira de um carro com o dobro da massa: um perdeu %.1f m/s e o outro ganhou %.1f" % [perdeu, ganhou])
	conferir(absf(b.estado.giro) > 0.02, "a batida fora do centro não girou o outro carro")
	a.free()
	b.free()
	await conferir_teclas()

func conferir_teclas() -> void:
	for acao: String in ["gas", "freio", "esquerda", "direita", "mao"]:
		InputMap.add_action(acao)
	var c := carro(Vector3(0, 1.0, -300), Vector3.ZERO)
	Input.action_press("direita")
	Input.action_press("gas")
	c.ler_jogador(DT)
	var primeiro := c.direcao
	for i in 14:
		c.ler_jogador(DT)
	conferir(absf(primeiro - 0.07) < 0.001 and c.direcao == 1.0 and c.gas == 1.0, "a tecla deveria encher o volante em 0,24 s: %.2f no primeiro passo e %.2f em 0,25 s" % [primeiro, c.direcao])
	Input.action_release("direita")
	for i in 8:
		c.ler_jogador(DT)
	conferir(c.direcao == 0.0, "soltar a tecla não centrou o volante em 0,13 s: %.2f" % c.direcao)
	Input.action_press("esquerda", 0.5)
	c.ler_jogador(DT)
	conferir(absf(c.direcao + 0.379) < 0.001, "meio analógico deveria virar 38%%: %.2f" % c.direcao)
	c.free()

func passos(n: int) -> void:
	for i in n:
		await physics_frame

func bloco(onde: Vector3, tamanho: Vector3) -> void:
	var corpo := StaticBody3D.new()
	corpo.add_child(caixa(tamanho))
	corpo.position = onde
	root.add_child(corpo)

func caixa(tamanho: Vector3) -> CollisionShape3D:
	var forma := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = tamanho
	forma.shape = box
	return forma

## Um carro já andando, com a frente para onde ele vai.
func carro(onde: Vector3, anda: Vector3) -> Corpo:
	var c := Corpo.new()
	c.ajuste = com()
	var forma := CollisionShape3D.new()
	var capsula := CapsuleShape3D.new()
	capsula.radius = 0.95
	capsula.height = 4.1
	forma.shape = capsula
	forma.rotation.x = PI / 2.0 # deitada, ao longo da frente
	c.add_child(forma)
	root.add_child(c)
	c.global_position = onde
	if anda != Vector3.ZERO:
		c.look_at(onde + anda)
	c.velocity = anda
	return c
