extends SceneTree

func _initialize() -> void:
	var no := MultiMeshInstance3D.new()
	no.custom_aabb = AABB(Vector3(-13, 0, -13), Vector3(26, 6, 26))
	no.extra_cull_margin = 2.0
	no.visibility_range_end = 120.0
	no.visibility_range_end_margin = 10.0
	var ok := no.custom_aabb.size.x == 26.0 and is_equal_approx(no.visibility_range_end, 120.0)
	print("OK" if ok else "FALHOU")
	no.free()
	quit(0 if ok else 1)
