extends SceneTree
# mede: pixels
# A textura de ruído é gerada em outra thread. Lê os pixels antes e depois do sinal changed.

func _initialize() -> void:
	var ruido := FastNoiseLite.new()
	ruido.seed = 7
	var textura := NoiseTexture2D.new()
	textura.width = 64
	textura.height = 64
	textura.seamless = true
	textura.noise = ruido
	var cedo := textura.get_image()
	# trecho: ler
	await textura.changed # antes disso, get_image() devolve null
	var imagem := textura.get_image()
	# fim: ler
	var menor := 1.0
	var maior := 0.0
	if imagem != null:
		for i in 64:
			var v := imagem.get_pixel(i, i).r
			menor = minf(menor, v)
			maior = maxf(maior, v)
	print("antes do sinal: %s; depois: de %.2f a %.2f" % [cedo, menor, maior])
	var ok := cedo == null and maior - menor > 0.2
	print("OK" if ok else "FALHOU: a textura só tem pixels depois do sinal changed")
	quit(0 if ok else 1)
