# trecho: falso
class_name AparelhoFalso
extends RefCounted
## Cabeça e controles de mentira para testar sem headset: a XRCamera3D e os XRController3D da cena obedecem a eles.
## Ponha antes uma Camera3D comum na cena e deixe-a como atual: sem aparelho, a XRCamera3D atual acusa "p_projections.is_empty()" a cada quadro.

var cabeca := XRPositionalTracker.new()
var maos: Dictionary[StringName, XRControllerTracker] = {}


func _init() -> void:
	cabeca.type = XRServer.TRACKER_HEAD
	cabeca.name = &"head"
	XRServer.add_tracker(cabeca)
	for nome: StringName in [&"left_hand", &"right_hand"]:
		var mao := XRControllerTracker.new()
		mao.name = nome
		mao.hand = XRPositionalTracker.TRACKER_HAND_LEFT if nome == &"left_hand" else XRPositionalTracker.TRACKER_HAND_RIGHT
		XRServer.add_tracker(mao)
		maos[nome] = mao


## As poses são do espaço do XROrigin3D, como as do aparelho.
func por_cabeca(xf: Transform3D) -> void:
	cabeca.set_pose(&"default", xf, Vector3.ZERO, Vector3.ZERO, XRPose.XR_TRACKING_CONFIDENCE_HIGH)


func por_mao(nome: StringName, xf: Transform3D) -> void:
	for pose: StringName in [&"default", &"aim", &"grip"]:
		maos[nome].set_pose(pose, xf, Vector3.ZERO, Vector3.ZERO, XRPose.XR_TRACKING_CONFIDENCE_HIGH)


## valor: float para "grip" e "trigger", Vector2 para "primary", bool para os botões. São os nomes do action map.
func apertar(nome: StringName, acao: StringName, valor: Variant) -> void:
	maos[nome].set_input(acao, valor)


## As câmeras perderam a mão: o nó fica na última pose, e get_has_tracking_data() passa a falso. Com dedos, mande junto o "grip" em 0.
func sumir(nome: StringName) -> void:
	for pose: StringName in [&"default", &"aim", &"grip"]:
		maos[nome].invalidate_pose(pose)


## Tire no fim do teste: enquanto existem, o aparelho de verdade disputa a mesma câmera.
func remover() -> void:
	XRServer.remove_tracker(cabeca)
	for mao: XRControllerTracker in maos.values():
		XRServer.remove_tracker(mao)
# fim: falso
