# trecho: consulta
extends SceneTree
# Diz o que existe na versão instalada:
#   godot --headless --path . --script consulta.gd -- CharacterBody3D KinematicBody

func _initialize() -> void:
	for classe in OS.get_cmdline_user_args():
		if not ClassDB.class_exists(classe):
			print(classe, ": não existe nesta versão")
			continue
		for metodo in ClassDB.class_get_method_list(classe, true): # true: sem os métodos herdados
			print("%s.%s(%s)" % [classe, metodo.name, ", ".join(metodo.args.map(func(a): return a.name))])
	quit()
# fim: consulta
