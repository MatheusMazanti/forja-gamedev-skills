# trecho: projetil
class_name Projetil
extends Node3D
## Tiro sem corpo. A cada passo, varre do ponto de antes até o de agora: nenhuma velocidade atravessa, e ele enxerga áreas também.

signal acertou(quem: Object, ponto: Vector3, normal: Vector3)
@export var velocidade := 200.0 # m/s, para a frente (-Z)
@export var raio := 0.05
@export var vida := 2.0 # s
@export_flags_3d_physics var mascara := 1 | 4 | 32 # Fisica.VE[Fisica.TIRO_DO_JOGADOR]
@export var ve_areas := false # hitbox em Area3D
var dono: CollisionObject3D # quem atirou não leva o próprio tiro

func _physics_process(dt: float) -> void: # as consultas só valem no passo de física
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = SphereShape3D.new()
	q.shape.radius = raio
	q.transform = global_transform
	q.collision_mask = mascara
	q.collide_with_areas = ve_areas
	if dono:
		q.exclude = [dono.get_rid()]
	var espaco := get_world_3d().direct_space_state
	var toque := espaco.get_rest_info(q) # nasceu encostado: o cano atravessou a parede. O cast_motion não enxerga isso
	if not toque:
		q.motion = -global_basis.z * velocidade * dt
		var parte := espaco.cast_motion(q)[1] # até onde ir para encostar: 1 é o caminho livre
		q.transform.origin += q.motion * parte
		q.motion = Vector3.ZERO
		if parte < 1.0:
			toque = espaco.get_rest_info(q)
	global_position = q.transform.origin
	if toque:
		acertou.emit(instance_from_id(toque.collider_id), toque.point, toque.normal)
		queue_free()
		return
	vida -= dt
	if vida <= 0.0:
		queue_free()
# fim: projetil
