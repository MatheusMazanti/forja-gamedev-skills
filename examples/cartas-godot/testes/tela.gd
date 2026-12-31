extends SceneTree
## A prova com janela: joga pela interface, com cliques, toques e botões de verdade, e grava as telas em capturas/.
##   xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --fixed-fps 60 --path . --script testes/tela.gd
## Aqui não se escreve "Carta" nem "Luta": o Godot compila este script antes de registrar os autoloads, e as classes que usam Telas e Som quebrariam.
## Com --fixed-fps, cada quadro vale 1/60 s de jogo e roda o mais rápido que der. Só desenha de verdade na hora da foto.

var falhas := 0
var fotos := 0
var _principal: Node

func certo(passou: bool, o_que: String) -> void:
	falhas += int(not passou)
	print("%s %s" % ["ok     " if passou else "FALHOU ", o_que])

func _initialize() -> void:
	DirAccess.make_dir_absolute("res://capturas")
	FileAccess.open("res://capturas/.gdignore", FileAccess.WRITE).close() # o editor não importa as fotos
	for sobra in ["user://peleja.save", "user://peleja.save.bak", "user://opcoes.cfg"]:
		DirAccess.remove_absolute(sobra)
	RenderingServer.render_loop_enabled = false
	change_scene_to_file("res://telas/principal.tscn")
	await esperar(1.0)
	_principal = current_scene
	Opcoes.mudar(&"idioma", "pt_BR")
	await corrida_com_mouse()
	await sem_querer()
	await celular_com_toque()
	await so_com_controle()
	print("OK, %d capturas" % fotos if falhas == 0 else "%d falha(s)" % falhas)
	root.get_node("Som").free() # sair com som tocando faz o Godot avisar de objetos esquecidos
	OS.delay_msec(200) # a linha do áudio anda no relógio de verdade, e não no de --fixed-fps
	await esperar(0.1)
	quit(mini(falhas, 1))

# ---- as provas ----

func corrida_com_mouse() -> void:
	await foto("01-capa")
	seed(12) # o jogo sorteia a semente da corrida com a sorte global
	await clicar(botao("NOVA"))
	await a_tela_contar()
	var vistas := {}
	var parou := false
	var comandos := 0
	while jornada().e.fase in ["luta", "premio"]:
		comandos += 1
		if comandos > 400: # de 100 a 150 bastam. Este robô não espera: segue clicando em passar depois do golpe final
			certo(false, "a corrida anda até o fim")
			return
		if jornada().e.fase == "premio":
			await esperar(1.0)
			if not vistas.has("premio"):
				vistas.premio = true
				await foto("06-premio")
			var oferta: BaseButton = cartas()[jornada().e.luta % 3]
			var antes: int = jornada().e.baralho.size()
			await clicar(oferta)
			if jornada().e.baralho.size() != antes + 1:
				certo(false, "clicar no prêmio põe a carta no baralho")
				return
			await a_tela_contar()
			continue
		var p: Peleja = jornada().peleja
		var i := Robos.bom(p)
		if p.e.turno == 2 and p.e.qual == 1 and not parou: # no meio da luta: pausa, volta ao começo e continua
			parou = true
			var estado := JSON.stringify(jornada().guardar())
			await tecla(KEY_ESCAPE)
			await foto("05-pausa")
			await clicar(botao("INICIO"))
			await clicar(botao("CONTINUAR"))
			await a_tela_contar()
			certo(JSON.stringify(jornada().guardar()) == estado, "sair para o começo e continuar volta ao mesmo ponto da luta")
			continue
		if i < 0:
			await clicar(botao("PASSAR"))
			if p.e.qual in [0, 4] and not vistas.has("ataque%d" % p.e.qual):
				vistas["ataque%d" % p.e.qual] = true
				await esperar(0.95)
				await foto("1%d-ataque-%s" % [p.e.qual, Peleja.dados.inimigos[p.e.qual].id])
		else:
			var carta := carta_da_mao(p.e.mao[i])
			var resta: int = p.e.mao.size()
			var turno: int = p.e.turno
			await apontar(carta)
			if p.ler(p.e.mao[i]).rimou and p.e.versos.size() == 3 and not vistas.has("previa%d" % p.e.qual):
				vistas["previa%d" % p.e.qual] = true
				await esperar(2.0) # o aviso do verso anterior já saiu
				await foto("0%d-previa-%s" % [2 if p.e.qual == 0 else 7, Peleja.dados.inimigos[p.e.qual].id])
			await clicar(carta)
			if p.e.mao.size() == resta and p.e.turno == turno and p.e.fim == "" and p.e.versos.size() < 2:
				certo(false, "clicar na carta canta a carta")
				return
		await a_tela_contar()
	await esperar(2.0)
	certo(jornada().e.fase in ["vitoria", "derrota"], "uma corrida inteira só com o mouse termina em %s" % jornada().e.fase)
	await foto("08-fim")
	await clicar(botao("INICIO"))

