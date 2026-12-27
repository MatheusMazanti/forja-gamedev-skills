extends SceneTree

func _initialize() -> void:
	root.mesh_lod_threshold = 2.0
	var malha := MeshInstance3D.new()
	malha.lod_bias = 0.5
	var detalhado := MeshInstance3D.new()
	var simples := MeshInstance3D.new()
	detalhado.visibility_range_end = 60.0
	simples.visibility_range_begin = 60.0
	var ok := is_equal_approx(root.mesh_lod_threshold, 2.0) and is_equal_approx(simples.visibility_range_begin, 60.0)
	print("OK" if ok else "FALHOU")
	malha.free()
	detalhado.free()
	simples.free()
	quit(0 if ok else 1)
