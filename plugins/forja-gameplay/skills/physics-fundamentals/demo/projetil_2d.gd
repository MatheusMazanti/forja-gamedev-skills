# trecho: projetil2d
class_name Projetil2D
extends Node2D
## Tiro sem corpo. A cada passo, varre do ponto de antes até o de agora: nenhuma velocidade atravessa, e ele enxerga áreas também.

signal acertou(quem: Object, ponto: Vector2, normal: Vector2)
@export var velocidade := 2000.0 # px/s, para a frente (+X)
@export var raio := 5.0
@export var vida := 2.0 # s
@export_flags_2d_physics var mascara := 1 | 4 | 32 # Fisica.VE[Fisica.TIRO_DO_JOGADOR]
@export var ve_areas := false # hitbox em Area2D
var dono: CollisionObject2D # quem atirou não leva o próprio tiro

func _physics_process(dt: float) -> void: # as consultas só valem no passo de física
	var q := PhysicsShapeQueryParameters2D.new()
	q.shape = CircleShape2D.new()
	q.shape.radius = raio
	q.transform = global_transform
	q.collision_mask = mascara
	q.collide_with_areas = ve_areas
	if dono:
		q.exclude = [dono.get_rid()]
	var espaco := get_world_2d().direct_space_state
	var toque := espaco.get_rest_info(q) # nasceu encostado: o cano atravessou a parede. O cast_motion não enxerga isso
	if not toque:
		q.motion = global_transform.x * velocidade * dt
		for i in 2: # em 2D, o cast_motion erra até 1/256 do caminho: a segunda vez refina só esse pedaço
			var parte := espaco.cast_motion(q) # [ainda livre, já encostado]; [1, 1] é o caminho todo livre
			q.transform.origin += q.motion * parte[0]
			q.motion *= parte[1] - parte[0]
		if q.motion:
			q.transform.origin += q.motion
			q.motion = Vector2.ZERO
			q.margin = 0.5 # px: a um fio da parede, o get_rest_info não acha nada
			toque = espaco.get_rest_info(q)
	global_position = q.transform.origin
	if toque:
		acertou.emit(instance_from_id(toque.collider_id), toque.point, toque.normal)
		queue_free()
		return
	vida -= dt
	if vida <= 0.0:
		queue_free()
# fim: projetil2d
