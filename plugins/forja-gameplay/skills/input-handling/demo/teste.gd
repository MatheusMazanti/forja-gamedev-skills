extends SceneTree
# Cria ações por código, simula teclado e controle, confere zona morta e grava um remapeamento.

func _initialize() -> void:
	for nome in ["esquerda", "direita", "cima", "baixo", "pular"]:
		InputMap.add_action(nome, 0.2)
	_tecla("direita", KEY_D)
	_tecla("pular", KEY_SPACE)
	for par in [["esquerda", -1.0], ["direita", 1.0]]:
		var eixo := InputEventJoypadMotion.new()
		eixo.axis = JOY_AXIS_LEFT_X
		eixo.axis_value = par[1]
		InputMap.action_add_event(par[0], eixo)
	await process_frame
	var ok := true
	_mover(0.12)
	await process_frame
	ok = ok and Input.get_vector("esquerda", "direita", "cima", "baixo", 0.2) == Vector2.ZERO # folga do analógico
	_mover(0.6)
	await process_frame
	var v := Input.get_vector("esquerda", "direita", "cima", "baixo", 0.2)
	ok = ok and v.x > 0.45 and v.x < 0.55 # reescalado: (0,6 - 0,2) / 0,8
	_mover(0.0)
	# Remapear: usa a posição física, para WASD funcionar em teclado AZERTY.
	var nova := InputEventKey.new()
	nova.physical_keycode = KEY_J
	InputMap.action_erase_events("pular")
	InputMap.action_add_event("pular", nova)
	var cfg := ConfigFile.new()
	cfg.set_value("teclas", "pular", InputMap.action_get_events("pular"))
	ok = ok and cfg.save("user://controles.cfg") == OK
	var lido := ConfigFile.new()
	lido.load("user://controles.cfg")
	var evento: InputEventKey = lido.get_value("teclas", "pular")[0]
	ok = ok and evento.physical_keycode == KEY_J
	print("OK" if ok else "FALHOU: %s" % v)
	quit(0 if ok else 1)

func _tecla(acao: String, tecla: Key) -> void:
	var e := InputEventKey.new()
	e.physical_keycode = tecla
	InputMap.action_add_event(acao, e)

func _mover(valor: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = JOY_AXIS_LEFT_X
	e.axis_value = valor
	Input.parse_input_event(e)
