class_name BotaoGuardado
extends RefCounted
## Lembra do aperto por alguns passos da física. Quem aperta pulo um pouco antes de pousar quis pular.

var _restam := 0

## Chame uma vez por passo, com Input.is_action_just_pressed(). Sete passos são 0,12 s a 60 por segundo.
func passo(apertou: bool, guardar := 7) -> void:
	_restam = guardar if apertou else maxi(_restam - 1, 0)

## Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto, e um toque vale uma ação.
func consumir() -> bool:
	var sim := _restam > 0
	_restam = 0
	return sim
