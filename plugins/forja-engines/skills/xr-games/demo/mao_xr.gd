# trecho: mao
class_name MaoXR
extends XRController3D
## Pega e larga RigidBody3D que esteja no grupo "pegavel". Fica dentro do XROrigin3D, com tracker e pose "grip" escolhidos no Inspector.

const Memoria := preload("arremesso.gd")  # na mesma pasta

signal pegou(corpo: RigidBody3D)
signal largou(corpo: RigidBody3D, velocidade: Vector3)

@export var alcance := 0.1        ## m da mão até a superfície do objeto
@export_flags_3d_physics var camada := 1
@export var aperta := 0.6         ## o gatilho treme: fecha acima deste
@export var larga := 0.4          ## e abre abaixo deste

var presa: RigidBody3D
var velocidade_do_corpo := Vector3.ZERO  ## a de quem anda no analógico; o jogo mantém em dia, e o objeto largado a herda
var _encaixe: Transform3D         # o objeto visto da mão
var _fechada := false
var _memoria := Memoria.new()
var _t := 0.0


func _process(delta: float) -> void:
	_t += delta
	var valor := get_float(&"grip")
	if not _fechada and valor >= aperta:
		_fechada = true
		_pegar()
	if presa:
		presa.global_transform = global_transform * _encaixe  # aqui, e não no passo da física: a mão que se vê anda por quadro
		if get_has_tracking_data():
			var no_corpo := transform * _encaixe
			_memoria.guardar(_t, no_corpo * _centro(), no_corpo.basis)
	if _fechada and valor <= larga:
		_fechada = false
		soltar()


func _pegar() -> void:
	var busca := PhysicsShapeQueryParameters3D.new()
	var esfera := SphereShape3D.new()
	esfera.radius = alcance
	busca.shape = esfera
	busca.transform = Transform3D(Basis.IDENTITY, global_position)
	busca.collision_mask = camada
	for achado in get_world_3d().direct_space_state.intersect_shape(busca):
		var corpo := achado.collider as RigidBody3D
		if corpo and corpo.is_in_group(&"pegavel") and not corpo.has_meta(&"mao"):
			presa = corpo
			corpo.set_meta(&"mao", self)
			corpo.freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC
			corpo.freeze = true
			_encaixe = global_transform.affine_inverse() * corpo.global_transform
			_memoria.esquecer()
			pegou.emit(corpo)
			return


## Chame também quando o jogo tirar o objeto da mão.
func soltar() -> void:
	if not presa:
		return
	var corpo := presa
	var saida := _memoria.soltar()
	var espaco := (get_parent() as Node3D).global_basis.orthonormalized()
	presa = null
	corpo.remove_meta(&"mao")
	corpo.freeze = false
	corpo.linear_velocity = espaco * saida[0] + velocidade_do_corpo
	corpo.angular_velocity = espaco * saida[1]
	largou.emit(corpo, corpo.linear_velocity)


## linear_velocity é a do centro de massa. Em uma espada, ele anda bem mais do que o cabo.
func _centro() -> Vector3:
	return PhysicsServer3D.body_get_param(presa.get_rid(), PhysicsServer3D.BODY_PARAM_CENTER_OF_MASS)
# fim: mao
