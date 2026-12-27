extends SceneTree

func _initialize() -> void:
	var env := Environment.new()
	var sol := DirectionalLight3D.new()
	var ceu := Sky.new()
	var material := PhysicalSkyMaterial.new()
	ceu.sky_material = material
	env.background_mode = Environment.BG_SKY
	env.sky = ceu
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	sol.rotation_degrees = Vector3(-9, 40, 0)
	# A luz aponta para -Z; com 9° de inclinação ela desce, ou seja, o sol está acima do horizonte.
	var para_baixo := (-sol.basis.z).y
	var ok := is_equal_approx(para_baixo, -sin(deg_to_rad(9))) and env.sky == ceu
	print("OK" if ok else "FALHOU: %f" % para_baixo)
	sol.free()
	quit(0 if ok else 1)
