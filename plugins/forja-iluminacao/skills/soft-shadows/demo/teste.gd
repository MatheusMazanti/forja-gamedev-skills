extends SceneTree

func _initialize() -> void:
	var sol := DirectionalLight3D.new()
	sol.shadow_enabled = true
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sol.directional_shadow_max_distance = 80.0
	sol.shadow_normal_bias = 1.0
	sol.light_angular_distance = 0.5
	sol.shadow_blur = 1.0
	var ok := sol.shadow_enabled and is_equal_approx(sol.directional_shadow_max_distance, 80.0)
	print("OK" if ok else "FALHOU")
	sol.free()
	quit(0 if ok else 1)
