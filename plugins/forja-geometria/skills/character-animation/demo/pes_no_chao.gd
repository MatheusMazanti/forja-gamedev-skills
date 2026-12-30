extends SkeletonModifier3D
# Prende cada pé no ponto em que ele encostou e baixa o quadril para a perna alcançar.
# Filho do Skeleton3D, ANTES do TwoBoneIK3D: aqui se decide o alvo, e o IK dobra a perna até ele.

@export var pes: PackedStringArray = ["pe_e", "pe_d"]
@export var quadril := "quadril"
@export var alvos: Array[Node3D] = []   # um por pé, os mesmos nós que o TwoBoneIK3D usa como alvo
@export var corpo: CharacterBody3D      # diz se está no chão, e fica fora do raio que o procura
const TORNOZELO := 0.08                 # altura do osso do pé com a sola no chão, no clipe
const FOLGA := 0.02                     # abaixo disto, no clipe, o pé está apoiado
const CORRECAO_MAXIMA := 0.3
var presos: Array[bool] = [false, false]
var pontos: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var desvios: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO] # quanto o alvo está longe do clipe
var pisos: Array[Node3D] = [null, null] # o que está embaixo de cada pé
var marcas: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO] # e o ponto dele, nos eixos do próprio piso
var lugares: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO] # onde esse ponto estava no quadro anterior
var descida := 0.0

func _process_modification_with_delta(delta: float) -> void:
	var esqueleto := get_skeleton()
	var no_chao := corpo.is_on_floor() # no pulo não há chão a procurar: os pés e o quadril voltam ao clipe
	for i in pes.size():
		var pose := esqueleto.get_bone_global_pose(esqueleto.find_bone(pes[i])).origin
		var clipe := esqueleto.global_transform * pose
		if is_instance_valid(pisos[i]): # plataforma que se move leva o pé preso junto
			pontos[i] += pisos[i].global_transform * marcas[i] - lugares[i]
		var chao := chao_em(clipe + desvios[i], i)
		if not no_chao or pose.y - TORNOZELO > FOLGA or pontos[i].distance_to(clipe) > CORRECAO_MAXIMA:
			presos[i] = false
		if no_chao and pose.y - TORNOZELO <= FOLGA:
			if not presos[i]:
				presos[i] = true
				pontos[i] = chao + Vector3.UP * TORNOZELO # prende onde o pé já está, para não pular
			desvios[i] = pontos[i] - clipe
		else: # pé no ar acompanha só a altura do terreno, a até 2 m/s: amortecer com lerp deixa o pé atrasado na rampa
			var terreno := chao.y - esqueleto.global_position.y if no_chao else 0.0
			desvios[i] = desvios[i].move_toward(Vector3(0, terreno, 0), 2.0 * delta)
		alvos[i].global_position = clipe + desvios[i]
	# O pé mais baixo manda no quadril: sem isto, a perna de baixo não chega ao chão na rampa.
	# Meia-vida de 15 ms: mais lento, o quadril chega tarde e a perna estica até o joelho estalar; sem ela, o corpo salta.
	var baixo := clampf(minf(desvios[0].y, desvios[1].y), -CORRECAO_MAXIMA, 0.0)
	descida = lerpf(descida, baixo, 1.0 - pow(2.0, -delta / 0.015))
	var osso := esqueleto.find_bone(quadril)
	esqueleto.set_bone_pose_position(osso, esqueleto.get_bone_pose_position(osso) + Vector3.UP * descida)

func chao_em(ponto: Vector3, i: int) -> Vector3:
	var raio := PhysicsRayQueryParameters3D.create(ponto + Vector3.UP * 0.5, ponto + Vector3.DOWN * 0.5, 0xffffffff, [corpo.get_rid()])
	var toque := get_world_3d().direct_space_state.intersect_ray(raio)
	pisos[i] = toque.collider if toque else null
	if not toque:
		return Vector3(ponto.x, corpo.global_position.y, ponto.z)
	lugares[i] = toque.position
	marcas[i] = pisos[i].global_transform.affine_inverse() * lugares[i]
	return lugares[i]
