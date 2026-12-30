extends SceneTree

func _initialize() -> void:
	var env := Environment.new()
	var farol := SpotLight3D.new()

	env.volumetric_fog_enabled = true          # Forward+
	env.volumetric_fog_density = 0.028
	env.volumetric_fog_albedo = Color(0.7, 0.78, 0.92)
	env.volumetric_fog_anisotropy = 0.6        # luz mais forte olhando para a fonte
	env.volumetric_fog_length = 64.0
	farol.light_volumetric_fog_energy = 4.0    # quanto este farol aparece no ar
	farol.shadow_enabled = true                # sem sombra, o facho atravessa paredes
	# Fora do Forward+, a névoa simples cobre a profundidade:
	env.fog_enabled = true
	env.fog_density = 0.01
	env.fog_height_density = 0.2

	var ok := env.volumetric_fog_enabled and is_equal_approx(farol.light_volumetric_fog_energy, 4.0)
	print("OK" if ok else "FALHOU")
	farol.free()
	quit(0 if ok else 1)
