extends SceneTree

func _initialize() -> void:
	var predio := Node3D.new()
	var oclusor := OccluderInstance3D.new()
	var caixa := BoxOccluder3D.new()
	caixa.size = Vector3(7, 12, 7)
	oclusor.occluder = caixa
	predio.add_child(oclusor)
	var ok := caixa.size.y == 12.0 and ProjectSettings.has_setting("rendering/occlusion_culling/use_occlusion_culling")
	print("OK" if ok else "FALHOU")
	predio.free()
	quit(0 if ok else 1)
