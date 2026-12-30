class_name Toque
extends CanvasLayer
## Controles na tela: analógico que nasce onde o dedo encosta, na metade esquerda, e pulo na direita. Acionam as mesmas ações do teclado.

func _ready() -> void:
	var tela := get_viewport().get_visible_rect().size
	var analogico := VirtualJoystick.new() # nó que existe desde o Godot 4.7
	analogico.joystick_mode = VirtualJoystick.JOYSTICK_DYNAMIC
	analogico.visibility_mode = VirtualJoystick.VISIBILITY_WHEN_TOUCHED
	analogico.joystick_size = tela.y * 0.3
	analogico.size = Vector2(tela.x / 2, tela.y)
	analogico.action_left = &"esquerda"
	analogico.action_right = &"direita"
	analogico.action_up = &"cima"
	analogico.action_down = &"baixo"
	add_child(analogico)
	var pulo := TouchScreenButton.new()
	pulo.texture_normal = _disco(tela.y * 0.18) # ponha aqui a sua imagem; sem textura, o botão some e a área de toque sai do lugar
	pulo.position = Vector2(tela.x - tela.y * 0.2, tela.y * 0.8) - pulo.texture_normal.get_size() / 2
	pulo.shape = CircleShape2D.new()
	pulo.shape.radius = tela.y * 0.12 # a área é maior que o desenho do botão
	pulo.action = &"pular"
	add_child(pulo)

func _disco(lado: float) -> Texture2D:
	var disco := GradientTexture2D.new()
	disco.width = int(lado)
	disco.height = int(lado)
	disco.fill = GradientTexture2D.FILL_RADIAL
	disco.fill_from = Vector2(0.5, 0.5)
	disco.fill_to = Vector2(1, 0.5)
	disco.gradient = Gradient.new()
	disco.gradient.offsets = [0.0, 0.95, 1.0]
	disco.gradient.colors = [Color(1, 1, 1, 0.4), Color(1, 1, 1, 0.4), Color(1, 1, 1, 0)] # deixa ver o jogo por baixo
	return disco
