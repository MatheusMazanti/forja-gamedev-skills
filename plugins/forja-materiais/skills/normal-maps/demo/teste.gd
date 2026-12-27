extends SceneTree
# Confere que as propriedades usadas na skill existem e geram um normal map de verdade.

func _initialize() -> void:
	var ruido := FastNoiseLite.new()
	ruido.frequency = 0.03
	var textura := NoiseTexture2D.new()
	textura.width = 64
	textura.height = 64
	textura.noise = ruido
	textura.seamless = true
	textura.as_normal_map = true
	textura.bump_strength = 8.0
	await textura.changed
	var material := StandardMaterial3D.new()
	material.normal_enabled = true
	material.normal_texture = textura
	material.normal_scale = 1.0
	var img := textura.get_image()
	var c := img.get_pixel(20, 20)
	# Em espaço tangente o azul (Z) domina.
	var ok := img.get_width() == 64 and c.b > 0.5 and material.normal_enabled
	print("OK" if ok else "FALHOU: %s" % c)
	quit(0 if ok else 1)
