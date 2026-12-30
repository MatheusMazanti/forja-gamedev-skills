# trecho: rodar
extends SceneTree
# Roda testes que citam qualquer classe e autoload do projeto. Cada um é um arquivo com `extends Node` e `func testar() -> void`, que acusa a falha com push_error().
#   godot --headless --fixed-fps 60 --quit-after 36000 --path . --script res://testes/rodar.gd -- res://testes/carta.gd res://testes/loja.gd
# Sai com 0 só se todos foram até o fim sem erro nenhum no console, nem da engine.

class Vigia extends Logger:
	var erros := 0
	func _log_error(_funcao: String, _arquivo: String, _linha: int, _texto: String, _motivo: String, _editor: bool, tipo: int, _pilha: Array[ScriptBacktrace]) -> void:
		erros += int(tipo != ERROR_TYPE_WARNING)

var vigia := Vigia.new()
var faltam := OS.get_cmdline_user_args()

func _initialize() -> void:
	OS.add_logger(vigia)
	if faltam.is_empty():
		push_error("diga os testes depois de --")
	await process_frame # antes disto, os nós ainda não estão na árvore: som não toca e global_position dá erro
	while faltam:
		var codigo: GDScript = load(faltam[0]) # agora os autoloads existem. Classe citada pelo nome neste arquivo seria compilada antes deles
		if not codigo or not codigo.can_instantiate(): # não achou ou não compila: o motivo já saiu no console
			break
		var teste: Node = codigo.new()
		root.add_child(teste)
		await teste.testar()
		teste.free()
		faltam.remove_at(0)
	for no in root.get_children(): # sair com som tocando acusa "ObjectDB instances were leaked at exit"
		no.queue_free() # e não free(), que recusa o autoload que ainda faz conta em outra linha de execução
	await process_frame
	OS.delay_msec(200) # quem solta o som é a linha do áudio, que anda no relógio de verdade, e não no do --fixed-fps
	await process_frame
	quit()

func _finalize() -> void: # o --quit-after também termina aqui, e sozinho ele sai com 0
	var parou := " Parou em %s." % faltam[0] if faltam else ""
	print("FALHOU: %d erro(s).%s" % [vigia.erros, parou] if vigia.erros or faltam else "OK")
	quit(1 if vigia.erros or faltam else 0)
# fim: rodar
