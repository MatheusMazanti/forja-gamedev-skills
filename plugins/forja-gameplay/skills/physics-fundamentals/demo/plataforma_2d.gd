# trecho: plataforma2d
class_name Plataforma2D
extends AnimatableBody2D
## Vai e volta levando quem está em cima.
# fim: plataforma2d

# Só para a bancada, que roda sem importar o projeto: no seu, o class_name já basta.
const Fisica2D := preload("res://demo/fisica_2d.gd")

# trecho: plataforma2d

@export var ate := Vector2(400, 0) # px, a partir de onde ela está na cena
@export var ida := 2.0 # s
var _t := 0.0
@onready var _de := position
@onready var _tamanho := shape_owner_get_shape(get_shape_owners()[0], 0).get_rect().size

func _physics_process(dt: float) -> void: # nunca em _process: entre dois passos a física não vê o movimento
	_t += dt
	position = _de + ate * (0.5 - 0.5 * cos(PI * _t / ida)) # sai do tempo, e não de somas: não escorrega com as horas
	Fisica2D.acordar(get_world_2d().direct_space_state, global_position, _tamanho) # no 2D, a caixa que dormiu fica no ar quando a plataforma parte, ou quando ela é lenta
# fim: plataforma2d
