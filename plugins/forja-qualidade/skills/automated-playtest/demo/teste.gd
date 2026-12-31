extends SceneTree
# mede: tempo
# O bot que procura vence onde quem só anda para a direita morre ou para na porta, e o plano se repete em uma partida nova.
# Os dedos apertam de verdade: o botão coberto, escondido ou fora da janela não responde, e o motivo aparece.

const Procurar := preload("procurar.gd")
const Regras := preload("plataforma.gd")
const Dedos := preload("dedos.gd")

var falhas := PackedStringArray()

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	if not ok:
		falhas.append(caso)

## Fase sem pulo: ninguém pega a chave.
class SemPulo extends Regras:
	func acoes() -> Array[StringName]:
		return [&"nada", &"direita", &"esquerda"]

## Esquece o ciclo do raio na chave.
class SemCiclo extends Regras:
	func chave() -> Array:
		return super().slice(0, 5)

## Regras com o que o jogo de verdade tem: lista de moedas e sorteio.
class ComLista extends Regras:
	var moedas := [{ pega = false }]
	var sorte := RandomNumberGenerator.new()

func partida(t: float, tipo: GDScript = Regras) -> RefCounted:
	var r: RefCounted = tipo.new()
	r.t = t
	return r

# trecho: conferir
## Procura o caminho e joga o plano em uma partida nova. nova: a função que cria a partida.
func vence(nova: Callable) -> bool:
	var plano := Procurar.procurar(nova.call())
	if plano.motivo != "achou":
		print("sem caminho: ", plano.motivo)
		return false
	var regras: RefCounted = nova.call()
	for acao in plano.acoes:
		regras.passo(acao)
	return regras.fim() == &"vitoria"
# fim: conferir

## Anota o que a interface recebeu, na unidade dela.
class Alvo extends Control:
	var toques := 0
	var andou := Vector2.ZERO
	var onde: Array[Vector2] = [] # por onde o dedo passou, até soltar
	var dedo := -1
	func _gui_input(e: InputEvent) -> void:
		if e is InputEventScreenTouch and e.pressed:
			toques += 1
			dedo = e.index
			onde.clear()
		if e is InputEventScreenDrag:
			andou += e.relative
			dedo = mini(dedo, e.index)
		if e is InputEventScreenTouch or e is InputEventScreenDrag:
			onde.append(e.position)

