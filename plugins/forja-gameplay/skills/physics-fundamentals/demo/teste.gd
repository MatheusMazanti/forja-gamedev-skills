extends SceneTree
# mede: física
# Cada número da skill medido no Godot: limites do atravessamento em 2D e 3D, camadas, força, sono, consulta, plataforma, raquete, gatilho e corrente. No fim, os arquivos de 2D.

const Fisica := preload("res://demo/fisica.gd") # class_name só vale depois de importar o projeto
const Projetil := preload("res://demo/projetil.gd")
const Gatilho := preload("res://demo/gatilho.gd")
const Plataforma := preload("res://demo/plataforma.gd")
const Fisica2D := preload("res://demo/fisica_2d.gd")
const Projetil2D := preload("res://demo/projetil_2d.gd")
const Plataforma2D := preload("res://demo/plataforma_2d.gd")
const G := Vector3(0, -9.8, 0)
var falhas: Array[String] = []

class Andarilho extends CharacterBody3D:
	var forca := 600.0
	# trecho: andar
	func _physics_process(delta: float) -> void:
		velocity = Vector3(3.0, velocity.y - 9.8 * delta, 0.0) # aqui entra o seu character-controller
		var antes := velocity # o move_and_slide() zera a parte que bateu
		move_and_slide()
		Fisica.empurrar(self, antes, forca, delta)
	# fim: andar

class Andarilho2D extends CharacterBody2D:
	var rumo := 300.0
	func _physics_process(delta: float) -> void:
		velocity = Vector2(rumo, velocity.y + 980.0 * delta)
		var antes := velocity
		move_and_slide()
		Fisica2D.empurrar(self, antes, 60000.0, delta)

func conferir(certo: bool, texto: String) -> void:
	if not certo:
		falhas.append(texto)

func passos(n: int) -> void:
	for i in n:
		await physics_frame

func caixa(x: float, y := x, z := x) -> BoxShape3D:
	var f := BoxShape3D.new()
	f.size = Vector3(x, y, z)
	return f

func bola(raio: float) -> SphereShape3D:
	var f := SphereShape3D.new()
	f.radius = raio
	return f

func nascer(c: CollisionObject3D, forma: Shape3D, onde: Vector3, camada := 0) -> CollisionObject3D:
	var f := CollisionShape3D.new()
	f.shape = forma
	c.add_child(f)
	c.position = onde
	if camada:
		Fisica.por(c, camada)
	root.add_child(c)
	return c

func rigido(forma: Shape3D, onde: Vector3, massa := 1.0, camada := 0) -> RigidBody3D: # solto no espaço, sem freio
	var c := RigidBody3D.new()
	c.mass = massa
	c.gravity_scale = 0.0
	c.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	c.can_sleep = false
	return nascer(c, forma, onde, camada)

func livrar(nos: Array) -> void:
	for x in nos:
		if is_instance_valid(x):
			x.free()
	await passos(1)

func _initialize() -> void:
	Engine.physics_ticks_per_second = 480 # 8 vezes mais rápido, com o mesmo passo de 1/60 s
	Engine.time_scale = 8.0
	Engine.max_physics_steps_per_frame = 64
	await passos(1)
	await camadas()
	await forca()
	await atravessar()
	await atravessar_2d()
	await tiro()
	await dormir()
	await consultas()
	await explosao()
	await plataforma()
	await personagem()
	await gatilho()
	await formas()
	await em_2d()
	await plataforma_2d()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: limites do atravessamento, camadas, força, sono, consultas, plataforma e gatilho como a tabela diz")
	quit(0 if falhas.is_empty() else 1)

func camadas() -> void:
	var nomes := Fisica.VE.keys()
	for a in nomes:
		for b in nomes:
			conferir((Fisica.VE[a] & b != 0) == (Fisica.VE[b] & a != 0), "a tabela de camadas só vale para um lado, em %d e %d" % [a, b])
	# Um par de corpos por célula da tabela, um contra o outro.
	var pares := []
	for i in nomes.size():
		for j in range(i, nomes.size()):
			var y := Vector3(0, 10 * i, 10 * j)
			var a := rigido(bola(0.5), y + Vector3(-1, 0, 0), 1.0, nomes[i])
			var b := rigido(bola(0.5), y + Vector3(1, 0, 0), 1.0, nomes[j])
			a.linear_velocity.x = 3
			b.linear_velocity.x = -3
			pares.append([a, b, Fisica.VE[nomes[i]] & nomes[j] != 0, i + 1, j + 1])
	await passos(40)
	for p in pares:
		conferir((p[0].position.x < p[1].position.x) == p[2], "as camadas %d e %d deveriam %s" % [p[3], p[4], "bater" if p[2] else "se atravessar"])
	for p in pares:
		await livrar([p[0], p[1]])
	# Máscara de um lado só: quem enxerga é empurrado, e quem não enxerga vira parede.
	var saida := []
	for mascaras in [[2, 1], [2, 0], [0, 1], [0, 0]]:
		var a := rigido(caixa(1), Vector3(-2, 0, 0))
		var b := rigido(caixa(1), Vector3.ZERO)
		a.collision_layer = 1
		b.collision_layer = 2
		a.collision_mask = mascaras[0]
		b.collision_mask = mascaras[1]
		a.linear_velocity.x = 3
		await passos(60)
		saida.append("%.0f %.0f" % [a.linear_velocity.x + 0.01, b.linear_velocity.x + 0.01])
		await livrar([a, b])
	conferir(saida[1] == "0 0" and saida[2] == "3 3" and saida[3] == "3 0", "máscara de um lado só: esperava parar em b, empurrar sem sentir e atravessar, e deu %s" % [saida])

