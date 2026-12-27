extends SceneTree

func _initialize() -> void:
	var p := GPUParticles3D.new()
	p.amount = 1600
	p.lifetime = 0.9
	p.amount_ratio = clampf(1.4, 0.0, 1.0)
	p.visibility_aabb = AABB(Vector3(-4, -1, -1), Vector3(8, 4, 8))
	var m := ParticleProcessMaterial.new()
	m.direction = Vector3(0, 0.6, 1)
	m.spread = 35.0
	m.initial_velocity_min = 2.0
	m.initial_velocity_max = 6.0
	m.gravity = Vector3(0, -7, 0)
	p.process_material = m
	var quad := StandardMaterial3D.new()
	quad.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	quad.proximity_fade_enabled = true
	quad.proximity_fade_distance = 0.3
	var ok := p.amount == 1600 and is_equal_approx(p.amount_ratio, 1.0) and p.process_material == m
	print("OK" if ok else "FALHOU")
	p.free()
	quit(0 if ok else 1)
