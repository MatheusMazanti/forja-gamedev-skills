extends RefCounted
# Cópias de uma malha em uma chamada de desenho, com giro e cor por instância.

# trecho: povoar
static func povoar(malha: Mesh, posicoes: PackedVector3Array, semente: int) -> MultiMeshInstance3D:
	var rng := RandomNumberGenerator.new()
	rng.seed = semente
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true        # formato e cores ANTES de instance_count: depois, o Godot recusa a troca
	mm.mesh = malha
	mm.instance_count = posicoes.size()
	for i in posicoes.size():
		var giro := Basis.from_euler(Vector3(0, rng.randf() * TAU, 0))
		mm.set_instance_transform(i, Transform3D(giro, posicoes[i]))
		mm.set_instance_color(i, Color.WHITE * rng.randf_range(0.8, 1.0))
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true # sem isto, a cor por instância não aparece
	material.vertex_color_is_srgb = true       # sem isto, ela sai lavada no Forward+ e no Mobile, e certa no Compatibility
	var no := MultiMeshInstance3D.new()
	no.multimesh = mm
	no.material_override = material
	return no
# fim: povoar