func forca() -> void:
	for massa in [1.0, 10.0]:
		var v := {}
		for modo in ["força, uma chamada", "força, 60 passos", "força, 2 por passo", "impulso", "velocidade"]:
			var c := rigido(bola(0.5), Vector3.ZERO, massa)
			await passos(1)
			match modo:
				"força, uma chamada": c.apply_central_force(Vector3(30, 0, 0))
				"impulso": c.apply_central_impulse(Vector3(30, 0, 0))
				"velocidade": c.linear_velocity.x = 30
			for i in 60:
				for k in {"força, 60 passos": 1, "força, 2 por passo": 2}.get(modo, 0):
					c.apply_central_force(Vector3(30, 0, 0))
				await passos(1)
			await passos(1)
			v[modo] = snappedf(c.linear_velocity.x, 0.01)
			await livrar([c])
		conferir(v == {"força, uma chamada": 0.5 / massa, "força, 60 passos": 30.0 / massa, "força, 2 por passo": 60.0 / massa, "impulso": 30.0 / massa, "velocidade": 30.0}, "30 em %d kg por 1 s deu %s" % [massa, v])

## 40 bolas de 10 cm contra 10 cm de parede ou de área, cada uma começando um quarto de passo depois da outra. Devolve quantas passaram sem serem vistas.
func perdidas(v: float, area: bool, ccd := false) -> int:
	var alvo := nascer(Area3D.new() if area else StaticBody3D.new(), caixa(0.1, 60, 60), Vector3.ZERO)
	var vistas := {}
	if area:
		alvo.body_entered.connect(func(b: Node3D) -> void: vistas[b] = true)
	var bolas := []
	for i in 40:
		var b := rigido(bola(0.05), Vector3(-1.0 - i / 40.0 * v / 60.0, i % 8 * 2.0 - 8.0, i / 8 * 2.0 - 5.0))
		b.continuous_cd = ccd
		b.linear_velocity.x = v
		bolas.append(b)
	await passos(ceili(60 * (1.5 + v / 60.0) / v) + 4)
	var n := bolas.filter(func(b): return b.position.x > 0.06 and not vistas.has(b)).size()
	await livrar(bolas + [alvo])
	return n

func atravessar() -> void:
	var r := [await perdidas(6, false), await perdidas(12, false), await perdidas(60, false), await perdidas(200, false, true)]
	conferir(r[0] == 0 and r[1] >= 8 and r[2] >= 30 and r[3] == 0, "parede de 10 cm a 6, 12 e 60 m/s, e a 200 com CCD: passaram %s de 40" % [r])
	r = [await perdidas(12, true), await perdidas(30, true), await perdidas(200, true, true)]
	var giram := [await varas(0.98 * (1.0 + 0.05) * 30.0), await varas(0.98 * (0.1 + 0.05) * 30.0)]
	conferir(giram[0] >= 30 and giram[1] == 0, "vara de 1 m que gira, abaixo do limite: com T = 1 m passaram %d de 40, e com T = 10 cm, %d" % giram)
	conferir(r[0] == 0 and absi(r[1] - 24) <= 3 and r[2] >= 34, "área de 10 cm a 12 e 30 m/s, e a 200 com CCD: não viu %s de 40" % [r])

## A vara de 1 m por 10 cm que gira, contra 5 cm de parede: a medida que conta é a menor.
func varas(v: float) -> int:
	var alvo := nascer(StaticBody3D.new(), caixa(0.05, 200, 200), Vector3.ZERO)
	var lista := []
	for i in 40:
		var b := rigido(caixa(1, 0.1, 0.1), Vector3(-2.1 - i / 40.0 * v / 60.0, i % 8 * 3.0 - 12.0, i / 8 * 3.0 - 6.0))
		b.angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
		b.angular_velocity.z = 20.0
		b.linear_velocity.x = v
		lista.append(b)
	await passos(ceili(60 * 5.0 / v) + 6)
	var n := lista.filter(func(b): return b.position.x > 0.0).size()
	await livrar(lista + [alvo])
	return n

