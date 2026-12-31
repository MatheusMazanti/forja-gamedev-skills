# trecho: mao
class_name MaoXR
extends XRController3D
## Pega e larga RigidBody3D que esteja no grupo "pegavel". Fica dentro do XROrigin3D, com tracker e pose "grip" escolhidos no Inspector.

const Arremesso := preload("arremesso.gd")  # na mesma pasta

signal destacou(corpo: RigidBody3D)  ## o que ela pegaria agora, ou null: acenda-o antes do aperto
signal pegou(corpo: RigidBody3D)
signal largou(corpo: RigidBody3D, velocidade: Vector3)

@export var alcance := 0.1        ## m da mão até a superfície do objeto
@export_flags_3d_physics var camada := 1
@export var aperta := 0.6         ## o gatilho treme: fecha acima deste
@export var larga := 0.4          ## e abre abaixo deste
@export var guarda := 2.0         ## s que o objeto espera a mão que as câmeras perderam

var presa: RigidBody3D
var destaque: RigidBody3D
var velocidade_do_corpo := Vector3.ZERO  ## a de quem anda no analógico; o jogo mantém em dia, e o objeto largado a herda
var _encaixe: Transform3D         # o objeto visto da mão
var _fechada := false
var _memoria := Arremesso.new()
var _esfera := SphereShape3D.new()
var _t := 0.0
var _sumida := 0.0                # s sem ver a mão


func _process(delta: float) -> void:
	_t += delta
	if presa:
		presa.global_transform = global_transform * _encaixe  # aqui, e não no passo da física: a mão que se vê anda por quadro
		if get_has_tracking_data():
			var no_corpo := transform * _encaixe
			_memoria.guardar(_t, no_corpo * _centro(), no_corpo.basis)
	# Com o menu do sistema aberto, ou sem ver os dedos, o OpenXR manda o grip em 0. Não é a mão que abriu.
	if get_tree().paused:
		return
	_sumida = 0.0 if get_has_tracking_data() else _sumida + delta
	if _sumida > 0.0 and _sumida < guarda:
		return
	var valor := get_float(&"grip")
	if _fechada and valor <= larga:
		_fechada = false
		soltar()
	if not presa:
		_destacar(_procurar())
	if not _fechada and valor >= aperta:
		_fechada = true
		_pegar()


func _destacar(corpo: RigidBody3D) -> void:
	if corpo == destaque:
		return
	destaque = corpo
	destacou.emit(corpo)
	if corpo:
		trigger_haptic_pulse("haptic", 0.0, 0.2, 0.015, 0.0)


## O mais perto da palma, pela superfície. O destaque atual só perde para quem ganha com folga: sem ela, ele pisca entre dois vizinhos.
func _procurar() -> RigidBody3D:
	var busca := PhysicsShapeQueryParameters3D.new()
	_esfera.radius = alcance
	busca.shape = _esfera
	busca.transform = Transform3D(Basis.IDENTITY, global_position)
	busca.collision_mask = camada
	var melhor: RigidBody3D = null
	var menor := INF
	while true:
		var perto := get_world_3d().direct_space_state.get_rest_info(busca)  # um corpo por vez; intersect_shape devolve todos, sem ordem
		if perto.is_empty():
			break
		busca.exclude += [perto.rid]
		var corpo := instance_from_id(perto.collider_id) as RigidBody3D
		if not corpo or not corpo.is_in_group(&"pegavel") or corpo.has_meta(&"mao"):
			continue
		var d := global_position.distance_to(perto.point) * (0.7 if corpo == destaque else 1.0)
		if d < menor:
			menor = d
			melhor = corpo
	return melhor


func _pegar() -> void:
	if not destaque:
		return
	presa = destaque
	_destacar(null)
	presa.set_meta(&"mao", self)
	presa.freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC
	presa.freeze = true
	_encaixe = global_transform.affine_inverse() * presa.global_transform
	_memoria.esquecer()
	trigger_haptic_pulse("haptic", 0.0, 0.5, 0.03, 0.0)
	pegou.emit(presa)


## Chame também quando o jogo tirar o objeto da mão.
func soltar() -> void:
	if not presa:
		return
	var corpo := presa
	var saida := _memoria.soltar(_t)
	var espaco := (get_parent() as Node3D).global_basis.orthonormalized()
	presa = null
	corpo.remove_meta(&"mao")
	corpo.freeze = false
	corpo.linear_velocity = espaco * saida[0] + velocidade_do_corpo
	corpo.angular_velocity = espaco * saida[1]
	largou.emit(corpo, corpo.linear_velocity)


## linear_velocity é a do centro de massa. Em uma espada, ele anda bem mais do que o cabo.
## RigidBody3D.center_of_mass e body_get_param respondem zero no Jolt, o motor de física dos projetos novos.
func _centro() -> Vector3:
	return PhysicsServer3D.body_get_direct_state(presa.get_rid()).center_of_mass_local
# fim: mao
