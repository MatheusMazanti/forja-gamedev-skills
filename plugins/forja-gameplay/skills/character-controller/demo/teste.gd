extends SceneTree
# mede: física
# Joga sozinho: mede altura e tempo do pulo em três taxas de física, arrancada e virada, e confere tolerância de borda, memória do botão e pulo curto.
# Depois joga oito salas ao mesmo tempo: pulo duplo, teto baixo, queda longa, trampolim, aperto cedo demais e piso de blocos desalinhados.
# Por fim, a 30, 60 e 240 Hz: plataforma vazada (forma solta e TileMapLayer), descida dela e quina na cabeça.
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
	for k in 3: # cada taxa em um lugar vazio, mas perto: muito longe da origem, a posição perde precisão
		var hz: int = [30, 60, 240][k]
		Engine.physics_ticks_per_second = hz
		await vazadas(hz, 30000.0 + k * 3000)
		await quinas(hz, 40000.0 + k * 7000)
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

## Pula por baixo de uma plataforma vazada, pousa nela, e desce com baixo + pulo.
func vazadas(hz: int, x: float) -> void:
	var quem: Array[Controle] = []
	for k in 3: # 0: forma solta; 1: TileMapLayer; 2: um pé na vazada e outro no bloco cheio
		var onde := x + k * 1000.0
		bloco(Vector2(onde, 10), Vector2(400, 20))
		if k == 1:
			camada_vazada(Vector2(onde, -48))
		else:
			bloco(Vector2(onde - (100 if k == 2 else 0), -46), Vector2(200, 4), true)
		if k == 2:
			bloco(Vector2(onde + 50, -38), Vector2(100, 20))
		quem.append(corpo(Vector2(onde, -12.5 if k < 2 else -61.0)))
	await passos(hz / 6)
	for k in 2:
		quem[k].apertar_pulo()
	var topo := [0.0, 0.0, 0.0]
	for i in hz:
		await physics_frame
		for k in 3:
			topo[k] = minf(topo[k], quem[k].position.y)
	for k in 2:
		conferir(absf(-12.0 - topo[k] - 72.0) < 1.5, "a plataforma vazada barrou quem subia: %.1f px de pulo a %d Hz, tipo %d" % [-12.0 - topo[k], hz, k])
		conferir(absf(quem[k].position.y + 60.0) < 0.2, "não pousou na plataforma vazada: y %.1f a %d Hz, tipo %d" % [quem[k].position.y, hz, k])
	for j2 in quem:
		j2.abaixado = true
	await passos(hz / 4)
	conferir(quem.all(func(j2: Controle) -> bool: return absf(j2.position.y + 60.0) < 0.2), "caiu da plataforma vazada só com baixo, a %d Hz" % hz)
	for k in 3:
		topo[k] = quem[k].position.y
		quem[k].apertar_pulo()
	for i in hz / 2:
		await physics_frame
		for k in 3:
			topo[k] = minf(topo[k], quem[k].position.y)
	for k in 2:
		conferir(absf(quem[k].position.y + 12.0) < 0.2 and topo[k] > -61.0, "baixo + pulo não desceu da plataforma vazada: y %.1f, topo %.1f a %d Hz, tipo %d" % [quem[k].position.y, topo[k], hz, k])
	conferir(topo[2] < -120.0, "com um pé no bloco cheio, baixo + pulo devia pular: topo %.1f a %d Hz" % [topo[2], hz])
	for j2 in quem:
		j2.queue_free()