func perdidas_2d(v: float, area: bool, ccd := 0, giro := 0.0) -> int: # com giro, caixas no lugar de bolas
	var alvo: CollisionObject2D = Area2D.new() if area else StaticBody2D.new()
	var f := CollisionShape2D.new()
	f.shape = RectangleShape2D.new()
	f.shape.size = Vector2(10, 4000)
	alvo.add_child(f)
	root.add_child(alvo)
	var vistas := {}
	if area:
		alvo.body_entered.connect(func(b: Node2D) -> void: vistas[b] = true)
	var bolas := []
	for i in 40:
		var b := RigidBody2D.new()
		b.gravity_scale = 0
		b.linear_damp_mode = RigidBody2D.DAMP_MODE_REPLACE
		b.continuous_cd = ccd
		b.linear_velocity.x = v
		b.position = Vector2(-100.0 - i / 40.0 * v / 60.0, -1500 + i * 75)
		var c := CollisionShape2D.new()
		if giro:
			c.shape = RectangleShape2D.new()
			c.shape.size = Vector2(10, 10)
			b.angular_damp_mode = RigidBody2D.DAMP_MODE_REPLACE
			b.angular_velocity = giro
		else:
			c.shape = CircleShape2D.new()
			c.shape.radius = 5
		b.add_child(c)
		root.add_child(b)
		bolas.append(b)
	await passos(ceili(60 * (200 + v / 60.0) / v) + 4)
	var n := bolas.filter(func(b): return b.position.x > 6 and not vistas.has(b)).size()
	await livrar(bolas + [alvo])
	return n

func atravessar_2d() -> void:
	var moeda := Area2D.new()
	Fisica.por(moeda, Fisica.GATILHO)
	conferir(moeda.collision_layer == 64 and moeda.collision_mask == Fisica.JOGADOR, "Fisica.por() não serve em 2D")
	moeda.free()
	var r := [await perdidas_2d(600, false), await perdidas_2d(1200, false), await perdidas_2d(3000, false), await perdidas_2d(1200, true), await perdidas_2d(3000, true)]
	conferir(r == [0, 20, 32, 0, 24], "2D, 10 px contra 10 px: a conta diz 0, 20 e 32 na parede e 0 e 24 na área, e deu %s" % [r])
	r = [await perdidas_2d(20000, false, RigidBody2D.CCD_MODE_CAST_RAY), await perdidas_2d(3000, false, RigidBody2D.CCD_MODE_CAST_SHAPE)]
	conferir(r == [0, 32], "CCD em 2D: Cast Ray deveria segurar todas, e Cast Shape não faz nada no 4.8; passaram %s" % [r])
	r = [await perdidas_2d(4000, false, RigidBody2D.CCD_MODE_CAST_RAY, 5.0), await perdidas_2d(10000, false, RigidBody2D.CCD_MODE_CAST_RAY, 5.0)]
	conferir(r[0] >= 12 and r[1] >= 25, "caixa que gira a 5 rad/s em 2D, com Cast Ray, a 40 e 100 m/s: passaram %s de 40" % [r])

func tiro() -> void:
	for v in [5.0, 200.0, 2000.0]:
		var parede := nascer(StaticBody3D.new(), caixa(20, 20, 0.02), Vector3(0, 0, -30), Fisica.CENARIO)
		var hitbox := nascer(Area3D.new(), caixa(2), Vector3(5, 0, -20), Fisica.INIMIGO)
		var dono := nascer(CharacterBody3D.new(), caixa(1), Vector3(0, 0, 0), Fisica.JOGADOR)
		var toques := []
		for x in [0.0, 5.0]:
			var t := Projetil.new()
			t.velocidade = v
			t.vida = 10.0
			t.ve_areas = true
			t.dono = dono
			t.mascara |= Fisica.JOGADOR
			t.position.x = x
			t.acertou.connect(func(quem, ponto, normal): toques.append([quem, ponto, normal]))
			root.add_child(t)
		await passos(ceili(35.0 / v * 60.0) + 2)
		var certos := toques.filter(func(t): return (t[0] == parede and absf(t[1].z + 29.99) < 0.06 and t[2].z > 0.9) or (t[0] == hitbox and absf(t[1].z + 19.0) < 0.06))
		conferir(toques.size() == 2 and certos.size() == 2, "a %d m/s, a varredura deveria acertar a parede de 2 cm e a área, uma vez cada: %s" % [v, toques])
		await livrar([parede, hitbox, dono])
	var perdido := Projetil.new()
	perdido.vida = 0.5
	root.add_child(perdido)
	await passos(27)
	var ainda := is_instance_valid(perdido)
	await passos(6)
	conferir(ainda and not is_instance_valid(perdido), "o tiro para o vazio deveria sumir em 0,5 s")
	var muro := nascer(StaticBody3D.new(), caixa(4, 4, 0.2), Vector3.ZERO, Fisica.CENARIO)
	await passos(1)
	var bateu := [0]
	var colado := Projetil.new()
	colado.position.z = 0.08 # a ponta do cano já entrou na parede
	colado.acertou.connect(func(_q, _p, _n): bateu[0] += 1)
	root.add_child(colado)
	await passos(3)
	conferir(bateu[0] == 1, "o tiro que nasceu encostado na parede passou por ela")
	await livrar([muro, colado])

