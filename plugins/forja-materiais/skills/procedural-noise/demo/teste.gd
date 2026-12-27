extends SceneTree

func _initialize() -> void:
	var n := FastNoiseLite.new()
	n.seed = 7
	n.fractal_type = FastNoiseLite.FRACTAL_FBM
	n.fractal_octaves = 5
	n.domain_warp_enabled = true
	n.domain_warp_amplitude = 30.0
	var t := NoiseTexture2D.new()
	t.width = 64
	t.height = 64
	t.seamless = true
	t.noise = n
	await t.changed
	var material := StandardMaterial3D.new()
	material.albedo_texture = t
	material.uv1_triplanar = true
	material.uv1_world_triplanar = true
	material.uv1_scale = Vector3.ONE * 0.2
	var img := t.get_image()
	var menor := 1.0
	var maior := 0.0
	for i in 64:
		var v := img.get_pixel(i, i).r
		menor = minf(menor, v)
		maior = maxf(maior, v)
	var ok := maior - menor > 0.2
	print("OK" if ok else "FALHOU: variação %f" % (maior - menor))
	quit(0 if ok else 1)
