# trecho: impacto
## Tremor, pausa no golpe, achatamento e lascas em 2D, em pixels. Um nó por cena: no acerto, chame impacto(nivel, desenho_do_alvo, direcao).
extends Node

@export var camera: Camera2D ## quem treme
@export var palco: Control ## quem treme no lugar dela, em jogo de interface (cartas, tabuleiro): a câmera não mexe no que está em CanvasLayer
@export var cor_da_lasca := Color.WHITE
var forca := 1.0 ## opção do menu: 0 desliga o tremor, 1 é o normal
var ritmo := 1.0 ## câmera lenta do jogo. Mude aqui, e nunca em Engine.time_scale: com dois donos, o jogo congela
var _escala := 1.0 ## a escala com que este quadro começou
var _trauma := 0.0
var _resta := 0.0
var _t := 0.0
var _molas := {} ## desenho: [altura, velocidade, a escala que ele tinha parado]

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS # o golpe que mata pausa a árvore no mesmo quadro: sem isto, a tela de fim anda a 5% da velocidade
	if camera:
		camera.ignore_rotation = false # o padrão é true, e o giro do tremor não aparece, sem aviso

## nivel: 0 leve, 1 médio, 2 forte. desenho: o Sprite2D do alvo, com a origem no pé, ou um Control com o pivot_offset embaixo. O corpo, não: a colisão escalaria junto.
## direcao: para onde o golpe empurra, e as lascas vão. onde: o ponto do golpe, global; sem ele, a origem do desenho.
func impacto(nivel: int, desenho: CanvasItem, direcao := Vector2.ZERO, onde := Vector2.INF) -> void:
	_trauma = minf(1.0, _trauma + [0.1, 0.3, 0.7][nivel])
	_resta = maxf(_resta, [0.0, 0.06, 0.12][nivel]) # o maior prazo, e não a soma
	if not _molas.has(desenho):
		_molas[desenho] = [1.0, 0.0, desenho.scale.abs()]
	_molas[desenho][1] += [-2.0, -5.0, -9.0][nivel]
	if direcao != Vector2.ZERO:
		_soltar_lascas([3, 8, 25][nivel], desenho, direcao, onde)

func _process(delta: float) -> void:
	var real := minf(delta / _escala, 0.1) # o delta chega já multiplicado pela escala do tempo
	_escala = ritmo * (0.05 if _resta > 0.0 else 1.0)
	Engine.time_scale = _escala
	_resta -= real
	_t += real
	_trauma = maxf(0.0, _trauma - 1.6 * real)
	var s := _trauma * _trauma * forca
	if camera:
		var maximo := 0.035 * camera.get_viewport_rect().size.y / camera.zoom.y # 3,5% da altura que se vê
		camera.offset = Vector2(_onda(1.0), _onda(1.31)) * maximo * s # offset, e não position: ela é de quem segue o jogador
		camera.rotation = _onda(0.77) * 0.04 * s
	elif palco:
		palco.offset_transform_enabled = true # Godot 4.7 ou mais novo: mexe só no desenho, e as âncoras e o toque ficam no lugar
		palco.offset_transform_position = Vector2(_onda(1.0), _onda(1.31)) * 0.035 * palco.get_viewport_rect().size.y * s
		palco.offset_transform_rotation = _onda(0.77) * 0.04 * s
	for desenho in _molas.keys():
		if not is_instance_valid(desenho): # o alvo morreu no golpe
			_molas.erase(desenho)
			continue
		var m: Array = _molas[desenho]
		var n := maxi(1, ceili(real * 240.0))
		for i in n:
			m[1] += (-320.0 * (m[0] - 1.0) - 16.0 * m[1]) * real / n
			m[0] += m[1] * real / n
		var altura := clampf(m[0], 0.5, 1.6)
		if absf(m[0] - 1.0) < 0.001 and absf(m[1]) < 0.01:
			altura = 1.0
			_molas.erase(desenho) # parou: a escala volta a ser do jogo
		desenho.scale = m[2] * Vector2(signf(desenho.scale.x) / sqrt(altura), altura) # o sinal guarda para que lado ele olha

# As medidas saem da altura que a tela mostra, como o tremor: servem em 360 e em 1080.
func _soltar_lascas(quantas: int, desenho: CanvasItem, direcao: Vector2, onde: Vector2) -> void:
	var tela := desenho.get_viewport_rect().size.y / (camera.zoom.y if camera else 1.0)
	var p := CPUParticles2D.new() # igual em todo renderizador, e some sozinha
	p.one_shot = true
	p.explosiveness = 1.0 # todas no mesmo quadro
	p.amount = quantas
	p.lifetime = 0.6
	p.direction = direcao
	p.spread = 35.0
	p.initial_velocity_min = tela * 0.2
	p.initial_velocity_max = tela * 0.6
	p.gravity = Vector2(0, tela * 1.2)
	p.angular_velocity_max = 500.0
	p.scale_amount_min = tela * 0.006
	p.scale_amount_max = tela * 0.015
	p.color = cor_da_lasca
	p.finished.connect(p.queue_free)
	var lugar := desenho.get_parent() # sobe até a cena: presas ao inimigo, elas sumiriam com ele no golpe que mata, e sairiam viradas como ele
	while lugar is CanvasItem and lugar != palco and lugar != get_tree().current_scene:
		lugar = lugar.get_parent()
	lugar.add_child(p)
	p.global_position = desenho.global_position if onde == Vector2.INF else onde
	p.emitting = true

func _onda(k: float) -> float: # contínua: sorteio a cada quadro parece defeito
	return (sin(_t * 37.0 * k) + sin(_t * 61.0 * k + k)) / 2.0

func _exit_tree() -> void:
	Engine.time_scale = 1.0 # a cena seguinte não pode nascer em câmera lenta
# fim: impacto