func dormir() -> void:
	for caso in ["tirar o chão", "virar a gravidade", "tirar e acordar", "empurrar"]:
		var chao := nascer(StaticBody3D.new(), caixa(4, 1, 4), Vector3.ZERO, Fisica.CENARIO)
		var c: RigidBody3D = nascer(RigidBody3D.new(), caixa(1), Vector3(0, 1, 0), Fisica.OBJETO)
		await passos(120)
		conferir(c.sleeping, "a caixa parada por 2 s não dormiu")
		if caso == "virar a gravidade":
			PhysicsServer3D.area_set_param(root.world_3d.space, PhysicsServer3D.AREA_PARAM_GRAVITY_VECTOR, Vector3.UP)
		elif caso == "empurrar":
			c.apply_central_impulse(Vector3(0, 5, 0))
		else:
			chao.free()
			if caso == "tirar e acordar":
				Fisica.acordar(root.world_3d.direct_space_state, Vector3.ZERO, Vector3(4, 1, 4))
		await passos(30)
		var andou := absf(c.position.y - 1.0)
		conferir((andou > 0.5) == (caso in ["tirar e acordar", "empurrar"]), "corpo dormindo, %s: andou %.2f m" % [caso, andou])
		PhysicsServer3D.area_set_param(root.world_3d.space, PhysicsServer3D.AREA_PARAM_GRAVITY_VECTOR, Vector3.DOWN)
		await livrar([chao, c])

func consultas() -> void:
	var espaco := root.world_3d.direct_space_state
	var alvo := nascer(StaticBody3D.new(), caixa(1), Vector3.ZERO)
	await passos(2)
	var area := nascer(Area3D.new(), caixa(2), Vector3.ZERO) as Area3D
	var logo := area.get_overlapping_bodies().size()
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = caixa(2)
	var consulta := espaco.intersect_shape(q).size()
	await passos(2)
	conferir(logo == 0 and area.get_overlapping_bodies().size() == 1 and consulta == 1, "área recém-criada viu %d, e a consulta viu %d" % [logo, consulta])
	var bate := func(x: float) -> bool: return not espaco.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(x, 10, 0), Vector3(x, -10, 0))).is_empty()
	alvo.position.x = 50
	var velho: bool = bate.call(0.0) and not bate.call(50.0)
	alvo.force_update_transform()
	conferir(velho and bate.call(50.0), "o raio no mesmo quadro deveria ver o corpo no lugar velho, até force_update_transform()")
	conferir(espaco.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(50, 0, 0), Vector3(50, -10, 0))).is_empty(), "o raio que nasce dentro da forma acertou ela")
	await livrar([alvo, area])

func explosao() -> void:
	var perto := rigido(caixa(1), Vector3(2, 0, 0), 2.0, Fisica.OBJETO)
	var extra := CollisionShape3D.new()
	extra.shape = bola(0.6)
	perto.add_child(extra) # duas formas no mesmo corpo
	var longe := rigido(caixa(1), Vector3(0, 0, 4), 2.0, Fisica.OBJETO)
	var protegido := rigido(caixa(1), Vector3(-3, 0, 0), 2.0, Fisica.OBJETO)
	var parede := nascer(StaticBody3D.new(), caixa(0.2, 4, 4), Vector3(-1.5, 0, 0), Fisica.CENARIO)
	var muitos := []
	for i in 40:
		muitos.append(rigido(bola(0.05), Vector3(0, -3, 0) + Vector3(i % 7, 0, i / 7) * 0.2, 1.0, Fisica.OBJETO))
	await passos(2)
	var quem: Array = Fisica.explodir(root.world_3d.direct_space_state, Vector3.ZERO, 6.0, 30.0)
	await passos(1)
	conferir(quem.size() == 42 and protegido not in quem, "a explosão atingiu %d, e eram 42, sem a caixa atrás da parede" % quem.size())
	conferir(absf(perto.linear_velocity.x - 10.0) < 0.2 and absf(longe.linear_velocity.z - 5.0) < 0.2, "a explosão deveria dar 10 m/s a 2 m e 5 m/s a 4 m: deu %.1f e %.1f" % [perto.linear_velocity.x, longe.linear_velocity.z])
	await livrar(muitos + [perto, longe, protegido, parede])

