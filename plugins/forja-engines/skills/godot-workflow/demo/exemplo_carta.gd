# trecho: exemplo
extends Node
# testes/carta.gd: Carta é uma classe do jogo, com um autoload dentro.

func testar() -> void:
	var carta := Carta.new()
	get_tree().root.add_child(carta)
	await get_tree().create_timer(1.0).timeout # com --fixed-fps, 1 s de jogo passa em poucos ms
	var dano := carta.jogar()
	if dano != 3:
		push_error("a carta deu %d de dano, e não 3" % dano)
	carta.free()
# fim: exemplo
