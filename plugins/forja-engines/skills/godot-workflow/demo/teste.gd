extends SceneTree
# Monta uma cena por código, salva como .tscn, recarrega e confere: o jeito seguro de um agente criar cenas.

func _initialize() -> void:
	var raiz := Node3D.new()
	raiz.name = "Fase"
	var corpo := StaticBody3D.new()
	corpo.name = "Chao"
	raiz.add_child(corpo)
	corpo.owner = raiz # sem owner, o nó não é gravado
	var forma := CollisionShape3D.new()
	forma.name = "Forma"
	forma.shape = BoxShape3D.new()
	corpo.add_child(forma)
	forma.owner = raiz
	var esquecido := Node3D.new()
	esquecido.name = "Esquecido"
	raiz.add_child(esquecido)
	var pacote := PackedScene.new()
	var ok := pacote.pack(raiz) == OK
	ok = ok and ResourceSaver.save(pacote, "user://fase.tscn") == OK
	raiz.free()
	var volta: Node = (load("user://fase.tscn") as PackedScene).instantiate()
	ok = ok and volta.has_node("Chao/Forma") and not volta.has_node("Esquecido")
	ok = ok and volta.get_node("Chao/Forma").shape is BoxShape3D
	ok = ok and ClassDB.class_exists("Trail3D")
	volta.free()
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