func plataforma() -> void:
	for fisica in [true, false]:
		var p: Node3D = nascer(Plataforma.new() if fisica else StaticBody3D.new(), caixa(6, 0.5, 6), Vector3.ZERO)
		var gente := nascer(CharacterBody3D.new(), caixa(0.6, 1.8, 0.6), Vector3(1, 1.2, 0)) as CharacterBody3D
		var solta: RigidBody3D = nascer(RigidBody3D.new(), caixa(0.5), Vector3(-1, 0.55, 0))
		var x := 0.0
		for i in 120:
			if not fisica:
				p.position.x = 2.0 - 2.0 * cos(PI * (i + 1) / 120.0)
			gente.velocity = Vector3(0, gente.velocity.y - 9.8 / 60, 0)
			gente.move_and_slide()
			await passos(1)
			x = gente.position.x - 1.0
		conferir((x > 3.7 and solta.position.x > 2.5) if fisica else (absf(x) < 0.1 and solta.position.x < 0.0), "plataforma %s andou 4 m, a pessoa %.2f e a caixa %.2f" % ["da skill" if fisica else "movida por position", x, solta.position.x + 1.0])
		await livrar([p, gente, solta])
	for tipo in ["animado", "estático"]: # a raquete a 6 m/s contra a bola parada
		var raquete := nascer(AnimatableBody3D.new() if tipo == "animado" else StaticBody3D.new(), caixa(0.5, 2, 2), Vector3.ZERO)
		var b := rigido(bola(0.25), Vector3(2, 0, 0))
		for i in 30:
			raquete.position.x += 0.1
			await passos(1)
		await passos(2)
		conferir(absf(b.linear_velocity.x - (6.0 if tipo == "animado" else 0.0)) < 0.1, "raquete a 6 m/s em corpo %s: a bola saiu a %.2f m/s" % [tipo, b.linear_velocity.x])
		await livrar([raquete, b])

func personagem() -> void:
	for empurra in [false, true]:
		var chao := nascer(StaticBody3D.new(), caixa(40, 1, 40), Vector3(0, -0.5, 0), Fisica.CENARIO)
		var c: RigidBody3D = nascer(RigidBody3D.new(), caixa(1), Vector3(1.5, 0.5, 0), Fisica.OBJETO)
		c.mass = 20.0
		var gente := Andarilho.new()
		gente.forca = 600.0 if empurra else 0.0
		nascer(gente, caixa(0.6, 1.8, 0.6), Vector3(0, 0.95, 0), Fisica.JOGADOR)
		await passos(65)
		var andou := c.position.x - 1.5
		conferir((andou > 1.2 and gente.position.x < c.position.x) if empurra else absf(andou) < 0.05, "personagem a 3 m/s contra 20 kg, %s: a caixa andou %.2f m" % ["com empurrar()" if empurra else "sem nada", andou])
		await livrar([chao, c, gente])
	# Em pé na caixa, ninguém a empurra para baixo; e a caixa leve não dispara na frente de quem empurra.
	var piso := nascer(StaticBody3D.new(), caixa(40, 1, 40), Vector3(0, -0.5, 0), Fisica.CENARIO)
	var leve: RigidBody3D = nascer(RigidBody3D.new(), caixa(1), Vector3(1.5, 0.5, 0), Fisica.OBJETO)
	leve.mass = 1.0
	leve.can_sleep = false
	var quem := Andarilho.new()
	nascer(quem, caixa(0.6, 1.8, 0.6), Vector3(0, 0.95, 0), Fisica.JOGADOR)
	var maior := 0.0
	for i in 65:
		await passos(1)
		maior = maxf(maior, leve.linear_velocity.x)
	conferir(maior > 2.0 and maior < 3.2, "a caixa de 1 kg empurrada por quem anda a 3 m/s chegou a %.1f m/s" % maior)
	await livrar([piso, leve, quem])
	var solta := rigido(caixa(1), Vector3.ZERO, 20.0, Fisica.OBJETO) # sem chão nem gravidade: qualquer empurrão para baixo aparece
	var em_pe := Andarilho.new()
	nascer(em_pe, caixa(0.6, 1.8, 0.6), Vector3(-0.4, 1.45, 0), Fisica.JOGADOR)
	await passos(15)
	conferir(em_pe.get_slide_collision_count() > 0 and absf(solta.position.y) < 0.05, "quem anda em cima da caixa a empurrou para baixo: %.2f m" % solta.position.y)
	await livrar([solta, em_pe])

