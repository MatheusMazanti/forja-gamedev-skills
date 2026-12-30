extends Node2D
var ouviu: Callable
func _no_evento(nome: StringName) -> void:
	ouviu.call(nome)