## O que a pessoa faz com pressa ou sem querer não pode custar a corrida.
func sem_querer() -> void:
	await clicar(botao("NOVA"))
	await a_tela_contar()
	var p: Peleja = jornada().peleja
	await clicar(botao("PASSAR"))
	await clicar(botao("PASSAR"))
	certo(p.e.turno == 2, "dois cliques em passar a vez não perdem dois turnos")
	await a_tela_contar()
	p.e.zefa.vida = 1
	await clicar(botao("PASSAR"))
	await esperar(0.3) # ele já fala, e ainda não bateu
	var fala: Label = root.get_node("Telas").topo()._aviso
	await tecla(KEY_ESCAPE)
	certo(root.get_node("Telas").topo().z_index > fala.z_index, "a pausa cobre a fala do bicho")
	await clicar(botao("OPCOES"))
	var opcoes: Control = root.get_node("Telas").topo()
	await esperar(4.0)
	certo(p.e.fim == "bicho" and root.get_node("Telas").topo() == opcoes, "com a pausa aberta, o golpe final espera")
	await clicar(botao("VOLTAR"))
	await clicar(botao("CONTINUAR"))
	await esperar(4.0)
	certo(botao("DE_NOVO") != null, "e a derrota aparece depois que ela fecha")
	await foto("09-derrota")
	await clicar(botao("INICIO"))

func celular_com_toque() -> void:
	root.size = Vector2i(844, 390)
	Opcoes.mudar(&"idioma", "en")
	await esperar(0.5)
	await foto("20-celular-capa")
	seed(3)
	await tocar(botao("NOVA"))
	await a_tela_contar()
	var p: Peleja = jornada().peleja
	var carta := carta_da_mao(p.e.mao[2])
	await tocar(carta)
	certo(p.e.versos.size() == 1 and carta.has_focus(), "no toque, o primeiro toque só mostra a carta")
	await esperar(0.5)
	await foto("21-celular-carta")
	await tocar(carta)
	certo(p.e.versos.size() == 2, "o segundo toque canta")
	await a_tela_contar()
	carta = carta_da_mao(p.e.mao[0])
	await arrastar(carta, Vector2(0, -170))
	certo(p.e.versos.size() == 3, "arrastar a carta para cima também canta")
	await a_tela_contar()
	await tocar(botao("PASSAR"))
	certo(p.e.turno == 2, "tocar em passar encerra o turno")
	await a_tela_contar()
	await esperar(1.5)
	await foto("22-celular-turno")
	p.e.fim = "zefa" # pula para o prêmio
	_principal.lutar()
	await esperar(1.0)
	await tocar(botao("ESQUECER"))
	await arrastar(cartas()[5], Vector2(0, -170))
	await arrastar(cartas()[-1], Vector2(0, -170)) # a lista já está no fim, e o dedo continua
	certo(jornada().e.fase == "premio", "rolar a lista com o dedo não esquece carta nenhuma")
	await tocar(botao("VOLTAR"))
	cartas()[0].grab_focus()
	await controle(JOY_BUTTON_DPAD_RIGHT)
	certo(cartas()[1].has_focus(), "no prêmio, o direcional vai de uma carta para a outra")
	await tocar(cartas()[2])
	await tocar(cartas()[2])
	certo(jornada().e.luta == 1, "dois toques escolhem a carta e a luta seguinte começa")
	await a_tela_contar()

