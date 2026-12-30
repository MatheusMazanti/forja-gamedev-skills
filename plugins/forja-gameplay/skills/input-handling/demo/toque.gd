class_name Toque
extends CanvasLayer
## Controles na tela: analógico que nasce onde o dedo encosta, na metade esquerda, e pulo na direita. Acionam as mesmas ações do teclado.

var analogico := VirtualJoystick.new() # nó que existe desde o Godot 4.7
var pulo := TouchScreenButton.new()

func _ready() -> void:
	analogico.joystick_mode = VirtualJoystick.JOYSTICK_DYNAMIC
	analogico.visibility_mode = VirtualJoystick.VISIBILITY_WHEN_TOUCHED
	analogico.action_left = &"esquerda"
	analogico.action_right = &"direita"
	analogico.action_up = &"cima"
	analogico.action_down = &"baixo"
	add_child(analogico)
	pulo.shape = CircleShape2D.new()
	pulo.action = &"pular"
	pulo.passby_press = true # o dedo que escorrega até o botão também aperta; de fábrica, só vale quem encosta nele
	add_child(pulo)
	get_viewport().size_changed.connect(_arrumar) # senão, quando o celular gira, os botões ficam no lugar antigo
	_arrumar()

func _arrumar() -> void:
	var canto := get_viewport().get_visible_rect().size
	var tela := Vector2(maxf(canto.x, canto.y), minf(canto.x, canto.y)) # os tamanhos saem de tela.y, o lado curto: em pé e deitado, iguais
	analogico.joystick_size = tela.y * 0.3
	analogico.size = Vector2(canto.x / 2, canto.y)
	pulo.texture_normal = _disco(tela.y * 0.18) # ponha aqui a sua imagem; sem textura, o botão some e a área de toque sai do lugar
	pulo.position = canto - Vector2.ONE * tela.y * 0.2 - pulo.texture_normal.get_size() / 2
	pulo.shape.radius = tela.y * 0.12 # a área é maior que o desenho do botão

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
