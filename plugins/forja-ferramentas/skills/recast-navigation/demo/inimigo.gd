# trecho: inimigo
extends CharacterBody3D
# Origem do corpo nos pés. Precisa de um CollisionShape3D e de um NavigationAgent3D chamado "Agente".

@export var velocidade := 4.0
@onready var agente: NavigationAgent3D = $Agente

func _physics_process(delta: float) -> void:
	var rumo := Vector3.ZERO
	if not agente.is_navigation_finished():
		rumo = agente.get_next_path_position() - global_position
		rumo.y = 0.0                  # só o plano interessa: contar a altura do ponto deixa o corpo mais lento perto dele
		rumo = rumo.normalized() * velocidade
	velocity.x = rumo.x
	velocity.z = rumo.z
	if not is_on_floor():
		velocity += get_gravity() * delta # a altura é da gravidade e do piso: copiar a do caminho faz o corpo flutuar
	move_and_slide()
# fim: inimigo
