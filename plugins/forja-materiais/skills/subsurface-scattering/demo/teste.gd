extends SceneTree

func _initialize() -> void:
	var material := StandardMaterial3D.new()
	var folha := StandardMaterial3D.new()
	material.subsurf_scatter_enabled = true
	material.subsurf_scatter_strength = 0.4
	material.subsurf_scatter_transmittance_enabled = true          # contraluz
	material.subsurf_scatter_transmittance_color = Color(0.32, 0.62, 1.0)
	material.subsurf_scatter_transmittance_depth = 0.3
	# Folha e tecido finos: mais barato e funciona em qualquer renderizador
	folha.backlight_enabled = true
	folha.backlight = Color(0.35, 0.5, 0.1)
	var ok := material.subsurf_scatter_transmittance_enabled and folha.backlight_enabled
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