func gatilho() -> void:
	var cru := nascer(Area3D.new(), caixa(2), Vector3.ZERO) as Area3D
	var g := nascer(Gatilho.new(), caixa(2), Vector3.ZERO)
	var conta := {"cru": 0, "formas": 0, "entrou": 0, "saiu": 0}
	cru.body_entered.connect(func(_c): conta.cru += 1)
	cru.body_shape_entered.connect(func(_r, _c, _i, _j): conta.formas += 1)
	g.entrou.connect(func(_c): conta.entrou += 1)
	g.saiu.connect(func(_c): conta.saiu += 1)
	var c := nascer(CharacterBody3D.new(), caixa(1), Vector3(-5, 0, 0))
	var f := CollisionShape3D.new()
	f.shape = bola(0.5)
	c.add_child(f)
	await passos(2)
	for i in 60: # 1 s parado na borda, tremendo 1 cm
		c.position.x = -1.5 + 0.01 * sin(i * 1.3)
		await passos(1)
	conferir(conta.cru >= 8 and conta.formas > conta.cru and conta.entrou == 1 and conta.saiu == 0, "tremendo na borda por 1 s: a área contou %d entradas, e o Gatilho %d" % [conta.cru, conta.entrou])
	c.position.x = -5
	await passos(6)
	var cedo: int = conta.saiu
	await passos(20)
	conferir(cedo == 0 and conta.saiu == 1, "a saída deveria valer depois de 0,2 s fora: %d logo, e %d depois" % [cedo, conta.saiu])
	c.position.x = 0
	await passos(3)
	c.queue_free()
	await passos(20)
	conferir(conta.entrou == 2 and g._dentro.is_empty(), "quem foi apagado dentro do gatilho continua contado")
	await livrar([cru, g])
	var moeda := nascer(Gatilho.new(), caixa(2), Vector3.ZERO)
	moeda.uma_vez = true
	var pegou := [0]
	moeda.entrou.connect(func(_c): pegou[0] += 1; moeda.queue_free())
	var dois := [nascer(CharacterBody3D.new(), caixa(0.5), Vector3(0.6, 0, 0)), nascer(CharacterBody3D.new(), caixa(0.5), Vector3(-0.6, 0, 0))]
	await passos(5)
	conferir(pegou[0] == 1, "a moeda com dois corpos no mesmo passo foi pega %d vezes" % pegou[0])
	await livrar(dois)
	var porta := nascer(Gatilho.new(), caixa(2), Vector3.ZERO)
	porta.uma_vez = true
	var diario := []
	porta.entrou.connect(func(x): diario.append("+" + x.name))
	porta.saiu.connect(func(x): diario.append("-" + x.name))
	var ana := nascer(CharacterBody3D.new(), caixa(0.5), Vector3(5, 0, 0))
	ana.name = "ana"
	var rui := nascer(CharacterBody3D.new(), caixa(0.5), Vector3(-5, 0, 0))
	rui.name = "rui"
	for x in [ana, rui, ana]:
		var fora: Vector3 = x.position
		x.position = Vector3.ZERO
		await passos(5)
		x.position = fora
		await passos(20)
	conferir(diario == ["+ana", "-ana"], "no gatilho de uma vez, saiu quem não entrou: %s" % [diario])
	await livrar([porta, ana, rui])

