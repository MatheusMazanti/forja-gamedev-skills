extends SceneTree

func _initialize() -> void:
	var env := Environment.new()
	env.ssao_enabled = true
	env.ssao_radius = 0.8
	env.ssao_intensity = 2.0
	env.ssao_light_affect = 0.0
	env.ssao_ao_channel_affect = 0.5
	var ok := env.ssao_enabled and is_equal_approx(env.ssao_radius, 0.8)
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