func testar_dedos() -> void:
	await process_frame
	root.size = Vector2i(640, 390) # com --headless, a janela nasce com 64x64
	root.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	root.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	root.content_scale_size = Vector2i(1280, 720) # a tela vale o dobro da janela
	var mundo := Node2D.new()
	root.add_child(mundo)
	var camera := Camera2D.new()
	camera.zoom = Vector2(2, 2)
	camera.position = Vector2(500, 300)
	mundo.add_child(camera)
	var placa := Button.new() # no mundo, e não na interface
	placa.text = "PLACA"
	placa.position = Vector2(520, 320)
	mundo.add_child(placa)
	var peca := Area2D.new() # a unidade de um tabuleiro
	var forma := CollisionShape2D.new()
	forma.shape = CircleShape2D.new()
	peca.add_child(forma)
	peca.position = Vector2(420, 260)
	mundo.add_child(peca)
	var camada := CanvasLayer.new()
	root.add_child(camada)
	var menu := VBoxContainer.new()
	menu.position = Vector2(900, 400)
	camada.add_child(menu)
	var alvo := Alvo.new()
	alvo.position = Vector2(100, 400)
	alvo.size = Vector2(300, 200)
	camada.add_child(alvo)
	var conta := {}
	for texto: String in ["JOGAR", "OPCOES", "SAIR"]:
		var b := Button.new()
		b.text = texto
		b.custom_minimum_size = Vector2(200, 60)
		menu.add_child(b)
	for b: Button in menu.get_children() + [placa]:
		conta[b.text] = 0
		b.pressed.connect(func() -> void: conta[b.text] += 1)
	conta.PECA = 0
	peca.input_event.connect(func(_viewport: Node, e: InputEvent, _forma: int) -> void: conta.PECA += int(e is InputEventMouseButton and e.pressed))
	await process_frame
	var dedos := Dedos.new(root)
	var acusou := PackedStringArray()
	dedos.acusar = func(motivo: String) -> void: acusou.append(motivo)
	var jogar := dedos.botao("JOGAR")
	await dedos.clicar(jogar)
	exigir(conta == {JOGAR = 1, OPCOES = 0, SAIR = 0, PLACA = 0, PECA = 0}, "o clique aperta o botão pedido, com a tela esticada", str(conta))
	await dedos.clicar(placa)
	exigir(conta.PLACA == 1, "o clique acha o botão que está no mundo, sob a câmera", str(dedos.onde(placa)))
	await dedos.clicar(peca)
	await physics_frame # a física entrega o clique no passo dela
	await physics_frame
	exigir(conta.PECA == 1, "o clique acha a peça do tabuleiro", str(conta))
	await dedos.tocar(jogar)
	exigir(conta.JOGAR == 2, "o toque aperta o botão", str(conta))
	await dedos.tocar(alvo)
	exigir(alvo.toques == 1 and alvo.andou == Vector2.ZERO, "o toque chega como toque, e não como mouse", "%d toque" % alvo.toques)
	await dedos.arrastar(alvo, Vector2(40, -80))
	exigir(alvo.andou.is_equal_approx(Vector2(80, -160)), "arrastar 40 pixels da janela anda 80 unidades da tela", str(alvo.andou))
	var meio := alvo.size / 2.0
	exigir(alvo.onde.size() == 10 and alvo.onde[0].is_equal_approx(meio) and alvo.onde[4].is_equal_approx(meio + Vector2(40, -80)) and alvo.onde[8] == alvo.onde[9] and alvo.onde[9].is_equal_approx(meio + Vector2(80, -160)), "o dedo anda aos poucos e solta onde o arrasto acaba", str(alvo.onde))
	await dedos.arrastar(alvo, Vector2(8, 0), 1)
	exigir(alvo.dedo == 1, "o segundo dedo chega como segundo", "dedo %d" % alvo.dedo)
	jogar.grab_focus()
	await dedos.controle(JOY_BUTTON_DPAD_DOWN)
	exigir(root.gui_get_focus_owner() == dedos.botao("OPCOES"), "o direcional do controle anda pelo menu", str(root.gui_get_focus_owner()))
	await dedos.tecla(KEY_DOWN)
	await dedos.tecla(KEY_ENTER)
	exigir(conta.SAIR == 1 and not Input.is_key_pressed(KEY_ENTER), "a tecla anda, confirma e é solta", str(conta))
	var tecla_d := InputEventKey.new()
	tecla_d.physical_keycode = KEY_D # é assim que o Input Map grava a tecla
	InputMap.add_action("andar")
	InputMap.action_add_event("andar", tecla_d)
	dedos.tecla(KEY_D, 0.5) # sem await, para olhar no meio
	await create_timer(0.15).timeout
	var segurando := Input.is_action_pressed("andar")
	await create_timer(0.6).timeout
	exigir(segurando and not Input.is_action_pressed("andar"), "a tecla segurada vale para a ação do Input Map, e solta no tempo pedido", "%s, e depois %s" % [segurando, Input.is_action_pressed("andar")])
	var canto := Button.new()
	canto.pressed.connect(func() -> void: conta.CANTO = 1)
	var coluna := VBoxContainer.new()
	coluna.alignment = BoxContainer.ALIGNMENT_END
	coluna.add_child(canto)
	camada.add_child(coluna)
	coluna.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	coluna.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.size = Vector2i(390, 640)
	await dedos.tocar(canto)
	exigir(conta.has("CANTO"), "a janela mudou de tamanho e o toque seguinte acha o botão no lugar novo", str(dedos.onde(canto)))
	root.size = Vector2i(640, 390)
	exigir(acusou.is_empty(), "nenhuma reclamação do que funcionou", str(acusou))
	conta.JOGAR = 0
	jogar.disabled = true
	await dedos.clicar(jogar)
	jogar.disabled = false
	var tampa := ColorRect.new()
	tampa.name = "Tampa"
	tampa.size = Vector2(1280, 780)
	camada.add_child(tampa)
	await dedos.clicar(jogar)
	exigir("coberto por Tampa" in " ".join(acusou), "botão coberto: o teste diz por quem", str(acusou))
	tampa.free()
	menu.position.x = 2000
	await dedos.clicar(jogar)
	exigir("fora da janela" in " ".join(acusou), "botão fora da janela: o teste avisa", str(acusou))
	menu.position.x = 900
	menu.hide()
	await dedos.tocar(jogar)
	dedos.botao("JOGAR")
	await dedos.foto("user://nada.png")
	exigir(acusou.size() == 5 and conta.JOGAR == 0, "escondido, sem botão e sem janela: o teste avisa, e nada foi apertado", str(acusou))
	for no in [mundo, camada]:
		no.queue_free()

