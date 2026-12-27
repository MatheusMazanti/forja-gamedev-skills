extends SceneTree

func _initialize() -> void:
	var g := Gradient.new()
	g.set_color(0, Color.WHITE)
	g.set_color(1, Color.TRANSPARENT)
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	var luz := PointLight2D.new()
	luz.texture = t
	luz.color = Color(1.0, 0.75, 0.45)
	luz.energy = 1.4
	luz.height = 24.0
	luz.shadow_enabled = true
	luz.shadow_filter = Light2D.SHADOW_FILTER_PCF5
	var noite := CanvasModulate.new()
	noite.color = Color(0.22, 0.26, 0.42)
	var parede := LightOccluder2D.new()
	parede.occluder = OccluderPolygon2D.new()
	parede.occluder.polygon = PackedVector2Array([Vector2(0, 0), Vector2(16, 0), Vector2(16, 16), Vector2(0, 16)])
	var arte := CanvasTexture.new()
	arte.normal_texture = t
	var ok := luz.shadow_enabled and parede.occluder.polygon.size() == 4 and is_equal_approx(luz.height, 24.0)
	print("OK" if ok else "FALHOU")
	for n in [luz, noite, parede]:
		n.free()
	quit(0 if ok else 1)
