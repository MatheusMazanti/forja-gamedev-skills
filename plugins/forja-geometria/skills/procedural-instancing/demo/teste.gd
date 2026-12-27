extends SceneTree

func _initialize() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 21
	var malha := BoxMesh.new()
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = malha
	mm.instance_count = 500
	for i in mm.instance_count:
		var pos := Vector3(i, 0, 0)
		mm.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(0, rng.randf() * TAU, 0)), pos))
		mm.set_instance_color(i, Color(1, 1, 1) * rng.randf_range(0.8, 1.1))
	var no := MultiMeshInstance3D.new()
	no.multimesh = mm
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	var ok := mm.instance_count == 500 and no.multimesh == mm
	print("OK" if ok else "FALHOU")
	no.free()
	quit(0 if ok else 1)