func _initialize() -> void:
	await testar_dedos()
	var venceu := 0
	var andando := 0
	var repetiu := 0
	var intacta := 0
	var simulados := []
	var inicio := Time.get_ticks_msec()
	for i in 6:
		var r := partida(i * 0.35)
		var antes: Array = r.chave()
		var plano := Procurar.procurar(r)
		simulados.append(plano.simulados)
		venceu += int(plano.motivo == "achou")
		intacta += int(r.chave() == antes)
		repetiu += int(vence(partida.bind(i * 0.35)))
	var ms := Time.get_ticks_msec() - inicio
	for i in 6:
		var r := partida(i * 0.35)
		for n in 1200:
			if r.fim() == &"":
				r.passo(&"pula-direita" if (r.x > 7.6 and r.x < 8.0) or (r.x > 16.6 and r.x < 17.0) else &"direita")
		andando += int(r.fim() == &"vitoria")
	exigir(venceu == 6, "o bot que procura vence todas", "%d de 6, com %s passos simulados em %d ms" % [venceu, simulados, ms])
	exigir(andando == 0, "quem só anda e pula não vence nenhuma", "%d de 6" % andando)
	exigir(repetiu == 6, "o plano se repete em uma partida nova", "%d de 6" % repetiu)
	var original := ComLista.new()
	original.sorte.seed = 5
	var estado := original.sorte.state
	var copia: ComLista = original.copiar()
	copia.moedas[0].pega = true
	var tirado := copia.sorte.randi()
	exigir(not original.moedas[0].pega and original.sorte.state == estado and original.sorte.randi() == tirado, "a cópia não divide lista nem sorteio com o original", "%s, e o mesmo sorteio nas duas" % original.moedas)
	exigir(intacta == 6, "a busca não mexe na partida de verdade", "%d de 6" % intacta)
	exigir(not vence(partida.bind(0.0, SemPulo)), "sem caminho, o teste reprova", "a fase sem pulo não passou")
	var sem_pulo := Procurar.procurar(partida(0.0, SemPulo))
	exigir(sem_pulo.motivo == "esgotou", "fase impossível: a busca diz que testou tudo", "%s, com %d passos simulados" % [sem_pulo.motivo, sem_pulo.simulados])
	var sem_ciclo := Procurar.procurar(partida(1.05, SemCiclo))
	exigir(sem_ciclo.motivo == "esgotou", "sem o ciclo na chave, o bot não sabe esperar", sem_ciclo.motivo)
	var curto := Procurar.procurar(partida(1.05), 8, 500)
	exigir(curto.motivo == "limite", "a busca para no limite e avisa", "%s, com %d passos simulados" % [curto.motivo, curto.simulados])
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
