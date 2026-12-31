extends RefCounted
# Os dedos do teste: clicam, tocam, arrastam e apertam pela fila de entrada da engine, como gente. Chame tudo com await.
# botao.pressed.emit() funciona até com o botão coberto, desligado ou fora da tela. Estes não.

var janela: Window
var acusar := func(motivo: String) -> void: push_error(motivo)

func _init(uma_janela: Window) -> void: # get_tree().root
	janela = uma_janela

## O botão pelo texto que está nele: a chave da tradução, se a tela usa uma.
func botao(texto: String) -> BaseButton:
	for b: Button in janela.find_children("*", "Button", true, false):
		if b.text == texto and b.is_visible_in_tree() and not b.is_queued_for_deletion():
			return b
	acusar.call("não há botão '%s' na tela" % texto)
	return null

## Do meio de um nó 2D ou de interface para o pixel da janela. A tela esticada, o CanvasLayer e a câmera já entram na conta.
func onde(no: CanvasItem) -> Vector2:
	var meio: Vector2 = no.size / 2.0 if no is Control else Vector2.ZERO
	return janela.get_final_transform() * (no.get_global_transform_with_canvas() * meio)

## no: um botão, ou um nó 2D do mundo, como a unidade do tabuleiro.
func clicar(no: CanvasItem) -> void:
	if not await _da_para(no):
		return
	var p := onde(no)
	var anda := InputEventMouseMotion.new()
	anda.relative = Vector2.RIGHT
	await enviar(anda, p) # o botão só aceita o clique depois de ver o mouse entrar
	var por_cima := janela.gui_get_hovered_control()
	if no is Control and por_cima != no and not (por_cima and no.is_ancestor_of(por_cima)):
		return acusar.call("%s está coberto por %s" % [no.name, str(por_cima.name) if por_cima else "nada: ele ignora o mouse"])
	for aperta in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = aperta
		if aperta:
			e.button_mask = MOUSE_BUTTON_MASK_LEFT
		await enviar(e, p)

func tocar(no: CanvasItem, dedo := 0) -> void:
	await arrastar(no, Vector2.ZERO, dedo)

## quanto: em pixels da janela.
func arrastar(no: CanvasItem, quanto: Vector2, dedo := 0) -> void:
	if not await _da_para(no):
		return
	var p := onde(no)
	await enviar(_toque(true, dedo), p)
	for k in 8 if quanto else 0:
		var e := InputEventScreenDrag.new()
		e.index = dedo
		e.relative = quanto / 8.0
		await enviar(e, p + quanto * (k + 1) / 8.0)
	await enviar(_toque(false, dedo), p + quanto)

func controle(qual: JoyButton) -> void:
	for aperta in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = qual
		e.pressed = aperta
		await enviar(e)

func tecla(qual: Key, segundos := 0.0) -> void:
	for aperta in [true, false]:
		var e := InputEventKey.new()
		e.keycode = qual
		e.physical_keycode = qual
		e.pressed = aperta
		await enviar(e)
		if aperta and segundos > 0.0:
			await janela.get_tree().create_timer(segundos).timeout

func enviar(e: InputEvent, p := Vector2.INF) -> void:
	if p != Vector2.INF:
		e.position = p
	Input.parse_input_event(e)
	for quadro in 2: # um para a engine entregar, outro para a tela reagir
		await janela.get_tree().process_frame

func _toque(encosta: bool, dedo: int) -> InputEventScreenTouch:
	var e := InputEventScreenTouch.new()
	e.index = dedo
	e.pressed = encosta
	return e

func _da_para(no: CanvasItem) -> bool:
	await janela.get_tree().process_frame # se a janela acabou de mudar de tamanho, a tela só se arruma no quadro seguinte
	if not is_instance_valid(no) or not no.is_visible_in_tree():
		acusar.call("o alvo do clique não existe ou está escondido")
	elif not Rect2(Vector2.ZERO, janela.size).has_point(onde(no)):
		acusar.call("%s está fora da janela, em %s" % [no.name, onde(no)])
	else:
		return true
	return false

## Desenha a tela agora e grava em PNG. Partícula, TAA e SDFGI só andam em quadro desenhado: para eles, peça uns 30 quadros.
func foto(arquivo: String, quadros := 2) -> Image:
	if DisplayServer.get_name() == "headless":
		acusar.call("com --headless não há imagem: a foto pede janela")
		return null
	var ligado := RenderingServer.render_loop_enabled
	RenderingServer.render_loop_enabled = true
	for quadro in quadros:
		await RenderingServer.frame_post_draw
	var imagem := janela.get_texture().get_image()
	RenderingServer.render_loop_enabled = ligado
	var pasta := arquivo.get_base_dir()
	if not DirAccess.dir_exists_absolute(pasta):
		DirAccess.make_dir_recursive_absolute(pasta)
		FileAccess.open(pasta.path_join(".gdignore"), FileAccess.WRITE).close() # sem ele, a foto é importada e vai no jogo exportado
	imagem.save_png(arquivo)
	return imagem