## Um bloco 20 px acima da cabeça, que cobre só alguns pixels dela: com 3 passa ao lado, com 6 bate. Dos dois lados, e correndo.
func quinas(hz: int, x: float) -> void:
	var casos := [] # [personagem, px cobertos, lado do desvio, onde começou]
	for cobre: float in [3.0, 6.0]:
		for lado: float in [-1.0, 1.0]:
			var onde := x + casos.size() * 1000.0
			bloco(Vector2(onde, 10), Vector2(400, 20))
			bloco(Vector2(onde + lado * (8.0 - cobre + 20.0), -24.0 - 20.0 - 10.0), Vector2(40, 20))
			casos.append([corpo(Vector2(onde, -12.5)), cobre, -lado, onde])
	var paredes: Array[Controle] = [] # sobem correndo até uma parede, de distâncias diferentes: a quina não pode afastá-los dela
	for k in 8:
		bloco(Vector2(x + 5000.0 + k * 100.0, 10), Vector2(100, 20))
		bloco(Vector2(x + 5000.0 + k * 100.0 + 40.0, -100), Vector2(20, 200))
		paredes.append(corpo(Vector2(x + 5000.0 + k * 100.0 - k, -12.5)))
	var corre := corpo(Vector2(x + 5800.0, -12.5)) # corre para fora de baixo do bloco, que acaba em x + 6000, e pula 8 px antes do fim dele
	bloco(Vector2(x + 6000.0, 10), Vector2(800, 20))
	bloco(Vector2(x + 5900.0, -54), Vector2(200, 20))
	await passos(hz / 6)
	var topo := {}
	for c in casos:
		c[0].apertar_pulo()
		topo[c[0]] = 0.0
	corre.direcao = 1.0
	while corre.position.x < x + 5992.0:
		await physics_frame
		for j2: Controle in topo:
			topo[j2] = minf(topo[j2], j2.position.y)
	corre.apertar_pulo()
	topo[corre] = 0.0
	for j2 in paredes:
		j2.direcao = 1.0
		j2.apertar_pulo()
	var antes: Array = paredes.map(func(j2: Controle) -> float: return j2.position.x)
	var recuo := 0.0
	for i in int(hz * 0.4):
		await physics_frame
		for j2: Controle in topo:
			topo[j2] = minf(topo[j2], j2.position.y)
		for k in 8:
			recuo = maxf(recuo, antes[k] - paredes[k].position.x)
			antes[k] = paredes[k].position.x
	for c in casos:
		var subiu: float = -12.0 - topo[c[0]]
		var andou: float = c[0].position.x - c[3]
		if c[1] == 3.0:
			conferir(absf(subiu - 72.0) < 1.5 and absf(andou - 3.5 * c[2]) < 0.7, "a quina parou o pulo: subiu %.1f px e andou %.1f a %d Hz, esperado 72 e 3 a 4" % [subiu, andou, hz])
		else:
			conferir(absf(subiu - 20.0) < 0.5 and absf(andou) < 0.1, "desviou de uma quina grande demais: subiu %.1f px e andou %.1f a %d Hz" % [subiu, andou, hz])
	conferir(recuo < 0.2, "subindo rente à parede, a quina afastou o personagem %.1f px, a %d Hz" % [recuo, hz])
	if hz > 30: # a 30 Hz, um passo anda 7 px, e o caso vira sorte
		conferir(absf(-12.0 - topo[corre] - 72.0) < 1.5, "correndo, a quina parou o pulo: subiu %.1f px a %d Hz, esperado 72" % [-12.0 - topo[corre], hz])
	for j2: Controle in topo.keys() + paredes:
		j2.queue_free()

func corpo(onde: Vector2) -> Controle:
	var c := CollisionShape2D.new()
	c.shape = RectangleShape2D.new()
	c.shape.size = Vector2(16, 24)
	var novo := Controle.new()
	novo.add_child(c)
	novo.position = onde
	root.add_child(novo)
	return novo

## Uma linha de tiles vazados, com o topo em onde.y: o que o editor grava ao ligar "one way" no polígono do TileSet.
func camada_vazada(onde: Vector2) -> void:
	var fonte := TileSetAtlasSource.new()
	fonte.texture = ImageTexture.create_from_image(Image.create(16, 16, false, Image.FORMAT_RGBA8))
	fonte.texture_region_size = Vector2i(16, 16)
	var tiles := TileSet.new()
	tiles.tile_size = Vector2i(16, 16)
	tiles.add_physics_layer()
	tiles.add_source(fonte, 0)
	fonte.create_tile(Vector2i.ZERO)
	var tile := fonte.get_tile_data(Vector2i.ZERO, 0)
	tile.add_collision_polygon(0)
	tile.set_collision_polygon_points(0, 0, [Vector2(-8, -8), Vector2(8, -8), Vector2(8, -4), Vector2(-8, -4)])
	tile.set_collision_polygon_one_way(0, 0, true)
	var camada := TileMapLayer.new()
	camada.tile_set = tiles
	camada.position = onde
	root.add_child(camada)
	for coluna in range(-6, 6):
		camada.set_cell(Vector2i(coluna, 0), 0, Vector2i.ZERO)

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

func bloco(onde: Vector2, tamanho: Vector2, vazado := false) -> void:
	var b := StaticBody2D.new()
	var f := CollisionShape2D.new()
	f.shape = RectangleShape2D.new()
	f.shape.size = tamanho
	f.one_way_collision = vazado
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
