extends SceneTree

func _initialize() -> void:
	var env := Environment.new()
	var sonda := ReflectionProbe.new()

	env.ssr_enabled = true            # exige Forward+
	env.ssr_max_steps = 64
	sonda.box_projection = true       # corrige o alinhamento em sala retangular
	sonda.update_mode = ReflectionProbe.UPDATE_ONCE

	var ok := env.ssr_enabled and sonda.box_projection
	print("OK" if ok else "FALHOU")
	sonda.free()
	quit(0 if ok else 1)
