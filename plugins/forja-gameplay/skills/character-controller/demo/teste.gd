extends SceneTree
# mede: física
# Joga sozinho: mede altura e tempo do pulo em três taxas de física, arrancada e virada, e confere tolerância de borda, memória do botão e pulo curto.
# Depois joga oito salas ao mesmo tempo: pulo duplo, teto baixo, queda longa, trampolim, aperto cedo demais e piso de blocos desalinhados.
const Controle := preload("res://demo/jogador.gd") # class_name só vale depois de importar o projeto
var j: Controle
var falhas: Array[String] = []

func _initialize() -> void:
	bloco(Vector2(0, 10), Vector2(400, 20))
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
	# Depois de uma virada, a arrancada volta a ter a própria taxa: parado, com a virada interrompida no meio e depois de bater em algo.
	var arrancadas := [await tempo_ate(1.0, 220.0)]
	j.direcao = -1.0
	await passos(4)
	await tempo_ate(0.0, 0.0)
	arrancadas.append(await tempo_ate(1.0, 220.0))
	await tempo_ate(-1.0, -220.0)
	await passos(2)
	j.velocity.x = 0.0
	arrancadas.append(await tempo_ate(-1.0, -220.0))
	conferir(arrancadas.all(func(s: float) -> bool: return absf(s - 0.10) < 0.006), "a arrancada depois de virar mudou de tempo: %s" % [arrancadas])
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
	await salas()
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)

## Um personagem em cada sala, longe um do outro, todos no mesmo segundo e meio.
func salas() -> void:
	var duplo := sala(1, 0)
	var teto := sala(2, 0)
	bloco(Vector2(2 * 3000, -37.5), Vector2(400, 20)) # 3 px acima da cabeça
	var queda := sala(3, -4000)
	var trampolim := sala(4, 0)
	var cedo := sala(5, -60)
	var emendas: Array[Controle] = [] # piso de blocos soltos: alinhados, e com os seguintes um pouco mais altos
	for k in 3:
		var forma: Shape2D = [RectangleShape2D.new(), RectangleShape2D.new(), CapsuleShape2D.new()][k]
		emendas.append(sala(6 + k, 0, forma, [0.0, 0.1, 2.0][k]))
	await passos(5)
	duplo.apertar_pulo()
	teto.apertar_pulo()
	trampolim.apertar_pulo() # pula, pousa, e só então pisa no trampolim, com o botão solto
	trampolim.soltar_pulo()
	cedo.apertar_pulo() # pousa 0,25 s depois, e a memória é de 0,12 s
	for j2 in emendas:
		j2.direcao = 1.0
	var topo := {duplo: 0.0, trampolim: 0.0}
	var saidas := 0
	var no_chao := true
	var pulou_cedo := false
	for i in 90:
		if i == 30:
			trampolim.velocity.y = -800.0
		if i == 4:
			duplo.apertar_pulo() # ainda dentro dos 0,10 s da tolerância de borda
		await physics_frame
		for j2: Controle in topo:
			topo[j2] = minf(topo[j2], j2.position.y)
		if no_chao and not teto.is_on_floor():
			saidas += 1
		no_chao = teto.is_on_floor()
		pulou_cedo = pulou_cedo or cedo.velocity.y < 0.0
	print("salas: apertar duas vezes subiu %.1f px, teto baixo deu %d pulo, queda a %.0f px/s, trampolim subiu %.0f px" % [-12.0 - topo[duplo], saidas, queda.velocity.y, -12.0 - topo[trampolim]])
	conferir(absf(-12.0 - topo[duplo] - 72.0) < 1.5, "apertar de novo no ar deu pulo duplo: %.1f px" % (-12.0 - topo[duplo]))
	conferir(saidas == 1, "um aperto embaixo de teto baixo deu %d pulos" % saidas)
	conferir(is_equal_approx(queda.velocity.y, 720.0), "queda sem limite: %.0f px/s" % queda.velocity.y)
	conferir(absf(-12.0 - topo[trampolim] - 288.0) < 6.0, "soltar o botão cortou a subida do trampolim: %.0f px, esperado 288" % (-12.0 - topo[trampolim]))
	conferir(not pulou_cedo, "o aperto de 0,25 s antes do pouso ainda valeu")
	var andou: Array = emendas.map(func(j2: Controle) -> float: return fmod(j2.position.x, 3000.0))
	print("blocos: retângulo em piso alinhado parou em %.0f px, com 0,1 px de diferença em %.0f, e cápsula com 2 px em %.0f" % andou)
	conferir(andou[0] > 250.0 and andou[2] > 250.0, "o personagem ficou preso na emenda dos blocos: %s" % [andou])
	conferir(andou[1] < 170.0, "o retângulo deveria parar em um bloco 0,1 px mais alto, na posição 168: %.0f" % andou[1])

## Sala com piso liso ou, com degrau, piso de blocos de 32 px em que os seis primeiros ficam mais baixos.
func sala(numero: int, altura: float, forma: Shape2D = RectangleShape2D.new(), degrau := -1.0) -> Controle:
	var x := numero * 3000.0
	if degrau < 0.0:
		bloco(Vector2(x, 10), Vector2(400, 20))
	else:
		for k in 20:
			bloco(Vector2(x + k * 32, 16 - (degrau if k >= 6 else 0.0)), Vector2(32, 32))
	var c := CollisionShape2D.new()
	c.shape = forma
	if forma is RectangleShape2D:
		forma.size = Vector2(16, 24)
	else:
		forma.radius = 8.0
		forma.height = 24.0
	var novo := Controle.new()
	novo.add_child(c)
	novo.position = Vector2(x, altura - 12.5)
	root.add_child(novo)
	return novo

func bloco(onde: Vector2, tamanho: Vector2) -> void:
	var b := StaticBody2D.new()
	var f := CollisionShape2D.new()
	f.shape = RectangleShape2D.new()
	f.shape.size = tamanho
	b.add_child(f)
	b.position = onde
	root.add_child(b)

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
