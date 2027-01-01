extends SceneTree
# mede: física, tempo
## Piscina de cenas em GDScript: confere que nada nasce em jogo, que o objeto guardado sai da física (também quando é devolvido no sinal de colisão), e mede quanto custa cada caminho.

# trecho: piscina
class Piscina:
	var livres: Array[Node2D] = []
	var criados := 0
	var _cena: PackedScene
	var _pai: Node

	func _init(cena: PackedScene, pai: Node, tamanho: int) -> void:
		_cena = cena
		_pai = pai
		for i in tamanho:
			_guardar(_criar())  # tudo no carregamento, não no meio da ação

	func _criar() -> Node2D:
		criados += 1
		var no: Node2D = _cena.instantiate()
		_pai.add_child(no)
		return no

	func pegar(onde: Vector2) -> Node2D:
		while not livres.is_empty() and not is_instance_valid(livres.back()):
			livres.pop_back()  # um queue_free() antigo liberou o nó já guardado
		var no: Node2D = _criar() if livres.is_empty() else livres.pop_back()  # se criados subir em jogo, aumente o tamanho
		no.position = onde
		no.show()
		no.process_mode = Node.PROCESS_MODE_INHERIT
		if no is RigidBody2D:  # depois que andou, o corpo rígido ignora position e volta para onde foi guardado
			PhysicsServer2D.body_set_state(no.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM, no.global_transform)
		return no

	func devolver(no: Node2D) -> void:
		_guardar.call_deferred(no)  # só no fim do quadro: em um sinal de colisão, o Godot se recusa a tirar o corpo da física

	func _guardar(no: Node2D) -> void:
		if no.process_mode == Node.PROCESS_MODE_DISABLED:
			return  # já guardado: a bala tocou dois alvos no mesmo quadro
		no.hide()
		no.process_mode = Node.PROCESS_MODE_DISABLED  # interrompe scripts, timers e animação, e tira o corpo da física
		livres.append(no)
# fim: piscina

const N := 500
var falhas: Array[String] = []

func exigir(ok: bool, caso: String, medido: String) -> void:
	if not ok:
		falhas.append("%s (%s)" % [caso, medido])

func montar(filhos: Array[Node], raiz: Node2D = Area2D.new()) -> PackedScene:
	var forma := CollisionShape2D.new()
	forma.shape = CircleShape2D.new()
	filhos.append(forma)
	for no in filhos:
		raiz.add_child(no)
		no.owner = raiz
	var cena := PackedScene.new()
	cena.pack(raiz)
	raiz.free()
	return cena

## Microssegundos por objeto para nascer e, alguns quadros depois, morrer. Fica com a melhor de 5 rodadas, a menos perturbada pela máquina.
## Só vale com o jogo rodando: em _initialize a raiz ainda não está na árvore, e os nós entrariam sem física nem desenho.
func medir(nascer: Callable, morrer: Callable) -> float:
	var melhor := INF
	for rodada in 5:
		var nos: Array[Node2D] = []
		var t := Time.get_ticks_usec()
		for i in N:
			nos.append(nascer.call(Vector2(i * 100, 0)))
		var gasto := Time.get_ticks_usec() - t
		await physics_frame
		await physics_frame
		await process_frame
		t = Time.get_ticks_usec()
		for no in nos:
			morrer.call(no)
		var fim := [0]
		(func() -> void: fim[0] = Time.get_ticks_usec()).call_deferred()  # a piscina guarda no fim do quadro, e a conta inclui isso
		await process_frame
		melhor = minf(melhor, float(gasto + fim[0] - t) / N)
	return melhor

## [instanciar e liberar, pegar e devolver]
func comparar(cena: PackedScene, pai: Node) -> Array[float]:
	var instanciar := func(onde: Vector2) -> Node2D:
		var no: Node2D = cena.instantiate()
		no.position = onde
		pai.add_child(no)
		return no
	var sem: float = await medir(instanciar, func(no: Node2D) -> void: no.free())
	var piscina := Piscina.new(cena, pai, N)
	exigir(piscina.criados == N, "a piscina cria tudo no carregamento", "%d criados" % piscina.criados)
	var com: float = await medir(piscina.pegar, piscina.devolver)
	exigir(piscina.criados == N, "nenhum objeto nasce em jogo", "%d criados para %d lugares" % [piscina.criados, N])
	for no in piscina.livres:
		no.free()
	return [sem, com]

