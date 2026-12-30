extends SceneTree

func _initialize() -> void:
	var env := Environment.new()
	var g := Gradient.new()
	g.set_color(0, Color(0.02, 0.02, 0.05))
	g.set_color(1, Color(1.0, 0.97, 0.9))
	var rampa := GradientTexture1D.new()
	rampa.gradient = g
	env.adjustment_enabled = true
	env.adjustment_color_correction = rampa  # GradientTexture1D: uma curva por canal
	env.adjustment_saturation = 1.05
	# Também aceita LUT 3D.
	var fatias: Array[Image] = []
	for b in 4:
		var img := Image.create(4, 4, false, Image.FORMAT_RGB8)
		img.fill(Color(0.5, 0.5, b / 3.0))
		fatias.append(img)
	var lut := ImageTexture3D.new()
	lut.create(Image.FORMAT_RGB8, 4, 4, 4, false, fatias)
	env.adjustment_color_correction = lut
	var ok := env.adjustment_enabled and env.adjustment_color_correction == lut
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
