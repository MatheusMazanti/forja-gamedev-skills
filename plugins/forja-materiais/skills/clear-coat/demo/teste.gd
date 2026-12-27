extends SceneTree

func _initialize() -> void:
	var material := StandardMaterial3D.new()
	material.metallic = 0.55
	material.roughness = 0.5
	material.clearcoat_enabled = true
	material.clearcoat = 1.0
	material.clearcoat_roughness = 0.04
	var ok := material.clearcoat_enabled and is_equal_approx(material.clearcoat_roughness, 0.04)
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
