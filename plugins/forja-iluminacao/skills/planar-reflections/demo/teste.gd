extends SceneTree

func _initialize() -> void:
	var env := Environment.new()
	env.ssr_enabled = true
	env.ssr_max_steps = 64
	var sonda := ReflectionProbe.new()
	sonda.box_projection = true
	sonda.update_mode = ReflectionProbe.UPDATE_ONCE
	var ok := env.ssr_enabled and sonda.box_projection
	print("OK" if ok else "FALHOU")
	sonda.free()
	quit(0 if ok else 1)
