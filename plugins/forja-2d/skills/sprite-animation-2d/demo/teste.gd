extends SceneTree
# mede: tempo, física
# Toca as animações de verdade, com a tela rápida e com quadros de 300 ms, e anota o que cada jeito de escutar percebeu.

const Folha := preload("folha.gd")
const Heroi := preload("heroi.gd")
const Player := preload("golpe_player.gd")

class Alvo extends StaticBody2D:
	var apanhou := 0
	func apanhar() -> void:
		apanhou += 1

class Corpo extends CharacterBody2D:
	var apanhou := 0
	func apanhar() -> void:
		apanhou += 1

var falhas: Array[String] = []
var ouvidos: Array[StringName] = []
var tique := 0

func exigir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)

func esperar(s: float) -> void:
	await create_timer(s, true, false, true).timeout

## Um quadro de ms milissegundos na animação, seja qual for a velocidade da máquina. Chame depois de process_frame: aí o delta que o nó vai receber já se sabe, e sai da conta.
func quadro(h: AnimatedSprite2D, ms: float) -> void:
	var ritmo := h.speed_scale
	h.speed_scale = ritmo * ms / (root.get_process_delta_time() * 1000.0)
	await process_frame
	h.speed_scale = ritmo

## Uma forma de 20 x 20 px, no lugar pedido.
func forma(onde := Vector2.ZERO) -> CollisionShape2D:
	var c := CollisionShape2D.new()
	c.shape = RectangleShape2D.new()
	c.position = onde
	return c

func novo(sf: SpriteFrames) -> AnimatedSprite2D:
	var h := Heroi.new()
	h.sprite_frames = sf
	h.evento.connect(func(n): ouvidos.append(n))
	h.acabou.connect(func(a): ouvidos.append(StringName("fim:" + a)))
	root.add_child(h)
	return h

func _no_evento(nome: StringName) -> void:
	ouvidos.append(StringName("%s@%d" % [nome, tique]))