func formas() -> void:
	for tipo in ["caixa", "malha"]:
		var malha := BoxMesh.new()
		malha.size = Vector3(4, 4, 4)
		var e := nascer(StaticBody3D.new(), caixa(4) if tipo == "caixa" else malha.create_trimesh_shape(), Vector3.ZERO)
		var b := rigido(bola(0.3), Vector3(0.5, 0.8, 0))
		await passos(60)
		conferir((b.position.length() > 2.0) == (tipo == "caixa"), "bola que nasce dentro de %s: ficou em %s" % [tipo, b.position])
		await livrar([e, b])
	var pulou := []
	for caso in [["bola", 0.5, 40], ["bola", 0.3, 40], ["cápsula", 0.5, 40], ["cápsula", 0.3, 40], ["cápsula", 0.25, 40], ["caixa", 0.5, 40], ["bola", 0.5, 1]]: # a mesma pista de 40 m, em blocos ou inteira
		var pista := []
		var blocos: int = caso[2]
		for i in blocos:
			pista.append(nascer(StaticBody3D.new(), caixa(40.0 / blocos, 1, 4), Vector3((i + 0.5) * 40.0 / blocos - 20.0, -0.5, 0)))
		var forma: Shape3D = bola(caso[1]) if caso[0] == "bola" else caixa(caso[1] * 2.0) if caso[0] == "caixa" else CapsuleShape3D.new()
		if forma is CapsuleShape3D:
			forma.radius = caso[1]
			forma.height = 1.8
		var pe: float = 0.9 if forma is CapsuleShape3D else caso[1]
		var b: RigidBody3D = nascer(RigidBody3D.new(), forma, Vector3(-15, pe, 0))
		b.lock_rotation = true
		b.physics_material_override = PhysicsMaterial.new()
		b.physics_material_override.friction = 0.0
		await passos(20)
		var alto := 0.0
		for i in 90:
			b.linear_velocity.x = 6
			await passos(1)
			alto = maxf(alto, b.position.y - pe)
		pulou.append(snappedf(alto, 0.001))
		await livrar(pista + [b])
	conferir(pulou[0] > 0.01 and absf(pulou[1] - 0.035) < 0.005 and absf(pulou[0] - pulou[2]) < 0.003 and absf(pulou[1] - pulou[3]) < 0.003 and absf(pulou[4] - 0.05) < 0.008 and pulou[5] < 0.004 and pulou[6] < 0.004, "nas emendas, quanto menor o raio, mais alto o tropeço: bola de 50 e 30 cm, cápsula de 50, 30 e 25, caixa, e pista inteira pularam %s m" % [pulou])
	var alturas := []
	for lado in [0.02, 0.2]: # a mesma pilha de 6 em dois tamanhos
		var chao := nascer(StaticBody3D.new(), caixa(50, 1, 50), Vector3(0, -0.5, 0))
		var pilha := []
		for i in 6:
			pilha.append(nascer(RigidBody3D.new(), caixa(lado), Vector3(0, lado * (i + 0.5), 0)))
		await passos(400)
		alturas.append(pilha[5].position.y / lado)
		await livrar(pilha + [chao])
	conferir(alturas[0] < 2.0 and alturas[1] > 5.4, "a pilha de 6 deveria cair com caixas de 2 cm e ficar com caixas de 20 cm: topo em %s lados" % [alturas])
	var esticou := []
	for carga in [1.0, 100.0]: # corrente de 4 m com 10 elos de 1 kg
		var topo := nascer(StaticBody3D.new(), caixa(0.2), Vector3.ZERO, Fisica.CENARIO)
		var antes: Node3D = topo
		var tudo := [topo]
		for i in 10:
			var elo: RigidBody3D = nascer(RigidBody3D.new(), caixa(0.1, 0.3, 0.1), Vector3(0, -0.4 * (i + 1), 0))
			elo.collision_mask = 0
			elo.collision_layer = 0
			elo.mass = carga if i == 9 else 1.0
			var pino := PinJoint3D.new()
			pino.position.y = -0.4 * i - 0.2
			root.add_child(pino)
			pino.node_a = pino.get_path_to(antes)
			pino.node_b = pino.get_path_to(elo)
			tudo.append_array([elo, pino])
			antes = elo
		await passos(180)
		esticou.append(snappedf(-antes.position.y - 4.0, 0.01))
		await livrar(tudo)
	conferir(esticou[0] < 0.03 and esticou[1] > 0.1, "a corrente de 4 m esticou %s m com 1 kg e com 100 kg na ponta" % [esticou])

## Os três arquivos de 2D, e o gatilho com 3D trocado por 2D.
func ret(x: float, y := x) -> RectangleShape2D:
	var f := RectangleShape2D.new()
	f.size = Vector2(x, y)
	return f

func nascer_2d(c: CollisionObject2D, forma: Shape2D, onde: Vector2, camada := 0) -> CollisionObject2D:
	var f := CollisionShape2D.new()
	f.shape = forma
	c.add_child(f)
	c.position = onde
	if camada:
		Fisica.por(c, camada)
	root.add_child(c)
	return c

