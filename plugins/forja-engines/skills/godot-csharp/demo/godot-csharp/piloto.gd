class_name Piloto
extends Node
# trecho: piloto
# Script em GDScript que usa a Nave, escrita em C#.
var resta := 0.0

func assumir(nave: Nave) -> void:       # o tipo existe por causa do [GlobalClass]
	nave.TanqueMudou.connect(func(r): resta = r)
	nave.Aceleracao = 100.0             # nomes como no C#, em PascalCase
	nave.Abastecer()
# fim: piloto