func _initialize() -> void:
	await process_frame # antes do primeiro quadro, o _ready de um nó novo ainda não rodou
	physics_frame.connect(func(): tique += 1)
	var img := Image.create(6 * 34 + 2, 6 * 26 + 2, false, Image.FORMAT_RGBA8)
	var textura := ImageTexture.create_from_image(img)
	var linhas := [
		{ nome = &"parado", ms = [200, 200], repete = true }, { nome = &"correr", ms = [80, 80, 80, 80, 80, 80], repete = true },
		{ nome = &"golpe", ms = [100, 50, 50, 150], repete = true }, { nome = &"dano", ms = [150], repete = false },
		{ nome = &"pular", ms = [60, 60], repete = false }, { nome = &"morte", ms = [60, 60], repete = false }]
	var sf := Folha.da_grade(textura, Vector2(32, 24), linhas, 2, 2)
	exigir(sf.get_frame_texture(&"correr", 1).region == Rect2(36, 28, 32, 24), "a grade perdeu a margem ou o espaço")

	# Aseprite
	var json := { frames = {}, meta = { frameTags = [{ name = "ir", from = 0, to = 3, direction = "pingpong" }, { name = "golpe", from = 1, to = 3, direction = "reverse", repeat = "1" }, { name = "so_ida", from = 0, to = 3, direction = "pingpong", repeat = "1" }, { name = "ida_e_volta", from = 0, to = 3, direction = "pingpong", repeat = "2" }, { name = "segura", from = 2, to = 3, direction = "forward", repeat = "2" }],
		layers = [{ name = "grupo" }, { name = "corpo", cels = [{ frame = 2, data = "golpe" }] }] } }
	var ligado := { frames = [], meta = { frameTags = [{ name = "golpe", from = 0, to = 3, direction = "forward" }], layers = [{ name = "corpo", cels = [{ frame = 1, data = "golpe" }, { frame = 2, data = "golpe" }] }] } }
	exigir(Folha.eventos_do_aseprite(ligado) == { &"golpe": { 1: &"golpe" } }, "o cel ligado repetiu o golpe")
	for i in 4:
		json.frames["heroi %d" % i] = { frame = { x = i * 10, y = 0, w = 10, h = 20 }, spriteSourceSize = { x = 3 + i, y = 4, w = 10, h = 20 }, sourceSize = { w = 32, h = 24 }, duration = 50 + i * 10 }
	json = JSON.parse_string(JSON.stringify(json))
	var ase := Folha.do_aseprite(textura, json)
	var eventos := Folha.eventos_do_aseprite(json)
	exigir(eventos[&"ir"] == { 2: &"golpe", 4: &"golpe" } and eventos[&"golpe"] == { 1: &"golpe" }, "o evento do cel saiu do quadro dele")
	var tocada := func(tag: StringName): return range(ase.get_frame_count(tag)).map(func(i): return int(ase.get_frame_texture(tag, i).region.position.x) / 10)
	exigir(tocada.call(&"ir") == [0, 1, 2, 3, 2, 1], "o vaivém repetiu as pontas ou perdeu a ordem")
	exigir(tocada.call(&"so_ida") == [0, 1, 2, 3] and tocada.call(&"ida_e_volta") == [0, 1, 2, 3, 2, 1, 0] and tocada.call(&"segura") == [2, 3, 2, 3], "o Repeat da tag não conta as idas e as voltas")
	exigir(ase.get_animation_loop_mode(&"golpe") == SpriteFrames.LOOP_NONE and ase.get_frame_texture(&"golpe", 0).region.position.x == 30, "a tag ao contrário ou o repeat foi ignorado")
	var textura_cortada: Texture2D = ase.get_frame_texture(&"ir", 1)
	exigir(textura_cortada.get_size() == Vector2(32, 24), "o recorte não devolveu o tamanho do quadro inteiro")

	# Duração real
	var h := novo(sf)
	var durou := 0.0
	h.base(&"parado", 2.0) # a corrida estava acelerada quando o golpe saiu
	h.agir(&"golpe")
	while h.animation == &"golpe" and durou < 3000:
		await quadro(h, 17.0)
		durou += 17.0
	exigir(durou > 300 and durou < 385, "a duração por quadro não foi respeitada (%d ms no lugar de 350)" % durou)
	exigir(ouvidos == [&"golpe", &"fim:golpe"] and h.animation == &"parado", "o golpe não avisou uma vez ou não voltou para a base")

	if not falhas.is_empty(): # sem a volta, o resto do teste esperaria para sempre
		print("FALHOU: ", "; ".join(falhas))
		quit(1)
		return

	# O ritmo da passada
	var passada := 0.0
	h.base(&"parado")
	h.base(&"correr", 2.0)
	while h.frame < 3 and passada < 3000:
		await quadro(h, 17.0)
		passada += 17.0
	exigir(passada > 90 and passada < 160, "o ritmo 2 não dobrou a passada (%d ms no lugar de 120)" % passada)
	h.base(&"parado")

	# Ação nova, em laço na folha e fora da tabela de prioridade: vale 0 e acaba
	sf.add_animation(&"atirar")
	sf.add_frame(&"atirar", textura)
	exigir(sf.get_animation_loop_mode(&"atirar") != SpriteFrames.LOOP_NONE and h.agir(&"atirar"), "a ação de teste não está em laço")
	for i in 30:
		await process_frame
		if h.animation != &"atirar":
			break
		OS.delay_msec(20)
	exigir(h.animation == &"parado", "a ação fora da tabela de prioridade travou o personagem")
	h.agir(&"atirar")
	exigir(h.agir(&"golpe"), "a ação sem prioridade não cedeu ao golpe")
	await h.acabou
	await process_frame

	# Quadro lento: três quadros de 300 ms no meio da corrida e do golpe
	ouvidos.clear()
	h.base(&"correr")
	h.agir(&"golpe")
	var vistos := 0
	for i in 3:
		await quadro(h, 300.0)
		vistos += int(h.animation == &"golpe" and h.frame == 2)
	print("tela travada em 300 ms: olhar o quadro viu o golpe %d vez(es); o sinal avisou %s" % [vistos, ouvidos])
	exigir(ouvidos.count(&"golpe") == 1, "o quadro lento pulou ou repetiu o golpe")
	exigir(vistos == 0, "olhar o quadro atual também funcionou, e o aviso do texto está errado")

	# Evento do quadro 0, sempre
	for origem in [0, 3]:
		h.eventos[&"dano"] = { 0: &"ai" }
		while h._acao != &"": # por quadro, e não pelo sinal: agir() dentro dele é outro caso, o do golpe emendado
			await process_frame
		h.base(&"parado"); h.base(&"correr")
		while h.frame != origem:
			await process_frame
		ouvidos.clear()
		h.agir(&"dano")
		exigir(ouvidos == [&"ai"], "o evento do quadro 0 saiu %d vez(es) vindo do quadro %d" % [ouvidos.size(), origem])

	# Prioridade
	exigir(not h.agir(&"golpe"), "o golpe cortou o dano")
	await h.acabou
	exigir(h.agir(&"golpe"), "quem ouve o fim não consegue emendar outro golpe")
	await process_frame
	exigir(h.animation == &"golpe", "o golpe emendado foi apagado pela volta")
	ouvidos.clear()
	exigir(h.agir(&"dano") and ouvidos.has(&"fim:golpe"), "o dano não cortou o golpe, ou cortou sem avisar")
	h.base(&"parado")
	exigir(h.animation == &"dano", "a base cortou o dano")
	await h.acabou
	await process_frame
	exigir(h.animation == &"parado", "a ação voltou para a base antiga")

	# Pose que segura o último quadro, chamada todo quadro
	var trocas := [0]
	h.base(&"pular")
	h.frame_changed.connect(func(): trocas[0] += 1)
	for i in 5:
		await esperar(0.1)
		h.base(&"pular")
	exigir(h.frame == 1 and trocas[0] == 1, "o pulo ficou em laço (%d trocas)" % trocas[0])
	ouvidos.clear()
	h.agir(&"morte")
	await esperar(0.4)
	h.base(&"correr")
	exigir(h.animation == &"morte" and h.frame == 1 and not h.agir(&"dano") and ouvidos.count(&"fim:morte") == 1, "a morte não segurou o último quadro")
	h.renascer()
	var voltou: bool = h.animation == &"correr" and h.agir(&"golpe")
	exigir(voltou, "renascer não devolveu o controle à base")
	if voltou:
		await h.acabou
		await process_frame

	# Acerto no quadro do evento, com a tela travada: o ShapeCast2D pergunta na hora; o Area2D liga e desliga sem ver ninguém
	var corpo_do_heroi := Corpo.new() # como na cena do texto: o corpo é o pai do sprite, e entra no alcance junto com o chão
	corpo_do_heroi.add_child(forma(Vector2(0, -10)))
	root.add_child(corpo_do_heroi)
	h.reparent(corpo_do_heroi)
	var chao := StaticBody2D.new()
	chao.add_child(forma(Vector2(0, 5)))
	chao.scale.x = 10
	root.add_child(chao)
	var inimigo := Alvo.new()
	inimigo.add_child(forma())
	inimigo.add_child(forma(Vector2(0, 2)))
	inimigo.position = Vector2(-20, -8)
	root.add_child(inimigo)
	var alcance := ShapeCast2D.new()
	alcance.enabled = false
	alcance.target_position = Vector2.ZERO
	alcance.shape = RectangleShape2D.new()
	alcance.position = Vector2(16, -8) # à frente de quem olha para a direita, e encostado no corpo dele
	h.add_child(alcance)
	var area := Area2D.new()
	area.add_child(forma())
	area.position = alcance.position
	area.monitoring = false
	h.add_child(area)
	var acertos := { shapecast = 0, area = 0 }
	area.body_entered.connect(func(_c): acertos.area += 1)
	h.evento.connect(func(n): if n == &"golpe": 
		area.monitoring = true
		for alvo in h.atingidos(alcance):
			acertos.shapecast += 1
			if alvo != chao: # contar o chão como alvo daria erro de script no jogo
				alvo.apanhar())
	h.acabou.connect(func(_a): area.monitoring = false)
	h.base(&"parado")
	for esquerda in [false, true]:
		h.postura(esquerda)
		await physics_frame
		await physics_frame
		await process_frame
		h.agir(&"golpe")
		await quadro(h, 1000.0) # o golpe inteiro cabe em um quadro travado
		await physics_frame
		await physics_frame # o que a física viu em um passo chega no seguinte
		exigir(acertos.shapecast == int(esquerda), "virar o personagem não virou o alcance, ou o golpe se perdeu (%s)" % acertos)
	print("golpe inteiro dentro de um quadro travado: ", acertos)
	exigir(acertos.shapecast == inimigo.apanhou + corpo_do_heroi.apanhou, "o chão entrou na conta do golpe")
	exigir(corpo_do_heroi.apanhou == 0, "o herói bateu em si mesmo")
	exigir(inimigo.apanhou == 1, "o inimigo com duas formas não apanhou uma vez só (%d)" % inimigo.apanhou)
	exigir(acertos.area == 0, "ligar o Area2D no evento também acertou, e o aviso do texto está errado")
	corpo_do_heroi.free()
	chao.free()

	# Virar pela escala do corpo de física, como o texto avisa
	var corpo := CharacterBody2D.new()
	root.add_child(corpo)
	for i in 2:
		corpo.scale.x = -1
		await physics_frame
		await physics_frame
		corpo.move_and_slide()
	print("CharacterBody2D virado duas vezes para a esquerda: eixo x em ", corpo.transform.x)
	exigir(corpo.transform.x.x > 0, "escalar o corpo de física também funcionou, e o aviso do texto está errado")

	# AnimationPlayer no passo da física: o evento cai sempre no mesmo passo
	var sprite := AnimatedSprite2D.new()
	sprite.name = "Sprite"
	sprite.sprite_frames = sf
	var dono := Node2D.new()
	dono.set_script(load("res://demo/dono_de_teste.gd"))
	var player := AnimationPlayer.new()
	dono.add_child(sprite); dono.add_child(player)
	root.add_child(dono)
	dono.ouviu = _no_evento
	Player.no_passo_da_fisica(player)
	var lib := AnimationLibrary.new()
	lib.add_animation(&"golpe", Player.copiar(sf, &"golpe", { 2: &"golpe" }, ^"Sprite", ^"."))
	player.add_animation_library(&"", lib)
	ouvidos.clear()
	for i in 4:
		await physics_frame
		tique = 0
		player.play(&"golpe")
		await player.animation_finished
		if i % 2:
			OS.delay_msec(120)
	print("AnimationPlayer no passo da física: ", ouvidos)
	exigir(ouvidos.size() == 4 and ouvidos.all(func(e): return e == ouvidos[0]), "o evento caiu em passos diferentes da física")
	exigir(sprite.animation == &"golpe" and sprite.frame == 3, "o AnimationPlayer não mexeu no quadro")

	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK")
	quit(0 if falhas.is_empty() else 1)
