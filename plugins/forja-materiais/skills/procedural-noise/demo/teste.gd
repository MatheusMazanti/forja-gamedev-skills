extends SceneTree
# A textura de ruído só tem pixels depois do sinal changed, porque é gerada em outra thread.

func _initialize() -> void:
	var n := FastNoiseLite.new()
	n.seed = 7
	var t := NoiseTexture2D.new()
	t.width = 64
	t.height = 64
	t.seamless = true
	t.noise = n
	var cedo := t.get_image()
	await t.changed
	var img := t.get_image()
	var menor := 1.0
	var maior := 0.0
	for i in 64:
		var v := img.get_pixel(i, i).r
		menor = minf(menor, v)
		maior = maxf(maior, v)
	var ok := cedo == null and maior - menor > 0.2
	print("OK" if ok else "FALHOU: antes do sinal %s, variação %.2f" % [cedo, maior - menor])
	quit(0 if ok else 1)
