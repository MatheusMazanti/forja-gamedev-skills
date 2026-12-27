extends SceneTree

func _initialize() -> void:
	var material := StandardMaterial3D.new()
	var env := Environment.new()
	material.emission_enabled = true
	material.emission = Color(0.1, 0.88, 1.0)
	material.emission_energy_multiplier = 4.0
	env.glow_enabled = true
	env.glow_hdr_threshold = 1.0
	env.glow_intensity = 0.4
	env.glow_bloom = 0.0
	var ok := env.glow_enabled and is_equal_approx(material.emission_energy_multiplier, 4.0) and ProjectSettings.has_setting("rendering/viewport/hdr_2d")
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