func _initialize() -> void:
	var fase := Node2D.new()
	root.add_child(fase)
	var bala := montar([Sprite2D.new()])
	var inimigo := montar([Sprite2D.new(), AnimationPlayer.new(), Timer.new(), AudioStreamPlayer2D.new(), GPUParticles2D.new(), NavigationAgent2D.new(), Label.new(), Area2D.new()])
	await process_frame
	var custo_bala: Array[float] = await comparar(bala, fase)
	var custo_inimigo: Array[float] = await comparar(inimigo, fase)
	exigir(custo_inimigo[1] < custo_inimigo[0] * 0.5, "reaproveitar custa menos da metade de instanciar", "%.1f contra %.1f µs" % [custo_inimigo[1], custo_inimigo[0]])

	var piscina := Piscina.new(bala, fase, 1)
	var sensor: Area2D = bala.instantiate()
	fase.add_child(sensor)
	for i in 3:
		await physics_frame
	var esperando := sensor.get_overlapping_areas().size()
	var a_vista := piscina.livres.any(func(no: Node2D) -> bool: return no.is_visible_in_tree())
	exigir(esperando == 0 and not a_vista, "antes de ser pega, a bala nem aparece nem entra na física", "%d contato, visível: %s" % [esperando, a_vista])
	var usada := piscina.pegar(Vector2(5, 0))
	for i in 3:
		await physics_frame
	var ativa := sensor.get_overlapping_areas().size()
	var visivel := usada.is_visible_in_tree()
	piscina.devolver(usada)
	for i in 3:
		await physics_frame
	var guardada := sensor.get_overlapping_areas().size()
	exigir(ativa == 1 and guardada == 0, "a bala guardada não acerta ninguém", "%d contato em uso, %d guardada" % [ativa, guardada])
	exigir(visivel and not usada.is_visible_in_tree(), "a bala aparece ao ser pega e some ao ser guardada", "%s e %s" % [visivel, usada.is_visible_in_tree()])

	# Um Timer da cena, de 0,02 s, conta quanto do objeto continua rodando.
	var relogio := Timer.new()
	relogio.wait_time = 0.02
	relogio.autostart = true
	var bombas := Piscina.new(montar([relogio]), fase, 1)
	var bomba := bombas.pegar(Vector2(0, -900))
	var toques_do_relogio := [0]
	(bomba.get_child(0) as Timer).timeout.connect(func() -> void: toques_do_relogio[0] += 1)
	await create_timer(0.1).timeout  # no relógio do Timer: se a máquina engasga, oito passos da física cabem em um quadro só, e ele nem toca
	var em_uso: int = toques_do_relogio[0]
	bombas.devolver(bomba)
	await physics_frame
	toques_do_relogio[0] = 0
	await create_timer(0.1).timeout
	exigir(em_uso > 0 and toques_do_relogio[0] == 0, "o timer do objeto guardado para", "%d toques em uso, %d guardado" % [em_uso, toques_do_relogio[0]])

	# O uso mais comum: devolver dentro do próprio sinal de colisão, com dois alvos juntos, que dão dois sinais no mesmo quadro.
	var vizinho: Area2D = bala.instantiate()
	fase.add_child(vizinho)
	# Cada toque ainda pede um efeito a uma piscina vazia. Criar um nó com física dentro do sinal dá "Can't change this state while flushing queries".
	var efeitos := Piscina.new(bala, fase, 0)
	var toques := [0]
	var tiro: Area2D = piscina.pegar(Vector2(500, 0))
	tiro.area_entered.connect(func(_alvo: Area2D) -> void:
		toques[0] += 1
		efeitos.pegar.call_deferred(Vector2(2000, 0))
		piscina.devolver(tiro))
	await physics_frame
	tiro.position = Vector2(5, 0)
	for i in 4:
		await physics_frame
	exigir(toques[0] == 2 and tiro not in sensor.get_overlapping_areas(), "devolvida no sinal de colisão, a bala sai da física", "%d toques, contatos do alvo: %s" % [toques[0], sensor.get_overlapping_areas()])
	exigir(piscina.livres.size() == 1, "dois toques no mesmo quadro guardam a bala uma vez só", "%d guardadas" % piscina.livres.size())
	exigir(efeitos.criados == 2, "a piscina vazia cresce dentro do sinal de colisão", "%d efeitos" % efeitos.criados)

	# Granada e caixote: o corpo rígido que já andou e girou precisa renascer no ponto pedido, parado e em pé.
	var caixote := RigidBody2D.new()
	caixote.gravity_scale = 0.0
	var caixotes := Piscina.new(montar([], caixote), fase, 1)
	for onde: Vector2 in [Vector2(100, 900), Vector2(400, 900), Vector2(700, 900)]:
		var corpo: RigidBody2D = caixotes.pegar(onde)
		corpo.linear_velocity = Vector2.ZERO
		corpo.angular_velocity = 0.0
		corpo.rotation = 0.0
		for i in 3:
			await physics_frame
		var real: Transform2D = PhysicsServer2D.body_get_state(corpo.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM)
		exigir(corpo.position.distance_to(onde) < 0.5 and real.origin.distance_to(onde) < 0.5, "o corpo rígido renasce onde foi pedido", "pedido em %s, nó em %s, física em %s" % [onde, corpo.position, real.origin])
		exigir(absf(corpo.rotation) < 0.01, "o corpo rígido renasce em pé", "%.2f rad" % corpo.rotation)
		corpo.linear_velocity = Vector2(120, 0)
		corpo.angular_velocity = 4.0
		for i in 20:
			await physics_frame
		caixotes.devolver(corpo)
		for i in 3:
			await physics_frame

	# O queue_free() com temporizador que ficou no script antigo dispara com a bala já guardada.
	var furada := Piscina.new(bala, fase, 2)
	var velha := furada.pegar(Vector2(3000, 0))
	furada.devolver(velha)
	await process_frame
	velha.free()
	var inteira: Node2D = furada.pegar(Vector2(3000, 0))
	exigir(is_instance_valid(inteira), "um nó liberado enquanto estava guardado não sai da piscina", str(inteira))

	print("µs por objeto, instanciar e liberar contra pegar e devolver: bala de 3 nós %.0f e %.1f; inimigo de 10 nós %.0f e %.1f" % [custo_bala[0], custo_bala[1], custo_inimigo[0], custo_inimigo[1]])
	print("OK" if falhas.is_empty() else "FALHOU: " + "; ".join(falhas))
	quit(0 if falhas.is_empty() else 1)
