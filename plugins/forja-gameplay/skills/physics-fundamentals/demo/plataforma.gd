# trecho: plataforma
class_name Plataforma
extends AnimatableBody3D
## Vai e volta levando quem está em cima. Um StaticBody3D movido por position anda, e a pessoa fica no lugar.

@export var ate := Vector3(4, 0, 0) # m, a partir de onde ela está na cena
@export var ida := 2.0 # s
var _t := 0.0
@onready var _de := position

func _physics_process(dt: float) -> void: # nunca em _process: entre dois passos a física não vê o movimento
	_t += dt
	position = _de + ate * (0.5 - 0.5 * cos(PI * _t / ida)) # sai do tempo, e não de somas: não escorrega com as horas
# fim: plataforma