func em_2d() -> void:
	for v in [500.0, 20000.0, 200000.0]:
		var parede := nascer_2d(StaticBody2D.new(), ret(2, 400), Vector2(3000, 0), Fisica.CENARIO)
		var hitbox := nascer_2d(Area2D.new(), ret(200), Vector2(2000, 500), Fisica.INIMIGO)
		var dono := nascer_2d(CharacterBody2D.new(), ret(100), Vector2.ZERO, Fisica.JOGADOR)
		var toques := []
		for y in [0.0, 500.0]:
			var t := Projetil2D.new()
			t.velocidade = v
			t.vida = 10.0
			t.ve_areas = true
			t.dono = dono
			t.mascara |= Fisica.JOGADOR
			t.position.y = y
			t.acertou.connect(func(quem, ponto, normal): toques.append([quem, ponto, normal]))
			root.add_child(t)
		await passos(ceili(3500.0 / v * 60.0) + 2)
		var certos := toques.filter(func(t): return (t[0] == parede and absf(t[1].x - 2999.0) < 6.0 and t[2].x < -0.9) or (t[0] == hitbox and absf(t[1].x - 1900.0) < 6.0))
		conferir(toques.size() == 2 and certos.size() == 2, "em 2D, a %d px/s, a varredura deveria acertar a parede de 2 px e a área, uma vez cada: %s" % [v, toques])
		await livrar([parede, hitbox, dono])
	var chao := nascer_2d(StaticBody2D.new(), ret(4000, 100), Vector2(0, 50), Fisica.CENARIO)
	var c: RigidBody2D = nascer_2d(RigidBody2D.new(), ret(100), Vector2(150, -50), Fisica.OBJETO)
	c.mass = 20.0
	var gente := nascer_2d(Andarilho2D.new(), ret(60, 180), Vector2(0, -95), Fisica.JOGADOR) as Andarilho2D
	var maior := 0.0
	for i in 65:
		await passos(1)
		maior = maxf(maior, c.linear_velocity.x)
	conferir(c.position.x > 270.0 and maior < 305.0, "em 2D, o personagem a 300 px/s levou a caixa de 20 kg %.0f px, a até %.0f px/s" % [c.position.x - 150.0, maior])
	gente.free()
	await passos(150)
	var dormia := c.sleeping
	chao.free()
	Fisica2D.acordar(root.world_2d.direct_space_state, Vector2(0, 50), Vector2(4000, 100))
	await passos(30)
	conferir(dormia and c.position.y > 50.0, "em 2D, a caixa acordada não caiu: dormia %s, y %.0f" % [dormia, c.position.y])
	c.free()
	var perto := nascer_2d(RigidBody2D.new(), ret(100), Vector2(200, 0), Fisica.OBJETO) as RigidBody2D
	perto.gravity_scale = 0.0
	perto.linear_damp_mode = RigidBody2D.DAMP_MODE_REPLACE
	perto.mass = 2.0
	var extra := CollisionShape2D.new()
	extra.shape = ret(40)
	perto.add_child(extra)
	var protegido := nascer_2d(RigidBody2D.new(), ret(100), Vector2(-300, 0), Fisica.OBJETO)
	var muro := nascer_2d(StaticBody2D.new(), ret(20, 400), Vector2(-150, 0), Fisica.CENARIO)
	await passos(2)
	var quem: Array = Fisica2D.explodir(root.world_2d.direct_space_state, Vector2.ZERO, 600.0, 3000.0)
	await passos(1)
	conferir(quem == [perto] and absf(perto.linear_velocity.x - 1000.0) < 20.0, "em 2D, a explosão de 3.000 deveria dar 1.000 px/s aos 2 kg que estão a 2 m: atingiu %d, e deu %.0f" % [quem.size(), perto.linear_velocity.x])
	await livrar([perto, protegido, muro])
	var g2 := GDScript.new()
	g2.source_code = FileAccess.get_file_as_string("res://demo/gatilho.gd").replace("class_name Gatilho\n", "").replace("3D", "2D")
	g2.reload()
	var porta := nascer_2d(g2.new(), ret(200), Vector2.ZERO)
	var diario := []
	porta.entrou.connect(func(_x): diario.append("+"))
	porta.saiu.connect(func(_x): diario.append("-"))
	var ana := nascer_2d(CharacterBody2D.new(), ret(50), Vector2.ZERO)
	await passos(5)
	ana.position.x = 500
	await passos(20)
	conferir(diario == ["+", "-"], "gatilho.gd com 3D trocado por 2D: %s" % [diario])
	await livrar([porta, ana])

## A caixa em cima da plataforma: a que parte logo, a que espera a caixa dormir, a lenta e o elevador que desce.
func plataforma_2d() -> void:
	for caso in [["logo", Vector2(400, 0), 2.0, 0], ["depois de 2 s", Vector2(400, 0), 2.0, 120], ["devagar", Vector2(100, 0), 10.0, 0], ["para baixo", Vector2(0, 300), 2.0, 120]]:
		var p := Plataforma2D.new()
		p.ate = caso[1]
		p.ida = caso[2]
		nascer_2d(p, ret(600, 50), Vector2.ZERO, Fisica.CENARIO)
		p.set_physics_process(caso[3] == 0)
		var c := nascer_2d(RigidBody2D.new(), ret(50), Vector2(-100, -50.5), Fisica.OBJETO) as RigidBody2D
		await passos(caso[3] + 1)
		var dormia := c.sleeping
		p.set_physics_process(true)
		await passos(int(caso[2] * 60.0))
		var foi := c.position - Vector2(-100, -50)
		conferir((dormia or caso[3] == 0) and foi.distance_to(caso[1]) < caso[1].length() * 0.4, "plataforma 2D que parte %s e anda %s: a caixa andou %s" % [caso[0], caso[1], foi.round()])
		await livrar([p, c])