func so_com_controle() -> void:
	root.size = Vector2i(1280, 720)
	await esperar(0.5)
	var p: Peleja = jornada().peleja
	var antes: int = p.e.versos.size()
	await controle(JOY_BUTTON_DPAD_RIGHT)
	certo(root.gui_get_focus_owner().has_signal("cantada"), "o direcional anda pelas cartas")
	await foto("23-controle")
	await controle(JOY_BUTTON_A)
	certo(p.e.versos.size() == antes + 1, "A canta a carta marcada")
	await esperar(1.0)
	for passo in 9:
		await controle(JOY_BUTTON_DPAD_RIGHT)
	certo(root.gui_get_focus_owner() == botao("PASSAR"), "e chega ao botão de passar a vez")
	await controle(JOY_BUTTON_START)
	certo(botao("CONTINUAR") != null, "Start abre a pausa")
	await controle(JOY_BUTTON_DPAD_DOWN)
	await controle(JOY_BUTTON_A)
	await esperar(0.4)
	await foto("24-opcoes")
	await controle(JOY_BUTTON_B)
	await controle(JOY_BUTTON_B)
	certo(root.gui_get_focus_owner() == botao("PASSAR"), "B fecha as duas telas e o foco volta para onde estava")

# ---- mãos ----

func jornada() -> Jornada:
	return _principal.jornada

func cartas() -> Array:
	return root.get_node("Telas").topo().find_children("*", "BaseButton", true, false).filter(func(b): return b.has_signal("cantada") and not b.is_queued_for_deletion())

func carta_da_mao(n: int) -> BaseButton:
	return root.get_node("Telas").topo()._mao[n]

func botao(chave: String) -> Button:
	for b: Button in root.get_node("Telas").topo().find_children("*", "Button", true, false):
		if b.text == chave:
			return b
	return null

func esperar(segundos: float) -> void:
	await create_timer(segundos).timeout

func a_tela_contar() -> void: # espera a fila de fatos esvaziar e as cartas chegarem ao lugar
	await esperar(0.1)
	var luta: Control = root.get_node("Telas").topo()
	while "_fila" in luta and (luta._fila or luta._falta > 0.0): # o prêmio pode ter aberto por cima
		await process_frame
	await esperar(0.35)

func onde(no: Control) -> Vector2: # do lugar na interface para o pixel da janela
	return root.get_final_transform() * (no.get_global_transform_with_canvas() * (no.size / 2))

func enviar(e: InputEvent, p := Vector2.INF) -> void:
	if p != Vector2.INF:
		e.position = p
	Input.parse_input_event(e)
	await process_frame
	await process_frame

func apontar(no: Control) -> void:
	var e := InputEventMouseMotion.new()
	e.relative = Vector2(20, 0)
	await enviar(e, onde(no))

func clicar(no: Control) -> void:
	await apontar(no)
	for aperta in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = aperta
		await enviar(e, onde(no) if is_instance_valid(no) else Vector2.ZERO)

func tocar(no: Control) -> void:
	await arrastar(no, Vector2.ZERO)

func arrastar(no: Control, quanto: Vector2) -> void:
	var p := onde(no)
	var e := InputEventScreenTouch.new()
	e.pressed = true
	await enviar(e, p)
	for k in 4 if quanto else 0:
		var d := InputEventScreenDrag.new()
		d.relative = quanto / 4
		await enviar(d, p + quanto * (k + 1) / 4)
	var solta := InputEventScreenTouch.new()
	solta.pressed = false
	await enviar(solta, p + quanto)

func controle(qual: JoyButton) -> void:
	for aperta in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = qual
		e.pressed = aperta
		await enviar(e)

func tecla(qual: Key) -> void:
	for aperta in [true, false]:
		var e := InputEventKey.new()
		e.keycode = qual
		e.physical_keycode = qual
		e.pressed = aperta
		await enviar(e)

func foto(nome: String) -> void:
	RenderingServer.render_loop_enabled = true
	for k in 3:
		await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://capturas/%s.png" % nome)
	RenderingServer.render_loop_enabled = false
	fotos += 1
