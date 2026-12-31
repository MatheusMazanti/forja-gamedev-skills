extends CharacterBody3D
# Boneco de teste montado por código: quadril, duas pernas de dois ossos e um braço.
# O clipe "andar" foi feito a 1,5 m/s: no apoio, o pé vai para trás nessa velocidade exata.

const COXA := 0.45
const CANELA := 0.42
const QUADRIL := 0.86
const TORNOZELO := 0.08
const CICLO := 0.8
const VELOCIDADE_DO_CLIPE := 1.5
var esqueleto := Skeleton3D.new()
var animacoes := AnimationPlayer.new()
var velocidade := 0.0

func _init() -> void:
	var forma := CollisionShape3D.new()
	var capsula := CapsuleShape3D.new()
	capsula.radius = 0.25
	capsula.height = 1.7
	forma.shape = capsula
	forma.position.y = 0.85
	add_child(forma)
	esqueleto.name = "Esqueleto"
	esqueleto.modifier_callback_mode_process = Skeleton3D.MODIFIER_CALLBACK_MODE_PROCESS_PHYSICS
	osso("quadril", "", Vector3(0, QUADRIL, 0))
	for lado in ["e", "d"]:
		osso("coxa_" + lado, "quadril", Vector3(-0.1 if lado == "e" else 0.1, 0, 0))
		osso("canela_" + lado, "coxa_" + lado, Vector3(0, -COXA, 0))
		osso("pe_" + lado, "canela_" + lado, Vector3(0, -CANELA, 0))
	osso("braco", "quadril", Vector3(0.2, 0.5, 0))
	add_child(esqueleto)
	var clipes := AnimationLibrary.new()
	clipes.add_animation("andar", clipe(CICLO, func(t: float, lado: int) -> Vector2: return passo(t / CICLO + 0.5 * lado),
		func(t: float) -> float: return 0.4 * sin(TAU * t / CICLO)))
	clipes.add_animation("ataque", clipe(0.5, func(_t: float, lado: int) -> Vector2: return Vector2(0.25 if lado == 0 else -0.25, 0.0),
		func(t: float) -> float: return 1.4 - 2.0 * smoothstep(0.2, 0.35, t)))
	clipes.get_animation("andar").loop_mode = Animation.LOOP_LINEAR
	animacoes.add_animation_library("", clipes)
	add_child(animacoes)

func _physics_process(delta: float) -> void:
	velocity = Vector3(0, velocity.y, -velocidade)
	if not is_on_floor():
		velocity += get_gravity() * delta
	move_and_slide()

func osso(nome: String, pai: String, posicao: Vector3) -> void:
	var i := esqueleto.add_bone(nome)
	if pai:
		esqueleto.set_bone_parent(i, esqueleto.find_bone(pai))
	esqueleto.set_bone_rest(i, Transform3D(Basis(), posicao))
	esqueleto.reset_bone_pose(i)

## Pé em relação ao quadril na fase f: x para a frente, y acima do chão. Metade do ciclo apoiado, metade no ar.
func passo(f: float) -> Vector2:
	f = fposmod(f, 1.0)
	var metade := VELOCIDADE_DO_CLIPE * CICLO * 0.25
	if f < 0.5:
		return Vector2(lerpf(metade, -metade, f * 2.0), 0.0)
	return Vector2(lerpf(-metade, metade, smoothstep(0.5, 1.0, f)), 0.12 * sin(PI * (f - 0.5) * 2.0))

func clipe(duracao: float, pe: Callable, braco: Callable) -> Animation:
	var a := Animation.new()
	a.length = duracao
	var trilhas := {}
	for nome in ["coxa_e", "canela_e", "coxa_d", "canela_d", "braco"]:
		trilhas[nome] = a.add_track(Animation.TYPE_ROTATION_3D)
		a.track_set_path(trilhas[nome], "Esqueleto:" + nome)
	for k in 61:
		var t := duracao * k / 60.0
		for lado in 2:
			var p: Vector2 = pe.call(t, lado)
			var baixo := QUADRIL - TORNOZELO - p.y
			var d := Vector2(p.x, baixo).length()
			var coxa := atan2(p.x, baixo) + acos((COXA * COXA + d * d - CANELA * CANELA) / (2.0 * COXA * d))
			var canela := atan2(p.x - COXA * sin(coxa), baixo - COXA * cos(coxa))
			a.rotation_track_insert_key(trilhas["coxa_" + "ed"[lado]], t, Quaternion(Vector3.RIGHT, coxa))
			a.rotation_track_insert_key(trilhas["canela_" + "ed"[lado]], t, Quaternion(Vector3.RIGHT, canela - coxa))
		a.rotation_track_insert_key(trilhas["braco"], t, Quaternion(Vector3.RIGHT, braco.call(t)))
	return a
