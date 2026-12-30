class_name Alvo
extends Node
# Script em GDScript que o C# usa.
signal caiu(pontos: int)
var vida := 3

func levar_dano(quanto: int) -> int:
	vida -= quanto
	if vida <= 0:
		caiu.emit(10)
	return vida
