class_name CameraDeLado
extends Camera2D
## Câmera de plataforma 2D: olha à frente de quem corre, espera o pouso para subir e desce junto na queda.
## Fica na fase, ao lado do personagem, e não como filha dele.

@export var alvo: CharacterBody2D
@export var pe := 12.0                  ## px da origem do personagem até o pé
@export var velocidade_maxima := 220.0  ## px/s do personagem
@export var frente := 0.15              ## fração da tela que ela olha à frente
@export var morta := 0.02               ## fração da tela que ele anda sem mexê-la
@export var chao_na_tela := 0.66        ## fração da altura da tela em que fica o chão
@export var tempo := 0.3                ## s da mola na horizontal
@export var calma := 0.4                ## s da mola na vertical, depois de pousar mais alto
@export var rapida := 0.1               ## s da mola na vertical, em queda ou voo

var _onde := Vector2.ZERO # x: o centro da tela; y: o chão que ela mostra
var _v := Vector2.ZERO    # velocidade das duas molas
var _chao := 0.0
var _tempo_y := 0.4

func _ready() -> void:
	process_physics_priority = 100 # depois do personagem, senão ela persegue a posição do passo anterior
	position_smoothing_enabled = false # a suavização da engine é outra mola: as duas somam atraso
	cortar()

## Chame depois de teleportar o personagem: ela vai direto, sem deslizar.
func cortar() -> void:
	_onde = alvo.global_position + Vector2(0, pe)
	_chao = _onde.y
	_v = Vector2.ZERO
	_mostrar()
	reset_physics_interpolation()

func _physics_process(dt: float) -> void:
	if alvo.global_position.distance_to(_onde) > 2.0 * _tela().x:
		cortar()
	_andar(_tela().x, dt)
	_subir_e_descer(_tela().y, dt)
	_mostrar()

func _mostrar() -> void:
	global_position = Vector2(_onde.x, _onde.y - (chao_na_tela - 0.5) * _tela().y)

## Quanto do mundo aparece, em px.
func _tela() -> Vector2:
	return get_viewport_rect().size / zoom

# trecho: horizontal
func _andar(tela: float, dt: float) -> void:
	var maximo := frente * tela
	var falta := alvo.global_position.x + clampf(alvo.velocity.x / velocidade_maxima, -1.0, 1.0) * maximo - _onde.x
	falta = signf(falta) * maxf(absf(falta) - morta * tela, 0.0) # só o que passou da zona morta
	var meta := _onde.x + falta + alvo.velocity.x * tempo # a mola fica velocidade × tempo para trás: isto devolve
	var m := mola(_onde.x, meta, _v.x, tempo, dt)
	_onde.x = m.x
	_v.x = m.y
# fim: horizontal

# trecho: vertical
func _subir_e_descer(tela: float, dt: float) -> void:
	var y := alvo.global_position.y + pe
	var folga := 0.4 * tela # precisa ser mais que a altura do pulo
	var caindo := not alvo.is_on_floor() and y > _chao # passou do último chão
	var voando := y < _chao - folga # trampolim, elevador: subiu mais que um pulo
	if voando:
		_chao = y + folga
	elif alvo.is_on_floor() or caindo:
		if y < _chao - 0.01 * tela: # a folga é porque o pé treme uma fração de pixel ao pousar
			_tempo_y = calma # pousou mais alto: a tela sobe devagar
		_chao = y
	var junto := 0.0
	if caindo or voando: # sem isto, ele sai da tela
		_tempo_y = rapida
		junto = alvo.velocity.y * rapida
	var m := mola(_onde.y, _chao + junto, _v.y, _tempo_y, dt)
	_onde.y = m.x
	_v.y = m.y
# fim: vertical

# trecho: mola
## Mola com amortecimento crítico, igual em qualquer taxa. Devolve a posição em x e a velocidade em y.
static func mola(atual: float, meta: float, v: float, segundos: float, dt: float) -> Vector2:
	var w := 2.0 / maxf(0.0001, segundos)
	var x := w * dt
	var cai := 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x)
	var falta := atual - meta
	var anda := (v + w * falta) * dt
	return Vector2(meta + (falta + anda) * cai, (v - w * anda) * cai)
# fim: mola
